import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import { requireAuth } from '../../shared/auth/guards.js';
import {
  generateSecureToken,
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_STATE_TTL_SECONDS,
  safeCompareStrings,
  SESSION_COOKIE_NAME,
} from '../../shared/auth/session.js';
import { authenticateSlackUser, AuthForbiddenError, revokeSession } from './auth.service.js';
import {
  buildSlackAuthorizeUrl,
  exchangeSlackCodeForUser,
  SlackOAuthError,
} from './slack.service.js';

const SlackCallbackQuerySchema = z.object({
  code: z.string().min(1).optional(),
  state: z.string().min(1).optional(),
  error: z.string().min(1).optional(),
});

export function registerAuthRoutes(app: FastifyInstance, env: Env): void {
  const isProd = env.NODE_ENV === 'production';

  app.get('/auth/slack/login', async (_request, reply) => {
    try {
      const state = generateSecureToken(24);
      const authorizeUrl = buildSlackAuthorizeUrl(env, state);

      reply.setCookie(OAUTH_STATE_COOKIE_NAME, state, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isProd,
        path: '/auth/slack',
        maxAge: OAUTH_STATE_TTL_SECONDS,
      });

      return await reply.redirect(authorizeUrl);
    } catch (error) {
      if (error instanceof SlackOAuthError) {
        return await reply.status(error.statusCode).send({
          error: 'OAUTH_NOT_CONFIGURED',
          message: error.message,
        });
      }
      throw error;
    }
  });

  app.get('/auth/slack/callback', async (request, reply) => {
    const parsedQuery = SlackCallbackQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      return await reply.status(400).send({
        error: 'BAD_REQUEST',
        message: 'Parâmetros de callback inválidos.',
      });
    }

    const { code, state, error: oauthError } = parsedQuery.data;
    const expectedState = request.cookies[OAUTH_STATE_COOKIE_NAME];

    reply.clearCookie(OAUTH_STATE_COOKIE_NAME, { path: '/auth/slack' });

    if (oauthError) {
      return await reply.status(401).send({
        error: 'OAUTH_DENIED',
        message: `Autenticação cancelada ou negada pelo Slack (${oauthError}).`,
      });
    }

    if (!code || !state || !expectedState || !safeCompareStrings(state, expectedState)) {
      return await reply.status(401).send({
        error: 'INVALID_OAUTH_STATE',
        message: 'State OAuth inválido ou expirado.',
      });
    }

    try {
      const slackUser = await exchangeSlackCodeForUser(env, code);
      const { rawToken, expiresAt } = await authenticateSlackUser({
        slackUser,
        env,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] ?? null,
      });

      reply.setCookie(SESSION_COOKIE_NAME, rawToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isProd,
        path: '/',
        expires: expiresAt,
      });

      return await reply.redirect(env.WEB_APP_URL);
    } catch (error) {
      if (error instanceof AuthForbiddenError) {
        return await reply.status(403).send({
          error: 'FORBIDDEN',
          message: error.message,
        });
      }
      if (error instanceof SlackOAuthError) {
        return await reply.status(error.statusCode).send({
          error: 'SLACK_OAUTH_ERROR',
          message: error.message,
        });
      }
      throw error;
    }
  });

  app.get('/auth/me', { preHandler: [requireAuth(env)] }, (request) => {
    return {
      user: request.authUser,
    };
  });

  app.post('/auth/logout', { preHandler: [requireAuth(env)] }, async (request, reply) => {
    if (request.sessionId && request.authUser) {
      await revokeSession({
        sessionId: request.sessionId,
        actorId: request.authUser.id,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] ?? null,
      });
    }

    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return await reply.status(200).send({ ok: true });
  });
}
