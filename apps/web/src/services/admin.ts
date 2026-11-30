import type {
  AddGroupMemberBody,
  AdminGroupResponse,
  AdminUserResponse,
  CreateGroupBody,
  CreateUserBody,
  GroupMemberResponse,
  ListAuditLogsQuery,
  ListAuditLogsResponse,
  ListGroupsResponse,
  ListSessionsResponse,
  ListUsersQuery,
  ListUsersResponse,
  UpdateGroupBody,
  UpdateUserBody,
  UpdateWorkspaceSettingsBody,
  WorkspaceSettings,
} from '@9board/shared';
import { apiClient } from '../lib/api';

function buildQueryString(
  params?: Record<string, string | number | boolean | undefined | null>,
): string {
  if (!params) return '';
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

// --- Users ---

export async function listAdminUsers(query?: ListUsersQuery): Promise<ListUsersResponse> {
  const qs = buildQueryString(query);
  return apiClient<ListUsersResponse>(`/admin/users${qs}`);
}

export async function createAdminUser(body: CreateUserBody): Promise<AdminUserResponse> {
  return apiClient<AdminUserResponse>('/admin/users', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateAdminUser(
  id: string,
  body: UpdateUserBody,
): Promise<AdminUserResponse> {
  return apiClient<AdminUserResponse>(`/admin/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

// --- Groups & Members ---

export async function listAdminGroups(): Promise<ListGroupsResponse> {
  return apiClient<ListGroupsResponse>('/admin/groups');
}

export async function createAdminGroup(body: CreateGroupBody): Promise<AdminGroupResponse> {
  return apiClient<AdminGroupResponse>('/admin/groups', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateAdminGroup(
  id: string,
  body: UpdateGroupBody,
): Promise<AdminGroupResponse> {
  return apiClient<AdminGroupResponse>(`/admin/groups/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function deleteAdminGroup(id: string): Promise<undefined> {
  return apiClient<undefined>(`/admin/groups/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function addGroupMember(
  groupId: string,
  body: AddGroupMemberBody,
): Promise<GroupMemberResponse> {
  return apiClient<GroupMemberResponse>(`/admin/groups/${encodeURIComponent(groupId)}/members`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function removeGroupMember(groupId: string, userId: string): Promise<undefined> {
  return apiClient<undefined>(
    `/admin/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
    },
  );
}

// --- Settings & Sessions ---

export async function getWorkspaceSettings(): Promise<WorkspaceSettings> {
  return apiClient<WorkspaceSettings>('/admin/settings');
}

export async function updateWorkspaceSettings(
  body: UpdateWorkspaceSettingsBody,
): Promise<WorkspaceSettings> {
  return apiClient<WorkspaceSettings>('/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function listAdminSessions(): Promise<ListSessionsResponse> {
  return apiClient<ListSessionsResponse>('/admin/sessions');
}

export async function revokeAdminSession(id: string): Promise<undefined> {
  return apiClient<undefined>(`/admin/sessions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Audit Logs ---

export async function listAuditLogs(query?: ListAuditLogsQuery): Promise<ListAuditLogsResponse> {
  const qs = buildQueryString(query);
  return apiClient<ListAuditLogsResponse>(`/admin/audit-logs${qs}`);
}
