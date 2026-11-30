import type { ListAuditLogsQuery, ListAuditLogsResponse } from '@9board/shared';
import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

export type AuditDbClient = PrismaClient | Prisma.TransactionClient;

export interface RecordAuditLogInput {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Grava um evento imutável na trilha de auditoria (`audit_logs`).
 * Aceita um `PrismaClient` ou `TransactionClient` para compor transações atômicas.
 */
export async function recordAuditLog(
  input: RecordAuditLogInput,
  db: AuditDbClient = prisma,
): Promise<void> {
  await db.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      ...(input.metadata !== undefined && input.metadata !== null
        ? { metadata: input.metadata }
        : {}),
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}

function toMetadataRecord(value: Prisma.JsonValue | null): Record<string, unknown> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value;
}

export async function listAuditLogs(query: ListAuditLogsQuery): Promise<ListAuditLogsResponse> {
  const where: Prisma.AuditLogWhereInput = {};

  if (query.action) {
    where.action = {
      contains: query.action,
      mode: 'insensitive',
    };
  }

  if (query.userId) {
    where.actorId = query.userId;
  }

  const skip = (query.page - 1) * query.pageSize;

  const [total, logs] = await prisma.$transaction([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
  ]);

  const totalPages = total === 0 ? 0 : Math.ceil(total / query.pageSize);

  return {
    items: logs.map((log) => ({
      id: log.id,
      actorId: log.actorId,
      actor: log.actor
        ? {
            id: log.actor.id,
            name: log.actor.name,
            email: log.actor.email,
          }
        : null,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      metadata: toMetadataRecord(log.metadata),
      ipAddress: log.ipAddress,
      userAgent: log.userAgent,
      createdAt: log.createdAt.toISOString(),
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages,
  };
}
