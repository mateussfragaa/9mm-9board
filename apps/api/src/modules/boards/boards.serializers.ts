import type {
  BoardColumnItem,
  BoardDetail,
  BoardGroupSummary,
  BoardGroupWithJobs,
  BoardLabelItem,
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

export const jobAssigneeInclude = {
  user: {
    select: boardUserSelect,
  },
} satisfies Prisma.JobAssigneeInclude;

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
  assignees: {
    include: jobAssigneeInclude,
    orderBy: [{ assignedAt: 'asc' as const }, { userId: 'asc' as const }],
  },
  sector: {
    select: boardSectorSelect,
  },
  steps: {
    include: jobStepInclude,
    orderBy: [{ position: 'asc' as const }, { createdAt: 'asc' as const }],
  },
  columnValues: {
    select: {
      columnId: true,
      value: true,
    },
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
  columns: {
    orderBy: [{ position: 'asc' as const }, { createdAt: 'asc' as const }],
  },
  labels: {
    orderBy: [{ position: 'asc' as const }, { createdAt: 'asc' as const }],
  },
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
export type BoardColumnPayload = Prisma.BoardColumnGetPayload<Record<string, never>>;
export type BoardLabelPayload = Prisma.BoardLabelGetPayload<Record<string, never>>;

export type BoardGroupWithJobsPayload = Prisma.BoardGroupGetPayload<{
  include: {
    jobs: {
      include: typeof jobFullInclude;
    };
  };
}>;

export type BoardDetailPayload = Prisma.BoardGetPayload<{
  include: {
    columns: true;
    labels: true;
    groups: {
      include: {
        jobs: {
          include: typeof jobFullInclude;
        };
      };
    };
  };
}>;

export function serializeBoardColumn(column: BoardColumnPayload): BoardColumnItem {
  return {
    id: column.id,
    boardId: column.boardId,
    name: column.name,
    type: column.type,
    position: column.position,
    createdAt: column.createdAt.toISOString(),
    updatedAt: column.updatedAt.toISOString(),
  };
}

export function serializeBoardLabel(label: BoardLabelPayload): BoardLabelItem {
  return {
    id: label.id,
    boardId: label.boardId,
    kind: label.kind,
    key: label.key,
    label: label.label,
    color: label.color,
    position: label.position,
    isDone: label.isDone,
    createdAt: label.createdAt.toISOString(),
    updatedAt: label.updatedAt.toISOString(),
  };
}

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

function parseDailyHoursJson(raw: Prisma.JsonValue | null): Record<string, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const result: Record<string, number> = {};
  let count = 0;
  for (const [key, val] of Object.entries(raw)) {
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(key) &&
      typeof val === 'number' &&
      Number.isFinite(val) &&
      val > 0
    ) {
      result[key] = Math.round(val * 100) / 100;
      count += 1;
    }
  }
  return count > 0 ? result : null;
}

export function serializeJob(job: JobFullPayload): JobItem {
  const columnValues: Record<string, string> = {};
  for (const entry of job.columnValues) {
    columnValues[entry.columnId] = entry.value;
  }

  return {
    id: job.id,
    boardId: job.boardId,
    groupId: job.groupId,
    title: job.title,
    description: job.description,
    status: job.status,
    priority: job.priority,
    assignees: job.assignees.map((entry) => entry.user),
    estimatedHours: job.estimatedHours,
    dailyHours: parseDailyHoursJson(job.dailyHours),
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
    columnValues,
  };
}

export function serializeMyWorkJob(job: MyWorkJobPayload): MyWorkJobItem {
  return {
    ...serializeJob(job),
    board: {
      id: job.board.id,
      name: job.board.name,
      color: job.board.color,
      columns: job.board.columns.map(serializeBoardColumn),
      labels: job.board.labels.map(serializeBoardLabel),
    },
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
    columns: board.columns.map(serializeBoardColumn),
    labels: board.labels.map(serializeBoardLabel),
    groups: board.groups.map(serializeBoardGroupWithJobs),
  };
}
