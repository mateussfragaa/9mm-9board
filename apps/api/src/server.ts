import { buildApp } from './app.js';
import { loadEnv } from './config/env.js';
import { prisma } from './lib/prisma.js';

async function start(): Promise<void> {
  const env = loadEnv();
  const app = await buildApp(env);

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, 'Shutting down 9Board API');
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({
    port: env.API_PORT,
    host: env.API_HOST,
  });
}

start().catch((error: unknown) => {
  console.error('Failed to start 9Board API:', error);
  process.exit(1);
});
