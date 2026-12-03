import { z } from 'zod';

// --- Enums & Visual Metadata ---

export const BOARD_TYPES = ['GENERAL', 'CLIENT', 'SECTOR'] as const;
export const BoardTypeSchema = z.enum(BOARD_TYPES);
export type BoardType = z.infer<typeof BoardTypeSchema>;

export const JOB_STATUSES = [
  'BACKLOG',
  'IN_PROGRESS',
  'IN_REVIEW',
  'WAITING_CLIENT',
  'DONE',
  'BLOCKED',
] as const;
export const JobStatusSchema = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const JOB_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export const JobPrioritySchema = z.enum(JOB_PRIORITIES);
export type JobPriority = z.infer<typeof JobPrioritySchema>;

export const STEP_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;
export const StepStatusSchema = z.enum(STEP_STATUSES);
export type StepStatus = z.infer<typeof StepStatusSchema>;

export interface EnumOptionMeta<T extends string> {
  value: T;
  label: string;
  color: string;
}

export const BOARD_TYPE_META: Record<BoardType, { label: string }> = {
  GENERAL: { label: 'Geral' },
  CLIENT: { label: 'Cliente' },
  SECTOR: { label: 'Setor' },
};

export const JOB_STATUS_META: Record<JobStatus, { label: string; color: string }> = {
  BACKLOG: { label: 'Backlog', color: '#64748B' },
  IN_PROGRESS: { label: 'Em Produção', color: '#FDAB3D' },
  IN_REVIEW: { label: 'Em Revisão', color: '#A25DDC' },
  WAITING_CLIENT: { label: 'Aguardando Cliente', color: '#0086C0' },
  DONE: { label: 'Concluído', color: '#00C875' },
  BLOCKED: { label: 'Travado', color: '#E2445C' },
};

export const JOB_PRIORITY_META: Record<JobPriority, { label: string; color: string }> = {
  LOW: { label: 'Baixa', color: '#579BFC' },
  MEDIUM: { label: 'Média', color: '#FDAB3D' },
  HIGH: { label: 'Alta', color: '#FF642E' },
  URGENT: { label: 'Urgente', color: '#E2445C' },
};

export const STEP_STATUS_META: Record<StepStatus, { label: string; color: string }> = {
  TODO: { label: 'A Fazer', color: '#64748B' },
  IN_PROGRESS: { label: 'Em Andamento', color: '#FDAB3D' },
  DONE: { label: 'Concluída', color: '#00C875' },
};

export const JOB_STATUS_OPTIONS: EnumOptionMeta<JobStatus>[] = JOB_STATUSES.map((value) => ({
  value,
  ...JOB_STATUS_META[value],
}));

export const JOB_PRIORITY_OPTIONS: EnumOptionMeta<JobPriority>[] = JOB_PRIORITIES.map((value) => ({
  value,
  ...JOB_PRIORITY_META[value],
}));

export const STEP_STATUS_OPTIONS: EnumOptionMeta<StepStatus>[] = STEP_STATUSES.map((value) => ({
  value,
  ...STEP_STATUS_META[value],
}));

export const DEFAULT_BOARD_GROUPS = [
  { name: 'A Fazer', color: '#579BFC', position: 0 },
  { name: 'Em Produção', color: '#FDAB3D', position: 1 },
  { name: 'Concluído', color: '#00C875', position: 2 },
] as const;

// --- Shared Validation Helpers ---

const HexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato hexadecimal #RRGGBB.');

const optionalTrimmedString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

const nullableIsoDatetime = z
  .string()
  .datetime({ message: 'Data inválida (ISO 8601).' })
  .nullable();

// --- Entity DTO Schemas ---

export const BoardUserSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
  avatarUrl: z.string().nullable(),
});
export type BoardUserSummary = z.infer<typeof BoardUserSummarySchema>;

export const BoardSectorSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  color: z.string().nullable(),
});
export type BoardSectorSummary = z.infer<typeof BoardSectorSummarySchema>;

export const JobStepItemSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  title: z.string(),
  status: StepStatusSchema,
  assigneeId: z.string().nullable(),
  assignee: BoardUserSummarySchema.nullable(),
  dueDate: z.string().datetime().nullable(),
  position: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type JobStepItem = z.infer<typeof JobStepItemSchema>;

export const JobUpdateItemSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  authorId: z.string(),
  author: BoardUserSummarySchema,
  content: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type JobUpdateItem = z.infer<typeof JobUpdateItemSchema>;

export const JobItemSchema = z.object({
  id: z.string(),
  boardId: z.string(),
  groupId: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  status: JobStatusSchema,
  priority: JobPrioritySchema,
  assigneeId: z.string().nullable(),
  assignee: BoardUserSummarySchema.nullable(),
  sectorId: z.string().nullable(),
  sector: BoardSectorSummarySchema.nullable(),
  startDate: z.string().datetime().nullable(),
  dueDate: z.string().datetime().nullable(),
  position: z.number(),
  createdById: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  steps: z.array(JobStepItemSchema),
  updatesCount: z.number().int().nonnegative(),
});
export type JobItem = z.infer<typeof JobItemSchema>;

export const MyWorkBoardRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
});
export type MyWorkBoardRef = z.infer<typeof MyWorkBoardRefSchema>;

export const MyWorkGroupRefSchema = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
});
export type MyWorkGroupRef = z.infer<typeof MyWorkGroupRefSchema>;

export const MyWorkJobItemSchema = JobItemSchema.extend({
  board: MyWorkBoardRefSchema,
  group: MyWorkGroupRefSchema,
});
export type MyWorkJobItem = z.infer<typeof MyWorkJobItemSchema>;

export const BoardGroupSummarySchema = z.object({
  id: z.string(),
  boardId: z.string(),
  name: z.string(),
  color: z.string(),
  position: z.number().int(),
  isCollapsed: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type BoardGroupSummary = z.infer<typeof BoardGroupSummarySchema>;

export const BoardGroupWithJobsSchema = BoardGroupSummarySchema.extend({
  jobs: z.array(JobItemSchema),
});
export type BoardGroupWithJobs = z.infer<typeof BoardGroupWithJobsSchema>;

export const BoardSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  color: z.string(),
  icon: z.string(),
  type: BoardTypeSchema,
  isArchived: z.boolean(),
  position: z.number().int(),
  createdById: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  jobsCount: z.number().int().nonnegative(),
});
export type BoardSummary = z.infer<typeof BoardSummarySchema>;

export const BoardDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  color: z.string(),
  icon: z.string(),
  type: BoardTypeSchema,
  isArchived: z.boolean(),
  position: z.number().int(),
  createdById: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  groups: z.array(BoardGroupWithJobsSchema),
});
export type BoardDetail = z.infer<typeof BoardDetailSchema>;

// --- Request Schemas ---

export const CreateBoardBodySchema = z.object({
  name: z.string().trim().min(2, 'Nome do board deve ter pelo menos 2 caracteres.').max(120),
  description: z.string().trim().max(500).nullable().optional(),
  color: HexColorSchema.default('#6366f1'),
  icon: z.string().trim().min(1).max(60).default('layout-grid'),
  type: BoardTypeSchema.default('GENERAL'),
});
export type CreateBoardBody = z.infer<typeof CreateBoardBodySchema>;

export const UpdateBoardBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nome do board deve ter pelo menos 2 caracteres.')
      .max(120)
      .optional(),
    description: z.string().trim().max(500).nullable().optional(),
    color: HexColorSchema.optional(),
    icon: z.string().trim().min(1).max(60).optional(),
    type: BoardTypeSchema.optional(),
    isArchived: z.boolean().optional(),
    position: z.number().int().min(0).optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.color !== undefined ||
      data.icon !== undefined ||
      data.type !== undefined ||
      data.isArchived !== undefined ||
      data.position !== undefined,
    { message: 'Informe ao menos um campo para atualização.' },
  );
export type UpdateBoardBody = z.infer<typeof UpdateBoardBodySchema>;

export const GetBoardQuerySchema = z.object({
  search: optionalTrimmedString,
  status: JobStatusSchema.optional(),
  priority: JobPrioritySchema.optional(),
  assigneeId: optionalTrimmedString,
});
export type GetBoardQuery = z.infer<typeof GetBoardQuerySchema>;

export const CreateBoardGroupBodySchema = z.object({
  name: z.string().trim().min(1, 'Nome do grupo é obrigatório.').max(100),
  color: HexColorSchema.default('#3b82f6'),
});
export type CreateBoardGroupBody = z.infer<typeof CreateBoardGroupBodySchema>;

export const UpdateBoardGroupBodySchema = z
  .object({
    name: z.string().trim().min(1, 'Nome do grupo é obrigatório.').max(100).optional(),
    color: HexColorSchema.optional(),
    isCollapsed: z.boolean().optional(),
    position: z.number().int().min(0).optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.color !== undefined ||
      data.isCollapsed !== undefined ||
      data.position !== undefined,
    { message: 'Informe ao menos um campo para atualização.' },
  );
export type UpdateBoardGroupBody = z.infer<typeof UpdateBoardGroupBodySchema>;

export const CreateJobBodySchema = z.object({
  title: z.string().trim().min(1, 'Título do job é obrigatório.').max(200),
  groupId: z.string().trim().min(1, 'groupId é obrigatório.'),
  description: z.string().trim().max(5000).nullable().optional(),
  status: JobStatusSchema.optional(),
  priority: JobPrioritySchema.default('MEDIUM'),
  assigneeId: z.string().trim().min(1).nullable().optional(),
  sectorId: z.string().trim().min(1).nullable().optional(),
  startDate: nullableIsoDatetime.optional(),
  dueDate: nullableIsoDatetime.optional(),
  position: z.number().optional(),
});
export type CreateJobBody = z.infer<typeof CreateJobBodySchema>;

export const UpdateJobBodySchema = z
  .object({
    title: z.string().trim().min(1, 'Título do job não pode ficar vazio.').max(200).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    status: JobStatusSchema.optional(),
    priority: JobPrioritySchema.optional(),
    assigneeId: z.string().trim().min(1).nullable().optional(),
    sectorId: z.string().trim().min(1).nullable().optional(),
    startDate: nullableIsoDatetime.optional(),
    dueDate: nullableIsoDatetime.optional(),
    groupId: z.string().trim().min(1).optional(),
    position: z.number().optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.status !== undefined ||
      data.priority !== undefined ||
      data.assigneeId !== undefined ||
      data.sectorId !== undefined ||
      data.startDate !== undefined ||
      data.dueDate !== undefined ||
      data.groupId !== undefined ||
      data.position !== undefined,
    { message: 'Informe ao menos um campo para atualização.' },
  );
export type UpdateJobBody = z.infer<typeof UpdateJobBodySchema>;

const BulkJobIdsSchema = z
  .array(z.string().trim().min(1))
  .min(1, 'Informe ao menos um job.')
  .max(200, 'Limite máximo de 200 jobs por operação em massa.');

export const BulkJobsBodySchema = z.discriminatedUnion('action', [
  z.object({
    jobIds: BulkJobIdsSchema,
    action: z.literal('updateStatus'),
    status: JobStatusSchema,
  }),
  z.object({
    jobIds: BulkJobIdsSchema,
    action: z.literal('updatePriority'),
    priority: JobPrioritySchema,
  }),
  z.object({
    jobIds: BulkJobIdsSchema,
    action: z.literal('updateAssignee'),
    assigneeId: z.string().trim().min(1).nullable(),
  }),
  z.object({
    jobIds: BulkJobIdsSchema,
    action: z.literal('moveToGroup'),
    groupId: z.string().trim().min(1, 'groupId é obrigatório.'),
  }),
  z.object({
    jobIds: BulkJobIdsSchema,
    action: z.literal('delete'),
  }),
]);
export type BulkJobsBody = z.infer<typeof BulkJobsBodySchema>;

export const CreateJobStepBodySchema = z.object({
  title: z.string().trim().min(1, 'Título da subetapa é obrigatório.').max(200),
  status: StepStatusSchema.default('TODO'),
  assigneeId: z.string().trim().min(1).nullable().optional(),
  dueDate: nullableIsoDatetime.optional(),
  position: z.number().int().min(0).optional(),
});
export type CreateJobStepBody = z.infer<typeof CreateJobStepBodySchema>;

export const UpdateJobStepBodySchema = z
  .object({
    title: z.string().trim().min(1, 'Título da subetapa não pode ficar vazio.').max(200).optional(),
    status: StepStatusSchema.optional(),
    assigneeId: z.string().trim().min(1).nullable().optional(),
    dueDate: nullableIsoDatetime.optional(),
    position: z.number().int().min(0).optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.status !== undefined ||
      data.assigneeId !== undefined ||
      data.dueDate !== undefined ||
      data.position !== undefined,
    { message: 'Informe ao menos um campo para atualização.' },
  );
export type UpdateJobStepBody = z.infer<typeof UpdateJobStepBodySchema>;

export const CreateJobUpdateBodySchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Comentário não pode ficar vazio.')
    .max(5000, 'Comentário deve ter no máximo 5000 caracteres.'),
});
export type CreateJobUpdateBody = z.infer<typeof CreateJobUpdateBodySchema>;

// --- Response Schemas ---

export const ListBoardsResponseSchema = z.object({
  boards: z.array(BoardSummarySchema),
});
export type ListBoardsResponse = z.infer<typeof ListBoardsResponseSchema>;

export const ListWorkspaceUsersResponseSchema = z.object({
  users: z.array(BoardUserSummarySchema),
});
export type ListWorkspaceUsersResponse = z.infer<typeof ListWorkspaceUsersResponseSchema>;

export const BoardSummaryResponseSchema = z.object({
  board: BoardSummarySchema,
});
export type BoardSummaryResponse = z.infer<typeof BoardSummaryResponseSchema>;

export const BoardDetailResponseSchema = z.object({
  board: BoardDetailSchema,
});
export type BoardDetailResponse = z.infer<typeof BoardDetailResponseSchema>;

export const BoardGroupResponseSchema = z.object({
  group: BoardGroupSummarySchema,
});
export type BoardGroupResponse = z.infer<typeof BoardGroupResponseSchema>;

export const JobResponseSchema = z.object({
  job: JobItemSchema,
});
export type JobResponse = z.infer<typeof JobResponseSchema>;

export const BulkJobsResponseSchema = z.object({
  affectedCount: z.number().int().nonnegative(),
});
export type BulkJobsResponse = z.infer<typeof BulkJobsResponseSchema>;

export const JobStepResponseSchema = z.object({
  step: JobStepItemSchema,
});
export type JobStepResponse = z.infer<typeof JobStepResponseSchema>;

export const ListJobUpdatesResponseSchema = z.object({
  updates: z.array(JobUpdateItemSchema),
});
export type ListJobUpdatesResponse = z.infer<typeof ListJobUpdatesResponseSchema>;

export const JobUpdateResponseSchema = z.object({
  update: JobUpdateItemSchema,
});
export type JobUpdateResponse = z.infer<typeof JobUpdateResponseSchema>;

export const MyWorkResponseSchema = z.object({
  jobs: z.array(MyWorkJobItemSchema),
});
export type MyWorkResponse = z.infer<typeof MyWorkResponseSchema>;
