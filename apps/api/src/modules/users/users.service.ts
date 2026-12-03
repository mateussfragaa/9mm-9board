import type {
  AdminUser,
  BoardUserSummary,
  CreateUserBody,
  ListUsersQuery,
  UpdateUserBody,
} from '@9board/shared';
import type { Prisma } from '@prisma/client';
import type { Env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../shared/http/errors.js';
import type { RequestContext } from '../../shared/http/validation.js';
import { recordAuditLog } from '../audit/audit.service.js';

const userWithGroupsInclude = {
  groupMemberships: {
    include: {
      group: {
        select: {
          id: true,
          name: true,
          slug: true,
          color: true,
        },
      },
    },
    orderBy: {
      createdAt: 'asc' as const,
    },
  },
} satisfies Prisma.UserInclude;

type UserWithGroups = Prisma.UserGetPayload<{
  include: typeof userWithGroupsInclude;
}>;

function serializeAdminUser(user: UserWithGroups): AdminUser {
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
    updatedAt: user.updatedAt.toISOString(),
    groups: user.groupMemberships.map((membership) => ({
      groupId: membership.group.id,
      groupName: membership.group.name,
      groupSlug: membership.group.slug,
      groupColor: membership.group.color,
      role: membership.role,
    })),
  };
}

async function getAllowedDomains(env: Env): Promise<string[]> {
  const setting = await prisma.workspaceSetting.findUnique({
    where: { key: 'allowed_domains' },
  });

  if (setting && Array.isArray(setting.value)) {
    const domains = setting.value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0);
    if (domains.length > 0) {
      return domains;
    }
  }

  return env.ALLOWED_EMAIL_DOMAINS;
}

function isEmailDomainAllowed(email: string, allowedDomains: string[]): boolean {
  const atIndex = email.lastIndexOf('@');
  if (atIndex === -1) return false;
  const domain = email.slice(atIndex + 1).toLowerCase();
  return allowedDomains.includes(domain);
}

export async function listActiveWorkspaceUsers(): Promise<BoardUserSummary[]> {
  return prisma.user.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      email: true,
      avatarUrl: true,
    },
    orderBy: [{ name: 'asc' }],
  });
}

export async function listUsers(query: ListUsersQuery): Promise<AdminUser[]> {
  const where: Prisma.UserWhereInput = {};

  if (query.role !== undefined) {
    where.role = query.role;
  }

  if (query.isActive !== undefined) {
    where.isActive = query.isActive;
  }

  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { email: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const users = await prisma.user.findMany({
    where,
    include: userWithGroupsInclude,
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
  });

  return users.map(serializeAdminUser);
}

export async function createUser(
  body: CreateUserBody,
  actorId: string,
  env: Env,
  ctx: RequestContext,
): Promise<AdminUser> {
  const allowedDomains = await getAllowedDomains(env);
  if (!isEmailDomainAllowed(body.email, allowedDomains)) {
    throw new HttpError(
      400,
      'DOMAIN_NOT_ALLOWED',
      `O domínio do e-mail deve ser um dos permitidos: ${allowedDomains.join(', ')}.`,
    );
  }

  const existing = await prisma.user.findUnique({
    where: { email: body.email },
    select: { id: true },
  });

  if (existing) {
    throw new HttpError(
      409,
      'USER_ALREADY_EXISTS',
      'Já existe um usuário cadastrado com este e-mail.',
    );
  }

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: body.email,
        name: body.name,
        role: body.role,
        isActive: true,
      },
      include: userWithGroupsInclude,
    });

    await recordAuditLog(
      {
        actorId,
        action: 'user.created',
        entityType: 'User',
        entityId: user.id,
        metadata: {
          email: user.email,
          name: user.name,
          role: user.role,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      tx,
    );

    return user;
  });

  return serializeAdminUser(createdUser);
}

export async function updateUser(
  userId: string,
  body: UpdateUserBody,
  actorId: string,
  ctx: RequestContext,
): Promise<AdminUser> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!existing) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
  }

  const nextRole = body.role ?? existing.role;
  const nextIsActive = body.isActive ?? existing.isActive;
  const wouldLoseAdminAccess =
    existing.role === 'ADMIN' && existing.isActive && (nextRole !== 'ADMIN' || !nextIsActive);

  if (wouldLoseAdminAccess) {
    const otherActiveAdmins = await prisma.user.count({
      where: {
        role: 'ADMIN',
        isActive: true,
        id: { not: userId },
      },
    });

    if (otherActiveAdmins === 0) {
      throw new HttpError(
        409,
        'LAST_ACTIVE_ADMIN',
        'Não é possível desativar ou rebaixar o único administrador ativo do workspace.',
      );
    }
  }

  const updatedUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.role !== undefined ? { role: body.role } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
      include: userWithGroupsInclude,
    });

    let revokedSessionsCount = 0;
    if (body.isActive === false) {
      const revoked = await tx.session.updateMany({
        where: {
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
      revokedSessionsCount = revoked.count;
    }

    if (existing.isActive && body.isActive === false) {
      await recordAuditLog(
        {
          actorId,
          action: 'user.deactivated',
          entityType: 'User',
          entityId: user.id,
          metadata: {
            email: user.email,
            revokedSessionsCount,
          },
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        },
        tx,
      );
    }

    if (body.role !== undefined && body.role !== existing.role) {
      await recordAuditLog(
        {
          actorId,
          action: 'user.role_changed',
          entityType: 'User',
          entityId: user.id,
          metadata: {
            email: user.email,
            previousRole: existing.role,
            newRole: body.role,
          },
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        },
        tx,
      );
    }

    const otherChanges: Record<string, unknown> = {};
    if (body.name !== undefined && body.name !== existing.name) {
      otherChanges['previousName'] = existing.name;
      otherChanges['newName'] = body.name;
    }
    if (!existing.isActive && body.isActive === true) {
      otherChanges['reactivated'] = true;
    }

    if (Object.keys(otherChanges).length > 0) {
      await recordAuditLog(
        {
          actorId,
          action: 'user.updated',
          entityType: 'User',
          entityId: user.id,
          metadata: {
            email: user.email,
            ...otherChanges,
          },
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        },
        tx,
      );
    }

    return user;
  });

  return serializeAdminUser(updatedUser);
}
