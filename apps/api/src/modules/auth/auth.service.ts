import type { AuthUser } from '@9board/shared';
import { UserRole } from '@prisma/client';
import type { Env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { serializeUser } from '../../shared/auth/guards.js';
import {
  generateSecureToken,
  hashSessionToken,
  SESSION_TTL_MS,
} from '../../shared/auth/session.js';
import type { SlackOidcUser } from './slack.service.js';

export class AuthForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthForbiddenError';
  }
}

export function isEmailDomainAllowed(email: string, allowedDomains: string[]): boolean {
  const parts = email.toLowerCase().split('@');
  const domain = parts.length === 2 ? parts[1] : undefined;
  if (!domain) {
    return false;
  }
  return allowedDomains.includes(domain);
}

interface AuthenticateSlackUserInput {
  slackUser: SlackOidcUser;
  env: Env;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AuthenticateSlackUserResult {
  user: AuthUser;
  rawToken: string;
  expiresAt: Date;
}

export async function authenticateSlackUser({
  slackUser,
  env,
  ipAddress,
  userAgent,
}: AuthenticateSlackUserInput): Promise<AuthenticateSlackUserResult> {
  const normalizedEmail = slackUser.email.toLowerCase();

  if (!isEmailDomainAllowed(normalizedEmail, env.ALLOWED_EMAIL_DOMAINS)) {
    await prisma.auditLog.create({
      data: {
        action: 'auth.login_blocked_domain',
        entityType: 'User',
        metadata: {
          email: normalizedEmail,
          slackUserId: slackUser.slackUserId,
          allowedDomains: env.ALLOWED_EMAIL_DOMAINS,
        },
        ipAddress,
        userAgent,
      },
    });

    throw new AuthForbiddenError(
      'Acesso restrito a contas corporativas autorizadas (@9mm.com.br).',
    );
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = hashSessionToken(rawToken, env.SESSION_SECRET);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const user = await prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findFirst({
      where: {
        OR: [{ slackUserId: slackUser.slackUserId }, { email: normalizedEmail }],
      },
    });

    if (existingUser && !existingUser.isActive) {
      await tx.auditLog.create({
        data: {
          actorId: existingUser.id,
          action: 'auth.login_blocked_inactive',
          entityType: 'User',
          entityId: existingUser.id,
          metadata: {
            email: normalizedEmail,
          },
          ipAddress,
          userAgent,
        },
      });

      throw new AuthForbiddenError('Sua conta está desativada. Procure um administrador.');
    }

    const now = new Date();
    let provisionedUser;
    let isNewUser = false;

    if (existingUser) {
      provisionedUser = await tx.user.update({
        where: { id: existingUser.id },
        data: {
          slackUserId: slackUser.slackUserId,
          email: normalizedEmail,
          name: slackUser.name,
          avatarUrl: slackUser.avatarUrl,
          lastLoginAt: now,
        },
      });
    } else {
      isNewUser = true;
      const totalUsers = await tx.user.count();
      const shouldBeAdmin =
        totalUsers === 0 ||
        (env.INITIAL_ADMIN_EMAIL !== undefined && normalizedEmail === env.INITIAL_ADMIN_EMAIL);

      provisionedUser = await tx.user.create({
        data: {
          slackUserId: slackUser.slackUserId,
          email: normalizedEmail,
          name: slackUser.name,
          avatarUrl: slackUser.avatarUrl,
          role: shouldBeAdmin ? UserRole.ADMIN : UserRole.COLABORADOR,
          lastLoginAt: now,
        },
      });
    }

    const session = await tx.session.create({
      data: {
        userId: provisionedUser.id,
        tokenHash,
        ipAddress,
        userAgent,
        expiresAt,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: provisionedUser.id,
        action: 'auth.login',
        entityType: 'Session',
        entityId: session.id,
        metadata: {
          provider: 'slack_oidc',
          isNewUser,
          role: provisionedUser.role,
        },
        ipAddress,
        userAgent,
      },
    });

    return provisionedUser;
  });

  return {
    user: serializeUser(user),
    rawToken,
    expiresAt,
  };
}

interface RevokeSessionInput {
  sessionId: string;
  actorId: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export async function revokeSession({
  sessionId,
  actorId,
  ipAddress,
  userAgent,
}: RevokeSessionInput): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: 'auth.logout',
        entityType: 'Session',
        entityId: sessionId,
        ipAddress,
        userAgent,
      },
    });
  });
}
