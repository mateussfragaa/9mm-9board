import {
  DEFAULT_BOARD_COLUMNS,
  DEFAULT_BOARD_GROUPS,
  DEFAULT_BOARD_LABELS,
  isManagerRole,
  normalizeExternalUrl,
  type BoardColumnItem,
  type BoardDetail,
  type BoardGroupSummary,
  type BoardLabelItem,
  type BoardLabelKind,
  type BoardSummary,
  type BulkJobsBody,
  type CreateBoardBody,
  type CreateBoardColumnBody,
  type CreateBoardGroupBody,
  type CreateBoardLabelBody,
  type CreateJobBody,
  type CreateJobStepBody,
  type CreateJobUpdateBody,
  type DeleteBoardLabelResponse,
  type GetBoardQuery,
  type JobItem,
  type JobStatus,
  type JobStepItem,
  type JobUpdateItem,
  type MyWorkJobItem,
  type UpdateBoardBody,
  type UpdateBoardColumnBody,
  type UpdateBoardGroupBody,
  type UpdateBoardLabelBody,
  type UpdateJobBody,
  type UpdateJobColumnValueBody,
  type UpdateJobStepBody,
  type UserRole,
} from '@9board/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../shared/http/errors.js';
import {
  jobFullInclude,
  jobStepInclude,
  jobUpdateInclude,
  myWorkJobInclude,
  serializeBoardColumn,
  serializeBoardDetail,
  serializeBoardGroup,
  serializeBoardLabel,
  serializeBoardSummary,
  serializeJob,
  serializeJobStep,
  serializeJobUpdate,
  serializeMyWorkJob,
} from './boards.serializers.js';

export interface ActorContext {
  id: string;
  role: UserRole;
}

function buildVisibleJobWhere(userId: string): Prisma.JobWhereInput {
  return {
    OR: [{ assignees: { some: { userId } } }, { steps: { some: { assigneeId: userId } } }],
  };
}

async function ensureBoardAccess(boardId: string, actor: ActorContext): Promise<void> {
  if (isManagerRole(actor.role)) return;

  const visibleCount = await prisma.job.count({
    where: {
      boardId,
      ...buildVisibleJobWhere(actor.id),
    },
  });

  if (visibleCount === 0) {
    throw new HttpError(403, 'FORBIDDEN', 'Você não tem permissão para acessar este board.');
  }
}

async function ensureJobAccess(
  jobId: string,
  actor: ActorContext,
): Promise<{ id: string; boardId: string }> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    select: {
      id: true,
      boardId: true,
      assignees: {
        select: { userId: true },
      },
      steps: {
        select: { assigneeId: true },
      },
    },
  });

  if (!job) {
    throw new HttpError(404, 'JOB_NOT_FOUND', 'Job não encontrado.');
  }

  if (!isManagerRole(actor.role)) {
    const hasAccess =
      job.assignees.some((assignee) => assignee.userId === actor.id) ||
      job.steps.some((step) => step.assigneeId === actor.id);
    if (!hasAccess) {
      throw new HttpError(403, 'FORBIDDEN', 'Você não tem permissão para acessar este job.');
    }
  }

  return { id: job.id, boardId: job.boardId };
}

async function ensureStepAccess(stepId: string, actor: ActorContext): Promise<void> {
  const existing = await prisma.jobStep.findUnique({
    where: { id: stepId },
    select: {
      id: true,
      job: {
        select: {
          assignees: {
            select: { userId: true },
          },
          steps: {
            select: { assigneeId: true },
          },
        },
      },
    },
  });

  if (!existing) {
    throw new HttpError(404, 'JOB_STEP_NOT_FOUND', 'Subetapa não encontrada.');
  }

  if (!isManagerRole(actor.role)) {
    const hasAccess =
      existing.job.assignees.some((assignee) => assignee.userId === actor.id) ||
      existing.job.steps.some((step) => step.assigneeId === actor.id);
    if (!hasAccess) {
      throw new HttpError(403, 'FORBIDDEN', 'Você não tem permissão para alterar esta subetapa.');
    }
  }
}

async function ensureUserExists(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (!user) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Usuário responsável não encontrado.');
  }
}

async function ensureUsersExist(userIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(userIds));
  if (uniqueIds.length === 0) return;

  const found = await prisma.user.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true },
  });
  if (found.length !== uniqueIds.length) {
    throw new HttpError(
      404,
      'USER_NOT_FOUND',
      'Um ou mais usuários responsáveis não foram encontrados.',
    );
  }
}

function resolveInputAssigneeIds(
  assigneeIds: string[] | undefined,
  assigneeId: string | null | undefined,
): string[] | undefined {
  if (assigneeIds !== undefined) {
    return Array.from(new Set(assigneeIds));
  }
  if (assigneeId !== undefined) {
    return assigneeId === null ? [] : [assigneeId];
  }
  return undefined;
}

function normalizeDailyHoursInput(
  raw: Record<string, number> | null | undefined,
): Record<string, number> | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;

  const normalized: Record<string, number> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    if (Number.isFinite(value) && value > 0) {
      normalized[key] = Math.round(value * 100) / 100;
      count += 1;
    }
  }
  return count > 0 ? normalized : null;
}

function sumDailyHours(dailyHours: Record<string, number>): number {
  const total = Object.values(dailyHours).reduce((acc, value) => acc + value, 0);
  return Math.round(total * 100) / 100;
}

async function ensureBoardExists(boardId: string): Promise<void> {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: { id: true },
  });
  if (!board) {
    throw new HttpError(404, 'BOARD_NOT_FOUND', 'Board não encontrado.');
  }
}

async function ensureSectorExists(sectorId: string): Promise<void> {
  const sector = await prisma.group.findUnique({
    where: { id: sectorId },
    select: { id: true },
  });
  if (!sector) {
    throw new HttpError(404, 'SECTOR_NOT_FOUND', 'Setor não encontrado.');
  }
}

function inferDefaultJobStatus(
  groupName: string,
  statusLabels: ReadonlyArray<{ key: string; label: string; isDone: boolean }>,
): JobStatus {
  const keys = new Set(statusLabels.map((l) => l.key));
  const normalized = groupName.toLowerCase();
  if (normalized.includes('produção') || normalized.includes('producao')) {
    if (keys.has('IN_PROGRESS')) return 'IN_PROGRESS';
  }
  if (normalized.includes('revisão') || normalized.includes('revisao')) {
    if (keys.has('IN_REVIEW')) return 'IN_REVIEW';
  }
  if (normalized.includes('concluíd') || normalized.includes('concluid')) {
    const doneLabel =
      statusLabels.find((l) => l.isDone) ?? statusLabels.find((l) => l.key === 'DONE');
    if (doneLabel) return doneLabel.key;
  }
  if (keys.has('BACKLOG')) return 'BACKLOG';
  return statusLabels[0]?.key ?? 'BACKLOG';
}

async function validateBoardLabelKey(
  boardId: string,
  kind: BoardLabelKind,
  key: string,
): Promise<void> {
  const labels = await prisma.boardLabel.findMany({
    where: { boardId, kind },
    select: { key: true },
  });
  if (labels.length === 0) return;
  if (!labels.some((l) => l.key === key)) {
    throw new HttpError(
      400,
      'INVALID_BOARD_LABEL',
      kind === 'STATUS'
        ? 'Etiqueta de status não encontrada neste board.'
        : 'Etiqueta de prioridade não encontrada neste board.',
    );
  }
}

function normalizeColumnValue(
  columnName: string,
  columnType: 'LINK' | 'TEXT' | 'NUMBER' | 'DATE',
  rawValue: string | null,
): string | null {
  if (rawValue === null) return null;
  const trimmed = rawValue.trim();
  if (trimmed === '') return null;

  if (columnType === 'LINK') {
    const normalized = normalizeExternalUrl(trimmed);
    if (!normalized) {
      throw new HttpError(400, 'INVALID_URL', `Link inválido para a coluna "${columnName}".`);
    }
    return normalized;
  }

  if (columnType === 'NUMBER') {
    const numericCandidate = trimmed.replace(',', '.');
    if (!Number.isFinite(Number(numericCandidate))) {
      throw new HttpError(400, 'INVALID_NUMBER', `Valor numérico inválido para "${columnName}".`);
    }
    return trimmed;
  }

  if (columnType === 'DATE') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      throw new HttpError(
        400,
        'INVALID_DATE',
        `Data inválida para "${columnName}" (use YYYY-MM-DD).`,
      );
    }
    return trimmed;
  }

  return trimmed;
}

async function upsertJobColumnValues(
  tx: Prisma.TransactionClient,
  jobId: string,
  boardId: string,
  columnValues: Record<string, string | null>,
): Promise<void> {
  const entries = Object.entries(columnValues);
  if (entries.length === 0) return;

  const boardColumns = await tx.boardColumn.findMany({
    where: { boardId },
    select: { id: true, name: true, type: true },
  });
  const columnMap = new Map(boardColumns.map((c) => [c.id, c]));

  for (const [columnId, rawValue] of entries) {
    const column = columnMap.get(columnId);
    if (!column) {
      throw new HttpError(
        404,
        'BOARD_COLUMN_NOT_FOUND',
        'Coluna customizada não encontrada neste board.',
      );
    }

    const normalized = normalizeColumnValue(column.name, column.type, rawValue);
    if (normalized === null) {
      await tx.jobColumnValue.deleteMany({
        where: { jobId, columnId },
      });
    } else {
      await tx.jobColumnValue.upsert({
        where: {
          jobId_columnId: { jobId, columnId },
        },
        create: {
          jobId,
          columnId,
          value: normalized,
        },
        update: {
          value: normalized,
        },
      });
    }
  }
}

async function generateUniqueLabelKey(
  tx: Prisma.TransactionClient,
  boardId: string,
  kind: BoardLabelKind,
  labelText: string,
): Promise<string> {
  const slugBase =
    labelText
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'LABEL';

  const existing = await tx.boardLabel.findMany({
    where: { boardId, kind },
    select: { key: true },
  });
  const usedKeys = new Set(existing.map((item) => item.key));

  if (!usedKeys.has(slugBase)) {
    return slugBase;
  }

  let suffix = 2;
  while (usedKeys.has(`${slugBase}_${String(suffix)}`)) {
    suffix += 1;
  }
  return `${slugBase}_${String(suffix)}`;
}

function buildReorderedIds(
  orderedIds: string[],
  movingId: string,
  targetPosition: number,
): string[] {
  const withoutMoving = orderedIds.filter((id) => id !== movingId);
  const clamped = Math.max(0, Math.min(targetPosition, withoutMoving.length));
  return [...withoutMoving.slice(0, clamped), movingId, ...withoutMoving.slice(clamped)];
}

function buildJobFilterWhere(query: GetBoardQuery): Prisma.JobWhereInput {
  const where: Prisma.JobWhereInput = {};

  if (query.status) {
    where.status = query.status;
  }
  if (query.priority) {
    where.priority = query.priority;
  }
  if (query.assigneeId) {
    if (query.assigneeId === 'UNASSIGNED') {
      where.assignees = { none: {} };
    } else {
      where.assignees = { some: { userId: query.assigneeId } };
    }
  }
  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  return where;
}

// --- Boards ---

export async function listBoards(actor: ActorContext): Promise<BoardSummary[]> {
  const isManager = isManagerRole(actor.role);
  const visibleWhere = buildVisibleJobWhere(actor.id);

  const boards = await prisma.board.findMany({
    where: {
      isArchived: false,
      ...(isManager ? {} : { jobs: { some: visibleWhere } }),
    },
    include: {
      _count: {
        select: {
          jobs: isManager ? true : { where: visibleWhere },
        },
      },
    },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
  });

  return boards.map(serializeBoardSummary);
}

export async function listMyWorkJobs(userId: string): Promise<MyWorkJobItem[]> {
  const jobs = await prisma.job.findMany({
    where: {
      board: { isArchived: false },
      ...buildVisibleJobWhere(userId),
    },
    include: myWorkJobInclude,
    orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
  });

  return jobs.map(serializeMyWorkJob);
}

export async function createBoard(body: CreateBoardBody, userId: string): Promise<BoardSummary> {
  const maxPos = await prisma.board.aggregate({
    _max: { position: true },
  });
  const nextPosition = (maxPos._max.position ?? -1) + 1;

  const board = await prisma.$transaction(async (tx) => {
    const created = await tx.board.create({
      data: {
        name: body.name,
        description: body.description ?? null,
        color: body.color,
        icon: body.icon,
        type: body.type,
        position: nextPosition,
        createdById: userId,
        groups: {
          create: DEFAULT_BOARD_GROUPS.map((group) => ({
            name: group.name,
            color: group.color,
            position: group.position,
          })),
        },
        columns: {
          create: DEFAULT_BOARD_COLUMNS.map((column) => ({
            name: column.name,
            type: column.type,
            position: column.position,
          })),
        },
        labels: {
          create: DEFAULT_BOARD_LABELS.map((label) => ({
            kind: label.kind,
            key: label.key,
            label: label.label,
            color: label.color,
            position: label.position,
            isDone: label.isDone,
          })),
        },
      },
      include: {
        _count: {
          select: { jobs: true },
        },
      },
    });

    return created;
  });

  return serializeBoardSummary(board);
}

export async function getBoardById(
  boardId: string,
  query: GetBoardQuery,
  actor: ActorContext,
): Promise<BoardDetail> {
  const isManager = isManagerRole(actor.role);
  const filterWhere = buildJobFilterWhere(query);
  const visibleWhere = buildVisibleJobWhere(actor.id);
  const jobWhere: Prisma.JobWhereInput = isManager
    ? filterWhere
    : Object.keys(filterWhere).length > 0
      ? { AND: [filterWhere, visibleWhere] }
      : visibleWhere;

  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: {
      columns: {
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      },
      labels: {
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      },
      groups: {
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        include: {
          jobs: {
            where: jobWhere,
            include: jobFullInclude,
            orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
          },
        },
      },
    },
  });

  if (!board) {
    throw new HttpError(404, 'BOARD_NOT_FOUND', 'Board não encontrado.');
  }

  await ensureBoardAccess(boardId, actor);

  return serializeBoardDetail(board);
}

export async function updateBoard(boardId: string, body: UpdateBoardBody): Promise<BoardSummary> {
  const existing = await prisma.board.findUnique({
    where: { id: boardId },
    select: { id: true },
  });

  if (!existing) {
    throw new HttpError(404, 'BOARD_NOT_FOUND', 'Board não encontrado.');
  }

  const updated = await prisma.board.update({
    where: { id: boardId },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.color !== undefined ? { color: body.color } : {}),
      ...(body.icon !== undefined ? { icon: body.icon } : {}),
      ...(body.type !== undefined ? { type: body.type } : {}),
      ...(body.isArchived !== undefined ? { isArchived: body.isArchived } : {}),
      ...(body.position !== undefined ? { position: body.position } : {}),
    },
    include: {
      _count: {
        select: { jobs: true },
      },
    },
  });

  return serializeBoardSummary(updated);
}

export async function deleteBoard(boardId: string): Promise<void> {
  const existing = await prisma.board.findUnique({
    where: { id: boardId },
    select: { id: true },
  });

  if (!existing) {
    throw new HttpError(404, 'BOARD_NOT_FOUND', 'Board não encontrado.');
  }

  await prisma.board.delete({
    where: { id: boardId },
  });
}

// --- Board Groups ---

export async function createBoardGroup(
  boardId: string,
  body: CreateBoardGroupBody,
): Promise<BoardGroupSummary> {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: { id: true },
  });

  if (!board) {
    throw new HttpError(404, 'BOARD_NOT_FOUND', 'Board não encontrado.');
  }

  const maxPos = await prisma.boardGroup.aggregate({
    where: { boardId },
    _max: { position: true },
  });
  const nextPosition = (maxPos._max.position ?? -1) + 1;

  const group = await prisma.boardGroup.create({
    data: {
      boardId,
      name: body.name,
      color: body.color,
      position: nextPosition,
    },
  });

  return serializeBoardGroup(group);
}

export async function updateBoardGroup(
  groupId: string,
  body: UpdateBoardGroupBody,
): Promise<BoardGroupSummary> {
  const existing = await prisma.boardGroup.findUnique({
    where: { id: groupId },
    select: { id: true },
  });

  if (!existing) {
    throw new HttpError(404, 'BOARD_GROUP_NOT_FOUND', 'Grupo do board não encontrado.');
  }

  const updated = await prisma.boardGroup.update({
    where: { id: groupId },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.color !== undefined ? { color: body.color } : {}),
      ...(body.isCollapsed !== undefined ? { isCollapsed: body.isCollapsed } : {}),
      ...(body.position !== undefined ? { position: body.position } : {}),
    },
  });

  return serializeBoardGroup(updated);
}

export async function deleteBoardGroup(groupId: string): Promise<void> {
  const existing = await prisma.boardGroup.findUnique({
    where: { id: groupId },
    select: { id: true },
  });

  if (!existing) {
    throw new HttpError(404, 'BOARD_GROUP_NOT_FOUND', 'Grupo do board não encontrado.');
  }

  await prisma.boardGroup.delete({
    where: { id: groupId },
  });
}

// --- Board Columns ---

export async function createBoardColumn(
  boardId: string,
  body: CreateBoardColumnBody,
): Promise<BoardColumnItem> {
  await ensureBoardExists(boardId);

  let position = body.position;
  if (position === undefined) {
    const maxPos = await prisma.boardColumn.aggregate({
      where: { boardId },
      _max: { position: true },
    });
    position = (maxPos._max.position ?? -1) + 1;
  }

  const column = await prisma.boardColumn.create({
    data: {
      boardId,
      name: body.name,
      type: body.type,
      position,
    },
  });

  return serializeBoardColumn(column);
}

export async function updateBoardColumn(
  columnId: string,
  body: UpdateBoardColumnBody,
): Promise<BoardColumnItem> {
  const existing = await prisma.boardColumn.findUnique({
    where: { id: columnId },
  });

  if (!existing) {
    throw new HttpError(404, 'BOARD_COLUMN_NOT_FOUND', 'Coluna não encontrada.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (body.position !== undefined) {
      const siblings = await tx.boardColumn.findMany({
        where: { boardId: existing.boardId },
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        select: { id: true },
      });
      const nextOrder = buildReorderedIds(
        siblings.map((s) => s.id),
        columnId,
        body.position,
      );
      for (let idx = 0; idx < nextOrder.length; idx += 1) {
        const siblingId = nextOrder[idx];
        if (!siblingId || siblingId === columnId) continue;
        await tx.boardColumn.update({
          where: { id: siblingId },
          data: { position: idx },
        });
      }
      const targetIndex = nextOrder.indexOf(columnId);
      return tx.boardColumn.update({
        where: { id: columnId },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          position: targetIndex >= 0 ? targetIndex : body.position,
        },
      });
    }

    return tx.boardColumn.update({
      where: { id: columnId },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
      },
    });
  });

  return serializeBoardColumn(updated);
}

export async function deleteBoardColumn(columnId: string): Promise<void> {
  const existing = await prisma.boardColumn.findUnique({
    where: { id: columnId },
    select: { id: true },
  });

  if (!existing) {
    throw new HttpError(404, 'BOARD_COLUMN_NOT_FOUND', 'Coluna não encontrada.');
  }

  await prisma.boardColumn.delete({
    where: { id: columnId },
  });
}

// --- Board Labels ---

export async function createBoardLabel(
  boardId: string,
  body: CreateBoardLabelBody,
): Promise<BoardLabelItem> {
  await ensureBoardExists(boardId);

  const label = await prisma.$transaction(async (tx) => {
    const key = await generateUniqueLabelKey(tx, boardId, body.kind, body.label);
    let position = body.position;
    if (position === undefined) {
      const maxPos = await tx.boardLabel.aggregate({
        where: { boardId, kind: body.kind },
        _max: { position: true },
      });
      position = (maxPos._max.position ?? -1) + 1;
    }

    return tx.boardLabel.create({
      data: {
        boardId,
        kind: body.kind,
        key,
        label: body.label,
        color: body.color,
        position,
        isDone: body.kind === 'STATUS' ? Boolean(body.isDone) : false,
      },
    });
  });

  return serializeBoardLabel(label);
}

export async function updateBoardLabel(
  labelId: string,
  body: UpdateBoardLabelBody,
): Promise<BoardLabelItem> {
  const existing = await prisma.boardLabel.findUnique({
    where: { id: labelId },
  });

  if (!existing) {
    throw new HttpError(404, 'BOARD_LABEL_NOT_FOUND', 'Etiqueta não encontrada.');
  }

  const nextIsDone = existing.kind === 'STATUS' ? body.isDone : undefined;

  const updated = await prisma.$transaction(async (tx) => {
    if (body.position !== undefined) {
      const siblings = await tx.boardLabel.findMany({
        where: { boardId: existing.boardId, kind: existing.kind },
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        select: { id: true },
      });
      const nextOrder = buildReorderedIds(
        siblings.map((s) => s.id),
        labelId,
        body.position,
      );
      for (let idx = 0; idx < nextOrder.length; idx += 1) {
        const siblingId = nextOrder[idx];
        if (!siblingId || siblingId === labelId) continue;
        await tx.boardLabel.update({
          where: { id: siblingId },
          data: { position: idx },
        });
      }
      const targetIndex = nextOrder.indexOf(labelId);
      return tx.boardLabel.update({
        where: { id: labelId },
        data: {
          ...(body.label !== undefined ? { label: body.label } : {}),
          ...(body.color !== undefined ? { color: body.color } : {}),
          ...(nextIsDone !== undefined ? { isDone: nextIsDone } : {}),
          position: targetIndex >= 0 ? targetIndex : body.position,
        },
      });
    }

    return tx.boardLabel.update({
      where: { id: labelId },
      data: {
        ...(body.label !== undefined ? { label: body.label } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        ...(nextIsDone !== undefined ? { isDone: nextIsDone } : {}),
      },
    });
  });

  return serializeBoardLabel(updated);
}

export async function deleteBoardLabel(labelId: string): Promise<DeleteBoardLabelResponse> {
  const existing = await prisma.boardLabel.findUnique({
    where: { id: labelId },
  });

  if (!existing) {
    throw new HttpError(404, 'BOARD_LABEL_NOT_FOUND', 'Etiqueta não encontrada.');
  }

  const remaining = await prisma.boardLabel.findMany({
    where: {
      boardId: existing.boardId,
      kind: existing.kind,
      id: { not: labelId },
    },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, key: true },
  });

  const fallbackLabel = remaining[0];
  if (!fallbackLabel) {
    throw new HttpError(
      400,
      'LAST_BOARD_LABEL',
      'Não é possível excluir a última etiqueta deste tipo.',
    );
  }

  const reassignedJobsCount = await prisma.$transaction(async (tx) => {
    const updatedJobs = await tx.job.updateMany({
      where: {
        boardId: existing.boardId,
        ...(existing.kind === 'STATUS' ? { status: existing.key } : { priority: existing.key }),
      },
      data:
        existing.kind === 'STATUS'
          ? { status: fallbackLabel.key }
          : { priority: fallbackLabel.key },
    });

    await tx.boardLabel.delete({
      where: { id: labelId },
    });

    return updatedJobs.count;
  });

  return {
    deletedId: labelId,
    fallbackKey: fallbackLabel.key,
    reassignedJobsCount,
  };
}

// --- Jobs ---

export async function createJob(
  boardId: string,
  body: CreateJobBody,
  actor: ActorContext,
): Promise<JobItem> {
  const group = await prisma.boardGroup.findUnique({
    where: { id: body.groupId },
    select: { id: true, boardId: true, name: true },
  });

  if (!group || group.boardId !== boardId) {
    throw new HttpError(
      404,
      'BOARD_GROUP_NOT_FOUND',
      'Grupo não encontrado ou não pertence a este board.',
    );
  }

  await ensureBoardAccess(boardId, actor);

  const inputAssigneeIds = resolveInputAssigneeIds(body.assigneeIds, body.assigneeId);
  const resolvedAssigneeIds =
    inputAssigneeIds !== undefined ? inputAssigneeIds : isManagerRole(actor.role) ? [] : [actor.id];

  if (resolvedAssigneeIds.length > 0) {
    await ensureUsersExist(resolvedAssigneeIds);
  }
  if (body.sectorId) {
    await ensureSectorExists(body.sectorId);
  }

  const boardLabels = await prisma.boardLabel.findMany({
    where: { boardId },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    select: { kind: true, key: true, label: true, isDone: true },
  });
  const statusLabels = boardLabels.filter((l) => l.kind === 'STATUS');
  const priorityLabels = boardLabels.filter((l) => l.kind === 'PRIORITY');

  if (body.status !== undefined && statusLabels.length > 0) {
    if (!statusLabels.some((l) => l.key === body.status)) {
      throw new HttpError(
        400,
        'INVALID_BOARD_LABEL',
        'Etiqueta de status não encontrada neste board.',
      );
    }
  }
  if (body.priority !== undefined && priorityLabels.length > 0) {
    if (!priorityLabels.some((l) => l.key === body.priority)) {
      throw new HttpError(
        400,
        'INVALID_BOARD_LABEL',
        'Etiqueta de prioridade não encontrada neste board.',
      );
    }
  }

  let position = body.position;
  if (position === undefined) {
    const maxPos = await prisma.job.aggregate({
      where: { groupId: body.groupId },
      _max: { position: true },
    });
    position = (maxPos._max.position ?? -1) + 1;
  }

  const status = body.status ?? inferDefaultJobStatus(group.name, statusLabels);
  const priority =
    body.priority ??
    (priorityLabels.some((l) => l.key === 'MEDIUM')
      ? 'MEDIUM'
      : (priorityLabels[0]?.key ?? 'MEDIUM'));

  const normalizedDailyHours = normalizeDailyHoursInput(body.dailyHours);
  const resolvedEstimatedHours =
    body.estimatedHours !== undefined
      ? body.estimatedHours
      : normalizedDailyHours
        ? sumDailyHours(normalizedDailyHours)
        : null;

  const job = await prisma.job.create({
    data: {
      boardId,
      groupId: body.groupId,
      title: body.title,
      description: body.description ?? null,
      status,
      priority,
      estimatedHours: resolvedEstimatedHours,
      ...(normalizedDailyHours ? { dailyHours: normalizedDailyHours } : {}),
      sectorId: body.sectorId ?? null,
      startDate: body.startDate ? new Date(body.startDate) : null,
      dueDate: body.dueDate ? new Date(body.dueDate) : null,
      position,
      createdById: actor.id,
      ...(resolvedAssigneeIds.length > 0
        ? {
            assignees: {
              create: resolvedAssigneeIds.map((userId) => ({ userId })),
            },
          }
        : {}),
    },
    include: jobFullInclude,
  });

  return serializeJob(job);
}

export async function updateJob(
  jobId: string,
  body: UpdateJobBody,
  actor: ActorContext,
): Promise<JobItem> {
  const existing = await ensureJobAccess(jobId, actor);

  let nextBoardId: string | undefined;
  if (body.groupId !== undefined) {
    const targetGroup = await prisma.boardGroup.findUnique({
      where: { id: body.groupId },
      select: { id: true, boardId: true },
    });
    if (!targetGroup) {
      throw new HttpError(404, 'BOARD_GROUP_NOT_FOUND', 'Grupo de destino não encontrado.');
    }
    if (targetGroup.boardId !== existing.boardId) {
      await ensureBoardAccess(targetGroup.boardId, actor);
    }
    nextBoardId = targetGroup.boardId;
  }

  const targetBoardId = nextBoardId ?? existing.boardId;
  const nextAssigneeIds = resolveInputAssigneeIds(body.assigneeIds, body.assigneeId);

  if (body.status !== undefined) {
    await validateBoardLabelKey(targetBoardId, 'STATUS', body.status);
  }
  if (body.priority !== undefined) {
    await validateBoardLabelKey(targetBoardId, 'PRIORITY', body.priority);
  }
  if (nextAssigneeIds !== undefined && nextAssigneeIds.length > 0) {
    await ensureUsersExist(nextAssigneeIds);
  }
  if (body.sectorId !== undefined && body.sectorId !== null) {
    await ensureSectorExists(body.sectorId);
  }

  const normalizedDailyHours = normalizeDailyHoursInput(body.dailyHours);
  const nextEstimatedHours =
    body.estimatedHours !== undefined
      ? body.estimatedHours
      : normalizedDailyHours
        ? sumDailyHours(normalizedDailyHours)
        : undefined;
  const dailyHoursData =
    normalizedDailyHours !== undefined
      ? (normalizedDailyHours ?? Prisma.DbNull)
      : body.estimatedHours !== undefined
        ? Prisma.DbNull
        : undefined;

  const updated = await prisma.$transaction(async (tx) => {
    if (body.columnValues !== undefined) {
      await upsertJobColumnValues(tx, jobId, targetBoardId, body.columnValues);
    }

    if (nextAssigneeIds !== undefined) {
      await tx.jobAssignee.deleteMany({
        where: {
          jobId,
          ...(nextAssigneeIds.length > 0 ? { userId: { notIn: nextAssigneeIds } } : {}),
        },
      });
      if (nextAssigneeIds.length > 0) {
        await tx.jobAssignee.createMany({
          data: nextAssigneeIds.map((userId) => ({ jobId, userId })),
          skipDuplicates: true,
        });
      }
    }

    return tx.job.update({
      where: { id: jobId },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        ...(nextEstimatedHours !== undefined ? { estimatedHours: nextEstimatedHours } : {}),
        ...(dailyHoursData !== undefined ? { dailyHours: dailyHoursData } : {}),
        ...(body.sectorId !== undefined ? { sectorId: body.sectorId } : {}),
        ...(body.startDate !== undefined
          ? { startDate: body.startDate ? new Date(body.startDate) : null }
          : {}),
        ...(body.dueDate !== undefined
          ? { dueDate: body.dueDate ? new Date(body.dueDate) : null }
          : {}),
        ...(body.groupId !== undefined ? { groupId: body.groupId } : {}),
        ...(nextBoardId !== undefined && nextBoardId !== existing.boardId
          ? { boardId: nextBoardId }
          : {}),
        ...(body.position !== undefined ? { position: body.position } : {}),
      },
      include: jobFullInclude,
    });
  });

  return serializeJob(updated);
}

export async function updateJobColumnValue(
  jobId: string,
  columnId: string,
  body: UpdateJobColumnValueBody,
  actor: ActorContext,
): Promise<JobItem> {
  const existing = await ensureJobAccess(jobId, actor);

  const updated = await prisma.$transaction(async (tx) => {
    await upsertJobColumnValues(tx, jobId, existing.boardId, { [columnId]: body.value });
    return tx.job.findUniqueOrThrow({
      where: { id: jobId },
      include: jobFullInclude,
    });
  });

  return serializeJob(updated);
}

export async function bulkUpdateJobs(body: BulkJobsBody, actor: ActorContext): Promise<number> {
  const uniqueIds = Array.from(new Set(body.jobIds));

  if (!isManagerRole(actor.role)) {
    const accessibleCount = await prisma.job.count({
      where: {
        id: { in: uniqueIds },
        ...buildVisibleJobWhere(actor.id),
      },
    });
    if (accessibleCount !== uniqueIds.length) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        'Você não tem permissão para alterar um ou mais jobs selecionados.',
      );
    }
  }

  switch (body.action) {
    case 'updateStatus': {
      const targetBoards = await prisma.job.findMany({
        where: { id: { in: uniqueIds } },
        distinct: ['boardId'],
        select: { boardId: true },
      });
      for (const { boardId } of targetBoards) {
        await validateBoardLabelKey(boardId, 'STATUS', body.status);
      }
      const result = await prisma.job.updateMany({
        where: { id: { in: uniqueIds } },
        data: { status: body.status },
      });
      return result.count;
    }

    case 'updatePriority': {
      const targetBoards = await prisma.job.findMany({
        where: { id: { in: uniqueIds } },
        distinct: ['boardId'],
        select: { boardId: true },
      });
      for (const { boardId } of targetBoards) {
        await validateBoardLabelKey(boardId, 'PRIORITY', body.priority);
      }
      const result = await prisma.job.updateMany({
        where: { id: { in: uniqueIds } },
        data: { priority: body.priority },
      });
      return result.count;
    }

    case 'updateAssignee': {
      const nextAssigneeIds = resolveInputAssigneeIds(body.assigneeIds, body.assigneeId) ?? [];
      if (nextAssigneeIds.length > 0) {
        await ensureUsersExist(nextAssigneeIds);
      }

      return prisma.$transaction(async (tx) => {
        const existingJobs = await tx.job.findMany({
          where: { id: { in: uniqueIds } },
          select: { id: true },
        });
        const existingJobIds = existingJobs.map((j) => j.id);
        if (existingJobIds.length === 0) return 0;

        await tx.jobAssignee.deleteMany({
          where: {
            jobId: { in: existingJobIds },
            ...(nextAssigneeIds.length > 0 ? { userId: { notIn: nextAssigneeIds } } : {}),
          },
        });

        if (nextAssigneeIds.length > 0) {
          await tx.jobAssignee.createMany({
            data: existingJobIds.flatMap((jobId) =>
              nextAssigneeIds.map((userId) => ({ jobId, userId })),
            ),
            skipDuplicates: true,
          });
        }

        return existingJobIds.length;
      });
    }

    case 'updateEstimatedHours': {
      const result = await prisma.job.updateMany({
        where: { id: { in: uniqueIds } },
        data: { estimatedHours: body.estimatedHours, dailyHours: Prisma.DbNull },
      });
      return result.count;
    }

    case 'moveToGroup': {
      const targetGroup = await prisma.boardGroup.findUnique({
        where: { id: body.groupId },
        select: { id: true, boardId: true },
      });
      if (!targetGroup) {
        throw new HttpError(404, 'BOARD_GROUP_NOT_FOUND', 'Grupo de destino não encontrado.');
      }
      await ensureBoardAccess(targetGroup.boardId, actor);
      const result = await prisma.job.updateMany({
        where: { id: { in: uniqueIds } },
        data: {
          groupId: targetGroup.id,
          boardId: targetGroup.boardId,
        },
      });
      return result.count;
    }

    case 'delete': {
      const result = await prisma.job.deleteMany({
        where: { id: { in: uniqueIds } },
      });
      return result.count;
    }
  }
}

export async function deleteJob(jobId: string, actor: ActorContext): Promise<void> {
  await ensureJobAccess(jobId, actor);

  await prisma.job.delete({
    where: { id: jobId },
  });
}

// --- Job Steps ---

export async function createJobStep(
  jobId: string,
  body: CreateJobStepBody,
  actor: ActorContext,
): Promise<JobStepItem> {
  await ensureJobAccess(jobId, actor);

  if (body.assigneeId) {
    await ensureUserExists(body.assigneeId);
  }

  let position = body.position;
  if (position === undefined) {
    const maxPos = await prisma.jobStep.aggregate({
      where: { jobId },
      _max: { position: true },
    });
    position = (maxPos._max.position ?? -1) + 1;
  }

  const step = await prisma.jobStep.create({
    data: {
      jobId,
      title: body.title,
      status: body.status,
      assigneeId: body.assigneeId ?? null,
      dueDate: body.dueDate ? new Date(body.dueDate) : null,
      position,
    },
    include: jobStepInclude,
  });

  return serializeJobStep(step);
}

export async function updateJobStep(
  stepId: string,
  body: UpdateJobStepBody,
  actor: ActorContext,
): Promise<JobStepItem> {
  await ensureStepAccess(stepId, actor);

  if (body.assigneeId !== undefined && body.assigneeId !== null) {
    await ensureUserExists(body.assigneeId);
  }

  const step = await prisma.jobStep.update({
    where: { id: stepId },
    data: {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.assigneeId !== undefined ? { assigneeId: body.assigneeId } : {}),
      ...(body.dueDate !== undefined
        ? { dueDate: body.dueDate ? new Date(body.dueDate) : null }
        : {}),
      ...(body.position !== undefined ? { position: body.position } : {}),
    },
    include: jobStepInclude,
  });

  return serializeJobStep(step);
}

export async function deleteJobStep(stepId: string, actor: ActorContext): Promise<void> {
  await ensureStepAccess(stepId, actor);

  await prisma.jobStep.delete({
    where: { id: stepId },
  });
}

// --- Job Updates ---

export async function listJobUpdates(jobId: string, actor: ActorContext): Promise<JobUpdateItem[]> {
  await ensureJobAccess(jobId, actor);

  const updates = await prisma.jobUpdate.findMany({
    where: { jobId },
    include: jobUpdateInclude,
    orderBy: [{ createdAt: 'desc' }],
  });

  return updates.map(serializeJobUpdate);
}

export async function createJobUpdate(
  jobId: string,
  body: CreateJobUpdateBody,
  actor: ActorContext,
): Promise<JobUpdateItem> {
  await ensureJobAccess(jobId, actor);

  const update = await prisma.jobUpdate.create({
    data: {
      jobId,
      authorId: actor.id,
      content: body.content,
    },
    include: jobUpdateInclude,
  });

  return serializeJobUpdate(update);
}

export async function deleteJobUpdate(updateId: string, actor: ActorContext): Promise<void> {
  const existing = await prisma.jobUpdate.findUnique({
    where: { id: updateId },
    select: { id: true, authorId: true, jobId: true },
  });

  if (!existing) {
    throw new HttpError(404, 'JOB_UPDATE_NOT_FOUND', 'Comentário não encontrado.');
  }

  await ensureJobAccess(existing.jobId, actor);

  if (existing.authorId !== actor.id && !isManagerRole(actor.role)) {
    throw new HttpError(
      403,
      'FORBIDDEN',
      'Apenas o autor, gestor ou administrador pode excluir este comentário.',
    );
  }

  await prisma.jobUpdate.delete({
    where: { id: updateId },
  });
}
