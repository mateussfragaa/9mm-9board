import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { HealthResponseSchema } from '@9board/shared';
import type { Env } from './config/env.js';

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

  app.get('/health', () => {
    return HealthResponseSchema.parse({
      status: 'ok',
      service: '9board-api',
      timestamp: new Date().toISOString(),
    });
  });

  return app;
}
