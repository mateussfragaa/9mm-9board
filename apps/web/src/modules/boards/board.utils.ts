import {
  JOB_PRIORITIES,
  JOB_PRIORITY_META,
  JOB_STATUS_META,
  JOB_STATUSES,
  type BoardDetail,
  type BoardUserSummary,
  type BoardView,
  type JobItem,
  type JobPriority,
  type JobStatus,
} from '@9board/shared';

export const BOARD_PALETTE_COLORS = [
  '#FACC15',
  '#6366F1',
  '#3B82F6',
  '#00C875',
  '#FDAB3D',
  '#A25DDC',
  '#E2445C',
  '#0086C0',
  '#EC4899',
  '#14B8A6',
] as const;

export const GROUP_PALETTE_COLORS = [
  '#579BFC',
  '#FDAB3D',
  '#00C875',
  '#A25DDC',
  '#E2445C',
  '#FACC15',
  '#0086C0',
  '#FF642E',
  '#EC4899',
  '#64748B',
] as const;

export type GroupByMode = 'group' | 'status' | 'priority' | 'assignee';

export interface BoardFiltersState {
  search: string;
  status: JobStatus | 'ALL';
  priority: JobPriority | 'ALL';
  /** 'ALL', 'UNASSIGNED', or a user ID */
  assigneeId: string;
}

export const INITIAL_BOARD_FILTERS: BoardFiltersState = {
  search: '',
  status: 'ALL',
  priority: 'ALL',
  assigneeId: 'ALL',
};

export interface TableSectionView {
  id: string;
  title: string;
  color: string;
  isCollapsed: boolean;
  isRealGroup: boolean;
  jobs: JobItem[];
}

export function hasActiveFilters(filters: BoardFiltersState): boolean {
  return (
    filters.search.trim().length > 0 ||
    filters.status !== 'ALL' ||
    filters.priority !== 'ALL' ||
    filters.assigneeId !== 'ALL'
  );
}

export function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return '?';
  if (!last || parts.length === 1) {
    return first.slice(0, 2).toUpperCase();
  }
  return `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase();
}

const AVATAR_TONES = [
  '#3B82F6',
  '#A25DDC',
  '#00C875',
  '#FDAB3D',
  '#E2445C',
  '#0086C0',
  '#14B8A6',
  '#EC4899',
] as const;

export function getAvatarAccentColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length] ?? '#3B82F6';
}

/**
 * Extracts a safe YYYY-MM-DD calendar date key from an ISO datetime string.
 * Uses the UTC date part when stored with noon UTC (T12:00:00Z), or local date part otherwise.
 */
export function extractDateKey(isoString: string | null): string | null {
  if (!isoString) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(isoString);
  if (match?.[1]) {
    return match[1];
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysDateKey(days: number): string {
  const now = new Date();
  now.setDate(now.getDate() + days);
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDueDateShort(isoString: string | null): string {
  const key = extractDateKey(isoString);
  if (!key) return '';
  const [, month, day] = key.split('-');
  if (!month || !day) return '';
  return `${day}/${month}`;
}

export function toDueDateIso(dateKey: string): string {
  return `${dateKey}T12:00:00.000Z`;
}

export type DueDateState = 'none' | 'overdue' | 'today' | 'upcoming' | 'completed';

export function getDueDateState(isoString: string | null, isCompleted: boolean): DueDateState {
  const key = extractDateKey(isoString);
  if (!key) return 'none';
  if (isCompleted) return 'completed';
  const todayKey = getTodayDateKey();
  if (key < todayKey) return 'overdue';
  if (key === todayKey) return 'today';
  return 'upcoming';
}

export function matchesJobFilters(job: JobItem, filters: BoardFiltersState): boolean {
  const query = filters.search.trim().toLowerCase();
  if (query.length > 0 && !job.title.toLowerCase().includes(query)) {
    return false;
  }
  if (filters.status !== 'ALL' && job.status !== filters.status) {
    return false;
  }
  if (filters.priority !== 'ALL' && job.priority !== filters.priority) {
    return false;
  }
  if (filters.assigneeId === 'UNASSIGNED') {
    if (job.assigneeId !== null) return false;
  } else if (filters.assigneeId !== 'ALL' && job.assigneeId !== filters.assigneeId) {
    return false;
  }
  return true;
}

const PRIORITY_DISPLAY_ORDER: JobPriority[] = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'];

export function buildBoardSections(
  board: BoardDetail,
  filters: BoardFiltersState,
  groupBy: GroupByMode,
  virtualCollapsedMap: Record<string, boolean>,
): TableSectionView[] {
  if (groupBy === 'group') {
    return board.groups.map((group) => ({
      id: group.id,
      title: group.name,
      color: group.color,
      isCollapsed: group.isCollapsed,
      isRealGroup: true,
      jobs: group.jobs.filter((job) => matchesJobFilters(job, filters)),
    }));
  }

  const filteredJobs = board.groups.flatMap((group) =>
    group.jobs.filter((job) => matchesJobFilters(job, filters)),
  );

  if (groupBy === 'status') {
    return JOB_STATUSES.map((status) => {
      const jobs = filteredJobs.filter((job) => job.status === status);
      const meta = JOB_STATUS_META[status];
      return {
        id: `status:${status}`,
        title: meta.label,
        color: meta.color,
        isCollapsed: Boolean(virtualCollapsedMap[`status:${status}`]),
        isRealGroup: false,
        jobs,
      };
    }).filter((section) => section.jobs.length > 0);
  }

  if (groupBy === 'priority') {
    return PRIORITY_DISPLAY_ORDER.map((priority) => {
      const jobs = filteredJobs.filter((job) => job.priority === priority);
      const meta = JOB_PRIORITY_META[priority];
      return {
        id: `priority:${priority}`,
        title: meta.label,
        color: meta.color,
        isCollapsed: Boolean(virtualCollapsedMap[`priority:${priority}`]),
        isRealGroup: false,
        jobs,
      };
    }).filter((section) => section.jobs.length > 0);
  }

  // groupBy === 'assignee'
  const byAssignee = new Map<string, { name: string; color: string; jobs: JobItem[] }>();
  const unassignedJobs: JobItem[] = [];

  for (const job of filteredJobs) {
    if (!job.assignee) {
      unassignedJobs.push(job);
      continue;
    }
    const existing = byAssignee.get(job.assignee.id);
    if (existing) {
      existing.jobs.push(job);
    } else {
      byAssignee.set(job.assignee.id, {
        name: job.assignee.name,
        color: getAvatarAccentColor(job.assignee.id),
        jobs: [job],
      });
    }
  }

  const sections: TableSectionView[] = Array.from(byAssignee.entries())
    .sort(([, a], [, b]) => a.name.localeCompare(b.name, 'pt-BR'))
    .map(([userId, entry]) => {
      const sectionId = `assignee:${userId}`;
      return {
        id: sectionId,
        title: entry.name,
        color: entry.color,
        isCollapsed: Boolean(virtualCollapsedMap[sectionId]),
        isRealGroup: false,
        jobs: entry.jobs,
      };
    });

  if (unassignedJobs.length > 0) {
    sections.push({
      id: 'assignee:unassigned',
      title: 'Sem responsável',
      color: '#64748B',
      isCollapsed: Boolean(virtualCollapsedMap['assignee:unassigned']),
      isRealGroup: false,
      jobs: unassignedJobs,
    });
  }

  return sections;
}

export function getContrastingTextColor(hexColor: string): string {
  const clean = hexColor.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  // Relative luminance heuristic
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68 ? '#0E1012' : '#FFFFFF';
}

export function formatAbsoluteDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear());
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} às ${hours}:${minutes}`;
}

export function formatRelativeDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 45) return 'agora mesmo';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `há ${String(diffMin)} min`;
  }

  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const timeStr = `${hours}:${minutes}`;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dateStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((todayStart - dateStart) / 86_400_000);

  if (dayDiff === 0) {
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 6) {
      return `há ${String(diffHours)} h`;
    }
    return `hoje às ${timeStr}`;
  }

  if (dayDiff === 1) {
    return `ontem às ${timeStr}`;
  }

  if (dayDiff > 1 && dayDiff < 7) {
    return `há ${String(dayDiff)} dias às ${timeStr}`;
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  if (date.getFullYear() === now.getFullYear()) {
    return `${day}/${month} às ${timeStr}`;
  }

  return `${day}/${month}/${String(date.getFullYear())} às ${timeStr}`;
}

/**
 * Calculates a fractional position for inserting a job at `targetIndex` within `siblings`
 * (an ordered list of jobs excluding the moved job).
 */
export function calculateJobInsertPosition(
  siblings: ReadonlyArray<{ position: number }>,
  targetIndex: number,
): number {
  if (siblings.length === 0) {
    return 0;
  }

  const clampedIndex = Math.max(0, Math.min(targetIndex, siblings.length));

  if (clampedIndex === 0) {
    const first = siblings[0];
    return first ? first.position - 1000 : 0;
  }

  if (clampedIndex >= siblings.length) {
    const last = siblings[siblings.length - 1];
    return last ? last.position + 1000 : 0;
  }

  const prev = siblings[clampedIndex - 1];
  const next = siblings[clampedIndex];
  if (!prev || !next) {
    return 0;
  }

  return (prev.position + next.position) / 2;
}

export type BoardViewKey = 'table' | 'kanban' | 'dashboard' | 'float';

export function parseBoardViewFromSearch(search: string): BoardViewKey {
  const params = new URLSearchParams(search);
  const raw = params.get('view');
  if (raw === 'kanban') return 'kanban';
  if (raw === 'dashboard') return 'dashboard';
  if (raw === 'table') return 'table';
  return 'table';
}

export function boardViewKeyToShellView(key: BoardViewKey): BoardView {
  switch (key) {
    case 'kanban':
      return 'Kanban';
    case 'dashboard':
      return 'Dashboard';
    case 'float':
      return 'Float';
    case 'table':
    default:
      return 'Tabela';
  }
}

export function shellViewToBoardViewKey(view: BoardView): BoardViewKey {
  switch (view) {
    case 'Kanban':
      return 'kanban';
    case 'Dashboard':
      return 'dashboard';
    case 'Float':
      return 'float';
    case 'Tabela':
    default:
      return 'table';
  }
}

export interface KanbanGroupInfo {
  id: string;
  name: string;
  color: string;
}

export interface KanbanCardItem {
  job: JobItem;
  group: KanbanGroupInfo;
}

export interface KanbanColumnView {
  status: JobStatus;
  label: string;
  color: string;
  items: KanbanCardItem[];
}

export function buildKanbanColumns(
  board: BoardDetail,
  filters: BoardFiltersState,
): KanbanColumnView[] {
  const buckets = new Map<JobStatus, KanbanCardItem[]>();
  for (const status of JOB_STATUSES) {
    buckets.set(status, []);
  }

  for (const group of board.groups) {
    const groupInfo: KanbanGroupInfo = {
      id: group.id,
      name: group.name,
      color: group.color,
    };
    for (const job of group.jobs) {
      if (!matchesJobFilters(job, filters)) continue;
      const list = buckets.get(job.status);
      if (list) {
        list.push({ job, group: groupInfo });
      }
    }
  }

  return JOB_STATUSES.map((status) => {
    const meta = JOB_STATUS_META[status];
    const items = buckets.get(status) ?? [];
    items.sort(
      (a, b) => a.job.position - b.job.position || a.job.createdAt.localeCompare(b.job.createdAt),
    );
    return {
      status,
      label: meta.label,
      color: meta.color,
      items,
    };
  });
}

export function sortJobsByPosition<T extends { position: number; createdAt: string }>(
  jobs: ReadonlyArray<T>,
): T[] {
  return [...jobs].sort(
    (a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt),
  );
}

/**
 * Computes the target position for `movedJobId` inserted at `targetIndex` among `siblings`.
 * Falls back to spacing out tied neighbors only when two adjacent siblings share identical positions
 * (for example, jobs originally created in different groups with position = 0).
 */
export function computeKanbanPositionPlacement(
  siblings: ReadonlyArray<{ id: string; position: number }>,
  targetIndex: number,
): {
  position: number;
  extraUpdates: Array<{ jobId: string; position: number }>;
} {
  if (siblings.length === 0) {
    return { position: 0, extraUpdates: [] };
  }

  const clampedIndex = Math.max(0, Math.min(targetIndex, siblings.length));
  const prev = clampedIndex > 0 ? siblings[clampedIndex - 1] : undefined;
  const next = clampedIndex < siblings.length ? siblings[clampedIndex] : undefined;

  if (!prev && next) {
    return { position: next.position - 1000, extraUpdates: [] };
  }

  if (prev && !next) {
    return { position: prev.position + 1000, extraUpdates: [] };
  }

  if (prev && next && next.position - prev.position > 0.001) {
    return { position: (prev.position + next.position) / 2, extraUpdates: [] };
  }

  // Tie-breaker: re-space ordered list (siblings + moved item at clampedIndex) cleanly by 1000.
  const extraUpdates: Array<{ jobId: string; position: number }> = [];
  let movedPosition = clampedIndex * 1000;
  let slot = 0;

  for (let i = 0; i <= siblings.length; i += 1) {
    if (i === clampedIndex) {
      movedPosition = slot * 1000;
      slot += 1;
    }
    const sibling = siblings[i];
    if (sibling) {
      const targetPos = slot * 1000;
      if (sibling.position !== targetPos) {
        extraUpdates.push({ jobId: sibling.id, position: targetPos });
      }
      slot += 1;
    }
  }

  return { position: movedPosition, extraUpdates };
}

// --- Dashboard Aggregation Utilities ---

export interface DashboardStatusMetric {
  status: JobStatus;
  label: string;
  color: string;
  count: number;
  percentage: number;
}

export interface DashboardPriorityMetric {
  priority: JobPriority;
  label: string;
  color: string;
  count: number;
  percentage: number;
}

export interface DashboardWorkloadRow {
  key: string;
  user: BoardUserSummary | null;
  label: string;
  total: number;
  overdueCount: number;
  statusCounts: Record<JobStatus, number>;
}

export interface DashboardCriticalJobItem {
  job: JobItem;
  group: KanbanGroupInfo;
  dueDateKey: string;
  daysDiff: number;
  isOverdue: boolean;
}

export interface BoardDashboardData {
  totalJobs: number;
  totalGroups: number;
  activeGroups: number;
  doneCount: number;
  completionPercent: number;
  inProductionCount: number;
  inProgressCount: number;
  inReviewCount: number;
  overdueCount: number;
  statusBreakdown: DashboardStatusMetric[];
  priorityBreakdown: DashboardPriorityMetric[];
  workloadRows: DashboardWorkloadRow[];
  maxWorkloadTotal: number;
  criticalJobs: DashboardCriticalJobItem[];
}

export function getDaysDiffFromToday(dateKey: string): number {
  const parts = dateKey.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return 0;

  const now = new Date();
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMs = new Date(year, month - 1, day).getTime();
  return Math.round((targetMs - todayMs) / 86_400_000);
}

const PRIORITY_SEVERITY_ORDER: Record<JobPriority, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

function createEmptyStatusCounts(): Record<JobStatus, number> {
  return {
    BACKLOG: 0,
    IN_PROGRESS: 0,
    IN_REVIEW: 0,
    WAITING_CLIENT: 0,
    DONE: 0,
    BLOCKED: 0,
  };
}

export function buildBoardDashboardData(
  board: BoardDetail,
  filters: BoardFiltersState,
): BoardDashboardData {
  const statusCounts = createEmptyStatusCounts();
  const priorityCounts: Record<JobPriority, number> = {
    LOW: 0,
    MEDIUM: 0,
    HIGH: 0,
    URGENT: 0,
  };

  const workloadByUser = new Map<string, DashboardWorkloadRow>();
  let unassignedRow: DashboardWorkloadRow | null = null;

  const criticalJobs: DashboardCriticalJobItem[] = [];
  const todayKey = getTodayDateKey();

  let totalJobs = 0;
  let activeGroups = 0;
  let overdueCount = 0;

  for (const group of board.groups) {
    const groupInfo: KanbanGroupInfo = {
      id: group.id,
      name: group.name,
      color: group.color,
    };
    let groupMatchedCount = 0;

    for (const job of group.jobs) {
      if (!matchesJobFilters(job, filters)) continue;

      totalJobs += 1;
      groupMatchedCount += 1;
      statusCounts[job.status] += 1;
      priorityCounts[job.priority] += 1;

      const dateKey = extractDateKey(job.dueDate);
      const isOverdue = job.status !== 'DONE' && dateKey !== null && dateKey < todayKey;
      if (isOverdue) {
        overdueCount += 1;
      }

      if (job.status !== 'DONE' && dateKey !== null) {
        const daysDiff = getDaysDiffFromToday(dateKey);
        if (daysDiff <= 3) {
          criticalJobs.push({
            job,
            group: groupInfo,
            dueDateKey: dateKey,
            daysDiff,
            isOverdue: daysDiff < 0,
          });
        }
      }

      if (job.assignee) {
        let row = workloadByUser.get(job.assignee.id);
        if (!row) {
          row = {
            key: job.assignee.id,
            user: job.assignee,
            label: job.assignee.name,
            total: 0,
            overdueCount: 0,
            statusCounts: createEmptyStatusCounts(),
          };
          workloadByUser.set(job.assignee.id, row);
        }
        row.total += 1;
        if (isOverdue) row.overdueCount += 1;
        row.statusCounts[job.status] += 1;
      } else {
        if (!unassignedRow) {
          unassignedRow = {
            key: 'unassigned',
            user: null,
            label: 'Sem responsável',
            total: 0,
            overdueCount: 0,
            statusCounts: createEmptyStatusCounts(),
          };
        }
        unassignedRow.total += 1;
        if (isOverdue) unassignedRow.overdueCount += 1;
        unassignedRow.statusCounts[job.status] += 1;
      }
    }

    if (groupMatchedCount > 0) {
      activeGroups += 1;
    }
  }

  const doneCount = statusCounts.DONE;
  const completionPercent = totalJobs > 0 ? Math.round((doneCount / totalJobs) * 100) : 0;
  const inProgressCount = statusCounts.IN_PROGRESS;
  const inReviewCount = statusCounts.IN_REVIEW;
  const inProductionCount = inProgressCount + inReviewCount;

  const statusBreakdown: DashboardStatusMetric[] = JOB_STATUSES.map((status) => {
    const count = statusCounts[status];
    const meta = JOB_STATUS_META[status];
    return {
      status,
      label: meta.label,
      color: meta.color,
      count,
      percentage: totalJobs > 0 ? Math.round((count / totalJobs) * 100) : 0,
    };
  });

  const priorityOrder = [...JOB_PRIORITIES].reverse(); // URGENT -> HIGH -> MEDIUM -> LOW
  const priorityBreakdown: DashboardPriorityMetric[] = priorityOrder.map((priority) => {
    const count = priorityCounts[priority];
    const meta = JOB_PRIORITY_META[priority];
    return {
      priority,
      label: meta.label,
      color: meta.color,
      count,
      percentage: totalJobs > 0 ? Math.round((count / totalJobs) * 100) : 0,
    };
  });

  const assignedRows = Array.from(workloadByUser.values()).sort(
    (a, b) => b.total - a.total || a.label.localeCompare(b.label, 'pt-BR'),
  );
  const workloadRows = unassignedRow ? [...assignedRows, unassignedRow] : assignedRows;
  const maxWorkloadTotal = workloadRows.reduce((max, row) => Math.max(max, row.total), 0);

  criticalJobs.sort(
    (a, b) =>
      a.dueDateKey.localeCompare(b.dueDateKey) ||
      PRIORITY_SEVERITY_ORDER[a.job.priority] - PRIORITY_SEVERITY_ORDER[b.job.priority] ||
      a.job.position - b.job.position,
  );

  return {
    totalJobs,
    totalGroups: board.groups.length,
    activeGroups,
    doneCount,
    completionPercent,
    inProductionCount,
    inProgressCount,
    inReviewCount,
    overdueCount,
    statusBreakdown,
    priorityBreakdown,
    workloadRows,
    maxWorkloadTotal,
    criticalJobs,
  };
}
