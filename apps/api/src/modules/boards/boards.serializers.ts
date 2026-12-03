import type {
  BoardDetail,
  BoardGroupSummary,
  BoardGroupWithJobs,
  BoardSummary,
  JobItem,
  JobStepItem,
  JobUpdateItem,
  MyWorkJobItem,
} from '@9board/shared';
import type { Prisma } from '@prisma/client';

export const boardUserSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;

export const boardSectorSelect = {
  id: true,
  name: true,
  slug: true,
  color: true,
} satisfies Prisma.GroupSelect;

export const jobStepInclude = {
  assignee: {
    select: boardUserSelect,
  },
} satisfies Prisma.JobStepInclude;

export const jobUpdateInclude = {
  author: {
    select: boardUserSelect,
  },
} satisfies Prisma.JobUpdateInclude;

export const jobFullInclude = {
  assignee: {
    select: boardUserSelect,
  },
  sector: {
    select: boardSectorSelect,
  },
  steps: {
    include: jobStepInclude,
    orderBy: [{ position: 'asc' as const }, { createdAt: 'asc' as const }],
  },
  _count: {
    select: {
      updates: true,
    },
  },
} satisfies Prisma.JobInclude;

export const myWorkBoardSelect = {
  id: true,
  name: true,
  color: true,
} satisfies Prisma.BoardSelect;

export const myWorkGroupSelect = {
  id: true,
  name: true,
  color: true,
} satisfies Prisma.BoardGroupSelect;

export const myWorkJobInclude = {
  ...jobFullInclude,
  board: {
    select: myWorkBoardSelect,
  },
  group: {
    select: myWorkGroupSelect,
  },
} satisfies Prisma.JobInclude;

export type JobStepPayload = Prisma.JobStepGetPayload<{ include: typeof jobStepInclude }>;
export type JobUpdatePayload = Prisma.JobUpdateGetPayload<{ include: typeof jobUpdateInclude }>;
export type JobFullPayload = Prisma.JobGetPayload<{ include: typeof jobFullInclude }>;
export type MyWorkJobPayload = Prisma.JobGetPayload<{ include: typeof myWorkJobInclude }>;

export type BoardWithCountPayload = Prisma.BoardGetPayload<{
  include: {
    _count: {
      select: {
        jobs: true;
      };
    };
  };
}>;

export type BoardGroupPayload = Prisma.BoardGroupGetPayload<Record<string, never>>;

export type BoardGroupWithJobsPayload = Prisma.BoardGroupGetPayload<{
  include: {
    jobs: {
      include: typeof jobFullInclude;
    };
  };
}>;

export type BoardDetailPayload = Prisma.BoardGetPayload<{
  include: {
    groups: {
      include: {
        jobs: {
          include: typeof jobFullInclude;
        };
      };
    };
  };
}>;

export function serializeJobStep(step: JobStepPayload): JobStepItem {
  return {
    id: step.id,
    jobId: step.jobId,
    title: step.title,
    status: step.status,
    assigneeId: step.assigneeId,
    assignee: step.assignee,
    dueDate: step.dueDate ? step.dueDate.toISOString() : null,
    position: step.position,
    createdAt: step.createdAt.toISOString(),
    updatedAt: step.updatedAt.toISOString(),
  };
}

export function serializeJobUpdate(update: JobUpdatePayload): JobUpdateItem {
  return {
    id: update.id,
    jobId: update.jobId,
    authorId: update.authorId,
    author: update.author,
    content: update.content,
    createdAt: update.createdAt.toISOString(),
    updatedAt: update.updatedAt.toISOString(),
  };
}

export function serializeJob(job: JobFullPayload): JobItem {
  return {
    id: job.id,
    boardId: job.boardId,
    groupId: job.groupId,
    title: job.title,
    description: job.description,
    status: job.status,
    priority: job.priority,
    assigneeId: job.assigneeId,
    assignee: job.assignee,
    sectorId: job.sectorId,
    sector: job.sector,
    startDate: job.startDate ? job.startDate.toISOString() : null,
    dueDate: job.dueDate ? job.dueDate.toISOString() : null,
    position: job.position,
    createdById: job.createdById,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    steps: job.steps.map(serializeJobStep),
    updatesCount: job._count.updates,
  };
}

export function serializeMyWorkJob(job: MyWorkJobPayload): MyWorkJobItem {
  return {
    ...serializeJob(job),
    board: job.board,
    group: job.group,
  };
}

export function serializeBoardGroup(group: BoardGroupPayload): BoardGroupSummary {
  return {
    id: group.id,
    boardId: group.boardId,
    name: group.name,
    color: group.color,
    position: group.position,
    isCollapsed: group.isCollapsed,
    createdAt: group.createdAt.toISOString(),
    updatedAt: group.updatedAt.toISOString(),
  };
}

export function serializeBoardGroupWithJobs(group: BoardGroupWithJobsPayload): BoardGroupWithJobs {
  return {
    ...serializeBoardGroup(group),
    jobs: group.jobs.map(serializeJob),
  };
}

export function serializeBoardSummary(board: BoardWithCountPayload): BoardSummary {
  return {
    id: board.id,
    name: board.name,
    description: board.description,
    color: board.color,
    icon: board.icon,
    type: board.type,
    isArchived: board.isArchived,
    position: board.position,
    createdById: board.createdById,
    createdAt: board.createdAt.toISOString(),
    updatedAt: board.updatedAt.toISOString(),
    jobsCount: board._count.jobs,
  };
}

export function serializeBoardDetail(board: BoardDetailPayload): BoardDetail {
  return {
    id: board.id,
    name: board.name,
    description: board.description,
    color: board.color,
    icon: board.icon,
    type: board.type,
    isArchived: board.isArchived,
    position: board.position,
    createdById: board.createdById,
    createdAt: board.createdAt.toISOString(),
    updatedAt: board.updatedAt.toISOString(),
    groups: board.groups.map(serializeBoardGroupWithJobs),
  };
}
