import {
  DEFAULT_BOARD_LABELS,
  JOB_PRIORITY_META,
  JOB_STATUS_META,
  type BoardDetail,
  type BoardLabelItem,
  type BoardLabelKind,
  type BoardUserSummary,
  type BoardView,
  type DefaultJobPriority,
  type DefaultJobStatus,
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
  /** 'ALL' or a status label key */
  status: string;
  /** 'ALL' or a priority label key */
  priority: string;
  /** 'ALL', 'UNASSIGNED', or a user ID */
  assigneeId: string;
}

export function mergeColumnValues(
  current: Record<string, string>,
  patch: Record<string, string | null>,
): Record<string, string> {
  const map = new Map<string, string>(Object.entries(current));
  for (const [colId, val] of Object.entries(patch)) {
    if (val === null || val.trim() === '') {
      map.delete(colId);
    } else {
      map.set(colId, val);
    }
  }
  return Object.fromEntries(map);
}

export function omitColumnValue(
  current: Record<string, string>,
  columnId: string,
): Record<string, string> {
  if (!Object.prototype.hasOwnProperty.call(current, columnId)) {
    return current;
  }
  return Object.fromEntries(Object.entries(current).filter(([key]) => key !== columnId));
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

export function formatEstimatedHours(hours: number | null): string {
  if (hours === null) return '';
  if (Number.isInteger(hours)) return `${String(hours)}h`;
  return `${String(Number(hours.toFixed(2)))}h`;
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
    if (job.assignees.length > 0) return false;
  } else if (
    filters.assigneeId !== 'ALL' &&
    !job.assignees.some((assignee) => assignee.id === filters.assigneeId)
  ) {
    return false;
  }
  return true;
}

export function getBoardLabelsByKind(
  labels: ReadonlyArray<BoardLabelItem> | undefined,
  kind: BoardLabelKind,
): BoardLabelItem[] {
  const filtered = (labels ?? [])
    .filter((item) => item.kind === kind)
    .slice()
    .sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));

  if (filtered.length > 0) {
    return filtered;
  }

  const nowIso = '1970-01-01T00:00:00.000Z';
  return DEFAULT_BOARD_LABELS.filter((item) => item.kind === kind).map((item) => ({
    id: `fallback-${kind}-${item.key}`,
    boardId: 'fallback',
    kind: item.kind,
    key: item.key,
    label: item.label,
    color: item.color,
    position: item.position,
    isDone: item.isDone,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

export function resolveLabelMeta(
  labels: ReadonlyArray<BoardLabelItem> | undefined,
  kind: BoardLabelKind,
  key: string,
): { key: string; label: string; color: string; isDone: boolean } {
  const found = labels?.find((item) => item.kind === kind && item.key === key);
  if (found) {
    return {
      key: found.key,
      label: found.label,
      color: found.color,
      isDone: found.isDone,
    };
  }

  if (kind === 'STATUS' && Object.prototype.hasOwnProperty.call(JOB_STATUS_META, key)) {
    const fallback = JOB_STATUS_META[key as DefaultJobStatus];
    return {
      key,
      label: fallback.label,
      color: fallback.color,
      isDone: key === 'DONE',
    };
  }

  if (kind === 'PRIORITY' && Object.prototype.hasOwnProperty.call(JOB_PRIORITY_META, key)) {
    const fallback = JOB_PRIORITY_META[key as DefaultJobPriority];
    return {
      key,
      label: fallback.label,
      color: fallback.color,
      isDone: false,
    };
  }

  return {
    key,
    label: key,
    color: '#64748B',
    isDone: key === 'DONE',
  };
}

export function isJobStatusDone(
  statusKey: string,
  labels?: ReadonlyArray<BoardLabelItem>,
): boolean {
  return resolveLabelMeta(labels, 'STATUS', statusKey).isDone;
}

export function extractLinkDisplayLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, '');
    return host || url;
  } catch {
    return url;
  }
}

export function formatCustomDateDisplay(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return dateKey;
  return `${match[3] ?? ''}/${match[2] ?? ''}/${match[1] ?? ''}`;
}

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
    const statusLabels = getBoardLabelsByKind(board.labels, 'STATUS');
    const knownKeys = new Set(statusLabels.map((l) => l.key));
    const sections = statusLabels
      .map((label) => ({
        id: `status:${label.key}`,
        title: label.label,
        color: label.color,
        isCollapsed: Boolean(virtualCollapsedMap[`status:${label.key}`]),
        isRealGroup: false,
        jobs: filteredJobs.filter((job) => job.status === label.key),
      }))
      .filter((section) => section.jobs.length > 0);

    const orphanStatuses = Array.from(
      new Set(filteredJobs.filter((j) => !knownKeys.has(j.status)).map((j) => j.status)),
    );
    for (const statusKey of orphanStatuses) {
      const meta = resolveLabelMeta(board.labels, 'STATUS', statusKey);
      sections.push({
        id: `status:${statusKey}`,
        title: meta.label,
        color: meta.color,
        isCollapsed: Boolean(virtualCollapsedMap[`status:${statusKey}`]),
        isRealGroup: false,
        jobs: filteredJobs.filter((job) => job.status === statusKey),
      });
    }

    return sections;
  }

  if (groupBy === 'priority') {
    const priorityLabels = getBoardLabelsByKind(board.labels, 'PRIORITY');
    const knownKeys = new Set(priorityLabels.map((l) => l.key));
    const sections = priorityLabels
      .map((label) => ({
        id: `priority:${label.key}`,
        title: label.label,
        color: label.color,
        isCollapsed: Boolean(virtualCollapsedMap[`priority:${label.key}`]),
        isRealGroup: false,
        jobs: filteredJobs.filter((job) => job.priority === label.key),
      }))
      .filter((section) => section.jobs.length > 0);

    const orphanPriorities = Array.from(
      new Set(filteredJobs.filter((j) => !knownKeys.has(j.priority)).map((j) => j.priority)),
    );
    for (const priorityKey of orphanPriorities) {
      const meta = resolveLabelMeta(board.labels, 'PRIORITY', priorityKey);
      sections.push({
        id: `priority:${priorityKey}`,
        title: meta.label,
        color: meta.color,
        isCollapsed: Boolean(virtualCollapsedMap[`priority:${priorityKey}`]),
        isRealGroup: false,
        jobs: filteredJobs.filter((job) => job.priority === priorityKey),
      });
    }

    return sections;
  }

  // groupBy === 'assignee'
  const byAssignee = new Map<string, { name: string; color: string; jobs: JobItem[] }>();
  const unassignedJobs: JobItem[] = [];

  for (const job of filteredJobs) {
    if (job.assignees.length === 0) {
      unassignedJobs.push(job);
      continue;
    }
    for (const assignee of job.assignees) {
      const existing = byAssignee.get(assignee.id);
      if (existing) {
        existing.jobs.push(job);
      } else {
        byAssignee.set(assignee.id, {
          name: assignee.name,
          color: getAvatarAccentColor(assignee.id),
          jobs: [job],
        });
      }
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

export function sortJobsByPosition<T extends { position: number; createdAt: string }>(
  jobs: ReadonlyArray<T>,
): T[] {
  return [...jobs].sort(
    (a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt),
  );
}

// --- View Routing Helpers ---

export type BoardViewKey = 'table' | 'kanban' | 'dashboard' | 'float';

export function parseBoardViewFromSearch(search: string): BoardViewKey {
  const params = new URLSearchParams(search);
  const raw = params.get('view');
  if (raw === 'kanban') return 'kanban';
  if (raw === 'dashboard') return 'dashboard';
  if (raw === 'timeline' || raw === 'float') return 'float';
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

// --- Kanban Utilities ---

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
  const statusLabels = getBoardLabelsByKind(board.labels, 'STATUS');
  const buckets = new Map<string, KanbanCardItem[]>();
  for (const label of statusLabels) {
    buckets.set(label.key, []);
  }

  const orphanStatuses: string[] = [];

  for (const group of board.groups) {
    const groupInfo: KanbanGroupInfo = {
      id: group.id,
      name: group.name,
      color: group.color,
    };
    for (const job of group.jobs) {
      if (!matchesJobFilters(job, filters)) continue;
      let list = buckets.get(job.status);
      if (!list) {
        list = [];
        buckets.set(job.status, list);
        orphanStatuses.push(job.status);
      }
      list.push({ job, group: groupInfo });
    }
  }

  const sortBucket = (items: KanbanCardItem[]) =>
    items.sort(
      (a, b) => a.job.position - b.job.position || a.job.createdAt.localeCompare(b.job.createdAt),
    );

  const columns: KanbanColumnView[] = statusLabels.map((label) => ({
    status: label.key,
    label: label.label,
    color: label.color,
    items: sortBucket(buckets.get(label.key) ?? []),
  }));

  for (const orphanKey of orphanStatuses) {
    const meta = resolveLabelMeta(board.labels, 'STATUS', orphanKey);
    columns.push({
      status: orphanKey,
      label: meta.label,
      color: meta.color,
      items: sortBucket(buckets.get(orphanKey) ?? []),
    });
  }

  return columns;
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
  statusCounts: Record<string, number>;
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
  doneColor: string;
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

const DEFAULT_PRIORITY_SEVERITY_ORDER: Record<string, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

export function buildBoardDashboardData(
  board: BoardDetail,
  filters: BoardFiltersState,
): BoardDashboardData {
  const statusLabels = getBoardLabelsByKind(board.labels, 'STATUS');
  const priorityLabels = getBoardLabelsByKind(board.labels, 'PRIORITY');

  const statusCounts = new Map<string, number>();
  for (const label of statusLabels) {
    statusCounts.set(label.key, 0);
  }
  const priorityCounts = new Map<string, number>();
  for (const label of priorityLabels) {
    priorityCounts.set(label.key, 0);
  }

  const workloadByUser = new Map<string, DashboardWorkloadRow>();
  let unassignedRow: DashboardWorkloadRow | null = null;

  const criticalJobs: DashboardCriticalJobItem[] = [];
  const todayKey = getTodayDateKey();

  let totalJobs = 0;
  let activeGroups = 0;
  let doneCount = 0;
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
      statusCounts.set(job.status, (statusCounts.get(job.status) ?? 0) + 1);
      priorityCounts.set(job.priority, (priorityCounts.get(job.priority) ?? 0) + 1);

      const isDone = isJobStatusDone(job.status, board.labels);
      if (isDone) {
        doneCount += 1;
      }

      const dateKey = extractDateKey(job.dueDate);
      const isOverdue = !isDone && dateKey !== null && dateKey < todayKey;
      if (isOverdue) {
        overdueCount += 1;
      }

      if (!isDone && dateKey !== null) {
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

      if (job.assignees.length > 0) {
        for (const assignee of job.assignees) {
          let row = workloadByUser.get(assignee.id);
          if (!row) {
            row = {
              key: assignee.id,
              user: assignee,
              label: assignee.name,
              total: 0,
              overdueCount: 0,
              statusCounts: {},
            };
            workloadByUser.set(assignee.id, row);
          }
          row.total += 1;
          if (isOverdue) row.overdueCount += 1;
          row.statusCounts[job.status] = (row.statusCounts[job.status] ?? 0) + 1;
        }
      } else {
        if (!unassignedRow) {
          unassignedRow = {
            key: 'unassigned',
            user: null,
            label: 'Sem responsável',
            total: 0,
            overdueCount: 0,
            statusCounts: {},
          };
        }
        unassignedRow.total += 1;
        if (isOverdue) unassignedRow.overdueCount += 1;
        unassignedRow.statusCounts[job.status] = (unassignedRow.statusCounts[job.status] ?? 0) + 1;
      }
    }

    if (groupMatchedCount > 0) {
      activeGroups += 1;
    }
  }

  const doneColor = statusLabels.find((l) => l.isDone)?.color ?? JOB_STATUS_META.DONE.color;
  const completionPercent = totalJobs > 0 ? Math.round((doneCount / totalJobs) * 100) : 0;
  const inProgressCount = statusCounts.get('IN_PROGRESS') ?? 0;
  const inReviewCount = statusCounts.get('IN_REVIEW') ?? 0;
  const inProductionCount = inProgressCount + inReviewCount;

  const knownStatusKeys = new Set(statusLabels.map((l) => l.key));
  const statusBreakdown: DashboardStatusMetric[] = statusLabels.map((label) => {
    const count = statusCounts.get(label.key) ?? 0;
    return {
      status: label.key,
      label: label.label,
      color: label.color,
      count,
      percentage: totalJobs > 0 ? Math.round((count / totalJobs) * 100) : 0,
    };
  });

  for (const [key, count] of statusCounts.entries()) {
    if (knownStatusKeys.has(key) || count === 0) continue;
    const meta = resolveLabelMeta(board.labels, 'STATUS', key);
    statusBreakdown.push({
      status: key,
      label: meta.label,
      color: meta.color,
      count,
      percentage: totalJobs > 0 ? Math.round((count / totalJobs) * 100) : 0,
    });
  }

  const priorityOrder = [...priorityLabels].reverse();
  const knownPriorityKeys = new Set(priorityLabels.map((l) => l.key));
  const priorityBreakdown: DashboardPriorityMetric[] = priorityOrder.map((label) => {
    const count = priorityCounts.get(label.key) ?? 0;
    return {
      priority: label.key,
      label: label.label,
      color: label.color,
      count,
      percentage: totalJobs > 0 ? Math.round((count / totalJobs) * 100) : 0,
    };
  });

  for (const [key, count] of priorityCounts.entries()) {
    if (knownPriorityKeys.has(key) || count === 0) continue;
    const meta = resolveLabelMeta(board.labels, 'PRIORITY', key);
    priorityBreakdown.push({
      priority: key,
      label: meta.label,
      color: meta.color,
      count,
      percentage: totalJobs > 0 ? Math.round((count / totalJobs) * 100) : 0,
    });
  }

  const assignedRows = Array.from(workloadByUser.values()).sort(
    (a, b) => b.total - a.total || a.label.localeCompare(b.label, 'pt-BR'),
  );
  const workloadRows = unassignedRow ? [...assignedRows, unassignedRow] : assignedRows;
  const maxWorkloadTotal = workloadRows.reduce((max, row) => Math.max(max, row.total), 0);

  const priorityRank = (key: string): number => {
    if (Object.prototype.hasOwnProperty.call(DEFAULT_PRIORITY_SEVERITY_ORDER, key)) {
      return DEFAULT_PRIORITY_SEVERITY_ORDER[key] ?? 4;
    }
    const idx = priorityOrder.findIndex((p) => p.key === key);
    return idx >= 0 ? 4 + idx : 99;
  };

  criticalJobs.sort(
    (a, b) =>
      a.dueDateKey.localeCompare(b.dueDateKey) ||
      priorityRank(a.job.priority) - priorityRank(b.job.priority) ||
      a.job.position - b.job.position,
  );

  return {
    totalJobs,
    totalGroups: board.groups.length,
    activeGroups,
    doneCount,
    doneColor,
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

// --- Timeline / Float Utilities ---

export type TimelineScale = 'week' | '2weeks';
export type TimelineSortOrder = 'asc' | 'desc';
export type TimelineBarDateMode = 'range' | 'due-only' | 'start-only';

export const DAILY_CAPACITY_HOURS = 8;
export const FLOAT_PX_PER_HOUR = 18;
export const FLOAT_MIN_BLOCK_HEIGHT = 56;
export const FLOAT_MAX_BLOCK_HEIGHT = 288;
export const FLOAT_BLOCK_GAP = 4;
export const FLOAT_OVERLOAD_BAR_HEIGHT = 22;
export const FLOAT_ROW_PAD_TOP = 8;
export const FLOAT_ROW_PAD_BOTTOM = 10;
export const FLOAT_MIN_ROW_HEIGHT = 88;

export interface TimelineDay {
  dateKey: string;
  dayNumber: string;
  dayNumberShort: string;
  weekdayShort: string;
  weekdayInitial: string;
  monthShort: string;
  isFirstOfMonth: boolean;
  isWeekend: boolean;
  isToday: boolean;
}

export interface TimelineUnscheduledItem {
  job: JobItem;
  group: KanbanGroupInfo;
}

export interface FloatBlockSegment {
  job: JobItem;
  group: KanbanGroupInfo;
  dateKey: string;
  dayIndex: number;
  dayHours: number;
  totalJobHours: number;
  usesDefaultHours: boolean;
  rangeStartKey: string;
  rangeEndKey: string;
  dateMode: TimelineBarDateMode;
  allocatedDaysCount: number;
  isFirstAllocatedDay: boolean;
  isLastAllocatedDay: boolean;
  clippedLeft: boolean;
  clippedRight: boolean;
  continuesFromLeft: boolean;
  continuesToRight: boolean;
  topPx: number;
  heightPx: number;
  isOverdue: boolean;
}

export interface FloatDayCellData {
  dateKey: string;
  blocks: FloatBlockSegment[];
  totalHours: number;
  isOverloaded: boolean;
}

export interface FloatRow {
  key: string;
  kind: 'user' | 'unassigned';
  label: string;
  color: string;
  user: BoardUserSummary | null;
  dayCells: Record<string, FloatDayCellData>;
  rowHeightPx: number;
  totalHoursInPeriod: number;
  jobsInPeriodCount: number;
  totalScheduledCount: number;
  hasOverload: boolean;
}

export interface FloatFilterPersonOption {
  key: string;
  kind: 'user' | 'unassigned';
  label: string;
  user: BoardUserSummary | null;
}

export interface BoardFloatData {
  days: TimelineDay[];
  periodLabel: string;
  windowStartKey: string;
  windowEndKey: string;
  todayIndex: number | null;
  rows: FloatRow[];
  filterPeopleOptions: FloatFilterPersonOption[];
  unscheduledJobs: TimelineUnscheduledItem[];
  totalFilteredJobs: number;
  totalScheduledJobs: number;
  visibleScheduledJobs: number;
  nearestScheduledDateKey: string | null;
}

export interface FloatBlockTheme {
  backgroundColor: string;
  borderColor: string;
  accentColor: string;
  titleColor: string;
  subtitleColor: string;
  isDone: boolean;
}

const WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
const WEEKDAY_INITIAL_PT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;
const MONTH_SHORT_PT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const;

function parseDateKeyParts(dateKey: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

function localDateToDateKey(date: Date): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16),
  };
}

function toHexByte(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

export function mixHexColors(hexA: string, hexB: string, weightB: number): string {
  const rgbA = parseHexRgb(hexA);
  const rgbB = parseHexRgb(hexB);
  if (!rgbA || !rgbB) return hexA;
  const t = Math.max(0, Math.min(1, weightB));
  const r = rgbA.r * (1 - t) + rgbB.r * t;
  const g = rgbA.g * (1 - t) + rgbB.g * t;
  const b = rgbA.b * (1 - t) + rgbB.b * t;
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${String(rgb.r)}, ${String(rgb.g)}, ${String(rgb.b)}, ${String(a)})`;
}

function getWcagLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0.2;
  const toLinear = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

export function getFloatBlockTheme(statusColor: string, isDone: boolean): FloatBlockTheme {
  if (isDone) {
    return {
      backgroundColor: hexToRgba(statusColor, 0.13),
      borderColor: hexToRgba(statusColor, 0.3),
      accentColor: hexToRgba(statusColor, 0.55),
      titleColor: '#9CA3AF',
      subtitleColor: '#6B7280',
      isDone: true,
    };
  }

  const backgroundColor = mixHexColors(statusColor, '#121417', 0.1);
  const borderColor = mixHexColors(statusColor, '#FFFFFF', 0.45);
  const accentColor = mixHexColors(statusColor, '#FFFFFF', 0.65);
  const useDarkText = getWcagLuminance(backgroundColor) > 0.28;

  return {
    backgroundColor,
    borderColor,
    accentColor,
    titleColor: useDarkText ? '#0E1012' : '#FFFFFF',
    subtitleColor: useDarkText ? 'rgba(14, 16, 18, 0.8)' : 'rgba(255, 255, 255, 0.88)',
    isDone: false,
  };
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return dateKey;
  const d = new Date(parts.year, parts.month - 1, parts.day + deltaDays, 12, 0, 0);
  return localDateToDateKey(d);
}

export function getWeekStartDateKey(dateKey: string): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return dateKey;
  const d = new Date(parts.year, parts.month - 1, parts.day, 12, 0, 0);
  const dow = d.getDay(); // 0=Sun, 1=Mon...
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + offsetToMonday);
  return localDateToDateKey(d);
}

export function isWeekendDateKey(dateKey: string): boolean {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return false;
  const dow = new Date(parts.year, parts.month - 1, parts.day, 12, 0, 0).getDay();
  return dow === 0 || dow === 6;
}

export function diffDateKeys(startKey: string, endKey: string): number {
  const start = parseDateKeyParts(startKey);
  const end = parseDateKeyParts(endKey);
  if (!start || !end) return 0;
  const startUtc = Date.UTC(start.year, start.month - 1, start.day);
  const endUtc = Date.UTC(end.year, end.month - 1, end.day);
  return Math.round((endUtc - startUtc) / 86_400_000);
}

export function formatDateKeyFull(dateKey: string): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return '';
  return `${String(parts.day).padStart(2, '0')}/${String(parts.month).padStart(2, '0')}/${String(parts.year)}`;
}

export function formatDateKeyShort(dateKey: string): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return '';
  return `${String(parts.day).padStart(2, '0')}/${String(parts.month).padStart(2, '0')}`;
}

export function formatFloatBlockHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  if (Number.isInteger(rounded)) {
    return `${String(rounded)}HS`;
  }
  return `${String(Number(rounded.toFixed(2)))}HS`;
}

export function formatFloatHoursCompact(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  if (Number.isInteger(rounded)) {
    return `${String(rounded)}h`;
  }
  return `${String(Number(rounded.toFixed(2)))}h`;
}

export function getFloatBlockHeightPx(dayHours: number): number {
  const scaled = Math.round(dayHours * FLOAT_PX_PER_HOUR);
  return Math.max(FLOAT_MIN_BLOCK_HEIGHT, Math.min(FLOAT_MAX_BLOCK_HEIGHT, scaled));
}

export function getJobDateSpan(job: JobItem): {
  rangeStartKey: string;
  rangeEndKey: string;
  dateMode: TimelineBarDateMode;
} | null {
  const startKey = extractDateKey(job.startDate);
  const dueKey = extractDateKey(job.dueDate);

  if (startKey && dueKey) {
    return {
      rangeStartKey: startKey <= dueKey ? startKey : dueKey,
      rangeEndKey: dueKey >= startKey ? dueKey : startKey,
      dateMode: 'range',
    };
  }
  if (dueKey) {
    return {
      rangeStartKey: dueKey,
      rangeEndKey: dueKey,
      dateMode: 'due-only',
    };
  }
  if (startKey) {
    return {
      rangeStartKey: startKey,
      rangeEndKey: startKey,
      dateMode: 'start-only',
    };
  }
  return null;
}

export function getJobAllocatedDayKeys(rangeStartKey: string, rangeEndKey: string): string[] {
  const spanDays = Math.max(0, diffDateKeys(rangeStartKey, rangeEndKey));
  const cappedSpan = Math.min(spanDays, 366);
  const allDays: string[] = [];
  const businessDays: string[] = [];

  for (let i = 0; i <= cappedSpan; i += 1) {
    const key = shiftDateKey(rangeStartKey, i);
    allDays.push(key);
    if (!isWeekendDateKey(key)) {
      businessDays.push(key);
    }
  }

  return businessDays.length > 0 ? businessDays : allDays;
}

export function distributeHoursAcrossDays(
  totalHours: number,
  dayKeys: ReadonlyArray<string>,
): Map<string, number> {
  const result = new Map<string, number>();
  const count = dayKeys.length;
  if (count === 0) return result;

  const safeTotal = Math.max(0.25, totalHours);
  const totalHalfHours = Math.round(safeTotal * 2);
  const isHalfHourMultiple = Math.abs(safeTotal * 2 - totalHalfHours) < 1e-5;

  if (isHalfHourMultiple && totalHalfHours >= count) {
    const baseUnits = Math.floor(totalHalfHours / count);
    const remainderUnits = totalHalfHours % count;
    dayKeys.forEach((key, index) => {
      // Slightly heavier at the end (e.g. 5 / 8 / 8 style or balanced)
      const extra = index >= count - remainderUnits ? 1 : 0;
      result.set(key, (baseUnits + extra) / 2);
    });
    return result;
  }

  const totalCents = Math.round(safeTotal * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainderCents = totalCents % count;
  dayKeys.forEach((key, index) => {
    const extra = index >= count - remainderCents ? 1 : 0;
    result.set(key, (baseCents + extra) / 100);
  });
  return result;
}

export function getNextEndDateKeyForExtend(rangeStartKey: string, rangeEndKey: string): string {
  const currentSpan = getJobAllocatedDayKeys(rangeStartKey, rangeEndKey);
  const usesBusinessDays = currentSpan.some((key) => !isWeekendDateKey(key));
  let nextEnd = shiftDateKey(rangeEndKey, 1);
  if (usesBusinessDays) {
    while (isWeekendDateKey(nextEnd)) {
      nextEnd = shiftDateKey(nextEnd, 1);
    }
  }
  return nextEnd;
}

export function getPrevEndDateKeyForShorten(
  rangeStartKey: string,
  rangeEndKey: string,
): string | null {
  const currentSpan = getJobAllocatedDayKeys(rangeStartKey, rangeEndKey);
  if (currentSpan.length <= 1) return null;
  return currentSpan[currentSpan.length - 2] ?? null;
}

export function resolveJobHoursByDate(
  job: JobItem,
  allocatedDays: ReadonlyArray<string>,
): { hoursByDate: Map<string, number>; totalJobHours: number; usesDefaultHours: boolean } {
  const fallbackTotal = job.estimatedHours ?? DAILY_CAPACITY_HOURS;
  const autoMap = distributeHoursAcrossDays(fallbackTotal, allocatedDays);
  const manualMap = job.dailyHours;
  const hoursByDate = new Map<string, number>();

  let sum = 0;
  let hasManualEntry = false;

  for (const dayKey of allocatedDays) {
    const manualVal = manualMap?.[dayKey];
    if (typeof manualVal === 'number' && Number.isFinite(manualVal) && manualVal > 0) {
      hoursByDate.set(dayKey, manualVal);
      sum += manualVal;
      hasManualEntry = true;
    } else {
      const autoVal = autoMap.get(dayKey) ?? DAILY_CAPACITY_HOURS;
      hoursByDate.set(dayKey, autoVal);
      sum += autoVal;
    }
  }

  return {
    hoursByDate,
    totalJobHours: hasManualEntry ? Math.round(sum * 100) / 100 : fallbackTotal,
    usesDefaultHours: !hasManualEntry && job.estimatedHours === null,
  };
}

export function buildEffectiveDailyHoursRecord(
  job: JobItem,
  allocatedDays: ReadonlyArray<string>,
): Record<string, number> {
  const { hoursByDate } = resolveJobHoursByDate(job, allocatedDays);
  return Object.fromEntries(hoursByDate);
}

export function sumDailyHoursRecord(dailyHours: Record<string, number>): number {
  const total = Object.values(dailyHours).reduce((acc, value) => acc + value, 0);
  return Math.round(total * 100) / 100;
}

export function shiftDailyHoursRecord(
  dailyHours: Record<string, number> | null,
  deltaDays: number,
): Record<string, number> | null {
  if (!dailyHours || deltaDays === 0) return dailyHours;
  const shifted: Record<string, number> = {};
  for (const [dateKey, hours] of Object.entries(dailyHours)) {
    shifted[shiftDateKey(dateKey, deltaDays)] = hours;
  }
  return shifted;
}

export function reconcileDailyHoursForNewSpan(
  job: JobItem,
  newStartKey: string,
  newEndKey: string,
): { dailyHours: Record<string, number>; estimatedHours: number } | null {
  if (!job.dailyHours) return null;
  const newAllocatedDays = getJobAllocatedDayKeys(newStartKey, newEndKey);
  const nextDailyHours: Record<string, number> = {};
  for (const dayKey of newAllocatedDays) {
    const existingVal = job.dailyHours[dayKey];
    nextDailyHours[dayKey] =
      typeof existingVal === 'number' && Number.isFinite(existingVal) && existingVal > 0
        ? existingVal
        : DAILY_CAPACITY_HOURS;
  }
  return {
    dailyHours: nextDailyHours,
    estimatedHours: sumDailyHoursRecord(nextDailyHours),
  };
}

function buildFloatWindowDays(
  anchorDateKey: string,
  scale: TimelineScale,
  hideWeekends: boolean,
  todayKey: string,
): { days: TimelineDay[]; periodLabel: string } {
  const windowStartKey = getWeekStartDateKey(anchorDateKey);
  const dayCount = scale === 'week' ? 7 : 14;

  const startParts = parseDateKeyParts(windowStartKey);
  const startYear = startParts?.year ?? new Date().getFullYear();
  const startMonth = startParts?.month ?? new Date().getMonth() + 1;
  const startDay = startParts?.day ?? 1;

  const allDays: TimelineDay[] = [];
  for (let i = 0; i < dayCount; i += 1) {
    const date = new Date(startYear, startMonth - 1, startDay + i, 12, 0, 0);
    const dateKey = localDateToDateKey(date);
    const dow = date.getDay();
    const monthIdx = date.getMonth();
    const dayNum = date.getDate();

    allDays.push({
      dateKey,
      dayNumber: String(dayNum).padStart(2, '0'),
      dayNumberShort: String(dayNum),
      weekdayShort: WEEKDAY_SHORT_PT[dow] ?? '',
      weekdayInitial: WEEKDAY_INITIAL_PT[dow] ?? '',
      monthShort: MONTH_SHORT_PT[monthIdx] ?? '',
      isFirstOfMonth: dayNum === 1,
      isWeekend: dow === 0 || dow === 6,
      isToday: dateKey === todayKey,
    });
  }

  const days = hideWeekends ? allDays.filter((day) => !day.isWeekend) : allDays;

  let periodLabel = '';
  const firstDay = days[0];
  const lastDay = days[days.length - 1];
  if (firstDay && lastDay) {
    const firstParts = parseDateKeyParts(firstDay.dateKey);
    const lastParts = parseDateKeyParts(lastDay.dateKey);
    if (firstParts && lastParts) {
      if (firstParts.year === lastParts.year) {
        periodLabel = `${firstDay.dayNumberShort} ${firstDay.monthShort} – ${lastDay.dayNumberShort} ${lastDay.monthShort} ${String(lastParts.year)}`;
      } else {
        periodLabel = `${firstDay.dayNumberShort} ${firstDay.monthShort} ${String(firstParts.year)} – ${lastDay.dayNumberShort} ${lastDay.monthShort} ${String(lastParts.year)}`;
      }
    }
  }

  return { days, periodLabel };
}

interface ScheduledFloatEntry {
  job: JobItem;
  group: KanbanGroupInfo;
  rangeStartKey: string;
  rangeEndKey: string;
  dateMode: TimelineBarDateMode;
  allocatedDays: string[];
  hoursByDate: Map<string, number>;
  totalJobHours: number;
  usesDefaultHours: boolean;
  isOverdue: boolean;
  isDone: boolean;
  hasVisibleAllocation: boolean;
}

interface PlacedInterval {
  top: number;
  bottom: number;
}

function buildRowLayout(
  entries: ReadonlyArray<ScheduledFloatEntry>,
  days: ReadonlyArray<TimelineDay>,
): {
  dayCells: Record<string, FloatDayCellData>;
  rowHeightPx: number;
  totalHoursInPeriod: number;
  jobsInPeriodCount: number;
  hasOverload: boolean;
} {
  const dayIndexByKey = new Map<string, number>();
  days.forEach((day, idx) => {
    dayIndexByKey.set(day.dateKey, idx);
  });

  const dayCells: Record<string, FloatDayCellData> = {};
  for (const day of days) {
    dayCells[day.dateKey] = {
      dateKey: day.dateKey,
      blocks: [],
      totalHours: 0,
      isOverloaded: false,
    };
  }

  interface VisibleEntryMeta {
    entry: ScheduledFloatEntry;
    visibleDayIndices: number[];
    firstVisIdx: number;
    spanLength: number;
  }

  const visibleEntries: VisibleEntryMeta[] = [];
  for (const entry of entries) {
    const visibleDayIndices: number[] = [];
    for (const dayKey of entry.allocatedDays) {
      const idx = dayIndexByKey.get(dayKey);
      if (idx !== undefined) {
        visibleDayIndices.push(idx);
      }
    }
    if (visibleDayIndices.length > 0) {
      visibleDayIndices.sort((a, b) => a - b);
      const firstVisIdx = visibleDayIndices[0] ?? 0;
      const lastVisIdx = visibleDayIndices[visibleDayIndices.length - 1] ?? firstVisIdx;
      visibleEntries.push({
        entry,
        visibleDayIndices,
        firstVisIdx,
        spanLength: lastVisIdx - firstVisIdx + 1,
      });
    }
  }

  // Sort earlier-starting, longer-spanning, active jobs first for clean multi-day alignment
  visibleEntries.sort(
    (a, b) =>
      a.firstVisIdx - b.firstVisIdx ||
      b.spanLength - a.spanLength ||
      Number(a.entry.isDone) - Number(b.entry.isDone) ||
      a.entry.job.position - b.entry.job.position ||
      a.entry.job.createdAt.localeCompare(b.entry.job.createdAt),
  );

  const occupiedByDay = new Map<number, PlacedInterval[]>();
  for (let i = 0; i < days.length; i += 1) {
    occupiedByDay.set(i, []);
  }

  for (const meta of visibleEntries) {
    const { entry, visibleDayIndices } = meta;
    const allocatedSet = new Set(entry.allocatedDays);
    const firstAllocatedKey = entry.allocatedDays[0] ?? entry.rangeStartKey;
    const lastAllocatedKey =
      entry.allocatedDays[entry.allocatedDays.length - 1] ?? entry.rangeEndKey;

    const heightsByIdx = new Map<number, number>();
    for (const idx of visibleDayIndices) {
      const dayKey = days[idx]?.dateKey;
      const hours = dayKey ? (entry.hoursByDate.get(dayKey) ?? 0) : 0;
      heightsByIdx.set(idx, getFloatBlockHeightPx(hours));
    }

    // Find the lowest Y where every visible slice of this job fits without overlapping occupied blocks
    let candidateTop = FLOAT_ROW_PAD_TOP;
    let safetyCounter = 0;
    while (safetyCounter < 500) {
      safetyCounter += 1;
      let nextConflictTop: number | null = null;

      for (const idx of visibleDayIndices) {
        const height = heightsByIdx.get(idx) ?? FLOAT_MIN_BLOCK_HEIGHT;
        const candidateBottom = candidateTop + height;
        const occupied = occupiedByDay.get(idx) ?? [];
        for (const interval of occupied) {
          if (
            candidateTop < interval.bottom + FLOAT_BLOCK_GAP &&
            candidateBottom + FLOAT_BLOCK_GAP > interval.top
          ) {
            const pushedTop = interval.bottom + FLOAT_BLOCK_GAP;
            if (nextConflictTop === null || pushedTop < nextConflictTop) {
              nextConflictTop = pushedTop;
            }
          }
        }
      }

      if (nextConflictTop === null) {
        break;
      }
      candidateTop = nextConflictTop;
    }

    for (const idx of visibleDayIndices) {
      const dayObj = days[idx];
      if (!dayObj) continue;
      const dayHours = entry.hoursByDate.get(dayObj.dateKey) ?? 0;
      const heightPx = heightsByIdx.get(idx) ?? FLOAT_MIN_BLOCK_HEIGHT;

      const occupied = occupiedByDay.get(idx);
      if (occupied) {
        occupied.push({ top: candidateTop, bottom: candidateTop + heightPx });
      }

      const prevVisibleDay = idx > 0 ? days[idx - 1] : undefined;
      const nextVisibleDay = idx < days.length - 1 ? days[idx + 1] : undefined;
      const continuesFromLeft = prevVisibleDay ? allocatedSet.has(prevVisibleDay.dateKey) : false;
      const continuesToRight = nextVisibleDay ? allocatedSet.has(nextVisibleDay.dateKey) : false;

      const cell = dayCells[dayObj.dateKey];
      if (cell) {
        cell.totalHours = Math.round((cell.totalHours + dayHours) * 100) / 100;
        cell.blocks.push({
          job: entry.job,
          group: entry.group,
          dateKey: dayObj.dateKey,
          dayIndex: idx,
          dayHours,
          totalJobHours: entry.totalJobHours,
          usesDefaultHours: entry.usesDefaultHours,
          rangeStartKey: entry.rangeStartKey,
          rangeEndKey: entry.rangeEndKey,
          dateMode: entry.dateMode,
          allocatedDaysCount: entry.allocatedDays.length,
          isFirstAllocatedDay: dayObj.dateKey === firstAllocatedKey,
          isLastAllocatedDay: dayObj.dateKey === lastAllocatedKey,
          clippedLeft: entry.rangeStartKey < (days[0]?.dateKey ?? entry.rangeStartKey),
          clippedRight: entry.rangeEndKey > (days[days.length - 1]?.dateKey ?? entry.rangeEndKey),
          continuesFromLeft,
          continuesToRight,
          topPx: candidateTop,
          heightPx,
          isOverdue: entry.isOverdue,
        });
      }
    }
  }

  let maxBottomPx = FLOAT_ROW_PAD_TOP;
  let totalHoursInPeriod = 0;
  let hasOverload = false;

  for (const day of days) {
    const cell = dayCells[day.dateKey];
    if (!cell) continue;
    cell.isOverloaded = cell.totalHours > DAILY_CAPACITY_HOURS + 1e-6;
    if (cell.isOverloaded) {
      hasOverload = true;
    }
    totalHoursInPeriod = Math.round((totalHoursInPeriod + cell.totalHours) * 100) / 100;

    let cellMaxBottom = FLOAT_ROW_PAD_TOP;
    for (const block of cell.blocks) {
      const bottom = block.topPx + block.heightPx;
      if (bottom > cellMaxBottom) {
        cellMaxBottom = bottom;
      }
    }
    if (cell.isOverloaded) {
      cellMaxBottom += FLOAT_OVERLOAD_BAR_HEIGHT + 6;
    }
    if (cellMaxBottom > maxBottomPx) {
      maxBottomPx = cellMaxBottom;
    }
  }

  const rowHeightPx = Math.max(FLOAT_MIN_ROW_HEIGHT, maxBottomPx + FLOAT_ROW_PAD_BOTTOM);

  return {
    dayCells,
    rowHeightPx,
    totalHoursInPeriod,
    jobsInPeriodCount: visibleEntries.length,
    hasOverload,
  };
}

export function buildBoardFloatData(
  board: BoardDetail,
  users: ReadonlyArray<BoardUserSummary>,
  filters: BoardFiltersState,
  options: {
    anchorDateKey: string;
    scale: TimelineScale;
    hideWeekends: boolean;
    selectedPersonKeys: ReadonlyArray<string>;
    sortOrder: TimelineSortOrder;
    includeAllUsers?: boolean;
    currentUserId?: string | null;
  },
): BoardFloatData {
  const todayKey = getTodayDateKey();
  const includeAllUsers = options.includeAllUsers ?? true;
  const { days, periodLabel } = buildFloatWindowDays(
    options.anchorDateKey,
    options.scale,
    options.hideWeekends,
    todayKey,
  );
  const windowStartKey = days[0]?.dateKey ?? todayKey;
  const windowEndKey = days[days.length - 1]?.dateKey ?? todayKey;
  const visibleDaySet = new Set(days.map((d) => d.dateKey));
  const todayIdxRaw = days.findIndex((d) => d.isToday);
  const todayIndex = todayIdxRaw >= 0 ? todayIdxRaw : null;

  const scheduledEntries: ScheduledFloatEntry[] = [];
  const unscheduledJobs: TimelineUnscheduledItem[] = [];
  let totalFilteredJobs = 0;
  let visibleScheduledJobs = 0;
  let nearestScheduledDateKey: string | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const group of board.groups) {
    const groupInfo: KanbanGroupInfo = {
      id: group.id,
      name: group.name,
      color: group.color,
    };

    for (const job of group.jobs) {
      if (!matchesJobFilters(job, filters)) continue;
      totalFilteredJobs += 1;

      const span = getJobDateSpan(job);
      if (!span) {
        unscheduledJobs.push({ job, group: groupInfo });
        continue;
      }

      const { rangeStartKey, rangeEndKey, dateMode } = span;
      const isDone = isJobStatusDone(job.status, board.labels);
      const dueKey = extractDateKey(job.dueDate);
      const isOverdue = !isDone && dueKey !== null && dueKey < todayKey;

      const dist = Math.abs(diffDateKeys(windowStartKey, rangeStartKey));
      if (dist < nearestDistance) {
        nearestDistance = dist;
        nearestScheduledDateKey = rangeStartKey;
      }

      const allocatedDays = getJobAllocatedDayKeys(rangeStartKey, rangeEndKey);
      const { hoursByDate, totalJobHours, usesDefaultHours } = resolveJobHoursByDate(
        job,
        allocatedDays,
      );
      const hasVisibleAllocation = allocatedDays.some((dayKey) => visibleDaySet.has(dayKey));

      if (hasVisibleAllocation) {
        visibleScheduledJobs += 1;
      }

      scheduledEntries.push({
        job,
        group: groupInfo,
        rangeStartKey,
        rangeEndKey,
        dateMode,
        allocatedDays,
        hoursByDate,
        totalJobHours,
        usesDefaultHours,
        isOverdue,
        isDone,
        hasVisibleAllocation,
      });
    }
  }

  const userMap = new Map<string, BoardUserSummary>();
  for (const u of users) {
    userMap.set(u.id, u);
  }
  for (const entry of scheduledEntries) {
    for (const assignee of entry.job.assignees) {
      if (!userMap.has(assignee.id)) {
        userMap.set(assignee.id, assignee);
      }
    }
  }
  for (const unsched of unscheduledJobs) {
    for (const assignee of unsched.job.assignees) {
      if (!userMap.has(assignee.id)) {
        userMap.set(assignee.id, assignee);
      }
    }
  }

  const entriesByUserId = new Map<string, ScheduledFloatEntry[]>();
  const unassignedEntries: ScheduledFloatEntry[] = [];

  for (const entry of scheduledEntries) {
    if (entry.job.assignees.length > 0) {
      for (const assignee of entry.job.assignees) {
        const list = entriesByUserId.get(assignee.id);
        if (list) {
          list.push(entry);
        } else {
          entriesByUserId.set(assignee.id, [entry]);
        }
      }
    } else {
      unassignedEntries.push(entry);
    }
  }

  const sortedUsers = Array.from(userMap.values()).sort((a, b) => {
    const cmp = a.name.localeCompare(b.name, 'pt-BR');
    return options.sortOrder === 'desc' ? -cmp : cmp;
  });

  const filtersActive = hasActiveFilters(filters);
  const specificAssigneeId =
    filters.assigneeId !== 'ALL' && filters.assigneeId !== 'UNASSIGNED' ? filters.assigneeId : null;

  const filterPeopleOptions: FloatFilterPersonOption[] = Array.from(userMap.values())
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map((user) => ({
      key: `user:${user.id}`,
      kind: 'user' as const,
      label: user.name,
      user,
    }));

  if (unassignedEntries.length > 0) {
    filterPeopleOptions.push({
      key: 'user:unassigned',
      kind: 'unassigned',
      label: 'Sem responsável',
      user: null,
    });
  }

  const selectedSet = new Set(options.selectedPersonKeys);
  const hasPersonFilter = selectedSet.size > 0;
  const rows: FloatRow[] = [];

  if (filters.assigneeId !== 'UNASSIGNED') {
    for (const user of sortedUsers) {
      const rowKey = `user:${user.id}`;
      if (specificAssigneeId && user.id !== specificAssigneeId) continue;
      if (hasPersonFilter && !selectedSet.has(rowKey)) continue;

      const entries = entriesByUserId.get(user.id) ?? [];
      const hasScheduledJobs = entries.length > 0;
      const isCurrentUserRow =
        options.currentUserId !== undefined &&
        options.currentUserId !== null &&
        user.id === options.currentUserId;

      if (!hasPersonFilter && filtersActive && !specificAssigneeId && !hasScheduledJobs) continue;
      if (!hasPersonFilter && !includeAllUsers && !hasScheduledJobs && !isCurrentUserRow) continue;

      const layout = buildRowLayout(entries, days);

      rows.push({
        key: rowKey,
        kind: 'user',
        label: user.name,
        color: getAvatarAccentColor(user.id),
        user,
        dayCells: layout.dayCells,
        rowHeightPx: layout.rowHeightPx,
        totalHoursInPeriod: layout.totalHoursInPeriod,
        jobsInPeriodCount: layout.jobsInPeriodCount,
        totalScheduledCount: entries.length,
        hasOverload: layout.hasOverload,
      });
    }
  }

  const hasUnassignedScheduled = unassignedEntries.length > 0;
  const showUnassignedRow =
    filters.assigneeId === 'UNASSIGNED' ||
    (filters.assigneeId === 'ALL' &&
      hasUnassignedScheduled &&
      (!hasPersonFilter || selectedSet.has('user:unassigned')));

  if (showUnassignedRow) {
    const layout = buildRowLayout(unassignedEntries, days);
    rows.push({
      key: 'user:unassigned',
      kind: 'unassigned',
      label: 'Sem responsável',
      color: '#64748B',
      user: null,
      dayCells: layout.dayCells,
      rowHeightPx: layout.rowHeightPx,
      totalHoursInPeriod: layout.totalHoursInPeriod,
      jobsInPeriodCount: layout.jobsInPeriodCount,
      totalScheduledCount: unassignedEntries.length,
      hasOverload: layout.hasOverload,
    });
  }

  return {
    days,
    periodLabel,
    windowStartKey,
    windowEndKey,
    todayIndex,
    rows,
    filterPeopleOptions,
    unscheduledJobs,
    totalFilteredJobs,
    totalScheduledJobs: scheduledEntries.length,
    visibleScheduledJobs,
    nearestScheduledDateKey,
  };
}
