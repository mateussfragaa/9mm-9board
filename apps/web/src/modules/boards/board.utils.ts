import {
  DEFAULT_BOARD_LABELS,
  JOB_PRIORITY_META,
  JOB_STATUS_META,
  type BoardDetail,
  type BoardLabelItem,
  type BoardLabelKind,
  type DefaultJobPriority,
  type DefaultJobStatus,
  type JobItem,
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

export function sortJobsByPosition<T extends { position: number; createdAt: string }>(
  jobs: ReadonlyArray<T>,
): T[] {
  return [...jobs].sort(
    (a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt),
  );
}
