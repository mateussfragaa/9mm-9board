import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { HealthResponseSchema } from '@9board/shared';
import type { Env } from './config/env.js';
import { registerAuthRoutes } from './modules/auth/auth.routes.js';

export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : 'debug',
    },
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
  });

  await app.register(cookie);

  app.get('/health', () => {
    return HealthResponseSchema.parse({
      status: 'ok',
      service: '9board-api',
      timestamp: new Date().toISOString(),
    });
  });

  registerAuthRoutes(app, env);

  return app;
}
