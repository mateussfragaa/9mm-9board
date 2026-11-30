import { z } from 'zod';
import type { Env } from '../../config/env.js';

const SLACK_AUTHORIZE_URL = 'https://slack.com/openid/connect/authorize';
const SLACK_TOKEN_URL = 'https://slack.com/api/openid.connect.token';
const SLACK_USERINFO_URL = 'https://slack.com/api/openid.connect.userInfo';

const SlackTokenResponseSchema = z.object({
  ok: z.boolean(),
  access_token: z.string().min(1).optional(),
  error: z.string().optional(),
});

const SlackUserInfoResponseSchema = z.object({
  ok: z.boolean(),
  sub: z.string().min(1).optional(),
  email: z.string().email().optional(),
  email_verified: z.boolean().optional(),
  name: z.string().min(1).optional(),
  picture: z.string().url().optional(),
  error: z.string().optional(),
});

export interface SlackOidcUser {
  slackUserId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export class SlackOAuthError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 502,
  ) {
    super(message);
    this.name = 'SlackOAuthError';
  }
}

export function ensureSlackConfigured(env: Env): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
} {
  if (!env.SLACK_CLIENT_ID || !env.SLACK_CLIENT_SECRET) {
    throw new SlackOAuthError('Integração Slack OAuth não configurada no servidor.', 503);
  }

  return {
    clientId: env.SLACK_CLIENT_ID,
    clientSecret: env.SLACK_CLIENT_SECRET,
    redirectUri: env.SLACK_REDIRECT_URI,
  };
}

export function buildSlackAuthorizeUrl(env: Env, state: string): string {
  const { clientId, redirectUri } = ensureSlackConfigured(env);

  const url = new URL(SLACK_AUTHORIZE_URL);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('scope', 'openid profile email');
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);

  return url.toString();
}

export async function exchangeSlackCodeForUser(env: Env, code: string): Promise<SlackOidcUser> {
  const { clientId, clientSecret, redirectUri } = ensureSlackConfigured(env);

  const tokenParams = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    redirect_uri: redirectUri,
  });

  const tokenRes = await fetch(SLACK_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: tokenParams.toString(),
    signal: AbortSignal.timeout(10_000),
  });

  if (!tokenRes.ok) {
    throw new SlackOAuthError('Falha ao trocar código de autorização com o Slack.');
  }

  const tokenPayload = SlackTokenResponseSchema.parse(await tokenRes.json());
  if (!tokenPayload.ok || !tokenPayload.access_token) {
    throw new SlackOAuthError(
      `Slack OAuth rejeitou o código: ${tokenPayload.error ?? 'unknown_error'}`,
      401,
    );
  }

  const userInfoRes = await fetch(SLACK_USERINFO_URL, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${tokenPayload.access_token}`,
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!userInfoRes.ok) {
    throw new SlackOAuthError('Falha ao obter perfil do usuário no Slack.');
  }

  const userInfo = SlackUserInfoResponseSchema.parse(await userInfoRes.json());
  if (!userInfo.ok || !userInfo.sub || !userInfo.email) {
    throw new SlackOAuthError(
      `Dados incompletos retornados pelo Slack: ${userInfo.error ?? 'missing_claims'}`,
      401,
    );
  }

  return {
    slackUserId: userInfo.sub,
    email: userInfo.email.toLowerCase(),
    name: userInfo.name ?? userInfo.email.split('@')[0] ?? 'Colaborador 9mm',
    avatarUrl: userInfo.picture ?? null,
  };
}
