import type {
  BoardColumnResponse,
  BoardDetailResponse,
  BoardGroupResponse,
  BoardLabelResponse,
  BoardSummaryResponse,
  BulkJobsBody,
  BulkJobsResponse,
  CreateBoardBody,
  CreateBoardColumnBody,
  CreateBoardGroupBody,
  CreateBoardLabelBody,
  CreateJobBody,
  CreateJobStepBody,
  CreateJobUpdateBody,
  DeleteBoardLabelResponse,
  GetBoardQuery,
  JobResponse,
  JobStepResponse,
  JobUpdateResponse,
  ListBoardsResponse,
  ListJobUpdatesResponse,
  ListWorkspaceUsersResponse,
  MyWorkResponse,
  UpdateBoardBody,
  UpdateBoardColumnBody,
  UpdateBoardGroupBody,
  UpdateBoardLabelBody,
  UpdateJobBody,
  UpdateJobColumnValueBody,
  UpdateJobStepBody,
} from '@9board/shared';
import { apiClient } from '../../lib/api';

function buildQueryString(params?: Record<string, string | undefined>): string {
  if (!params) return '';
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      searchParams.set(key, value);
    }
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

// --- Boards ---

export async function listBoards(): Promise<ListBoardsResponse> {
  return apiClient<ListBoardsResponse>('/boards');
}

export async function getBoardById(
  id: string,
  query?: GetBoardQuery,
): Promise<BoardDetailResponse> {
  const qs = buildQueryString(
    query
      ? {
          search: query.search,
          status: query.status,
          priority: query.priority,
          assigneeId: query.assigneeId,
        }
      : undefined,
  );
  return apiClient<BoardDetailResponse>(`/boards/${encodeURIComponent(id)}${qs}`);
}

export async function createBoard(body: CreateBoardBody): Promise<BoardSummaryResponse> {
  return apiClient<BoardSummaryResponse>('/boards', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateBoard(
  id: string,
  body: UpdateBoardBody,
): Promise<BoardSummaryResponse> {
  return apiClient<BoardSummaryResponse>(`/boards/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function deleteBoard(id: string): Promise<undefined> {
  return apiClient<undefined>(`/boards/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Board Groups ---

export async function createBoardGroup(
  boardId: string,
  body: CreateBoardGroupBody,
): Promise<BoardGroupResponse> {
  return apiClient<BoardGroupResponse>(`/boards/${encodeURIComponent(boardId)}/groups`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateBoardGroup(
  groupId: string,
  body: UpdateBoardGroupBody,
): Promise<BoardGroupResponse> {
  return apiClient<BoardGroupResponse>(`/groups/${encodeURIComponent(groupId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function deleteBoardGroup(groupId: string): Promise<undefined> {
  return apiClient<undefined>(`/groups/${encodeURIComponent(groupId)}`, {
    method: 'DELETE',
  });
}

// --- Board Columns ---

export async function createBoardColumn(
  boardId: string,
  body: CreateBoardColumnBody,
): Promise<BoardColumnResponse> {
  return apiClient<BoardColumnResponse>(`/boards/${encodeURIComponent(boardId)}/columns`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateBoardColumn(
  columnId: string,
  body: UpdateBoardColumnBody,
): Promise<BoardColumnResponse> {
  return apiClient<BoardColumnResponse>(`/columns/${encodeURIComponent(columnId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function deleteBoardColumn(columnId: string): Promise<undefined> {
  return apiClient<undefined>(`/columns/${encodeURIComponent(columnId)}`, {
    method: 'DELETE',
  });
}

// --- Board Labels ---

export async function createBoardLabel(
  boardId: string,
  body: CreateBoardLabelBody,
): Promise<BoardLabelResponse> {
  return apiClient<BoardLabelResponse>(`/boards/${encodeURIComponent(boardId)}/labels`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateBoardLabel(
  labelId: string,
  body: UpdateBoardLabelBody,
): Promise<BoardLabelResponse> {
  return apiClient<BoardLabelResponse>(`/labels/${encodeURIComponent(labelId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function deleteBoardLabel(labelId: string): Promise<DeleteBoardLabelResponse> {
  return apiClient<DeleteBoardLabelResponse>(`/labels/${encodeURIComponent(labelId)}`, {
    method: 'DELETE',
  });
}

// --- Jobs ---

export async function createJob(boardId: string, body: CreateJobBody): Promise<JobResponse> {
  return apiClient<JobResponse>(`/boards/${encodeURIComponent(boardId)}/jobs`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateJob(jobId: string, body: UpdateJobBody): Promise<JobResponse> {
  return apiClient<JobResponse>(`/jobs/${encodeURIComponent(jobId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function updateJobColumnValue(
  jobId: string,
  columnId: string,
  body: UpdateJobColumnValueBody,
): Promise<JobResponse> {
  return apiClient<JobResponse>(
    `/jobs/${encodeURIComponent(jobId)}/columns/${encodeURIComponent(columnId)}`,
    {
      method: 'PUT',
      body: JSON.stringify(body),
    },
  );
}

export async function deleteJob(jobId: string): Promise<undefined> {
  return apiClient<undefined>(`/jobs/${encodeURIComponent(jobId)}`, {
    method: 'DELETE',
  });
}

export async function bulkUpdateJobs(body: BulkJobsBody): Promise<BulkJobsResponse> {
  return apiClient<BulkJobsResponse>('/jobs/bulk', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// --- Job Steps ---

export async function createJobStep(
  jobId: string,
  body: CreateJobStepBody,
): Promise<JobStepResponse> {
  return apiClient<JobStepResponse>(`/jobs/${encodeURIComponent(jobId)}/steps`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateJobStep(
  stepId: string,
  body: UpdateJobStepBody,
): Promise<JobStepResponse> {
  return apiClient<JobStepResponse>(`/steps/${encodeURIComponent(stepId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function deleteJobStep(stepId: string): Promise<undefined> {
  return apiClient<undefined>(`/steps/${encodeURIComponent(stepId)}`, {
    method: 'DELETE',
  });
}

// --- Job Updates ---

export async function listJobUpdates(jobId: string): Promise<ListJobUpdatesResponse> {
  return apiClient<ListJobUpdatesResponse>(`/jobs/${encodeURIComponent(jobId)}/updates`);
}

export async function createJobUpdate(
  jobId: string,
  body: CreateJobUpdateBody,
): Promise<JobUpdateResponse> {
  return apiClient<JobUpdateResponse>(`/jobs/${encodeURIComponent(jobId)}/updates`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function deleteJobUpdate(updateId: string): Promise<undefined> {
  return apiClient<undefined>(`/updates/${encodeURIComponent(updateId)}`, {
    method: 'DELETE',
  });
}

// --- My Work ---

export async function getMyWork(): Promise<MyWorkResponse> {
  return apiClient<MyWorkResponse>('/my-work');
}

// --- Workspace Users ---

export async function listWorkspaceUsers(): Promise<ListWorkspaceUsersResponse> {
  return apiClient<ListWorkspaceUsersResponse>('/users');
}
