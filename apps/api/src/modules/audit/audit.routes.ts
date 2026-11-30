import { ListAuditLogsQuerySchema } from '@9board/shared';
import type { FastifyInstance } from 'fastify';
import type { Env } from '../../config/env.js';
import { requireAuth, requireRole } from '../../shared/auth/guards.js';
import { parseOrBadRequest } from '../../shared/http/validation.js';
import { listAuditLogs } from './audit.service.js';

export function registerAuditRoutes(app: FastifyInstance, env: Env): void {
  const adminGuard = [requireAuth(env), requireRole('ADMIN')];

  app.get('/admin/audit-logs', { preHandler: adminGuard }, async (request, reply) => {
    const query = await parseOrBadRequest(ListAuditLogsQuerySchema, request.query, reply);
    if (!query) return;

    const result = await listAuditLogs(query);
    return reply.send(result);
  });
}
