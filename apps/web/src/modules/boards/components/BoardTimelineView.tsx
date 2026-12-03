import type { BoardDetail, BoardUserSummary, JobItem } from '@9board/shared';
import {
  AlertTriangle,
  Calendar,
  CalendarOff,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  GripVertical,
  Layers,
  Lock,
  RotateCcw,
  SearchX,
  UserX,
  Users,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  buildBoardTimelineData,
  diffDateKeys,
  formatDateKeyFull,
  formatDateKeyShort,
  getBoardLabelsByKind,
  getMonthStartDateKey,
  getTodayDateKey,
  hasActiveFilters,
  resolveLabelMeta,
  shiftDateKey,
  shiftMonthDateKey,
  toDueDateIso,
  type BoardFiltersState,
  type KanbanGroupInfo,
  type TimelineBarItem,
  type TimelineGroupBy,
  type TimelineRow,
  type TimelineZoom,
} from '../board.utils';
import type { JobUpdatePatch } from './JobRow';
import { AssigneeAvatarGroup, UserAvatar } from './UserAvatar';

interface BoardTimelineViewProps {
  board: BoardDetail;
  users: BoardUserSummary[];
  filters: BoardFiltersState;
  canManageStructure: boolean;
  currentUserId: string | null;
  onClearFilters: () => void;
  onOpenJobDetails: (job: JobItem) => void;
  onUpdateJob: (jobId: string, patch: JobUpdatePatch) => void;
  onToast?: (type: 'error' | 'success', message: string) => void;
}

interface HoveredBarState {
  bar: TimelineBarItem;
  rect: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
  };
}

type TimelineDragSession =
  | {
      mode: 'move';
      jobId: string;
      bar: TimelineBarItem;
      initialRowKey: string;
      grabDayIndex: number;
      startClientX: number;
      startClientY: number;
      currentClientX: number;
      currentClientY: number;
      activated: boolean;
    }
  | {
      mode: 'resize-start' | 'resize-end';
      jobId: string;
      bar: TimelineBarItem;
      initialRowKey: string;
      startClientX: number;
      startClientY: number;
      currentClientX: number;
      currentClientY: number;
      activated: boolean;
    }
  | {
      mode: 'schedule-unscheduled';
      job: JobItem;
      group: KanbanGroupInfo;
      startClientX: number;
      startClientY: number;
      currentClientX: number;
      currentClientY: number;
      activated: boolean;
    };

interface TimelineDragPreview {
  targetRow: TimelineRow | null;
  newRangeStartKey: string;
  newRangeEndKey: string;
  visStartIndex: number;
  visEndIndex: number;
  isWithinWindow: boolean;
  clippedLeft: boolean;
  clippedRight: boolean;
  deltaDays: number;
  durationDays: number;
  datesChanged: boolean;
  rowChanged: boolean;
  hasChanges: boolean;
  isReassignBlocked: boolean;
  isDropBlocked: boolean;
  blockedMessage: string | null;
}

const ROW_PAD_Y = 10;
const BAR_HEIGHT = 34;
const BAR_GAP = 6;
const MIN_ROW_HEIGHT = 58;

function clampDayIndex(clientX: number, trackRect: DOMRect, totalDays: number): number {
  if (totalDays <= 0 || trackRect.width <= 0) return 0;
  const dayWidth = trackRect.width / totalDays;
  const rawIndex = Math.floor((clientX - trackRect.left) / dayWidth);
  return Math.max(0, Math.min(totalDays - 1, rawIndex));
}

function findRowAtClientY(
  clientY: number,
  rows: ReadonlyArray<TimelineRow>,
  rowElMap: Map<string, HTMLDivElement>,
): TimelineRow | null {
  for (const row of rows) {
    const el = rowElMap.get(row.key);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (clientY >= rect.top && clientY <= rect.bottom) {
      return row;
    }
  }
  return null;
}

function computeTimelineDragPreview(params: {
  drag: TimelineDragSession;
  rows: ReadonlyArray<TimelineRow>;
  days: ReadonlyArray<{ dateKey: string }>;
  windowStartKey: string;
  windowEndKey: string;
  groupBy: TimelineGroupBy;
  canManageStructure: boolean;
  currentUserId: string | null;
  trackRect: DOMRect | null;
  containerRect: DOMRect | null;
  stickyRight: number;
  rowElMap: Map<string, HTMLDivElement>;
}): TimelineDragPreview | null {
  const {
    drag,
    rows,
    days,
    windowStartKey,
    windowEndKey,
    groupBy,
    canManageStructure,
    currentUserId,
    trackRect,
    containerRect,
    stickyRight,
    rowElMap,
  } = params;

  const totalDays = days.length;
  if (!drag.activated || totalDays === 0 || !trackRect || trackRect.width <= 0) {
    return null;
  }

  if (drag.mode === 'schedule-unscheduled') {
    const isOverTrackX =
      containerRect !== null &&
      drag.currentClientX >= Math.max(trackRect.left, stickyRight) &&
      drag.currentClientX <= Math.min(trackRect.right, containerRect.right);

    const hoveredRow = findRowAtClientY(drag.currentClientY, rows, rowElMap);
    if (!isOverTrackX || !hoveredRow) {
      return {
        targetRow: null,
        newRangeStartKey: windowStartKey,
        newRangeEndKey: windowStartKey,
        visStartIndex: 0,
        visEndIndex: 0,
        isWithinWindow: false,
        clippedLeft: false,
        clippedRight: false,
        deltaDays: 0,
        durationDays: 1,
        datesChanged: false,
        rowChanged: false,
        hasChanges: false,
        isReassignBlocked: false,
        isDropBlocked: false,
        blockedMessage: null,
      };
    }

    const dayIdx = clampDayIndex(drag.currentClientX, trackRect, totalDays);
    const dateKey = days[dayIdx]?.dateKey ?? windowStartKey;
    const rowAssigneeId = hoveredRow.kind === 'user' ? (hoveredRow.user?.id ?? null) : null;
    const isAlreadyAssignedToRow =
      hoveredRow.kind === 'user' &&
      rowAssigneeId !== null &&
      drag.job.assignees.some((a) => a.id === rowAssigneeId);
    const isUnassignedMatch = hoveredRow.kind === 'unassigned' && drag.job.assignees.length === 0;
    const assigneeDiffers = groupBy === 'assignee' && !isAlreadyAssignedToRow && !isUnassignedMatch;
    const isSelfAssignFromNull =
      groupBy === 'assignee' &&
      drag.job.assignees.length === 0 &&
      currentUserId !== null &&
      rowAssigneeId === currentUserId;
    const isDropBlocked = !canManageStructure && assigneeDiffers && !isSelfAssignFromNull;

    return {
      targetRow: hoveredRow,
      newRangeStartKey: dateKey,
      newRangeEndKey: dateKey,
      visStartIndex: dayIdx,
      visEndIndex: dayIdx,
      isWithinWindow: true,
      clippedLeft: false,
      clippedRight: false,
      deltaDays: 0,
      durationDays: 1,
      datesChanged: true,
      rowChanged: true,
      hasChanges: !isDropBlocked,
      isReassignBlocked: false,
      isDropBlocked,
      blockedMessage: isDropBlocked
        ? 'Apenas administradores e gestores podem atribuir a outro responsável'
        : null,
    };
  }

  const initialRow = rows.find((r) => r.key === drag.initialRowKey) ?? null;
  const hoverDayIndex = clampDayIndex(drag.currentClientX, trackRect, totalDays);

  if (drag.mode === 'move') {
    const deltaDays = hoverDayIndex - drag.grabDayIndex;
    const newRangeStartKey = shiftDateKey(drag.bar.rangeStartKey, deltaDays);
    const newRangeEndKey = shiftDateKey(drag.bar.rangeEndKey, deltaDays);

    const hoveredRow = findRowAtClientY(drag.currentClientY, rows, rowElMap) ?? initialRow;
    const wantsReassignUser =
      groupBy === 'assignee' && hoveredRow !== null && hoveredRow.key !== drag.initialRowKey;
    const isReassignBlocked = wantsReassignUser && !canManageStructure;
    const effectiveTargetRow = isReassignBlocked ? initialRow : hoveredRow;

    const isWithinWindow = newRangeEndKey >= windowStartKey && newRangeStartKey <= windowEndKey;
    const visStartIndex = Math.max(0, diffDateKeys(windowStartKey, newRangeStartKey));
    const visEndIndex = Math.min(totalDays - 1, diffDateKeys(windowStartKey, newRangeEndKey));
    const datesChanged = deltaDays !== 0;
    const rowChanged = effectiveTargetRow !== null && effectiveTargetRow.key !== drag.initialRowKey;

    return {
      targetRow: effectiveTargetRow,
      newRangeStartKey,
      newRangeEndKey,
      visStartIndex,
      visEndIndex,
      isWithinWindow,
      clippedLeft: newRangeStartKey < windowStartKey,
      clippedRight: newRangeEndKey > windowEndKey,
      deltaDays,
      durationDays: diffDateKeys(newRangeStartKey, newRangeEndKey) + 1,
      datesChanged,
      rowChanged,
      hasChanges: datesChanged || rowChanged,
      isReassignBlocked,
      isDropBlocked: false,
      blockedMessage: isReassignBlocked ? 'Reatribuição de responsável restrita a gestores' : null,
    };
  }

  const targetKey = days[hoverDayIndex]?.dateKey ?? drag.bar.rangeStartKey;

  if (drag.mode === 'resize-start') {
    const newRangeStartKey = targetKey <= drag.bar.rangeEndKey ? targetKey : drag.bar.rangeEndKey;
    const newRangeEndKey = drag.bar.rangeEndKey;
    const isWithinWindow = newRangeEndKey >= windowStartKey && newRangeStartKey <= windowEndKey;
    const visStartIndex = Math.max(0, diffDateKeys(windowStartKey, newRangeStartKey));
    const visEndIndex = Math.min(totalDays - 1, diffDateKeys(windowStartKey, newRangeEndKey));
    const deltaDays = diffDateKeys(drag.bar.rangeStartKey, newRangeStartKey);

    return {
      targetRow: initialRow,
      newRangeStartKey,
      newRangeEndKey,
      visStartIndex,
      visEndIndex,
      isWithinWindow,
      clippedLeft: newRangeStartKey < windowStartKey,
      clippedRight: newRangeEndKey > windowEndKey,
      deltaDays,
      durationDays: diffDateKeys(newRangeStartKey, newRangeEndKey) + 1,
      datesChanged: newRangeStartKey !== drag.bar.rangeStartKey,
      rowChanged: false,
      hasChanges: newRangeStartKey !== drag.bar.rangeStartKey,
      isReassignBlocked: false,
      isDropBlocked: false,
      blockedMessage: null,
    };
  }

  // drag.mode === 'resize-end'
  const newRangeStartKey = drag.bar.rangeStartKey;
  const newRangeEndKey = targetKey >= drag.bar.rangeStartKey ? targetKey : drag.bar.rangeStartKey;
  const isWithinWindow = newRangeEndKey >= windowStartKey && newRangeStartKey <= windowEndKey;
  const visStartIndex = Math.max(0, diffDateKeys(windowStartKey, newRangeStartKey));
  const visEndIndex = Math.min(totalDays - 1, diffDateKeys(windowStartKey, newRangeEndKey));
  const deltaDays = diffDateKeys(drag.bar.rangeEndKey, newRangeEndKey);

  return {
    targetRow: initialRow,
    newRangeStartKey,
    newRangeEndKey,
    visStartIndex,
    visEndIndex,
    isWithinWindow,
    clippedLeft: newRangeStartKey < windowStartKey,
    clippedRight: newRangeEndKey > windowEndKey,
    deltaDays,
    durationDays: diffDateKeys(newRangeStartKey, newRangeEndKey) + 1,
    datesChanged: newRangeEndKey !== drag.bar.rangeEndKey,
    rowChanged: false,
    hasChanges: newRangeEndKey !== drag.bar.rangeEndKey,
    isReassignBlocked: false,
    isDropBlocked: false,
    blockedMessage: null,
  };
}

function getBarTooltipTitle(bar: TimelineBarItem, board: BoardDetail): string {
  const statusLabel = resolveLabelMeta(board.labels, 'STATUS', bar.job.status).label;
  const priorityLabel = resolveLabelMeta(board.labels, 'PRIORITY', bar.job.priority).label;
  const dateInfo =
    bar.dateMode === 'range'
      ? `${formatDateKeyFull(bar.rangeStartKey)} – ${formatDateKeyFull(bar.rangeEndKey)}`
      : bar.dateMode === 'due-only'
        ? `Prazo: ${formatDateKeyFull(bar.rangeEndKey)}`
        : `Início: ${formatDateKeyFull(bar.rangeStartKey)}`;

  return `${bar.job.title} | ${statusLabel} | Prioridade: ${priorityLabel} | ${dateInfo}${
    bar.isOverdue ? ' (Atrasado)' : ''
  }`;
}

function TimelineBarTooltip({ hovered, board }: { hovered: HoveredBarState; board: BoardDetail }) {
  const { bar, rect } = hovered;
  const statusMeta = resolveLabelMeta(board.labels, 'STATUS', bar.job.status);
  const priorityMeta = resolveLabelMeta(board.labels, 'PRIORITY', bar.job.priority);

  const tooltipWidth = 288;
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;

  const centeredLeft = rect.left + rect.width / 2 - tooltipWidth / 2;
  const left = Math.max(12, Math.min(centeredLeft, viewportWidth - tooltipWidth - 12));

  const placeAbove = rect.top > 180 || rect.bottom + 170 > viewportHeight;
  const top = placeAbove ? Math.max(12, rect.top - 8) : rect.bottom + 8;

  return createPortal(
    <div
      role="tooltip"
      style={{
        left: `${String(left)}px`,
        top: `${String(top)}px`,
        width: `${String(tooltipWidth)}px`,
        transform: placeAbove ? 'translateY(-100%)' : undefined,
      }}
      className="pointer-events-none fixed z-50 rounded-xl border border-[#26292E] bg-[#16181A]/98 p-3 shadow-2xl ring-1 ring-black/60 backdrop-blur-sm"
    >
      <div className="space-y-2">
        {/* Group & Overdue */}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1.5 text-[10px] font-semibold tracking-wide text-[#9CA3AF] uppercase">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: bar.group.color }}
            />
            <span className="truncate">{bar.group.name}</span>
          </span>

          {bar.isOverdue && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E2445C]/45 bg-[#E2445C]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#FCA5A5]">
              <AlertTriangle className="h-2.5 w-2.5" />
              Atrasado
            </span>
          )}
        </div>

        {/* Full Title */}
        <p className="text-xs leading-snug font-semibold text-[#F3F4F6]">{bar.job.title}</p>

        {/* Status & Priority */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            style={{
              backgroundColor: `${statusMeta.color}20`,
              borderColor: `${statusMeta.color}55`,
              color: statusMeta.color,
            }}
            className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: statusMeta.color }}
            />
            {statusMeta.label}
          </span>

          <span
            style={{
              backgroundColor: `${priorityMeta.color}1A`,
              borderColor: `${priorityMeta.color}4D`,
              color: priorityMeta.color,
            }}
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
          >
            <Flag className="h-2.5 w-2.5" />
            {priorityMeta.label}
          </span>
        </div>

        {/* Dates & Assignee */}
        <div className="space-y-1 border-t border-[#26292E] pt-2 text-[11px] text-[#9CA3AF]">
          <div className="flex items-center justify-between gap-2 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3 w-3 text-[#6B7280]" />
              {bar.dateMode === 'range' ? (
                <span>
                  {formatDateKeyFull(bar.rangeStartKey)} → {formatDateKeyFull(bar.rangeEndKey)}
                </span>
              ) : bar.dateMode === 'due-only' ? (
                <span>Prazo: {formatDateKeyFull(bar.rangeEndKey)} (1 dia)</span>
              ) : (
                <span>Início: {formatDateKeyFull(bar.rangeStartKey)} (1 dia)</span>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            {bar.job.assignees.length > 0 ? (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-[#D1D5DB]">
                <AssigneeAvatarGroup assignees={bar.job.assignees} size="xs" />
                <span className="truncate">{bar.job.assignees.map((a) => a.name).join(', ')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#6B7280] italic">
                <UserX className="h-3 w-3" />
                Sem responsável
              </span>
            )}

            <span className="shrink-0 text-[10px] text-[#6B7280]">Clique ou arraste</span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function TimelineDragFloatingHud({
  drag,
  preview,
}: {
  drag: TimelineDragSession;
  preview: TimelineDragPreview | null;
}) {
  if (!drag.activated || typeof document === 'undefined') return null;

  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;

  if (drag.mode === 'schedule-unscheduled') {
    const left = Math.min(drag.currentClientX + 14, viewportWidth - 250);
    const top = Math.min(drag.currentClientY + 14, viewportHeight - 100);

    return createPortal(
      <div
        style={{
          left: `${String(Math.max(12, left))}px`,
          top: `${String(Math.max(12, top))}px`,
          borderLeftColor: drag.group.color,
        }}
        className={`pointer-events-none fixed z-50 w-[236px] rounded-xl border border-l-[3px] bg-[#16181A]/95 p-2.5 shadow-2xl ring-1 ring-black/60 backdrop-blur-sm ${
          preview?.isDropBlocked
            ? 'border-[#EF4444]/80'
            : preview?.targetRow
              ? 'border-[#FACC15]'
              : 'border-[#3A3F47]'
        }`}
      >
        <p className="truncate text-[10px] font-semibold tracking-wide text-[#9CA3AF] uppercase">
          {drag.group.name}
        </p>
        <p className="mt-0.5 truncate text-xs font-semibold text-[#F3F4F6]">{drag.job.title}</p>
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] tabular-nums">
          {preview?.isDropBlocked ? (
            <span className="inline-flex items-center gap-1 font-medium text-[#FCA5A5]">
              <Lock className="h-3 w-3 shrink-0" />
              <span className="truncate">Reatribuição restrita a gestores</span>
            </span>
          ) : preview?.targetRow ? (
            <span className="inline-flex items-center gap-1 font-semibold text-[#FACC15]">
              <Calendar className="h-3 w-3 shrink-0" />
              <span>
                Agendar {formatDateKeyShort(preview.newRangeStartKey)} · {preview.targetRow.label}
              </span>
            </span>
          ) : (
            <span className="text-[#9CA3AF]">Solte sobre um dia na grade</span>
          )}
        </div>
      </div>,
      document.body,
    );
  }

  if (!preview) return null;

  const isSingleDay = preview.newRangeStartKey === preview.newRangeEndKey;
  const dateText = isSingleDay
    ? formatDateKeyShort(preview.newRangeStartKey)
    : `${formatDateKeyShort(preview.newRangeStartKey)} → ${formatDateKeyShort(preview.newRangeEndKey)}`;

  const deltaLabel =
    preview.deltaDays !== 0
      ? `${preview.deltaDays > 0 ? '+' : ''}${String(preview.deltaDays)}d`
      : null;

  const left = Math.min(drag.currentClientX + 14, viewportWidth - 290);
  const top = Math.max(12, drag.currentClientY - 46);

  return createPortal(
    <div
      style={{
        left: `${String(Math.max(12, left))}px`,
        top: `${String(top)}px`,
      }}
      className="pointer-events-none fixed z-50 flex flex-col gap-1 rounded-xl border border-[#FACC15]/70 bg-[#121417]/95 px-3 py-2 text-xs shadow-2xl ring-1 ring-black/60 backdrop-blur-sm"
    >
      <div className="flex items-center gap-2 tabular-nums">
        <Calendar className="h-3.5 w-3.5 shrink-0 text-[#FACC15]" />
        <span className="font-semibold text-[#F3F4F6]">{dateText}</span>
        <span className="rounded border border-[#26292E] bg-[#1D2024] px-1.5 py-0.5 text-[10px] font-semibold text-[#D1D5DB]">
          {preview.durationDays} {preview.durationDays === 1 ? 'dia' : 'dias'}
        </span>
        {deltaLabel && (
          <span className="rounded bg-[#FACC15]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FACC15]">
            {deltaLabel}
          </span>
        )}
      </div>

      {preview.rowChanged && preview.targetRow && (
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#60A5FA]">
          <span>→ {preview.targetRow.label}</span>
        </div>
      )}

      {preview.isReassignBlocked && preview.blockedMessage && (
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#FCD34D]">
          <Lock className="h-3 w-3 shrink-0" />
          <span>{preview.blockedMessage}</span>
        </div>
      )}
    </div>,
    document.body,
  );
}

export function BoardTimelineView({
  board,
  users,
  filters,
  canManageStructure,
  currentUserId,
  onClearFilters,
  onOpenJobDetails,
  onUpdateJob,
  onToast,
}: BoardTimelineViewProps) {
  const [zoom, setZoom] = useState<TimelineZoom>('2weeks');
  const [groupBy, setGroupBy] = useState<TimelineGroupBy>('assignee');
  const [anchorDateKey, setAnchorDateKey] = useState<string>(() => getTodayDateKey());
  const [isUnscheduledOpen, setIsUnscheduledOpen] = useState(true);
  const [hoveredBar, setHoveredBar] = useState<HoveredBarState | null>(null);
  const [dragSession, setDragSession] = useState<TimelineDragSession | null>(null);
  const [, setScrollLayoutTick] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const headerTrackRef = useRef<HTMLDivElement | null>(null);
  const todayCellRef = useRef<HTMLDivElement | null>(null);
  const leftStickyRef = useRef<HTMLDivElement | null>(null);
  const rowElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingCenterTodayRef = useRef(true);
  const dragSessionRef = useRef<TimelineDragSession | null>(null);
  const suppressNextClickRef = useRef(false);

  const timeline = useMemo(
    () =>
      buildBoardTimelineData(board, users, filters, {
        anchorDateKey,
        zoom,
        groupBy,
        includeAllUsers: canManageStructure,
        currentUserId,
      }),
    [board, users, filters, anchorDateKey, zoom, groupBy, canManageStructure, currentUserId],
  );

  const statusLabels = useMemo(() => getBoardLabelsByKind(board.labels, 'STATUS'), [board.labels]);

  const setRowRef = useCallback((rowKey: string, el: HTMLDivElement | null) => {
    if (el) {
      rowElementsRef.current.set(rowKey, el);
    } else {
      rowElementsRef.current.delete(rowKey);
    }
  }, []);

  const centerOnTodayColumn = useCallback(() => {
    const container = scrollContainerRef.current;
    const todayEl = todayCellRef.current;
    if (!container || !todayEl) return;

    const stickyWidth = leftStickyRef.current?.offsetWidth ?? 248;
    const availableWidth = container.clientWidth - stickyWidth;
    if (availableWidth <= 0) return;

    const containerRect = container.getBoundingClientRect();
    const todayRect = todayEl.getBoundingClientRect();
    const visibleCenterX = containerRect.left + stickyWidth + availableWidth / 2;
    const todayCenterX = todayRect.left + todayRect.width / 2;
    const targetScrollLeft = container.scrollLeft + (todayCenterX - visibleCenterX);

    container.scrollTo({
      left: Math.max(0, targetScrollLeft),
      behavior: 'smooth',
    });
  }, []);

  useEffect(() => {
    if (!pendingCenterTodayRef.current) return;
    if (timeline.todayIndex === null) {
      pendingCenterTodayRef.current = false;
      return;
    }
    pendingCenterTodayRef.current = false;
    const rafId = window.requestAnimationFrame(() => {
      centerOnTodayColumn();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [anchorDateKey, timeline.todayIndex, zoom, centerOnTodayColumn]);

  // Clear floating tooltip on scroll or window blur
  useEffect(() => {
    function clearTooltip() {
      setHoveredBar(null);
    }
    window.addEventListener('scroll', clearTooltip, true);
    window.addEventListener('blur', clearTooltip);
    return () => {
      window.removeEventListener('scroll', clearTooltip, true);
      window.removeEventListener('blur', clearTooltip);
    };
  }, []);

  const computeCurrentPreview = useCallback(
    (session: TimelineDragSession): TimelineDragPreview | null => {
      const trackRect = headerTrackRef.current?.getBoundingClientRect() ?? null;
      const containerRect = scrollContainerRef.current?.getBoundingClientRect() ?? null;
      const stickyRight =
        leftStickyRef.current?.getBoundingClientRect().right ?? trackRect?.left ?? 0;

      return computeTimelineDragPreview({
        drag: session,
        rows: timeline.rows,
        days: timeline.days,
        windowStartKey: timeline.windowStartKey,
        windowEndKey: timeline.windowEndKey,
        groupBy,
        canManageStructure,
        currentUserId,
        trackRect,
        containerRect,
        stickyRight,
        rowElMap: rowElementsRef.current,
      });
    },
    [
      timeline.rows,
      timeline.days,
      timeline.windowStartKey,
      timeline.windowEndKey,
      groupBy,
      canManageStructure,
      currentUserId,
    ],
  );

  const commitDragResult = useCallback(
    (session: TimelineDragSession, preview: TimelineDragPreview | null) => {
      if (!session.activated || !preview) return;

      if (session.mode === 'schedule-unscheduled') {
        if (preview.isDropBlocked) {
          onToast?.(
            'error',
            'Apenas administradores e gestores podem atribuir jobs a outro responsável.',
          );
          return;
        }
        if (!preview.targetRow || !preview.hasChanges) return;

        const isoDate = toDueDateIso(preview.newRangeStartKey);
        const patch: JobUpdatePatch = {
          startDate: isoDate,
          dueDate: isoDate,
        };

        if (groupBy === 'assignee') {
          if (
            preview.targetRow.kind === 'user' &&
            preview.targetRow.user &&
            !session.job.assignees.some((a) => a.id === preview.targetRow?.user?.id)
          ) {
            const targetUser = preview.targetRow.user;
            patch.assigneeIds = [targetUser.id];
            patch.assignees = [targetUser];
          } else if (preview.targetRow.kind === 'unassigned' && session.job.assignees.length > 0) {
            patch.assigneeIds = [];
            patch.assignees = [];
          }
        } else if (preview.targetRow.groupId && preview.targetRow.groupId !== session.group.id) {
          patch.groupId = preview.targetRow.groupId;
        }

        onUpdateJob(session.job.id, patch);
        return;
      }

      if (session.mode === 'move' && preview.isReassignBlocked && !preview.datesChanged) {
        onToast?.(
          'error',
          'Apenas administradores e gestores podem reatribuir o responsável do job.',
        );
        return;
      }

      if (!preview.hasChanges) return;

      const patch: JobUpdatePatch = {};

      if (session.mode === 'move') {
        if (preview.datesChanged) {
          if (session.bar.dateMode === 'range') {
            patch.startDate = toDueDateIso(preview.newRangeStartKey);
            patch.dueDate = toDueDateIso(preview.newRangeEndKey);
          } else if (session.bar.dateMode === 'due-only') {
            patch.dueDate = toDueDateIso(preview.newRangeEndKey);
          } else {
            patch.startDate = toDueDateIso(preview.newRangeStartKey);
          }
        }

        if (preview.rowChanged && preview.targetRow) {
          if (groupBy === 'assignee') {
            if (preview.targetRow.kind === 'user' && preview.targetRow.user) {
              const targetUser = preview.targetRow.user;
              const sourceUserId = session.initialRowKey.startsWith('user:')
                ? session.initialRowKey.slice(5)
                : null;
              const withoutSource =
                sourceUserId && sourceUserId !== 'unassigned'
                  ? session.bar.job.assignees.filter((a) => a.id !== sourceUserId)
                  : session.bar.job.assignees;
              const nextAssignees = withoutSource.some((a) => a.id === targetUser.id)
                ? withoutSource
                : [...withoutSource, targetUser];
              patch.assigneeIds = nextAssignees.map((u) => u.id);
              patch.assignees = nextAssignees;
            } else if (preview.targetRow.kind === 'unassigned') {
              patch.assigneeIds = [];
              patch.assignees = [];
            }
          } else if (preview.targetRow.groupId) {
            patch.groupId = preview.targetRow.groupId;
          }
        }
      } else if (session.mode === 'resize-start') {
        patch.startDate = toDueDateIso(preview.newRangeStartKey);
        if (session.bar.dateMode === 'start-only') {
          patch.dueDate = toDueDateIso(preview.newRangeEndKey);
        }
      } else {
        patch.dueDate = toDueDateIso(preview.newRangeEndKey);
        if (session.bar.dateMode === 'due-only') {
          patch.startDate = toDueDateIso(preview.newRangeStartKey);
        }
      }

      if (Object.keys(patch).length > 0) {
        onUpdateJob(session.jobId, patch);
      }
    },
    [groupBy, onToast, onUpdateJob],
  );

  const isTrackingPointer = dragSession !== null;
  const isActivatedDrag = dragSession?.activated ?? false;
  const dragMode = dragSession?.mode ?? null;

  // Manage cursor appearance while dragging
  useEffect(() => {
    if (!isActivatedDrag || !dragMode) return;
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor =
      dragMode === 'resize-start' || dragMode === 'resize-end' ? 'ew-resize' : 'grabbing';
    return () => {
      document.body.style.cursor = prevCursor;
    };
  }, [isActivatedDrag, dragMode]);

  // Auto-scroll container horizontally & window vertically while dragging near edges
  useEffect(() => {
    if (!isActivatedDrag) return;
    let rafId = 0;

    function tick() {
      const current = dragSessionRef.current;
      if (!current?.activated) return;

      let scrolled = false;
      const container = scrollContainerRef.current;
      if (container) {
        const containerRect = container.getBoundingClientRect();
        const stickyRight =
          leftStickyRef.current?.getBoundingClientRect().right ?? containerRect.left;
        const edgeThreshold = 40;
        if (
          current.currentClientX > stickyRight &&
          current.currentClientX < stickyRight + edgeThreshold &&
          container.scrollLeft > 0
        ) {
          container.scrollLeft -= 10;
          scrolled = true;
        } else if (
          current.currentClientX > containerRect.right - edgeThreshold &&
          current.currentClientX <= containerRect.right + 40 &&
          container.scrollLeft + container.clientWidth < container.scrollWidth
        ) {
          container.scrollLeft += 10;
          scrolled = true;
        }
      }

      if (current.currentClientY < 72 && window.scrollY > 0) {
        window.scrollBy(0, -12);
        scrolled = true;
      } else if (current.currentClientY > window.innerHeight - 64) {
        window.scrollBy(0, 12);
        scrolled = true;
      }

      if (scrolled) {
        setScrollLayoutTick((t) => t + 1);
      }
      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isActivatedDrag]);

  // Global pointer tracking for move, resize, and unscheduled drag
  useEffect(() => {
    if (!isTrackingPointer) return;

    function finishSession(commit: boolean) {
      const current = dragSessionRef.current;
      dragSessionRef.current = null;
      setDragSession(null);

      if (!current?.activated) return;

      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 0);

      if (commit) {
        const preview = computeCurrentPreview(current);
        commitDragResult(current, preview);
      }
    }

    function handlePointerMove(e: PointerEvent) {
      const current = dragSessionRef.current;
      if (!current) return;

      const dx = e.clientX - current.startClientX;
      const dy = e.clientY - current.startClientY;
      const threshold = current.mode === 'resize-start' || current.mode === 'resize-end' ? 3 : 5;
      const activated = current.activated || Math.hypot(dx, dy) >= threshold;

      if (!activated) return;

      if (!current.activated) {
        setHoveredBar(null);
      }

      const updated: TimelineDragSession = {
        ...current,
        currentClientX: e.clientX,
        currentClientY: e.clientY,
        activated: true,
      };
      dragSessionRef.current = updated;
      setDragSession(updated);
    }

    function handlePointerUp() {
      finishSession(true);
    }

    function handlePointerCancel() {
      finishSession(false);
    }

    function handleKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishSession(false);
      }
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isTrackingPointer, computeCurrentPreview, commitDragResult]);

  const activePreview = dragSession?.activated ? computeCurrentPreview(dragSession) : null;

  function startBarMove(
    e: ReactPointerEvent<HTMLDivElement>,
    bar: TimelineBarItem,
    rowKey: string,
  ) {
    if (e.button !== 0 || bar.job.id.startsWith('temp-')) return;
    const trackRect = headerTrackRef.current?.getBoundingClientRect();
    if (!trackRect || trackRect.width <= 0) return;

    const grabDayIndex = clampDayIndex(e.clientX, trackRect, timeline.days.length);
    const session: TimelineDragSession = {
      mode: 'move',
      jobId: bar.job.id,
      bar,
      initialRowKey: rowKey,
      grabDayIndex,
      startClientX: e.clientX,
      startClientY: e.clientY,
      currentClientX: e.clientX,
      currentClientY: e.clientY,
      activated: false,
    };
    dragSessionRef.current = session;
    setDragSession(session);
  }

  function startBarResize(
    e: ReactPointerEvent<HTMLDivElement>,
    mode: 'resize-start' | 'resize-end',
    bar: TimelineBarItem,
    rowKey: string,
  ) {
    if (e.button !== 0 || bar.job.id.startsWith('temp-')) return;
    e.stopPropagation();
    const session: TimelineDragSession = {
      mode,
      jobId: bar.job.id,
      bar,
      initialRowKey: rowKey,
      startClientX: e.clientX,
      startClientY: e.clientY,
      currentClientX: e.clientX,
      currentClientY: e.clientY,
      activated: false,
    };
    dragSessionRef.current = session;
    setDragSession(session);
  }

  function startUnscheduledDrag(
    e: ReactPointerEvent<HTMLDivElement>,
    job: JobItem,
    group: KanbanGroupInfo,
  ) {
    if (e.button !== 0 || job.id.startsWith('temp-')) return;
    const session: TimelineDragSession = {
      mode: 'schedule-unscheduled',
      job,
      group,
      startClientX: e.clientX,
      startClientY: e.clientY,
      currentClientX: e.clientX,
      currentClientY: e.clientY,
      activated: false,
    };
    dragSessionRef.current = session;
    setDragSession(session);
  }

  function handleBarActivateClick(job: JobItem) {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (job.id.startsWith('temp-')) return;
    setHoveredBar(null);
    onOpenJobDetails(job);
  }

  function handleCardKeyDown(e: ReactKeyboardEvent<HTMLDivElement>, job: JobItem) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleBarActivateClick(job);
    }
  }

  function handlePrevPeriod() {
    setHoveredBar(null);
    setAnchorDateKey((prev) =>
      zoom === 'month' ? shiftMonthDateKey(prev, -1) : shiftDateKey(prev, -7),
    );
  }

  function handleNextPeriod() {
    setHoveredBar(null);
    setAnchorDateKey((prev) =>
      zoom === 'month' ? shiftMonthDateKey(prev, 1) : shiftDateKey(prev, 7),
    );
  }

  function handleGoToday() {
    setHoveredBar(null);
    const todayKey = getTodayDateKey();
    pendingCenterTodayRef.current = true;
    if (anchorDateKey === todayKey && timeline.todayIndex !== null) {
      pendingCenterTodayRef.current = false;
      centerOnTodayColumn();
      return;
    }
    setAnchorDateKey(todayKey);
  }

  function handleChangeZoom(nextZoom: TimelineZoom) {
    if (nextZoom === zoom) return;
    setHoveredBar(null);
    const todayKey = getTodayDateKey();
    if (nextZoom === '2weeks' && anchorDateKey.slice(0, 7) === todayKey.slice(0, 7)) {
      setAnchorDateKey(todayKey);
      pendingCenterTodayRef.current = true;
    } else if (nextZoom === 'month') {
      setAnchorDateKey((prev) => getMonthStartDateKey(prev));
      if (anchorDateKey.slice(0, 7) === todayKey.slice(0, 7)) {
        pendingCenterTodayRef.current = true;
      }
    }
    setZoom(nextZoom);
  }

  function handleJumpToDate(dateKey: string) {
    setHoveredBar(null);
    setAnchorDateKey(zoom === 'month' ? getMonthStartDateKey(dateKey) : dateKey);
  }

  const filtersActive = hasActiveFilters(filters);
  const totalDays = timeline.days.length;
  const dayMinWidthPx = zoom === '2weeks' ? 62 : 38;
  const gridMinWidthPx = totalDays * dayMinWidthPx;
  const todayLineLeftPercent =
    timeline.todayIndex !== null ? ((timeline.todayIndex + 0.5) / totalDays) * 100 : null;

  const draggedBarJobId =
    dragSession?.activated && dragSession.mode !== 'schedule-unscheduled'
      ? dragSession.jobId
      : null;

  const draggedUnscheduledJobId =
    dragSession?.activated && dragSession.mode === 'schedule-unscheduled'
      ? dragSession.job.id
      : null;

  return (
    <div className={`space-y-4 pb-6 ${isActivatedDrag ? 'select-none' : ''}`}>
      {/* Internal Float / Timeline Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#26292E] bg-[#16181A] px-3.5 py-2.5">
        {/* Left: Period Navigation */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#26292E] bg-[#0E1012]">
            <button
              type="button"
              onClick={handlePrevPeriod}
              title={zoom === 'month' ? 'Mês anterior' : 'Semana anterior'}
              className="inline-flex items-center gap-1 border-r border-[#26292E] px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Anterior</span>
            </button>

            <button
              type="button"
              onClick={handleGoToday}
              title="Centralizar na data atual"
              className={`border-r border-[#26292E] px-3 py-1.5 text-xs font-semibold transition-colors ${
                timeline.todayIndex !== null
                  ? 'bg-[#FACC15]/12 text-[#FACC15] hover:bg-[#FACC15]/20'
                  : 'text-[#F3F4F6] hover:bg-[#1D2024] hover:text-[#FACC15]'
              }`}
            >
              Hoje
            </button>

            <button
              type="button"
              onClick={handleNextPeriod}
              title={zoom === 'month' ? 'Próximo mês' : 'Próxima semana'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
            >
              <span className="hidden sm:inline">Próximo</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-[#F3F4F6] tabular-nums">
              {timeline.periodLabel}
            </h2>
            <span className="rounded-md border border-[#26292E] bg-[#0E1012] px-2 py-0.5 text-[11px] font-medium text-[#9CA3AF] tabular-nums">
              {timeline.visibleScheduledJobs}{' '}
              {timeline.visibleScheduledJobs === 1 ? 'alocado' : 'alocados'}
            </span>
          </div>
        </div>

        {/* Right: Scale / Zoom & Group By */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Scale Switcher */}
          <div className="flex items-center gap-1.5">
            <span className="hidden text-[11px] font-medium text-[#6B7280] md:inline">Escala:</span>
            <div
              role="group"
              aria-label="Escala da timeline"
              className="inline-flex rounded-lg border border-[#26292E] bg-[#0E1012] p-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  handleChangeZoom('2weeks');
                }}
                aria-pressed={zoom === '2weeks'}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  zoom === '2weeks'
                    ? 'bg-[#FACC15] font-semibold text-[#0E1012]'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                2 Semanas
              </button>
              <button
                type="button"
                onClick={() => {
                  handleChangeZoom('month');
                }}
                aria-pressed={zoom === 'month'}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  zoom === 'month'
                    ? 'bg-[#FACC15] font-semibold text-[#0E1012]'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                Mês
              </button>
            </div>
          </div>

          {/* Group Rows By Switcher */}
          <div className="flex items-center gap-1.5">
            <span className="hidden text-[11px] font-medium text-[#6B7280] md:inline">
              Agrupar:
            </span>
            <div
              role="group"
              aria-label="Agrupar linhas da timeline"
              className="inline-flex rounded-lg border border-[#26292E] bg-[#0E1012] p-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setGroupBy('assignee');
                }}
                aria-pressed={groupBy === 'assignee'}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  groupBy === 'assignee'
                    ? 'bg-[#1D2024] font-semibold text-[#FACC15] ring-1 ring-[#FACC15]/35'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Responsável</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGroupBy('group');
                }}
                aria-pressed={groupBy === 'group'}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  groupBy === 'group'
                    ? 'bg-[#1D2024] font-semibold text-[#FACC15] ring-1 ring-[#FACC15]/35'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Grupo do Board</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Empty Filter Banner */}
      {filtersActive && timeline.totalFilteredJobs === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#26292E] bg-[#16181A]/80 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#9CA3AF]">
            <SearchX className="h-4 w-4 shrink-0 text-[#6B7280]" />
            <span>Nenhum job corresponde aos filtros ativos nesta Timeline.</span>
          </div>
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1 text-xs font-medium text-[#F3F4F6] hover:border-[#FACC15]/50 hover:text-[#FACC15]"
          >
            <RotateCcw className="h-3 w-3" />
            Limpar filtros
          </button>
        </div>
      )}

      {/* Off-period Hint Banner */}
      {timeline.totalScheduledJobs > 0 &&
        timeline.visibleScheduledJobs === 0 &&
        timeline.nearestScheduledDateKey && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#26292E] bg-[#16181A]/90 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-[#9CA3AF]">
              <Calendar className="h-4 w-4 shrink-0 text-[#FACC15]" />
              <span>
                Nenhum job está alocado neste recorte de datas, mas há{' '}
                <strong className="text-[#F3F4F6] tabular-nums">
                  {timeline.totalScheduledJobs}
                </strong>{' '}
                {timeline.totalScheduledJobs === 1 ? 'job agendado' : 'jobs agendados'} em outro
                período.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (timeline.nearestScheduledDateKey) {
                  handleJumpToDate(timeline.nearestScheduledDateKey);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FACC15]/40 bg-[#FACC15]/10 px-2.5 py-1 text-xs font-semibold text-[#FACC15] transition-colors hover:bg-[#FACC15]/20"
            >
              Ir para {formatDateKeyShort(timeline.nearestScheduledDateKey)}
            </button>
          </div>
        )}

      {/* Main Timeline Grid */}
      <section
        aria-label="Grade da Timeline"
        className="overflow-hidden rounded-xl border border-[#26292E] bg-[#16181A] shadow-sm"
      >
        <div ref={scrollContainerRef} className="overflow-x-auto">
          <div className="w-max min-w-full">
            {/* Grid Header */}
            <div className="flex border-b border-[#26292E] bg-[#121417]">
              {/* Left Sticky Column Header */}
              <div
                ref={leftStickyRef}
                className="sticky left-0 z-30 flex w-[208px] shrink-0 flex-col justify-center border-r border-[#26292E] bg-[#121417] px-3.5 py-2.5 shadow-[4px_0_12px_rgba(0,0,0,0.35)] sm:w-[248px]"
              >
                <span className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                  {groupBy === 'assignee' ? 'Equipe' : 'Grupos do Board'}
                </span>
                <span className="mt-0.5 text-[11px] text-[#9CA3AF] tabular-nums">
                  {timeline.rows.length}{' '}
                  {groupBy === 'assignee'
                    ? timeline.rows.length === 1
                      ? 'membro'
                      : 'membros'
                    : timeline.rows.length === 1
                      ? 'grupo'
                      : 'grupos'}
                </span>
              </div>

              {/* Date Columns Header */}
              <div
                ref={headerTrackRef}
                className="relative grid flex-1"
                style={{
                  minWidth: `${String(gridMinWidthPx)}px`,
                  gridTemplateColumns: `repeat(${String(totalDays)}, minmax(0, 1fr))`,
                }}
              >
                {timeline.days.map((day, idx) => {
                  const isPreviewDay =
                    activePreview !== null &&
                    activePreview.targetRow !== null &&
                    activePreview.isWithinWindow &&
                    !activePreview.isDropBlocked &&
                    idx >= activePreview.visStartIndex &&
                    idx <= activePreview.visEndIndex;

                  return (
                    <div
                      key={day.dateKey}
                      ref={day.isToday ? todayCellRef : undefined}
                      className={`relative flex flex-col items-center justify-center border-r border-[#26292E]/70 px-1 py-2 text-center transition-colors last:border-r-0 ${
                        isPreviewDay
                          ? 'bg-[#FACC15]/18'
                          : day.isToday
                            ? 'bg-[#FACC15]/12'
                            : day.isWeekend
                              ? 'bg-[#0B0C0E]/85'
                              : 'bg-[#121417]'
                      }`}
                    >
                      {(day.isToday || isPreviewDay) && (
                        <span
                          aria-hidden="true"
                          className="absolute top-0 right-0 left-0 h-[2px] bg-[#FACC15]"
                        />
                      )}

                      <span
                        className={`text-[10px] font-semibold tracking-wider uppercase ${
                          day.isToday || isPreviewDay
                            ? 'text-[#FACC15]'
                            : day.isWeekend
                              ? 'text-[#6B7280]'
                              : 'text-[#9CA3AF]'
                        }`}
                      >
                        {zoom === '2weeks' ? day.weekdayShort : day.weekdayInitial}
                      </span>

                      <div className="mt-0.5 flex items-baseline justify-center gap-0.5">
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            day.isToday
                              ? 'rounded bg-[#FACC15] px-1.5 py-0.5 text-[#0E1012]'
                              : isPreviewDay
                                ? 'text-[#FACC15]'
                                : day.isWeekend
                                  ? 'text-[#6B7280]'
                                  : 'text-[#E5E7EB]'
                          }`}
                        >
                          {day.dayNumber}
                        </span>
                        {zoom === '2weeks' && (day.isFirstOfMonth || idx === 0) && (
                          <span className="text-[9px] font-medium text-[#6B7280] uppercase">
                            {day.monthShort}
                          </span>
                        )}
                      </div>

                      {day.isToday && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0 left-1/2 h-1.5 w-1.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-[#FACC15] shadow-[0_0_6px_rgba(250,204,21,0.9)]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Grid Body Rows */}
            {timeline.rows.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <Calendar className="h-7 w-7 text-[#4B5563]" />
                <p className="mt-2.5 text-xs font-semibold text-[#D1D5DB]">
                  Nenhuma linha para exibir neste filtro
                </p>
                <p className="mt-1 max-w-md text-[11px] text-[#6B7280]">
                  Ajuste os filtros na barra superior ou defina datas de início e prazo nos jobs do
                  board.
                </p>
              </div>
            ) : (
              <div className="relative divide-y divide-[#26292E]/80">
                {timeline.rows.map((row) => {
                  const rowHeight = Math.max(
                    MIN_ROW_HEIGHT,
                    ROW_PAD_Y * 2 + row.laneCount * BAR_HEIGHT + (row.laneCount - 1) * BAR_GAP,
                  );

                  const isTargetPreviewRow =
                    activePreview !== null && activePreview.targetRow?.key === row.key;
                  const isRowDropBlocked =
                    activePreview !== null &&
                    activePreview.targetRow?.key === row.key &&
                    activePreview.isDropBlocked;

                  return (
                    <div
                      key={row.key}
                      ref={(el) => {
                        setRowRef(row.key, el);
                      }}
                      className={`group/trow flex transition-colors ${
                        isRowDropBlocked
                          ? 'bg-[#EF4444]/[0.06]'
                          : isTargetPreviewRow
                            ? 'bg-[#FACC15]/[0.05]'
                            : 'hover:bg-[#1A1D22]/45'
                      }`}
                    >
                      {/* Sticky Left Cell */}
                      <div
                        className={`sticky left-0 z-20 flex w-[208px] shrink-0 items-center justify-between gap-2.5 border-r border-[#26292E] px-3.5 py-2.5 shadow-[4px_0_12px_rgba(0,0,0,0.35)] transition-colors sm:w-[248px] ${
                          isRowDropBlocked
                            ? 'bg-[#221518]'
                            : isTargetPreviewRow
                              ? 'bg-[#20221C]'
                              : 'bg-[#16181A] group-hover/trow:bg-[#1B1E23]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {row.kind === 'user' && row.user ? (
                            <UserAvatar
                              id={row.user.id}
                              name={row.user.name}
                              avatarUrl={row.user.avatarUrl}
                              size="sm"
                            />
                          ) : row.kind === 'unassigned' ? (
                            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-[#3A3F47] bg-[#0E1012] text-[#9CA3AF]">
                              <UserX className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <span
                              className="h-6 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: row.color }}
                            />
                          )}

                          <div className="min-w-0">
                            <p
                              title={row.label}
                              className={`truncate text-xs font-medium ${
                                isTargetPreviewRow && !isRowDropBlocked
                                  ? 'text-[#FACC15]'
                                  : row.kind === 'unassigned'
                                    ? 'text-[#9CA3AF] italic'
                                    : 'text-[#F3F4F6]'
                              }`}
                            >
                              {row.label}
                            </p>
                            {row.totalScheduledCount > row.jobsInPeriodCount && (
                              <p className="truncate text-[10px] text-[#6B7280] tabular-nums">
                                +{row.totalScheduledCount - row.jobsInPeriodCount} fora do período
                              </p>
                            )}
                          </div>
                        </div>

                        <span
                          title={`${String(row.jobsInPeriodCount)} ${
                            row.jobsInPeriodCount === 1 ? 'job no período' : 'jobs no período'
                          }${
                            row.totalScheduledCount > row.jobsInPeriodCount
                              ? ` (${String(row.totalScheduledCount)} agendados no total)`
                              : ''
                          }`}
                          className={`inline-flex h-5 min-w-[22px] shrink-0 items-center justify-center rounded-full border px-1.5 text-[10px] font-semibold tabular-nums ${
                            row.jobsInPeriodCount > 0
                              ? 'border-[#FACC15]/35 bg-[#FACC15]/10 text-[#FACC15]'
                              : 'border-[#26292E] bg-[#0E1012] text-[#6B7280]'
                          }`}
                        >
                          {row.jobsInPeriodCount}
                        </span>
                      </div>

                      {/* Timeline Track Area */}
                      <div
                        className="relative flex-1"
                        style={{
                          minWidth: `${String(gridMinWidthPx)}px`,
                          height: `${String(rowHeight)}px`,
                        }}
                      >
                        {/* Day Columns Background */}
                        <div
                          className="absolute inset-0 grid"
                          style={{
                            gridTemplateColumns: `repeat(${String(totalDays)}, minmax(0, 1fr))`,
                          }}
                        >
                          {timeline.days.map((day, dayIdx) => {
                            const isPreviewCell =
                              activePreview !== null &&
                              activePreview.targetRow?.key === row.key &&
                              activePreview.isWithinWindow &&
                              dayIdx >= activePreview.visStartIndex &&
                              dayIdx <= activePreview.visEndIndex;

                            return (
                              <div
                                key={day.dateKey}
                                className={`h-full border-r border-[#26292E]/45 transition-colors last:border-r-0 ${
                                  isPreviewCell
                                    ? isRowDropBlocked
                                      ? 'bg-[#EF4444]/15'
                                      : 'bg-[#FACC15]/12'
                                    : day.isToday
                                      ? 'bg-[#FACC15]/[0.045]'
                                      : day.isWeekend
                                        ? 'bg-[#0B0C0E]/60'
                                        : ''
                                }`}
                              />
                            );
                          })}
                        </div>

                        {/* Vertical "Hoje" Line */}
                        {todayLineLeftPercent !== null && (
                          <div
                            aria-hidden="true"
                            style={{ left: `${String(todayLineLeftPercent)}%` }}
                            className="pointer-events-none absolute top-0 bottom-0 z-[5] w-[2px] -translate-x-1/2 bg-[#FACC15]/55"
                          />
                        )}

                        {/* Stacked Allocation Bars */}
                        {row.bars.map((bar) => {
                          const statusMeta = resolveLabelMeta(
                            board.labels,
                            'STATUS',
                            bar.job.status,
                          );
                          const isTemp = bar.job.id.startsWith('temp-');
                          const isBeingDragged = draggedBarJobId === bar.job.id;
                          const spanDays = bar.endIndex - bar.startIndex + 1;
                          const leftPercent = (bar.startIndex / totalDays) * 100;
                          const widthPercent = (spanDays / totalDays) * 100;
                          const insetLeft = bar.clippedLeft ? 0 : 3;
                          const insetRight = bar.clippedRight ? 0 : 3;
                          const topPx = ROW_PAD_Y + bar.laneIndex * (BAR_HEIGHT + BAR_GAP);
                          const isNarrowCell = zoom === 'month' && spanDays === 1;
                          const handleWidthClass = isNarrowCell ? 'w-1.5' : 'w-2';

                          return (
                            <div
                              key={bar.job.id}
                              role="button"
                              tabIndex={isTemp ? -1 : 0}
                              aria-disabled={isTemp}
                              title={getBarTooltipTitle(bar, board)}
                              onPointerDown={(e) => {
                                startBarMove(e, bar, row.key);
                              }}
                              onMouseEnter={(e) => {
                                if (dragSessionRef.current?.activated) return;
                                const rect = e.currentTarget.getBoundingClientRect();
                                setHoveredBar({
                                  bar,
                                  rect: {
                                    top: rect.top,
                                    bottom: rect.bottom,
                                    left: rect.left,
                                    right: rect.right,
                                    width: rect.width,
                                  },
                                });
                              }}
                              onMouseLeave={() => {
                                setHoveredBar((prev) =>
                                  prev?.bar.job.id === bar.job.id ? null : prev,
                                );
                              }}
                              onClick={() => {
                                handleBarActivateClick(bar.job);
                              }}
                              onKeyDown={(e) => {
                                handleCardKeyDown(e, bar.job);
                              }}
                              style={{
                                left: `calc(${String(leftPercent)}% + ${String(insetLeft)}px)`,
                                width: `calc(${String(widthPercent)}% - ${String(insetLeft + insetRight)}px)`,
                                top: `${String(topPx)}px`,
                                height: `${String(BAR_HEIGHT)}px`,
                                backgroundColor: `${statusMeta.color}26`,
                                borderColor: bar.isOverdue
                                  ? 'rgba(226, 68, 92, 0.72)'
                                  : `${statusMeta.color}66`,
                                borderLeftColor: statusMeta.color,
                                borderLeftWidth: bar.clippedLeft ? '1px' : '3px',
                              }}
                              className={`group/bar absolute z-10 flex items-center gap-1.5 overflow-hidden border px-2 text-left shadow-xs select-none transition-opacity focus:z-20 focus:ring-2 focus:ring-[#FACC15] focus:outline-hidden ${
                                isTemp
                                  ? 'cursor-default opacity-60'
                                  : 'touch-none cursor-grab hover:z-20 hover:brightness-125 hover:ring-1 hover:ring-[#FACC15]/70 active:cursor-grabbing'
                              } ${isBeingDragged ? 'border-dashed opacity-25' : ''} ${
                                bar.clippedLeft ? 'rounded-l-none' : 'rounded-l-md'
                              } ${bar.clippedRight ? 'rounded-r-none' : 'rounded-r-md'}`}
                            >
                              {/* Left Resize Handle */}
                              {!bar.clippedLeft && !isTemp && (
                                <div
                                  role="presentation"
                                  title="Arraste para ajustar data de início"
                                  onPointerDown={(e) => {
                                    startBarResize(e, 'resize-start', bar, row.key);
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                  }}
                                  className={`group/handle absolute inset-y-0 left-0 z-20 flex ${handleWidthClass} cursor-ew-resize items-center justify-center`}
                                >
                                  <span className="h-4 w-[2px] rounded-full bg-white/0 transition-colors group-hover/bar:bg-white/45 group-hover/handle:bg-[#FACC15]" />
                                </div>
                              )}

                              {bar.clippedLeft && (
                                <ChevronLeft className="-ml-1 h-3 w-3 shrink-0 text-[#9CA3AF]" />
                              )}

                              {bar.dateMode === 'due-only' && !isNarrowCell && (
                                <span
                                  title="Marco de prazo (1 dia)"
                                  style={{ color: statusMeta.color }}
                                  className="shrink-0"
                                >
                                  <Flag className="h-3 w-3" />
                                </span>
                              )}

                              {bar.dateMode === 'start-only' && !isNarrowCell && (
                                <span
                                  title="Apenas data de início (duração padrão de 1 dia)"
                                  style={{ color: statusMeta.color }}
                                  className="shrink-0"
                                >
                                  <Calendar className="h-3 w-3" />
                                </span>
                              )}

                              {groupBy === 'group' &&
                                bar.job.assignees.length > 0 &&
                                !isNarrowCell && (
                                  <span className="shrink-0">
                                    <AssigneeAvatarGroup assignees={bar.job.assignees} size="xs" />
                                  </span>
                                )}

                              {groupBy === 'assignee' &&
                                bar.dateMode === 'range' &&
                                !isNarrowCell && (
                                  <span
                                    title={`Grupo: ${bar.group.name}`}
                                    style={{ backgroundColor: bar.group.color }}
                                    className="h-2 w-2 shrink-0 rounded-full ring-1 ring-black/40"
                                  />
                                )}

                              <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-[#F3F4F6] group-hover/bar:text-white">
                                {bar.job.title}
                              </span>

                              {bar.isOverdue && (
                                <span
                                  title="Prazo vencido"
                                  className="inline-flex shrink-0 items-center text-[#FCA5A5]"
                                >
                                  <AlertTriangle className="h-3 w-3" />
                                </span>
                              )}

                              {bar.clippedRight && (
                                <ChevronRight className="-mr-1 h-3 w-3 shrink-0 text-[#9CA3AF]" />
                              )}

                              {/* Right Resize Handle */}
                              {!bar.clippedRight && !isTemp && (
                                <div
                                  role="presentation"
                                  title="Arraste para ajustar prazo final"
                                  onPointerDown={(e) => {
                                    startBarResize(e, 'resize-end', bar, row.key);
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                  }}
                                  className={`group/handle absolute inset-y-0 right-0 z-20 flex ${handleWidthClass} cursor-ew-resize items-center justify-center`}
                                >
                                  <span className="h-4 w-[2px] rounded-full bg-white/0 transition-colors group-hover/bar:bg-white/45 group-hover/handle:bg-[#FACC15]" />
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* Live Snapped Preview Ghost Bar inside Target Row */}
                        {activePreview !== null &&
                          activePreview.targetRow?.key === row.key &&
                          activePreview.isWithinWindow &&
                          !activePreview.isDropBlocked && (
                            <div
                              aria-hidden="true"
                              style={{
                                left: `calc(${String((activePreview.visStartIndex / totalDays) * 100)}% + ${String(activePreview.clippedLeft ? 0 : 3)}px)`,
                                width: `calc(${String(((activePreview.visEndIndex - activePreview.visStartIndex + 1) / totalDays) * 100)}% - ${String((activePreview.clippedLeft ? 0 : 3) + (activePreview.clippedRight ? 0 : 3))}px)`,
                                top: `${String(
                                  dragSession &&
                                    dragSession.mode !== 'schedule-unscheduled' &&
                                    activePreview.targetRow?.key === dragSession.initialRowKey
                                    ? ROW_PAD_Y + dragSession.bar.laneIndex * (BAR_HEIGHT + BAR_GAP)
                                    : ROW_PAD_Y,
                                )}px`,
                                height: `${String(BAR_HEIGHT)}px`,
                              }}
                              className={`pointer-events-none absolute z-30 flex items-center justify-between gap-1.5 overflow-hidden border border-[#FACC15] bg-[#FACC15]/20 px-2 shadow-[0_8px_22px_rgba(0,0,0,0.65)] ring-2 ring-[#FACC15]/40 backdrop-blur-[1px] ${
                                activePreview.clippedLeft ? 'rounded-l-none' : 'rounded-l-md'
                              } ${activePreview.clippedRight ? 'rounded-r-none' : 'rounded-r-md'}`}
                            >
                              <span className="truncate text-[11px] font-semibold text-[#FEF08A]">
                                {dragSession?.mode === 'schedule-unscheduled'
                                  ? dragSession.job.title
                                  : dragSession?.bar.job.title}
                              </span>
                              <span className="shrink-0 rounded bg-[#0E1012]/80 px-1.5 py-0.5 text-[10px] font-bold text-[#FACC15] tabular-nums">
                                {activePreview.newRangeStartKey === activePreview.newRangeEndKey
                                  ? formatDateKeyShort(activePreview.newRangeStartKey)
                                  : `${formatDateKeyShort(activePreview.newRangeStartKey)}→${formatDateKeyShort(activePreview.newRangeEndKey)}`}
                              </span>
                            </div>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Compact Status & Indicators Legend Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#26292E] bg-[#121417] px-3.5 py-2 text-[10px] text-[#9CA3AF]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {statusLabels.map((lbl) => (
              <span key={lbl.key} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: lbl.color }} />
                <span>{lbl.label}</span>
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#6B7280]">
            <span className="inline-flex items-center gap-1">
              <Flag className="h-3 w-3 text-[#9CA3AF]" />
              Marco de prazo
            </span>
            <span className="inline-flex items-center gap-1 text-[#FCA5A5]">
              <AlertTriangle className="h-3 w-3" />
              Atrasado
            </span>
            <span className="inline-flex items-center gap-1 text-[#FACC15]">
              <span className="h-2.5 w-0.5 rounded-full bg-[#FACC15]" />
              Hoje
            </span>
          </div>
        </div>
      </section>

      {/* Collapsible Unscheduled Jobs Section */}
      <section
        aria-label="Jobs sem datas definidas"
        className="overflow-hidden rounded-xl border border-[#26292E] bg-[#16181A]"
      >
        <button
          type="button"
          onClick={() => {
            setIsUnscheduledOpen((prev) => !prev);
          }}
          aria-expanded={isUnscheduledOpen}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#1D2024]/70"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {isUnscheduledOpen ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
            )}
            <CalendarOff className="h-4 w-4 shrink-0 text-[#FACC15]" />
            <span className="text-xs font-semibold text-[#F3F4F6]">Sem datas definidas</span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                timeline.unscheduledJobs.length > 0
                  ? 'border-[#FACC15]/35 bg-[#FACC15]/10 text-[#FACC15]'
                  : 'border-[#26292E] bg-[#0E1012] text-[#6B7280]'
              }`}
            >
              {timeline.unscheduledJobs.length}
            </span>
          </div>

          <span className="hidden text-[11px] text-[#6B7280] sm:inline">
            Arraste para a grade para agendar ou clique para abrir
          </span>
        </button>

        {isUnscheduledOpen && (
          <div className="border-t border-[#26292E] bg-[#121417]/60 p-3.5">
            {timeline.unscheduledJobs.length === 0 ? (
              <p className="py-2 text-center text-xs text-[#6B7280]">
                {filtersActive && timeline.totalFilteredJobs === 0
                  ? 'Nenhum job sem datas corresponde aos filtros ativos.'
                  : 'Todos os jobs filtrados possuem data de início ou prazo definidos.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {timeline.unscheduledJobs.map(({ job, group }) => {
                  const statusMeta = resolveLabelMeta(board.labels, 'STATUS', job.status);
                  const priorityMeta = resolveLabelMeta(board.labels, 'PRIORITY', job.priority);
                  const isTemp = job.id.startsWith('temp-');
                  const isDragged = draggedUnscheduledJobId === job.id;

                  return (
                    <div
                      key={job.id}
                      role="button"
                      tabIndex={isTemp ? -1 : 0}
                      aria-disabled={isTemp}
                      onPointerDown={(e) => {
                        startUnscheduledDrag(e, job, group);
                      }}
                      onClick={() => {
                        handleBarActivateClick(job);
                      }}
                      onKeyDown={(e) => {
                        handleCardKeyDown(e, job);
                      }}
                      style={{ borderLeftColor: group.color }}
                      className={`group/unsched flex flex-col justify-between gap-2 rounded-xl border border-[#26292E] border-l-[3px] bg-[#16181A] p-3 text-left transition-colors select-none ${
                        isTemp
                          ? 'cursor-default opacity-60'
                          : 'touch-none cursor-grab hover:border-[#FACC15]/50 hover:bg-[#1D2024] active:cursor-grabbing'
                      } ${isDragged ? 'border-dashed opacity-35' : ''}`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex min-w-0 items-center gap-1.5 text-[10px] font-medium text-[#9CA3AF]">
                            <GripVertical className="h-3 w-3 shrink-0 text-[#6B7280] transition-colors group-hover/unsched:text-[#FACC15]" />
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: group.color }}
                            />
                            <span className="truncate">{group.name}</span>
                          </span>

                          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[#26292E] bg-[#0E1012] px-1.5 py-0.5 text-[10px] font-medium text-[#9CA3AF] transition-colors group-hover/unsched:border-[#FACC15]/50 group-hover/unsched:text-[#FACC15]">
                            <CalendarPlus className="h-3 w-3" />
                            Agendar
                          </span>
                        </div>

                        <p className="line-clamp-2 text-xs font-medium text-[#F3F4F6] group-hover/unsched:text-white">
                          {job.title}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-[#26292E]/70 pt-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            style={{
                              backgroundColor: `${statusMeta.color}1E`,
                              borderColor: `${statusMeta.color}55`,
                              color: statusMeta.color,
                            }}
                            className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold"
                          >
                            {statusMeta.label}
                          </span>

                          <span
                            style={{
                              backgroundColor: `${priorityMeta.color}18`,
                              borderColor: `${priorityMeta.color}4D`,
                              color: priorityMeta.color,
                            }}
                            className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold"
                          >
                            {priorityMeta.label}
                          </span>
                        </div>

                        <AssigneeAvatarGroup
                          assignees={job.assignees}
                          size="xs"
                          showEmpty
                          ringClassName="ring-2 ring-[#16181A]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {hoveredBar && !isActivatedDrag && <TimelineBarTooltip hovered={hoveredBar} board={board} />}
      {dragSession?.activated && (
        <TimelineDragFloatingHud drag={dragSession} preview={activePreview} />
      )}
    </div>
  );
}
