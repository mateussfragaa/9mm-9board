import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { HealthResponseSchema } from '@9board/shared';
import type { Env } from './config/env.js';
import { registerAuditRoutes } from './modules/audit/audit.routes.js';
import { registerAuthRoutes } from './modules/auth/auth.routes.js';
import { registerBoardsRoutes } from './modules/boards/boards.routes.js';
import { registerGroupsRoutes } from './modules/groups/groups.routes.js';
import { registerSettingsRoutes } from './modules/settings/settings.routes.js';
import { registerUsersRoutes } from './modules/users/users.routes.js';
import { HttpError } from './shared/http/errors.js';

export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : 'debug',
    },
  });

  const corsOrigins = Array.from(new Set([env.CORS_ORIGIN, env.WEB_APP_URL]));

  await app.register(cors, {
    origin: corsOrigins,
    credentials: true,
  });

  await app.register(cookie);

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HttpError) {
      return reply.status(error.statusCode).send({
        error: error.code,
        message: error.message,
      });
    }

    app.log.error(error);
    return reply.status(500).send({
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Erro interno do servidor.',
    });
  });
  app.get('/health', () => {
    return HealthResponseSchema.parse({
      status: 'ok',
      service: '9board-api',
      timestamp: new Date().toISOString(),
    });
  });

  registerAuthRoutes(app, env);
  registerUsersRoutes(app, env);
  registerGroupsRoutes(app, env);
  registerSettingsRoutes(app, env);
  registerAuditRoutes(app, env);
  registerBoardsRoutes(app, env);

  return app;
}
