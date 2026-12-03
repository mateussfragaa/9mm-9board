import {
  DEFAULT_BOARD_GROUPS,
  isManagerRole,
  type BoardDetail,
  type BoardGroupSummary,
  type BoardSummary,
  type BulkJobsBody,
  type CreateBoardBody,
  type CreateBoardGroupBody,
  type CreateJobBody,
  type CreateJobStepBody,
  type CreateJobUpdateBody,
  type GetBoardQuery,
  type JobItem,
  type JobStatus,
  type JobStepItem,
  type JobUpdateItem,
  type MyWorkJobItem,
  type UpdateBoardBody,
  type UpdateBoardGroupBody,
  type UpdateJobBody,
  type UpdateJobStepBody,
  type UserRole,
} from '@9board/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { HttpError } from '../../shared/http/errors.js';
import {
  jobFullInclude,
  jobStepInclude,
  jobUpdateInclude,
  myWorkJobInclude,
  serializeBoardDetail,
  serializeBoardGroup,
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
    OR: [{ assigneeId: userId }, { steps: { some: { assigneeId: userId } } }],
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
      assigneeId: true,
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
      job.assigneeId === actor.id || job.steps.some((step) => step.assigneeId === actor.id);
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
          assigneeId: true,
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
      existing.job.assigneeId === actor.id ||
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

async function ensureSectorExists(sectorId: string): Promise<void> {
  const sector = await prisma.group.findUnique({
    where: { id: sectorId },
    select: { id: true },
  });
  if (!sector) {
    throw new HttpError(404, 'SECTOR_NOT_FOUND', 'Setor não encontrado.');
  }
}

function inferDefaultJobStatus(groupName: string): JobStatus {
  const normalized = groupName.toLowerCase();
  if (normalized.includes('produção') || normalized.includes('producao')) {
    return 'IN_PROGRESS';
  }
  if (normalized.includes('revisão') || normalized.includes('revisao')) {
    return 'IN_REVIEW';
  }
  if (normalized.includes('concluíd') || normalized.includes('concluid')) {
    return 'DONE';
  }
  return 'BACKLOG';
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
    where.assigneeId = query.assigneeId;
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

  const resolvedAssigneeId =
    body.assigneeId !== undefined ? body.assigneeId : isManagerRole(actor.role) ? null : actor.id;

  if (resolvedAssigneeId) {
    await ensureUserExists(resolvedAssigneeId);
  }
  if (body.sectorId) {
    await ensureSectorExists(body.sectorId);
  }

  let position = body.position;
  if (position === undefined) {
    const maxPos = await prisma.job.aggregate({
      where: { groupId: body.groupId },
      _max: { position: true },
    });
    position = (maxPos._max.position ?? -1) + 1;
  }

  const status = body.status ?? inferDefaultJobStatus(group.name);

  const job = await prisma.job.create({
    data: {
      boardId,
      groupId: body.groupId,
      title: body.title,
      description: body.description ?? null,
      status,
      priority: body.priority,
      assigneeId: resolvedAssigneeId,
      sectorId: body.sectorId ?? null,
      startDate: body.startDate ? new Date(body.startDate) : null,
      dueDate: body.dueDate ? new Date(body.dueDate) : null,
      position,
      createdById: actor.id,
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

  if (body.assigneeId !== undefined && body.assigneeId !== null) {
    await ensureUserExists(body.assigneeId);
  }
  if (body.sectorId !== undefined && body.sectorId !== null) {
    await ensureSectorExists(body.sectorId);
  }

  const updated = await prisma.job.update({
    where: { id: jobId },
    data: {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.priority !== undefined ? { priority: body.priority } : {}),
      ...(body.assigneeId !== undefined ? { assigneeId: body.assigneeId } : {}),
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
      const result = await prisma.job.updateMany({
        where: { id: { in: uniqueIds } },
        data: { status: body.status },
      });
      return result.count;
    }

    case 'updatePriority': {
      const result = await prisma.job.updateMany({
        where: { id: { in: uniqueIds } },
        data: { priority: body.priority },
      });
      return result.count;
    }

    case 'updateAssignee': {
      if (body.assigneeId !== null) {
        await ensureUserExists(body.assigneeId);
      }
      const result = await prisma.job.updateMany({
        where: { id: { in: uniqueIds } },
        data: { assigneeId: body.assigneeId },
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
