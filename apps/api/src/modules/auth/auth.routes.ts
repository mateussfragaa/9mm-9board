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
  const slackRedirectHost = new URL(env.SLACK_REDIRECT_URI).hostname;
  const webAppHost = new URL(env.WEB_APP_URL).hostname;
  const isCrossSiteTunnel =
    !isProd &&
    (slackRedirectHost !== webAppHost || env.SLACK_REDIRECT_URI.includes('trycloudflare.com'));

  const baseCookieOptions = {
    httpOnly: true,
    sameSite: isCrossSiteTunnel ? ('none' as const) : ('lax' as const),
    secure: isProd || isCrossSiteTunnel,
  };

  app.get('/auth/slack/login', async (_request, reply) => {
    try {
      const state = generateSecureToken(24);
      const authorizeUrl = buildSlackAuthorizeUrl(env, state);

      reply.setCookie(OAUTH_STATE_COOKIE_NAME, state, {
        ...baseCookieOptions,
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
    const sendCallbackError = async (statusCode: number, code: string, message: string) => {
      const accept = request.headers.accept ?? '';
      const prefersJson = accept.includes('application/json') && !accept.includes('text/html');

      if (!prefersJson) {
        const redirectUrl = new URL(env.WEB_APP_URL);
        redirectUrl.searchParams.set('error', code);
        redirectUrl.searchParams.set('message', message);
        return await reply.redirect(redirectUrl.toString());
      }

      return await reply.status(statusCode).send({
        error: code,
        message,
      });
    };

    const parsedQuery = SlackCallbackQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      return await sendCallbackError(400, 'BAD_REQUEST', 'Parâmetros de callback inválidos.');
    }

    const { code, state, error: oauthError } = parsedQuery.data;
    const expectedState = request.cookies[OAUTH_STATE_COOKIE_NAME];

    reply.clearCookie(OAUTH_STATE_COOKIE_NAME, {
      ...baseCookieOptions,
      path: '/auth/slack',
    });

    if (oauthError) {
      return await sendCallbackError(
        401,
        'OAUTH_DENIED',
        `Autenticação cancelada ou negada pelo Slack (${oauthError}).`,
      );
    }

    if (!code || !state || !expectedState || !safeCompareStrings(state, expectedState)) {
      return await sendCallbackError(
        401,
        'INVALID_OAUTH_STATE',
        'State OAuth inválido ou expirado.',
      );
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
        ...baseCookieOptions,
        path: '/',
        expires: expiresAt,
      });

      return await reply.redirect(env.WEB_APP_URL);
    } catch (error) {
      if (error instanceof AuthForbiddenError) {
        return await sendCallbackError(403, 'FORBIDDEN', error.message);
      }
      if (error instanceof SlackOAuthError) {
        return await sendCallbackError(error.statusCode, 'SLACK_OAUTH_ERROR', error.message);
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

    reply.clearCookie(SESSION_COOKIE_NAME, {
      ...baseCookieOptions,
      path: '/',
    });
    return await reply.status(200).send({ ok: true });
  });
}
