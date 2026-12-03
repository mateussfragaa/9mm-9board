import {
  AddGroupMemberBodySchema,
  CreateGroupBodySchema,
  UpdateGroupBodySchema,
} from '@9board/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import { requireAuth, requireRole } from '../../shared/auth/guards.js';
import { getRequestContext, parseOrBadRequest } from '../../shared/http/validation.js';
import {
  addGroupMember,
  createGroup,
  deleteGroup,
  listGroups,
  removeGroupMember,
  updateGroup,
} from './groups.service.js';

const GroupIdParamsSchema = z.object({
  id: z.string().trim().min(1),
});

const GroupMemberParamsSchema = z.object({
  id: z.string().trim().min(1),
  userId: z.string().trim().min(1),
});

export function registerGroupsRoutes(app: FastifyInstance, env: Env): void {
  const adminGuard = [requireAuth(env), requireRole('ADMIN')];

  app.get('/admin/groups', { preHandler: adminGuard }, async (_request, reply) => {
    const groups = await listGroups();
    return reply.send({ groups });
  });

  app.post('/admin/groups', { preHandler: adminGuard }, async (request, reply) => {
    const body = await parseOrBadRequest(CreateGroupBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const group = await createGroup(body, request.authUser.id, getRequestContext(request));
    return reply.status(201).send({ group });
  });

  app.patch('/admin/groups/:id', { preHandler: adminGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(GroupIdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(UpdateGroupBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const group = await updateGroup(
      params.id,
      body,
      request.authUser.id,
      getRequestContext(request),
    );
    return reply.send({ group });
  });

  app.delete('/admin/groups/:id', { preHandler: adminGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(GroupIdParamsSchema, request.params, reply);
    if (!params || !request.authUser) return;

    await deleteGroup(params.id, request.authUser.id, getRequestContext(request));
    return reply.status(204).send();
  });

  app.post('/admin/groups/:id/members', { preHandler: adminGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(GroupIdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(AddGroupMemberBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const member = await addGroupMember(
      params.id,
      body,
      request.authUser.id,
      getRequestContext(request),
    );
    return reply.status(201).send({ member });
  });

  app.delete(
    '/admin/groups/:id/members/:userId',
    { preHandler: adminGuard },
    async (request, reply) => {
      const params = await parseOrBadRequest(GroupMemberParamsSchema, request.params, reply);
      if (!params || !request.authUser) return;

      await removeGroupMember(
        params.id,
        params.userId,
        request.authUser.id,
        getRequestContext(request),
      );
      return reply.status(204).send();
    },
  );
}
