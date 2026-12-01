import { CreateUserBodySchema, ListUsersQuerySchema, UpdateUserBodySchema } from '@9board/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import { requireAuth, requireRole } from '../../shared/auth/guards.js';
import { getRequestContext, parseOrBadRequest } from '../../shared/http/validation.js';
import { createUser, listActiveWorkspaceUsers, listUsers, updateUser } from './users.service.js';

const UserIdParamsSchema = z.object({
  id: z.string().trim().min(1),
});

export function registerUsersRoutes(app: FastifyInstance, env: Env): void {
  const adminGuard = [requireAuth(env), requireRole('ADMIN')];

  app.get('/users', { preHandler: [requireAuth(env)] }, async (_request, reply) => {
    const users = await listActiveWorkspaceUsers();
    return reply.send({ users });
  });

  app.get('/admin/users', { preHandler: adminGuard }, async (request, reply) => {
    const query = await parseOrBadRequest(ListUsersQuerySchema, request.query, reply);
    if (!query) return;

    const users = await listUsers(query);
    return reply.send({ users });
  });

  app.post('/admin/users', { preHandler: adminGuard }, async (request, reply) => {
    const body = await parseOrBadRequest(CreateUserBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const user = await createUser(body, request.authUser.id, env, getRequestContext(request));
    return reply.status(201).send({ user });
  });

  app.patch('/admin/users/:id', { preHandler: adminGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(UserIdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(UpdateUserBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const user = await updateUser(params.id, body, request.authUser.id, getRequestContext(request));
    return reply.send({ user });
  });
}
