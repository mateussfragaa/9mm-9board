import type { AuthUser, UserRole } from '@9board/shared';
import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import type { Env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { hashSessionToken, SESSION_COOKIE_NAME } from './session.js';

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
    sessionId?: string;
  }
}

export function serializeUser(user: {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  slackUserId: string | null;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    slackUserId: user.slackUserId,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}

export function requireAuth(env: Env): preHandlerAsyncHookHandler {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const rawToken = request.cookies[SESSION_COOKIE_NAME];

    if (!rawToken) {
      await reply.status(401).send({
        error: 'UNAUTHORIZED',
        message: 'Autenticação necessária.',
      });
      return;
    }

    const tokenHash = hashSessionToken(rawToken, env.SESSION_SECRET);

    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
      await reply.status(401).send({
        error: 'UNAUTHORIZED',
        message: 'Sessão inválida ou expirada.',
      });
      return;
    }

    if (!session.user.isActive) {
      reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
      await reply.status(403).send({
        error: 'FORBIDDEN',
        message: 'Usuário desativado. Procure um administrador.',
      });
      return;
    }

    request.authUser = serializeUser(session.user);
    request.sessionId = session.id;
  };
}

export function requireRole(...roles: UserRole[]): preHandlerAsyncHookHandler {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!request.authUser) {
      await reply.status(401).send({
        error: 'UNAUTHORIZED',
        message: 'Autenticação necessária.',
      });
      return;
    }

    if (!roles.includes(request.authUser.role)) {
      await reply.status(403).send({
        error: 'FORBIDDEN',
        message: 'Você não tem permissão para executar esta ação.',
      });
    }
  };
}
