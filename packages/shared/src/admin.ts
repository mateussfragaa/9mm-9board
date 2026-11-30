import { z } from 'zod';

// Role schemas are defined inline to avoid a cross-file const reference that
// causes a TDZ ReferenceError when bundlers (tsx / esbuild) flatten barrel
// exports. The canonical values still live in roles.ts and are re-exported
// from index.ts for external consumers.
const USER_ROLES = ['ADMIN', 'GESTOR', 'COLABORADOR'] as const;
const UserRoleSchema = z.enum(USER_ROLES);
type UserRole = z.infer<typeof UserRoleSchema>;

const GROUP_MEMBER_ROLES = ['LEADER', 'MEMBER'] as const;
const GroupMemberRoleSchema = z.enum(GROUP_MEMBER_ROLES);
type GroupMemberRole = z.infer<typeof GroupMemberRoleSchema>;

const optionalBooleanQuery = z.preprocess((value) => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return undefined;
}, z.boolean().optional());

const optionalTrimmedString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

// --- Users ---

export const AdminUserGroupSchema = z.object({
  groupId: z.string(),
  groupName: z.string(),
  groupSlug: z.string(),
  groupColor: z.string().nullable(),
  role: GroupMemberRoleSchema,
});

export type AdminUserGroup = z.infer<typeof AdminUserGroupSchema>;

export const AdminUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  slackUserId: z.string().nullable(),
  role: UserRoleSchema,
  isActive: z.boolean(),
  lastLoginAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  groups: z.array(AdminUserGroupSchema),
});

export type AdminUser = z.infer<typeof AdminUserSchema>;

export const ListUsersQuerySchema = z.object({
  search: optionalTrimmedString,
  role: UserRoleSchema.optional(),
  isActive: optionalBooleanQuery,
});

export type ListUsersQuery = z.infer<typeof ListUsersQuerySchema>;

export const CreateUserBodySchema = z.object({
  email: z.string().trim().email('E-mail inválido.').toLowerCase(),
  name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres.').max(120),
  role: UserRoleSchema.default('COLABORADOR'),
});

export type CreateUserBody = z.infer<typeof CreateUserBodySchema>;

export const UpdateUserBodySchema = z
  .object({
    name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres.').max(120).optional(),
    role: UserRoleSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.role !== undefined || data.isActive !== undefined,
    { message: 'Informe ao menos um campo para atualização.' },
  );

export type UpdateUserBody = z.infer<typeof UpdateUserBodySchema>;

export const ListUsersResponseSchema = z.object({
  users: z.array(AdminUserSchema),
});

export type ListUsersResponse = z.infer<typeof ListUsersResponseSchema>;

export const AdminUserResponseSchema = z.object({
  user: AdminUserSchema,
});

export type AdminUserResponse = z.infer<typeof AdminUserResponseSchema>;

// --- Groups & Group Members ---

const HexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato hexadecimal #RRGGBB.');

const GroupSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(80)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug deve conter apenas letras minúsculas, números e hífens.',
  );

export const GroupMemberSummarySchema = z.object({
  id: z.string(),
  userId: z.string(),
  userName: z.string(),
  userEmail: z.string().email(),
  userAvatarUrl: z.string().nullable(),
  userRole: UserRoleSchema,
  userIsActive: z.boolean(),
  role: GroupMemberRoleSchema,
  createdAt: z.string().datetime(),
});

export type GroupMemberSummary = z.infer<typeof GroupMemberSummarySchema>;

export const AdminGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  color: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  memberCount: z.number().int().nonnegative(),
  members: z.array(GroupMemberSummarySchema),
});

export type AdminGroup = z.infer<typeof AdminGroupSchema>;

export const CreateGroupBodySchema = z.object({
  name: z.string().trim().min(2, 'Nome do grupo deve ter pelo menos 2 caracteres.').max(80),
  slug: GroupSlugSchema.optional(),
  description: z.string().trim().max(300).nullable().optional(),
  color: HexColorSchema.nullable().optional(),
  isActive: z.boolean().default(true),
});

export type CreateGroupBody = z.infer<typeof CreateGroupBodySchema>;

export const UpdateGroupBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Nome do grupo deve ter pelo menos 2 caracteres.')
      .max(80)
      .optional(),
    slug: GroupSlugSchema.optional(),
    description: z.string().trim().max(300).nullable().optional(),
    color: HexColorSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.slug !== undefined ||
      data.description !== undefined ||
      data.color !== undefined ||
      data.isActive !== undefined,
    { message: 'Informe ao menos um campo para atualização.' },
  );

export type UpdateGroupBody = z.infer<typeof UpdateGroupBodySchema>;

export const AddGroupMemberBodySchema = z.object({
  userId: z.string().trim().min(1, 'userId é obrigatório.'),
  role: GroupMemberRoleSchema.default('MEMBER'),
});

export type AddGroupMemberBody = z.infer<typeof AddGroupMemberBodySchema>;

export const ListGroupsResponseSchema = z.object({
  groups: z.array(AdminGroupSchema),
});

export type ListGroupsResponse = z.infer<typeof ListGroupsResponseSchema>;

export const AdminGroupResponseSchema = z.object({
  group: AdminGroupSchema,
});

export type AdminGroupResponse = z.infer<typeof AdminGroupResponseSchema>;

export const GroupMemberResponseSchema = z.object({
  member: GroupMemberSummarySchema,
});

export type GroupMemberResponse = z.infer<typeof GroupMemberResponseSchema>;

// --- Workspace Settings ---

export const SlackIntegrationStatusSchema = z.object({
  configured: z.boolean(),
  clientIdConfigured: z.boolean(),
  clientSecretConfigured: z.boolean(),
  redirectUri: z.string(),
});

export type SlackIntegrationStatus = z.infer<typeof SlackIntegrationStatusSchema>;

export const WorkspaceSettingsSchema = z.object({
  workspaceName: z.string(),
  allowedDomains: z.array(z.string()),
  slack: SlackIntegrationStatusSchema,
  updatedAt: z.string().datetime().nullable(),
  updatedBy: z
    .object({
      id: z.string(),
      name: z.string(),
      email: z.string().email(),
    })
    .nullable(),
});

export type WorkspaceSettings = z.infer<typeof WorkspaceSettingsSchema>;

const DomainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/,
    'Domínio inválido (ex.: 9mm.com.br).',
  );

export const UpdateWorkspaceSettingsBodySchema = z
  .object({
    workspaceName: z
      .string()
      .trim()
      .min(2, 'Nome do workspace deve ter pelo menos 2 caracteres.')
      .max(100)
      .optional(),
    allowedDomains: z
      .array(DomainSchema)
      .min(1, 'Informe ao menos um domínio permitido.')
      .max(20)
      .optional(),
  })
  .refine((data) => data.workspaceName !== undefined || data.allowedDomains !== undefined, {
    message: 'Informe ao menos uma configuração para atualizar.',
  });

export type UpdateWorkspaceSettingsBody = z.infer<typeof UpdateWorkspaceSettingsBodySchema>;

// --- Sessions ---

export const AdminSessionSchema = z.object({
  id: z.string(),
  userId: z.string(),
  userName: z.string(),
  userEmail: z.string().email(),
  userRole: UserRoleSchema,
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  isCurrent: z.boolean(),
});

export type AdminSession = z.infer<typeof AdminSessionSchema>;

export const ListSessionsResponseSchema = z.object({
  sessions: z.array(AdminSessionSchema),
});

export type ListSessionsResponse = z.infer<typeof ListSessionsResponseSchema>;

// --- Audit Logs ---

export const AuditLogActorSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
});

export type AuditLogActor = z.infer<typeof AuditLogActorSchema>;

export const AuditLogItemSchema = z.object({
  id: z.string(),
  actorId: z.string().nullable(),
  actor: AuditLogActorSchema.nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  metadata: z.record(z.unknown()).nullable(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: z.string().datetime(),
});

export type AuditLogItem = z.infer<typeof AuditLogItemSchema>;

export const ListAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  action: optionalTrimmedString,
  userId: optionalTrimmedString,
});

export type ListAuditLogsQuery = z.infer<typeof ListAuditLogsQuerySchema>;

export const ListAuditLogsResponseSchema = z.object({
  items: z.array(AuditLogItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  totalPages: z.number().int().nonnegative(),
});

export type ListAuditLogsResponse = z.infer<typeof ListAuditLogsResponseSchema>;

// Re-export role types for convenience in consumers
export type { GroupMemberRole, UserRole };
