import { z } from 'zod';

export const USER_ROLES = ['ADMIN', 'GESTOR', 'COLABORADOR'] as const;
export const UserRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const GROUP_MEMBER_ROLES = ['LEADER', 'MEMBER'] as const;
export const GroupMemberRoleSchema = z.enum(GROUP_MEMBER_ROLES);
export type GroupMemberRole = z.infer<typeof GroupMemberRoleSchema>;

export const BOARD_VIEWS = ['Float', 'Kanban', 'Dashboard', 'Tabela'] as const;
export type BoardView = (typeof BOARD_VIEWS)[number];

export const ALLOWED_EMAIL_DOMAIN_DEFAULT = '9mm.com.br';
export const WORKSPACE_NAME_DEFAULT = '9mm';

export const NINEBOARD_THEME = {
  canvas: '#0E1012',
  surface: '#16181A',
  surfaceElevated: '#1D2024',
  border: '#26292E',
  accent: '#FACC15',
  accentHover: '#EAB308',
} as const;

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  timestamp: z.string().datetime(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const AuthUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  slackUserId: z.string().nullable(),
  role: UserRoleSchema,
  isActive: z.boolean(),
  lastLoginAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export type AuthUser = z.infer<typeof AuthUserSchema>;

export * from './admin.js';
