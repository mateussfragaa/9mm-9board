import { z } from 'zod';

export const USER_ROLES = ['ADMIN', 'GESTOR', 'COLABORADOR'] as const;
export const UserRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const GROUP_MEMBER_ROLES = ['LEADER', 'MEMBER'] as const;
export const GroupMemberRoleSchema = z.enum(GROUP_MEMBER_ROLES);
export type GroupMemberRole = z.infer<typeof GroupMemberRoleSchema>;
