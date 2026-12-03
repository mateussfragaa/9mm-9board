import {
  WORKSPACE_NAME_DEFAULT,
  type AdminSession,
  type UpdateWorkspaceSettingsBody,
  type WorkspaceSettings,
} from '@9board/shared';
import type { Env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../shared/http/errors.js';
import type { RequestContext } from '../../shared/http/validation.js';
import { recordAuditLog } from '../audit/audit.service.js';

const SETTING_KEYS = {
  WORKSPACE_NAME: 'workspace_name',
  ALLOWED_DOMAINS: 'allowed_domains',
} as const;

function parseStringSetting(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return fallback;
}

function parseDomainsSetting(value: unknown, fallback: string[]): string[] {
  if (Array.isArray(value)) {
    const domains = value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0);
    if (domains.length > 0) {
      return Array.from(new Set(domains));
    }
  }
  return fallback;
}

export async function getWorkspaceSettings(env: Env): Promise<WorkspaceSettings> {
  const settings = await prisma.workspaceSetting.findMany({
    where: {
      key: {
        in: [SETTING_KEYS.WORKSPACE_NAME, SETTING_KEYS.ALLOWED_DOMAINS],
      },
    },
    include: {
      updatedBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
    orderBy: {
      updatedAt: 'desc',
    },
  });

  const nameSetting = settings.find((item) => item.key === SETTING_KEYS.WORKSPACE_NAME);
  const domainsSetting = settings.find((item) => item.key === SETTING_KEYS.ALLOWED_DOMAINS);
  const latestSetting = settings[0] ?? null;

  const clientIdConfigured = Boolean(env.SLACK_CLIENT_ID);
  const clientSecretConfigured = Boolean(env.SLACK_CLIENT_SECRET);

  return {
    workspaceName: parseStringSetting(nameSetting?.value, WORKSPACE_NAME_DEFAULT),
    allowedDomains: parseDomainsSetting(domainsSetting?.value, env.ALLOWED_EMAIL_DOMAINS),
    slack: {
      configured: clientIdConfigured && clientSecretConfigured,
      clientIdConfigured,
      clientSecretConfigured,
      redirectUri: env.SLACK_REDIRECT_URI,
    },
    updatedAt: latestSetting ? latestSetting.updatedAt.toISOString() : null,
    updatedBy: latestSetting?.updatedBy
      ? {
          id: latestSetting.updatedBy.id,
          name: latestSetting.updatedBy.name,
          email: latestSetting.updatedBy.email,
        }
      : null,
  };
}

export async function updateWorkspaceSettings(
  body: UpdateWorkspaceSettingsBody,
  actorId: string,
  env: Env,
  ctx: RequestContext,
): Promise<WorkspaceSettings> {
  const normalizedDomains =
    body.allowedDomains !== undefined
      ? Array.from(new Set(body.allowedDomains.map((domain) => domain.trim().toLowerCase())))
      : undefined;

  await prisma.$transaction(async (tx) => {
    if (body.workspaceName !== undefined) {
      await tx.workspaceSetting.upsert({
        where: { key: SETTING_KEYS.WORKSPACE_NAME },
        create: {
          key: SETTING_KEYS.WORKSPACE_NAME,
          value: body.workspaceName,
          description: 'Nome de exibição do workspace no 9Board',
          updatedById: actorId,
        },
        update: {
          value: body.workspaceName,
          updatedById: actorId,
        },
      });
    }

    if (normalizedDomains !== undefined) {
      await tx.workspaceSetting.upsert({
        where: { key: SETTING_KEYS.ALLOWED_DOMAINS },
        create: {
          key: SETTING_KEYS.ALLOWED_DOMAINS,
          value: normalizedDomains,
          description: 'Domínios de e-mail permitidos para autenticação e cadastro',
          updatedById: actorId,
        },
        update: {
          value: normalizedDomains,
          updatedById: actorId,
        },
      });
    }

    await recordAuditLog(
      {
        actorId,
        action: 'setting.updated',
        entityType: 'WorkspaceSetting',
        metadata: {
          ...(body.workspaceName !== undefined ? { workspaceName: body.workspaceName } : {}),
          ...(normalizedDomains !== undefined ? { allowedDomains: normalizedDomains } : {}),
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      tx,
    );
  });

  return getWorkspaceSettings(env);
}

export async function listActiveSessions(currentSessionId?: string): Promise<AdminSession[]> {
  const now = new Date();

  const sessions = await prisma.session.findMany({
    where: {
      revokedAt: null,
      expiresAt: { gt: now },
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return sessions.map((session) => ({
    id: session.id,
    userId: session.user.id,
    userName: session.user.name,
    userEmail: session.user.email,
    userRole: session.user.role,
    ipAddress: session.ipAddress,
    userAgent: session.userAgent,
    expiresAt: session.expiresAt.toISOString(),
    createdAt: session.createdAt.toISOString(),
    isCurrent: currentSessionId !== undefined && session.id === currentSessionId,
  }));
}

export async function revokeSession(
  sessionId: string,
  actorId: string,
  currentSessionId: string | undefined,
  ctx: RequestContext,
): Promise<void> {
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: {
      user: {
        select: {
          id: true,
          email: true,
        },
      },
    },
  });

  if (!session) {
    throw new HttpError(404, 'SESSION_NOT_FOUND', 'Sessão não encontrada.');
  }

  if (session.revokedAt !== null) {
    throw new HttpError(409, 'SESSION_ALREADY_REVOKED', 'Esta sessão já foi revogada.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog(
      {
        actorId,
        action: 'auth.session_revoked',
        entityType: 'Session',
        entityId: session.id,
        metadata: {
          targetUserId: session.user.id,
          targetUserEmail: session.user.email,
          selfRevoke: currentSessionId !== undefined && session.id === currentSessionId,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      tx,
    );
  });
}
