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

export type TimelineZoom = '2weeks' | 'month';
export type TimelineGroupBy = 'assignee' | 'group';
export type TimelineBarDateMode = 'range' | 'due-only' | 'start-only';

export interface TimelineDay {
  dateKey: string;
  dayNumber: string;
  weekdayShort: string;
  weekdayInitial: string;
  monthShort: string;
  isFirstOfMonth: boolean;
  isWeekend: boolean;
  isToday: boolean;
}

export interface TimelineBarItem {
  job: JobItem;
  group: KanbanGroupInfo;
  startIndex: number;
  endIndex: number;
  laneIndex: number;
  clippedLeft: boolean;
  clippedRight: boolean;
  rangeStartKey: string;
  rangeEndKey: string;
  dateMode: TimelineBarDateMode;
  isOverdue: boolean;
}

export interface TimelineRow {
  key: string;
  kind: 'user' | 'unassigned' | 'group';
  label: string;
  color: string;
  user: BoardUserSummary | null;
  groupId: string | null;
  bars: TimelineBarItem[];
  laneCount: number;
  jobsInPeriodCount: number;
  totalScheduledCount: number;
}

export interface TimelineUnscheduledItem {
  job: JobItem;
  group: KanbanGroupInfo;
}

export interface BoardTimelineData {
  days: TimelineDay[];
  periodLabel: string;
  windowStartKey: string;
  windowEndKey: string;
  todayIndex: number | null;
  rows: TimelineRow[];
  unscheduledJobs: TimelineUnscheduledItem[];
  totalFilteredJobs: number;
  totalScheduledJobs: number;
  visibleScheduledJobs: number;
  nearestScheduledDateKey: string | null;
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
const MONTH_LONG_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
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

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return dateKey;
  const d = new Date(parts.year, parts.month - 1, parts.day + deltaDays, 12, 0, 0);
  return localDateToDateKey(d);
}

export function shiftMonthDateKey(dateKey: string, deltaMonths: number): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return dateKey;
  const d = new Date(parts.year, parts.month - 1 + deltaMonths, 1, 12, 0, 0);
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

export function getMonthStartDateKey(dateKey: string): string {
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return dateKey;
  return `${String(parts.year)}-${String(parts.month).padStart(2, '0')}-01`;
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

function buildTimelineWindowDays(
  anchorDateKey: string,
  zoom: TimelineZoom,
  todayKey: string,
): { days: TimelineDay[]; periodLabel: string } {
  let windowStartKey: string;
  let dayCount: number;

  if (zoom === 'month') {
    const parts = parseDateKeyParts(anchorDateKey) ?? parseDateKeyParts(todayKey);
    const year = parts?.year ?? new Date().getFullYear();
    const month = parts?.month ?? new Date().getMonth() + 1;
    windowStartKey = `${String(year)}-${String(month).padStart(2, '0')}-01`;
    dayCount = new Date(year, month, 0, 12, 0, 0).getDate();
  } else {
    windowStartKey = getWeekStartDateKey(anchorDateKey);
    dayCount = 14;
  }

  const startParts = parseDateKeyParts(windowStartKey);
  const startYear = startParts?.year ?? new Date().getFullYear();
  const startMonth = startParts?.month ?? new Date().getMonth() + 1;
  const startDay = startParts?.day ?? 1;

  const days: TimelineDay[] = [];
  for (let i = 0; i < dayCount; i += 1) {
    const date = new Date(startYear, startMonth - 1, startDay + i, 12, 0, 0);
    const dateKey = localDateToDateKey(date);
    const dow = date.getDay();
    const monthIdx = date.getMonth();
    const dayNum = date.getDate();

    days.push({
      dateKey,
      dayNumber: String(dayNum).padStart(2, '0'),
      weekdayShort: WEEKDAY_SHORT_PT[dow] ?? '',
      weekdayInitial: WEEKDAY_INITIAL_PT[dow] ?? '',
      monthShort: MONTH_SHORT_PT[monthIdx] ?? '',
      isFirstOfMonth: dayNum === 1,
      isWeekend: dow === 0 || dow === 6,
      isToday: dateKey === todayKey,
    });
  }

  let periodLabel = '';
  const firstDay = days[0];
  const lastDay = days[days.length - 1];
  if (firstDay && lastDay) {
    const firstParts = parseDateKeyParts(firstDay.dateKey);
    const lastParts = parseDateKeyParts(lastDay.dateKey);
    if (zoom === 'month' && firstParts) {
      const monthName = MONTH_LONG_PT[firstParts.month - 1] ?? '';
      periodLabel = `${monthName} ${String(firstParts.year)}`;
    } else if (firstParts && lastParts) {
      if (firstParts.year === lastParts.year && firstParts.month === lastParts.month) {
        periodLabel = `${firstDay.dayNumber} – ${lastDay.dayNumber} ${lastDay.monthShort} ${String(lastParts.year)}`;
      } else if (firstParts.year === lastParts.year) {
        periodLabel = `${firstDay.dayNumber} ${firstDay.monthShort} – ${lastDay.dayNumber} ${lastDay.monthShort} ${String(lastParts.year)}`;
      } else {
        periodLabel = `${firstDay.dayNumber} ${firstDay.monthShort} ${String(firstParts.year)} – ${lastDay.dayNumber} ${lastDay.monthShort} ${String(lastParts.year)}`;
      }
    }
  }

  return { days, periodLabel };
}

function packBarsIntoLanes(bars: ReadonlyArray<Omit<TimelineBarItem, 'laneIndex'>>): {
  packed: TimelineBarItem[];
  laneCount: number;
} {
  if (bars.length === 0) {
    return { packed: [], laneCount: 1 };
  }

  const sorted = [...bars].sort(
    (a, b) =>
      a.startIndex - b.startIndex ||
      b.endIndex - b.startIndex - (a.endIndex - a.startIndex) ||
      a.job.position - b.job.position ||
      a.job.createdAt.localeCompare(b.job.createdAt),
  );

  const laneLastEnd: number[] = [];
  const packed: TimelineBarItem[] = [];

  for (const bar of sorted) {
    let assignedLane = -1;
    for (let i = 0; i < laneLastEnd.length; i += 1) {
      const end = laneLastEnd[i];
      if (end !== undefined && end < bar.startIndex) {
        assignedLane = i;
        laneLastEnd[i] = bar.endIndex;
        break;
      }
    }
    if (assignedLane === -1) {
      assignedLane = laneLastEnd.length;
      laneLastEnd.push(bar.endIndex);
    }
    packed.push({ ...bar, laneIndex: assignedLane });
  }

  return {
    packed,
    laneCount: Math.max(1, laneLastEnd.length),
  };
}

interface ScheduledJobEntry {
  job: JobItem;
  group: KanbanGroupInfo;
  rangeStartKey: string;
  rangeEndKey: string;
  dateMode: TimelineBarDateMode;
  isOverdue: boolean;
  visibleBar: Omit<TimelineBarItem, 'laneIndex'> | null;
}

export function buildBoardTimelineData(
  board: BoardDetail,
  users: ReadonlyArray<BoardUserSummary>,
  filters: BoardFiltersState,
  options: {
    anchorDateKey: string;
    zoom: TimelineZoom;
    groupBy: TimelineGroupBy;
    includeAllUsers?: boolean;
    currentUserId?: string | null;
  },
): BoardTimelineData {
  const todayKey = getTodayDateKey();
  const includeAllUsers = options.includeAllUsers ?? true;
  const { days, periodLabel } = buildTimelineWindowDays(
    options.anchorDateKey,
    options.zoom,
    todayKey,
  );
  const windowStartKey = days[0]?.dateKey ?? todayKey;
  const windowEndKey = days[days.length - 1]?.dateKey ?? todayKey;
  const todayIdxRaw = days.findIndex((d) => d.isToday);
  const todayIndex = todayIdxRaw >= 0 ? todayIdxRaw : null;

  const scheduledEntries: ScheduledJobEntry[] = [];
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

      const startKey = extractDateKey(job.startDate);
      const dueKey = extractDateKey(job.dueDate);

      let rangeStartKey: string;
      let rangeEndKey: string;
      let dateMode: TimelineBarDateMode;

      if (startKey && dueKey) {
        rangeStartKey = startKey <= dueKey ? startKey : dueKey;
        rangeEndKey = dueKey >= startKey ? dueKey : startKey;
        dateMode = 'range';
      } else if (dueKey) {
        rangeStartKey = dueKey;
        rangeEndKey = dueKey;
        dateMode = 'due-only';
      } else if (startKey) {
        rangeStartKey = startKey;
        rangeEndKey = startKey;
        dateMode = 'start-only';
      } else {
        unscheduledJobs.push({ job, group: groupInfo });
        continue;
      }

      const isOverdue =
        !isJobStatusDone(job.status, board.labels) && dueKey !== null && dueKey < todayKey;
      const dist = Math.abs(diffDateKeys(windowStartKey, rangeStartKey));
      if (dist < nearestDistance) {
        nearestDistance = dist;
        nearestScheduledDateKey = rangeStartKey;
      }

      let visibleBar: Omit<TimelineBarItem, 'laneIndex'> | null = null;
      if (rangeEndKey >= windowStartKey && rangeStartKey <= windowEndKey) {
        const clippedLeft = rangeStartKey < windowStartKey;
        const clippedRight = rangeEndKey > windowEndKey;
        const startIndex = Math.max(0, diffDateKeys(windowStartKey, rangeStartKey));
        const endIndex = Math.min(days.length - 1, diffDateKeys(windowStartKey, rangeEndKey));

        visibleBar = {
          job,
          group: groupInfo,
          startIndex,
          endIndex,
          clippedLeft,
          clippedRight,
          rangeStartKey,
          rangeEndKey,
          dateMode,
          isOverdue,
        };
        visibleScheduledJobs += 1;
      }

      scheduledEntries.push({
        job,
        group: groupInfo,
        rangeStartKey,
        rangeEndKey,
        dateMode,
        isOverdue,
        visibleBar,
      });
    }
  }

  const filtersActive = hasActiveFilters(filters);
  const rows: TimelineRow[] = [];

  if (options.groupBy === 'group') {
    for (const group of board.groups) {
      const entries = scheduledEntries.filter((entry) => entry.group.id === group.id);
      if (filtersActive && entries.length === 0) continue;

      const rawBars = entries
        .map((e) => e.visibleBar)
        .filter((b): b is Omit<TimelineBarItem, 'laneIndex'> => b !== null);
      const { packed, laneCount } = packBarsIntoLanes(rawBars);

      rows.push({
        key: `group:${group.id}`,
        kind: 'group',
        label: group.name,
        color: group.color,
        user: null,
        groupId: group.id,
        bars: packed,
        laneCount,
        jobsInPeriodCount: packed.length,
        totalScheduledCount: entries.length,
      });
    }
  } else {
    // groupBy === 'assignee'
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

    const entriesByUserId = new Map<string, ScheduledJobEntry[]>();
    const unassignedEntries: ScheduledJobEntry[] = [];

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

    const sortedUsers = Array.from(userMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'pt-BR'),
    );

    const specificAssigneeId =
      filters.assigneeId !== 'ALL' && filters.assigneeId !== 'UNASSIGNED'
        ? filters.assigneeId
        : null;

    if (filters.assigneeId !== 'UNASSIGNED') {
      for (const user of sortedUsers) {
        if (specificAssigneeId && user.id !== specificAssigneeId) continue;
        const entries = entriesByUserId.get(user.id) ?? [];
        const hasVisibleJobs = entries.length > 0;
        const isCurrentUserRow =
          options.currentUserId !== undefined &&
          options.currentUserId !== null &&
          user.id === options.currentUserId;

        if (filtersActive && !specificAssigneeId && !hasVisibleJobs) continue;
        if (!includeAllUsers && !hasVisibleJobs && !isCurrentUserRow) continue;

        const rawBars = entries
          .map((e) => e.visibleBar)
          .filter((b): b is Omit<TimelineBarItem, 'laneIndex'> => b !== null);
        const { packed, laneCount } = packBarsIntoLanes(rawBars);

        rows.push({
          key: `user:${user.id}`,
          kind: 'user',
          label: user.name,
          color: getAvatarAccentColor(user.id),
          user,
          groupId: null,
          bars: packed,
          laneCount,
          jobsInPeriodCount: packed.length,
          totalScheduledCount: entries.length,
        });
      }
    }

    const hasUnassignedScheduled = unassignedEntries.length > 0;
    const hasUnassignedInBoard = board.groups.some((g) =>
      g.jobs.some((j) => j.assignees.length === 0 && matchesJobFilters(j, filters)),
    );

    if (
      filters.assigneeId === 'UNASSIGNED' ||
      (filters.assigneeId === 'ALL' &&
        (hasUnassignedScheduled || (!filtersActive && hasUnassignedInBoard)))
    ) {
      const rawBars = unassignedEntries
        .map((e) => e.visibleBar)
        .filter((b): b is Omit<TimelineBarItem, 'laneIndex'> => b !== null);
      const { packed, laneCount } = packBarsIntoLanes(rawBars);

      rows.push({
        key: 'user:unassigned',
        kind: 'unassigned',
        label: 'Sem responsável',
        color: '#64748B',
        user: null,
        groupId: null,
        bars: packed,
        laneCount,
        jobsInPeriodCount: packed.length,
        totalScheduledCount: unassignedEntries.length,
      });
    }
  }

  return {
    days,
    periodLabel,
    windowStartKey,
    windowEndKey,
    todayIndex,
    rows,
    unscheduledJobs,
    totalFilteredJobs,
    totalScheduledJobs: scheduledEntries.length,
    visibleScheduledJobs,
    nearestScheduledDateKey,
  };
}
