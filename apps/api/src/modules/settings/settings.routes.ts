import { UpdateWorkspaceSettingsBodySchema } from '@9board/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import { requireAuth, requireRole } from '../../shared/auth/guards.js';
import { getRequestContext, parseOrBadRequest } from '../../shared/http/validation.js';
import {
  getWorkspaceSettings,
  listActiveSessions,
  revokeSession,
  updateWorkspaceSettings,
} from './settings.service.js';

const SessionIdParamsSchema = z.object({
  id: z.string().trim().min(1),
});

export function registerSettingsRoutes(app: FastifyInstance, env: Env): void {
  const adminGuard = [requireAuth(env), requireRole('ADMIN')];

  app.get('/admin/settings', { preHandler: adminGuard }, async (_request, reply) => {
    const settings = await getWorkspaceSettings(env);
    return reply.send(settings);
  });

  app.patch('/admin/settings', { preHandler: adminGuard }, async (request, reply) => {
    const body = await parseOrBadRequest(UpdateWorkspaceSettingsBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const settings = await updateWorkspaceSettings(
      body,
      request.authUser.id,
      env,
      getRequestContext(request),
    );
    return reply.send(settings);
  });

  app.get('/admin/sessions', { preHandler: adminGuard }, async (request, reply) => {
    const sessions = await listActiveSessions(request.sessionId);
    return reply.send({ sessions });
  });

  app.delete('/admin/sessions/:id', { preHandler: adminGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(SessionIdParamsSchema, request.params, reply);
    if (!params || !request.authUser) return;

    await revokeSession(
      params.id,
      request.authUser.id,
      request.sessionId,
      getRequestContext(request),
    );
    return reply.status(204).send();
  });
}
