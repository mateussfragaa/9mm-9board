import type {
  AddGroupMemberBody,
  AdminGroup,
  CreateGroupBody,
  GroupMemberSummary,
  UpdateGroupBody,
} from '@9board/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../shared/http/errors.js';
import type { RequestContext } from '../../shared/http/validation.js';
import { recordAuditLog } from '../audit/audit.service.js';

const groupWithMembersInclude = {
  members: {
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarUrl: true,
          role: true,
          isActive: true,
        },
      },
    },
    orderBy: [{ role: 'asc' as const }, { createdAt: 'asc' as const }],
  },
} satisfies Prisma.GroupInclude;

type GroupWithMembers = Prisma.GroupGetPayload<{
  include: typeof groupWithMembersInclude;
}>;

type GroupMemberWithUser = GroupWithMembers['members'][number];

function serializeGroupMember(member: GroupMemberWithUser): GroupMemberSummary {
  return {
    id: member.id,
    userId: member.user.id,
    userName: member.user.name,
    userEmail: member.user.email,
    userAvatarUrl: member.user.avatarUrl,
    userRole: member.user.role,
    userIsActive: member.user.isActive,
    role: member.role,
    createdAt: member.createdAt.toISOString(),
  };
}

function serializeAdminGroup(group: GroupWithMembers): AdminGroup {
  return {
    id: group.id,
    name: group.name,
    slug: group.slug,
    description: group.description,
    color: group.color,
    isActive: group.isActive,
    createdAt: group.createdAt.toISOString(),
    updatedAt: group.updatedAt.toISOString(),
    memberCount: group.members.length,
    members: group.members.map(serializeGroupMember),
  };
}

function slugifyGroupName(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized.length >= 2 ? normalized : `grupo-${String(Date.now())}`;
}

export async function listGroups(): Promise<AdminGroup[]> {
  const groups = await prisma.group.findMany({
    include: groupWithMembersInclude,
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
  });

  return groups.map(serializeAdminGroup);
}

export async function createGroup(
  body: CreateGroupBody,
  actorId: string,
  ctx: RequestContext,
): Promise<AdminGroup> {
  const slug = body.slug ?? slugifyGroupName(body.name);

  const conflict = await prisma.group.findFirst({
    where: {
      OR: [{ name: body.name }, { slug }],
    },
    select: { id: true, name: true, slug: true },
  });

  if (conflict) {
    throw new HttpError(
      409,
      'GROUP_ALREADY_EXISTS',
      conflict.name === body.name
        ? 'Já existe um grupo com este nome.'
        : 'Já existe um grupo com este slug.',
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const group = await tx.group.create({
      data: {
        name: body.name,
        slug,
        description: body.description ?? null,
        color: body.color ?? null,
        isActive: body.isActive,
      },
      include: groupWithMembersInclude,
    });

    await recordAuditLog(
      {
        actorId,
        action: 'group.created',
        entityType: 'Group',
        entityId: group.id,
        metadata: {
          name: group.name,
          slug: group.slug,
          isActive: group.isActive,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      tx,
    );

    return group;
  });

  return serializeAdminGroup(created);
}

export async function updateGroup(
  groupId: string,
  body: UpdateGroupBody,
  actorId: string,
  ctx: RequestContext,
): Promise<AdminGroup> {
  const existing = await prisma.group.findUnique({
    where: { id: groupId },
  });

  if (!existing) {
    throw new HttpError(404, 'GROUP_NOT_FOUND', 'Grupo não encontrado.');
  }

  if (body.name !== undefined || body.slug !== undefined) {
    const conflictConditions: Prisma.GroupWhereInput[] = [];
    if (body.name !== undefined && body.name !== existing.name) {
      conflictConditions.push({ name: body.name });
    }
    if (body.slug !== undefined && body.slug !== existing.slug) {
      conflictConditions.push({ slug: body.slug });
    }

    if (conflictConditions.length > 0) {
      const conflict = await prisma.group.findFirst({
        where: {
          id: { not: groupId },
          OR: conflictConditions,
        },
        select: { id: true, name: true },
      });

      if (conflict) {
        throw new HttpError(
          409,
          'GROUP_ALREADY_EXISTS',
          conflict.name === body.name
            ? 'Já existe outro grupo com este nome.'
            : 'Já existe outro grupo com este slug.',
        );
      }
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const group = await tx.group.update({
      where: { id: groupId },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.slug !== undefined ? { slug: body.slug } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
      include: groupWithMembersInclude,
    });

    await recordAuditLog(
      {
        actorId,
        action: 'group.updated',
        entityType: 'Group',
        entityId: group.id,
        metadata: {
          name: group.name,
          slug: group.slug,
          isActive: group.isActive,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      tx,
    );

    return group;
  });

  return serializeAdminGroup(updated);
}

export async function deleteGroup(
  groupId: string,
  actorId: string,
  ctx: RequestContext,
): Promise<void> {
  const existing = await prisma.group.findUnique({
    where: { id: groupId },
    select: { id: true, name: true, slug: true },
  });

  if (!existing) {
    throw new HttpError(404, 'GROUP_NOT_FOUND', 'Grupo não encontrado.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.group.delete({
      where: { id: groupId },
    });

    await recordAuditLog(
      {
        actorId,
        action: 'group.deleted',
        entityType: 'Group',
        entityId: existing.id,
        metadata: {
          name: existing.name,
          slug: existing.slug,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      tx,
    );
  });
}

export async function addGroupMember(
  groupId: string,
  body: AddGroupMemberBody,
  actorId: string,
  ctx: RequestContext,
): Promise<GroupMemberSummary> {
  const [group, user] = await Promise.all([
    prisma.group.findUnique({ where: { id: groupId }, select: { id: true, name: true } }),
    prisma.user.findUnique({ where: { id: body.userId }, select: { id: true, email: true } }),
  ]);

  if (!group) {
    throw new HttpError(404, 'GROUP_NOT_FOUND', 'Grupo não encontrado.');
  }

  if (!user) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
  }

  const existingMembership = await prisma.groupMember.findUnique({
    where: {
      groupId_userId: {
        groupId,
        userId: body.userId,
      },
    },
    select: { id: true, role: true },
  });

  const membership = await prisma.$transaction(async (tx) => {
    const saved = await tx.groupMember.upsert({
      where: {
        groupId_userId: {
          groupId,
          userId: body.userId,
        },
      },
      create: {
        groupId,
        userId: body.userId,
        role: body.role,
      },
      update: {
        role: body.role,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            role: true,
            isActive: true,
          },
        },
      },
    });

    await recordAuditLog(
      {
        actorId,
        action: existingMembership ? 'group.member_updated' : 'group.member_added',
        entityType: 'GroupMember',
        entityId: saved.id,
        metadata: {
          groupId: group.id,
          groupName: group.name,
          userId: user.id,
          userEmail: user.email,
          role: saved.role,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      tx,
    );

    return saved;
  });

  return serializeGroupMember(membership);
}

export async function removeGroupMember(
  groupId: string,
  userId: string,
  actorId: string,
  ctx: RequestContext,
): Promise<void> {
  const membership = await prisma.groupMember.findUnique({
    where: {
      groupId_userId: {
        groupId,
        userId,
      },
    },
    include: {
      group: { select: { name: true } },
      user: { select: { email: true } },
    },
  });

  if (!membership) {
    throw new HttpError(
      404,
      'GROUP_MEMBER_NOT_FOUND',
      'Vínculo de usuário no grupo não encontrado.',
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.groupMember.delete({
      where: { id: membership.id },
    });

    await recordAuditLog(
      {
        actorId,
        action: 'group.member_removed',
        entityType: 'GroupMember',
        entityId: membership.id,
        metadata: {
          groupId,
          groupName: membership.group.name,
          userId,
          userEmail: membership.user.email,
        },
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
      tx,
    );
  });
}
