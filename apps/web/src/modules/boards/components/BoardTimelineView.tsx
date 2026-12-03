import type { BoardDetail, BoardUserSummary, JobItem } from '@9board/shared';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  AlertTriangle,
  ArrowDownZA,
  ArrowUpAZ,
  Briefcase,
  Calendar,
  CalendarOff,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  GripVertical,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Search,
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
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import {
  buildBoardFloatData,
  buildEffectiveDailyHoursRecord,
  DAILY_CAPACITY_HOURS,
  diffDateKeys,
  FLOAT_OVERLOAD_BAR_HEIGHT,
  FLOAT_PX_PER_HOUR,
  formatDateKeyFull,
  formatDateKeyShort,
  formatEstimatedHours,
  formatFloatBlockHours,
  formatFloatHoursCompact,
  getBoardLabelsByKind,
  getFloatBlockTheme,
  getJobAllocatedDayKeys,
  getNextEndDateKeyForExtend,
  getPrevEndDateKeyForShorten,
  getTodayDateKey,
  hasActiveFilters,
  reconcileDailyHoursForNewSpan,
  resolveLabelMeta,
  shiftDailyHoursRecord,
  shiftDateKey,
  sumDailyHoursRecord,
  toDueDateIso,
  type BoardFiltersState,
  type FloatBlockSegment,
  type FloatDayCellData,
  type FloatRow,
  type KanbanGroupInfo,
  type TimelineBarDateMode,
  type TimelineDay,
  type TimelineScale,
  type TimelineSortOrder,
} from '../board.utils';
import { FloatingPopover } from './FloatingPopover';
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

type FloatDraggableData =
  | {
      kind: 'scheduled-job';
      job: JobItem;
      group: KanbanGroupInfo;
      sourceRowKey: string;
      grabDateKey: string;
      rangeStartKey: string;
      rangeEndKey: string;
      dateMode: TimelineBarDateMode;
    }
  | {
      kind: 'unscheduled-job';
      job: JobItem;
      group: KanbanGroupInfo;
    };

interface FloatDroppableCellData {
  kind: 'float-cell';
  rowKey: string;
  rowKind: 'user' | 'unassigned';
  rowLabel: string;
  user: BoardUserSummary | null;
  dateKey: string;
}

interface ResizeSession {
  mode: 'resize-start' | 'resize-end';
  job: JobItem;
  rowKey: string;
  rangeStartKey: string;
  rangeEndKey: string;
  dateMode: TimelineBarDateMode;
  startClientX: number;
  currentClientX: number;
  currentClientY: number;
  activated: boolean;
}

interface HoursResizeSession {
  job: JobItem;
  rowKey: string;
  dateKey: string;
  baseDayHours: number;
  currentDayHours: number;
  baseDailyHoursMap: Record<string, number>;
  startClientY: number;
  currentClientX: number;
  currentClientY: number;
  activated: boolean;
}

interface HoveredBlockState {
  segment: FloatBlockSegment;
  rowKey: string;
  rect: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
  };
}

interface DropPreviewInfo {
  targetRowKey: string | null;
  targetRowLabel: string | null;
  newStartKey: string;
  newEndKey: string;
  allocatedDaySet: Set<string>;
  deltaDays: number;
  datesChanged: boolean;
  rowChanged: boolean;
  isBlocked: boolean;
  blockedMessage: string | null;
}

function isFloatDraggableData(value: unknown): value is FloatDraggableData {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { kind?: unknown };
  return candidate.kind === 'scheduled-job' || candidate.kind === 'unscheduled-job';
}

function isFloatDroppableCellData(value: unknown): value is FloatDroppableCellData {
  if (!value || typeof value !== 'object') return false;
  return (value as { kind?: unknown }).kind === 'float-cell';
}

function clampVisibleDayIndex(clientX: number, trackRect: DOMRect, totalDays: number): number {
  if (totalDays <= 0 || trackRect.width <= 0) return 0;
  const dayWidth = trackRect.width / totalDays;
  const rawIndex = Math.floor((clientX - trackRect.left) / dayWidth);
  return Math.max(0, Math.min(totalDays - 1, rawIndex));
}

function buildUpdatedAssigneesForRowMove(
  job: JobItem,
  sourceRowKey: string,
  targetCell: FloatDroppableCellData,
): { assigneeIds: string[]; assignees: BoardUserSummary[] } | null {
  if (targetCell.rowKind === 'user' && targetCell.user) {
    const targetUser = targetCell.user;
    const sourceUserId = sourceRowKey.startsWith('user:') ? sourceRowKey.slice(5) : null;
    const withoutSource =
      sourceUserId && sourceUserId !== 'unassigned'
        ? job.assignees.filter((a) => a.id !== sourceUserId)
        : job.assignees;
    const nextAssignees = withoutSource.some((a) => a.id === targetUser.id)
      ? withoutSource
      : [...withoutSource, targetUser];
    return {
      assigneeIds: nextAssignees.map((u) => u.id),
      assignees: nextAssignees,
    };
  }

  if (targetCell.rowKind === 'unassigned') {
    return {
      assigneeIds: [],
      assignees: [],
    };
  }

  return null;
}

function FloatBlockTooltip({ hovered, board }: { hovered: HoveredBlockState; board: BoardDetail }) {
  const { segment, rect } = hovered;
  const statusMeta = resolveLabelMeta(board.labels, 'STATUS', segment.job.status);
  const priorityMeta = resolveLabelMeta(board.labels, 'PRIORITY', segment.job.priority);

  const tooltipWidth = 304;
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;

  const centeredLeft = rect.left + rect.width / 2 - tooltipWidth / 2;
  const left = Math.max(12, Math.min(centeredLeft, viewportWidth - tooltipWidth - 12));

  const placeAbove = rect.top > 200 || rect.bottom + 185 > viewportHeight;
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
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1.5 text-[10px] font-semibold tracking-wide text-[#9CA3AF] uppercase">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: segment.group.color }}
            />
            <span className="truncate">{segment.group.name}</span>
          </span>

          {segment.isOverdue && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E2445C]/45 bg-[#E2445C]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#FCA5A5]">
              <AlertTriangle className="h-2.5 w-2.5" />
              Atrasado
            </span>
          )}
        </div>

        <p className="text-xs leading-snug font-bold text-[#F3F4F6]">{segment.job.title}</p>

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

          <span className="inline-flex items-center gap-1 rounded-full border border-[#26292E] bg-[#0E1012] px-2 py-0.5 text-[10px] font-semibold text-[#FACC15] tabular-nums">
            <Clock className="h-2.5 w-2.5" />
            {formatFloatBlockHours(segment.dayHours)} neste dia
            {segment.allocatedDaysCount > 1 &&
              ` · ${formatFloatHoursCompact(segment.totalJobHours)} total`}
            {segment.usesDefaultHours && ' (padrão)'}
          </span>
        </div>

        <div className="space-y-1 border-t border-[#26292E] pt-2 text-[11px] text-[#9CA3AF]">
          <div className="flex items-center justify-between gap-2 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3 w-3 text-[#6B7280]" />
              {segment.dateMode === 'range' ? (
                <span>
                  {formatDateKeyFull(segment.rangeStartKey)} →{' '}
                  {formatDateKeyFull(segment.rangeEndKey)}
                </span>
              ) : segment.dateMode === 'due-only' ? (
                <span>Prazo: {formatDateKeyFull(segment.rangeEndKey)}</span>
              ) : (
                <span>Início: {formatDateKeyFull(segment.rangeStartKey)}</span>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            {segment.job.assignees.length > 0 ? (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-[#D1D5DB]">
                <AssigneeAvatarGroup assignees={segment.job.assignees} size="xs" />
                <span className="truncate">
                  {segment.job.assignees.map((a) => a.name).join(', ')}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#6B7280] italic">
                <UserX className="h-3 w-3" />
                Sem responsável
              </span>
            )}

            <span className="shrink-0 text-[10px] text-[#6B7280]">Clique p/ editar</span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function FloatResizeHud({
  session,
  previewStartKey,
  previewEndKey,
}: {
  session: ResizeSession;
  previewStartKey: string;
  previewEndKey: string;
}) {
  if (!session.activated || typeof document === 'undefined') return null;

  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const left = Math.max(12, Math.min(session.currentClientX + 14, viewportWidth - 280));
  const top = Math.max(12, session.currentClientY - 48);
  const allocatedCount = getJobAllocatedDayKeys(previewStartKey, previewEndKey).length;
  const dateLabel =
    previewStartKey === previewEndKey
      ? formatDateKeyShort(previewStartKey)
      : `${formatDateKeyShort(previewStartKey)} → ${formatDateKeyShort(previewEndKey)}`;

  return createPortal(
    <div
      style={{ left: `${String(left)}px`, top: `${String(top)}px` }}
      className="pointer-events-none fixed z-50 flex items-center gap-2 rounded-xl border border-[#FACC15]/75 bg-[#121417]/95 px-3 py-2 text-xs shadow-2xl ring-1 ring-black/60 backdrop-blur-sm tabular-nums"
    >
      <Calendar className="h-3.5 w-3.5 shrink-0 text-[#FACC15]" />
      <span className="font-semibold text-[#F3F4F6]">{dateLabel}</span>
      <span className="rounded border border-[#26292E] bg-[#1D2024] px-1.5 py-0.5 text-[10px] font-semibold text-[#FACC15]">
        {allocatedCount} {allocatedCount === 1 ? 'dia útil' : 'dias úteis'}
      </span>
    </div>,
    document.body,
  );
}

function FloatHoursResizeHud({ session }: { session: HoursResizeSession }) {
  if (!session.activated || typeof document === 'undefined') return null;

  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const left = Math.max(12, Math.min(session.currentClientX + 16, viewportWidth - 280));
  const top = Math.max(12, session.currentClientY - 22);
  const deltaHours = Math.round((session.currentDayHours - session.baseDayHours) * 100) / 100;
  const deltaLabel =
    deltaHours === 0 ? null : `${deltaHours > 0 ? '+' : ''}${formatFloatHoursCompact(deltaHours)}`;
  const nextDailyHours = {
    ...session.baseDailyHoursMap,
    [session.dateKey]: session.currentDayHours,
  };
  const nextTotalHours = sumDailyHoursRecord(nextDailyHours);
  const totalDaysInMap = Object.keys(nextDailyHours).length;

  return createPortal(
    <div
      style={{ left: `${String(left)}px`, top: `${String(top)}px` }}
      className="pointer-events-none fixed z-50 flex items-center gap-2 rounded-xl border border-[#FACC15]/75 bg-[#121417]/95 px-3 py-2 text-xs shadow-2xl ring-1 ring-black/60 backdrop-blur-sm tabular-nums"
    >
      <Clock className="h-3.5 w-3.5 shrink-0 text-[#FACC15]" />
      <span className="font-bold text-[#F3F4F6]">
        {formatFloatBlockHours(session.currentDayHours)}
      </span>
      {totalDaysInMap > 1 && (
        <span className="text-[11px] text-[#9CA3AF]">
          · {formatFloatHoursCompact(nextTotalHours)} total
        </span>
      )}
      {deltaLabel && (
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
            deltaHours > 0 ? 'bg-[#FACC15]/15 text-[#FACC15]' : 'bg-[#3B82F6]/15 text-[#93C5FD]'
          }`}
        >
          {deltaLabel}
        </span>
      )}
    </div>,
    document.body,
  );
}

function FloatDragOverlayCard({
  activeDrag,
  dropPreview,
  board,
}: {
  activeDrag: FloatDraggableData;
  dropPreview: DropPreviewInfo | null;
  board: BoardDetail;
}) {
  const statusMeta = resolveLabelMeta(board.labels, 'STATUS', activeDrag.job.status);
  const theme = getFloatBlockTheme(statusMeta.color, statusMeta.isDone);

  if (activeDrag.kind === 'unscheduled-job') {
    return (
      <div
        style={{ borderLeftColor: activeDrag.group.color }}
        className={`w-[244px] rotate-[1deg] rounded-xl border border-l-[3px] bg-[#16181A]/95 p-3 shadow-2xl ring-1 ring-black/60 backdrop-blur-sm ${
          dropPreview?.isBlocked
            ? 'border-[#EF4444]'
            : dropPreview?.targetRowKey
              ? 'border-[#FACC15]'
              : 'border-[#3A3F47]'
        }`}
      >
        <p className="truncate text-[10px] font-semibold tracking-wide text-[#9CA3AF] uppercase">
          {activeDrag.group.name}
        </p>
        <p className="mt-0.5 truncate text-xs font-bold text-[#F3F4F6]">{activeDrag.job.title}</p>
        <div className="mt-2 flex items-center gap-1.5 text-[11px] tabular-nums">
          {dropPreview?.isBlocked && dropPreview.blockedMessage ? (
            <span className="inline-flex items-center gap-1 font-medium text-[#FCA5A5]">
              <Lock className="h-3 w-3 shrink-0" />
              <span className="truncate">{dropPreview.blockedMessage}</span>
            </span>
          ) : dropPreview?.targetRowLabel ? (
            <span className="inline-flex items-center gap-1 font-semibold text-[#FACC15]">
              <Calendar className="h-3 w-3 shrink-0" />
              <span className="truncate">
                Agendar {formatDateKeyShort(dropPreview.newStartKey)} · {dropPreview.targetRowLabel}
              </span>
            </span>
          ) : (
            <span className="text-[#9CA3AF]">Solte sobre um dia da equipe</span>
          )}
        </div>
      </div>
    );
  }

  const hoursLabel = formatFloatHoursCompact(activeDrag.job.estimatedHours ?? DAILY_CAPACITY_HOURS);
  const targetDateText = dropPreview
    ? dropPreview.newStartKey === dropPreview.newEndKey
      ? formatDateKeyShort(dropPreview.newStartKey)
      : `${formatDateKeyShort(dropPreview.newStartKey)} → ${formatDateKeyShort(dropPreview.newEndKey)}`
    : null;

  return (
    <div
      style={{
        backgroundColor: theme.isDone ? '#1D2024' : theme.backgroundColor,
        borderColor: dropPreview?.isBlocked ? '#EF4444' : '#FACC15',
      }}
      className="w-[228px] rotate-[1deg] rounded-lg border-2 px-3 py-2.5 shadow-[0_20px_48px_rgba(0,0,0,0.72)] ring-1 ring-black/60"
    >
      <p
        style={{ color: theme.isDone ? '#F3F4F6' : theme.titleColor }}
        className="truncate text-xs font-bold"
      >
        {activeDrag.job.title}
      </p>
      <p
        style={{ color: theme.isDone ? '#9CA3AF' : theme.subtitleColor }}
        className="mt-0.5 truncate text-[11px] font-semibold tabular-nums"
      >
        {statusMeta.label} · {hoursLabel} total
      </p>

      <div className="mt-2 rounded-md border border-white/15 bg-[#0E1012]/88 px-2 py-1 text-[10px] font-semibold tabular-nums">
        {dropPreview?.isBlocked && dropPreview.blockedMessage ? (
          <span className="flex items-center gap-1 text-[#FCA5A5]">
            <Lock className="h-3 w-3 shrink-0" />
            <span className="truncate">{dropPreview.blockedMessage}</span>
          </span>
        ) : dropPreview && targetDateText ? (
          <div className="flex items-center justify-between gap-2 text-[#FACC15]">
            <span className="inline-flex items-center gap-1 truncate">
              <Calendar className="h-3 w-3 shrink-0" />
              {targetDateText}
            </span>
            {dropPreview.rowChanged && dropPreview.targetRowLabel && (
              <span className="truncate text-[#93C5FD]">→ {dropPreview.targetRowLabel}</span>
            )}
          </div>
        ) : (
          <span className="text-[#9CA3AF]">Solte sobre uma célula para mover</span>
        )}
      </div>
    </div>
  );
}

interface FloatBlockItemProps {
  segment: FloatBlockSegment;
  rowKey: string;
  board: BoardDetail;
  isTemp: boolean;
  isJobDraggedOnRow: boolean;
  isJobHoveredOnRow: boolean;
  isJobHoursResizing: boolean;
  isAnyDragActive: boolean;
  suppressNextClickRef: RefObject<boolean>;
  onHoverChange: (hovered: HoveredBlockState | null) => void;
  onStartResize: (
    e: ReactPointerEvent<HTMLDivElement>,
    mode: 'resize-start' | 'resize-end',
    segment: FloatBlockSegment,
    rowKey: string,
  ) => void;
  onStartHoursResize: (
    e: ReactPointerEvent<HTMLDivElement>,
    segment: FloatBlockSegment,
    rowKey: string,
  ) => void;
  onExtendOneDay: (segment: FloatBlockSegment) => void;
  onShortenOneDay: (segment: FloatBlockSegment) => void;
  onOpenJobDetails: (job: JobItem) => void;
}

function FloatBlockItem({
  segment,
  rowKey,
  board,
  isTemp,
  isJobDraggedOnRow,
  isJobHoveredOnRow,
  isJobHoursResizing,
  isAnyDragActive,
  suppressNextClickRef,
  onHoverChange,
  onStartResize,
  onStartHoursResize,
  onExtendOneDay,
  onShortenOneDay,
  onOpenJobDetails,
}: FloatBlockItemProps) {
  const statusMeta = resolveLabelMeta(board.labels, 'STATUS', segment.job.status);
  const theme = getFloatBlockTheme(statusMeta.color, statusMeta.isDone);

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `float-block::${rowKey}::${segment.job.id}::${segment.dateKey}`,
    disabled: isTemp,
    data: {
      kind: 'scheduled-job',
      job: segment.job,
      group: segment.group,
      sourceRowKey: rowKey,
      grabDateKey: segment.dateKey,
      rangeStartKey: segment.rangeStartKey,
      rangeEndKey: segment.rangeEndKey,
      dateMode: segment.dateMode,
    } satisfies FloatDraggableData,
  });

  const showQuickControls =
    !isTemp && !isAnyDragActive && segment.isLastAllocatedDay && !segment.clippedRight;
  const canShorten = segment.allocatedDaysCount > 1;
  const isCompactHeight = segment.heightPx < 70;

  const leftInsetPx = segment.continuesFromLeft ? 0 : 4;
  const rightInsetPx = segment.continuesToRight ? 0 : 4;

  const borderRadiusClass = `${
    segment.continuesFromLeft ? 'rounded-l-none' : 'rounded-l-lg'
  } ${segment.continuesToRight ? 'rounded-r-none' : 'rounded-r-lg'}`;

  const blockStyle = {
    top: `${String(segment.topPx)}px`,
    height: `${String(segment.heightPx)}px`,
    left: `${String(leftInsetPx)}px`,
    right: `${String(rightInsetPx)}px`,
    backgroundColor: theme.backgroundColor,
    borderColor: theme.borderColor,
    borderLeftColor: segment.continuesFromLeft
      ? theme.isDone
        ? 'rgba(255,255,255,0.08)'
        : 'rgba(255,255,255,0.22)'
      : theme.accentColor,
    borderLeftWidth: segment.continuesFromLeft ? '1px' : '3px',
    borderRightWidth: segment.continuesToRight ? '0px' : '1px',
  };

  function handleBlockClick(e: ReactMouseEvent<HTMLDivElement>) {
    e.stopPropagation();
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (isTemp || isDragging) return;
    onHoverChange(null);
    onOpenJobDetails(segment.job);
  }

  function handleBlockKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!isTemp) {
        onHoverChange(null);
        onOpenJobDetails(segment.job);
      }
    }
  }

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...(isTemp ? {} : listeners)}
      tabIndex={isTemp ? -1 : 0}
      aria-disabled={isTemp}
      title={`${segment.job.title} — ${statusMeta.label} · ${formatFloatBlockHours(segment.dayHours)}`}
      onClick={handleBlockClick}
      onKeyDown={handleBlockKeyDown}
      onMouseEnter={(e) => {
        if (isAnyDragActive) return;
        const rect = e.currentTarget.getBoundingClientRect();
        onHoverChange({
          segment,
          rowKey,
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
        onHoverChange(null);
      }}
      style={blockStyle}
      className={`group/block absolute z-10 flex flex-col justify-center overflow-hidden border px-2.5 py-1.5 text-left transition-[opacity,filter,box-shadow] select-none focus:z-20 focus:ring-2 focus:ring-[#FACC15] focus:outline-hidden ${borderRadiusClass} ${
        isTemp ? 'cursor-default opacity-60' : 'touch-none cursor-grab active:cursor-grabbing'
      } ${theme.isDone ? 'opacity-70 hover:opacity-95' : 'shadow-sm'} ${
        isJobDraggedOnRow || isDragging ? 'border-dashed opacity-25' : ''
      } ${
        isJobHoursResizing
          ? 'z-20 ring-2 ring-[#FACC15]'
          : isJobHoveredOnRow && !isJobDraggedOnRow
            ? 'z-20 brightness-110 ring-1 ring-[#FACC15]/75'
            : ''
      }`}
    >
      {/* Left Resize Handle (first allocated day when visible) */}
      {segment.isFirstAllocatedDay && !segment.clippedLeft && !isTemp && !isAnyDragActive && (
        <div
          role="presentation"
          title="Arraste para ajustar data de início"
          onPointerDown={(e) => {
            onStartResize(e, 'resize-start', segment, rowKey);
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="group/rhandle absolute inset-y-0 left-0 z-20 flex w-2 cursor-ew-resize items-center justify-center"
        >
          <span className="h-6 w-[2px] rounded-full bg-white/0 transition-colors group-hover/block:bg-white/45 group-hover/rhandle:bg-[#FACC15]" />
        </div>
      )}

      {/* Clipped left indicator */}
      {segment.clippedLeft && segment.dayIndex === 0 && (
        <span
          aria-hidden="true"
          style={{ color: theme.subtitleColor }}
          className="mb-0.5 inline-flex items-center gap-0.5 text-[9px] font-semibold uppercase"
        >
          <ChevronLeft className="h-2.5 w-2.5" />
          Cont.
        </span>
      )}

      {/* Main Content: Bold Title + Status · XHS */}
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-start justify-between gap-1.5">
          <p
            style={{ color: theme.titleColor }}
            className={`min-w-0 flex-1 leading-tight font-bold ${
              isCompactHeight ? 'truncate text-[12px]' : 'line-clamp-2 text-[12px]'
            }`}
          >
            {segment.job.title}
          </p>

          {segment.isOverdue && (
            <span
              title="Prazo vencido"
              className="mt-0.5 inline-flex h-2 w-2 shrink-0 rounded-full bg-[#EF4444] ring-2 ring-white/80"
            />
          )}
        </div>

        <p
          style={{ color: theme.subtitleColor }}
          className="flex items-center gap-1 truncate text-[11px] font-semibold tabular-nums"
        >
          <span className="truncate">{statusMeta.label}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0 font-bold">{formatFloatBlockHours(segment.dayHours)}</span>
          {segment.job.assignees.length > 1 && (
            <span
              title={`Compartilhado com ${String(segment.job.assignees.length)} pessoas`}
              className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded bg-black/20 px-1 py-0.5 text-[9px] font-bold"
            >
              <Users className="h-2.5 w-2.5" />
              {segment.job.assignees.length}
            </span>
          )}
        </p>
      </div>

      {/* Hover Quick Duration Controls (-1d / +1d) on last allocated day */}
      {showQuickControls && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="pointer-events-none absolute top-1 right-2 z-20 flex items-center gap-0.5 rounded-md border border-white/20 bg-[#0E1012]/90 p-0.5 opacity-0 shadow-lg transition-opacity group-hover/block:pointer-events-auto group-hover/block:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100"
        >
          <button
            type="button"
            disabled={!canShorten}
            onClick={(e) => {
              e.stopPropagation();
              onShortenOneDay(segment);
            }}
            title={canShorten ? 'Encurtar duração (-1 dia)' : 'Duração mínima de 1 dia'}
            aria-label="Remover 1 dia de duração"
            className="inline-flex h-5 items-center gap-0.5 rounded px-1 text-[10px] font-bold text-[#E5E7EB] transition-colors hover:bg-[#1D2024] hover:text-[#FACC15] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Minus className="h-2.5 w-2.5" />
            <span>1d</span>
          </button>
          <span className="h-3 w-px bg-[#26292E]" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExtendOneDay(segment);
            }}
            title="Estender duração (+1 dia)"
            aria-label="Adicionar 1 dia de duração"
            className="inline-flex h-5 items-center gap-0.5 rounded px-1 text-[10px] font-bold text-[#E5E7EB] transition-colors hover:bg-[#1D2024] hover:text-[#FACC15]"
          >
            <Plus className="h-2.5 w-2.5" />
            <span>1d</span>
          </button>
        </div>
      )}

      {/* Right Resize Handle (last allocated day when visible) */}
      {segment.isLastAllocatedDay && !segment.clippedRight && !isTemp && !isAnyDragActive && (
        <div
          role="presentation"
          title="Arraste para ajustar prazo final"
          onPointerDown={(e) => {
            onStartResize(e, 'resize-end', segment, rowKey);
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="group/rhandle absolute inset-y-0 right-0 z-20 flex w-2 cursor-ew-resize items-center justify-center"
        >
          <span className="h-6 w-[2px] rounded-full bg-white/0 transition-colors group-hover/block:bg-white/45 group-hover/rhandle:bg-[#FACC15]" />
        </div>
      )}

      {/* Bottom Hours Resize Handle */}
      {!isTemp && (!isAnyDragActive || isJobHoursResizing) && (
        <div
          role="presentation"
          title="Arraste para cima ou baixo para ajustar horas estimadas"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onStartHoursResize(e, segment, rowKey);
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="group/vhandle absolute right-2.5 bottom-0 left-2.5 z-20 flex h-2 cursor-ns-resize items-center justify-center"
        >
          <span
            className={`h-[2px] w-7 rounded-full transition-colors ${
              isJobHoursResizing
                ? 'bg-[#FACC15]'
                : 'bg-white/0 group-hover/block:bg-white/45 group-hover/vhandle:bg-[#FACC15]'
            }`}
          />
        </div>
      )}
    </div>
  );
}

interface FloatDayCellProps {
  row: FloatRow;
  day: TimelineDay;
  cell: FloatDayCellData;
  board: BoardDetail;
  isPreviewTarget: boolean;
  isPreviewBlocked: boolean;
  draggedJobIdOnRow: string | null;
  hoveredJobIdOnRow: string | null;
  hoursResizingJobId: string | null;
  hoursResizingDateKey: string | null;
  isAnyDragActive: boolean;
  suppressNextClickRef: RefObject<boolean>;
  onHoverChange: (hovered: HoveredBlockState | null) => void;
  onStartResize: (
    e: ReactPointerEvent<HTMLDivElement>,
    mode: 'resize-start' | 'resize-end',
    segment: FloatBlockSegment,
    rowKey: string,
  ) => void;
  onStartHoursResize: (
    e: ReactPointerEvent<HTMLDivElement>,
    segment: FloatBlockSegment,
    rowKey: string,
  ) => void;
  onExtendOneDay: (segment: FloatBlockSegment) => void;
  onShortenOneDay: (segment: FloatBlockSegment) => void;
  onOpenJobDetails: (job: JobItem) => void;
}

function FloatDayCell({
  row,
  day,
  cell,
  board,
  isPreviewTarget,
  isPreviewBlocked,
  draggedJobIdOnRow,
  hoveredJobIdOnRow,
  hoursResizingJobId,
  hoursResizingDateKey,
  isAnyDragActive,
  suppressNextClickRef,
  onHoverChange,
  onStartResize,
  onStartHoursResize,
  onExtendOneDay,
  onShortenOneDay,
  onOpenJobDetails,
}: FloatDayCellProps) {
  const { setNodeRef } = useDroppable({
    id: `float-cell::${row.key}::${day.dateKey}`,
    data: {
      kind: 'float-cell',
      rowKey: row.key,
      rowKind: row.kind,
      rowLabel: row.label,
      user: row.user,
      dateKey: day.dateKey,
    } satisfies FloatDroppableCellData,
  });

  const cellBgClass = isPreviewTarget
    ? isPreviewBlocked
      ? 'bg-[#EF4444]/16 ring-1 ring-inset ring-[#EF4444]/65'
      : 'bg-[#FACC15]/14 ring-1 ring-inset ring-[#FACC15]/60'
    : day.isToday
      ? 'bg-[#FACC15]/[0.04]'
      : day.isWeekend
        ? 'bg-[#0B0C0E]/65'
        : '';

  return (
    <div
      ref={setNodeRef}
      style={{ height: `${String(row.rowHeightPx)}px` }}
      className={`relative border-r border-[#26292E]/55 transition-colors last:border-r-0 ${cellBgClass}`}
    >
      {/* Allocated Job Blocks */}
      {cell.blocks.map((segment) => (
        <FloatBlockItem
          key={`${row.key}-${segment.job.id}-${segment.dateKey}`}
          segment={segment}
          rowKey={row.key}
          board={board}
          isTemp={segment.job.id.startsWith('temp-')}
          isJobDraggedOnRow={draggedJobIdOnRow === segment.job.id}
          isJobHoveredOnRow={hoveredJobIdOnRow === segment.job.id}
          isJobHoursResizing={
            hoursResizingJobId === segment.job.id && hoursResizingDateKey === segment.dateKey
          }
          isAnyDragActive={isAnyDragActive}
          suppressNextClickRef={suppressNextClickRef}
          onHoverChange={onHoverChange}
          onStartResize={onStartResize}
          onStartHoursResize={onStartHoursResize}
          onExtendOneDay={onExtendOneDay}
          onShortenOneDay={onShortenOneDay}
          onOpenJobDetails={onOpenJobDetails}
        />
      ))}

      {/* Red Daily Overload Alert Bar (> 8h) */}
      {cell.isOverloaded && (
        <div
          title={`Sobrecarga: ${formatFloatHoursCompact(cell.totalHours)} alocadas (capacidade padrão ${String(DAILY_CAPACITY_HOURS)}h/dia)`}
          style={{ height: `${String(FLOAT_OVERLOAD_BAR_HEIGHT)}px` }}
          className="pointer-events-none absolute right-0 bottom-0 left-0 z-20 flex items-center justify-between gap-1 border-t border-[#EF4444]/65 border-b-[3px] border-b-[#EF4444] bg-[#EF4444]/20 px-2 text-[10px] font-bold text-[#FCA5A5] tabular-nums"
        >
          <span className="inline-flex items-center gap-1 truncate">
            <AlertTriangle className="h-3 w-3 shrink-0 text-[#EF4444]" />
            <span className="truncate">Sobrecarga</span>
          </span>
          <span className="shrink-0 text-[#FECACA]">
            {formatFloatHoursCompact(cell.totalHours)} / {DAILY_CAPACITY_HOURS}h
          </span>
        </div>
      )}
    </div>
  );
}

function FloatUnscheduledCard({
  job,
  group,
  board,
  onOpenJobDetails,
}: {
  job: JobItem;
  group: KanbanGroupInfo;
  board: BoardDetail;
  onOpenJobDetails: (job: JobItem) => void;
}) {
  const isTemp = job.id.startsWith('temp-');
  const statusMeta = resolveLabelMeta(board.labels, 'STATUS', job.status);
  const priorityMeta = resolveLabelMeta(board.labels, 'PRIORITY', job.priority);
  const hoursFormatted = formatEstimatedHours(job.estimatedHours);

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `float-unscheduled::${job.id}`,
    disabled: isTemp,
    data: {
      kind: 'unscheduled-job',
      job,
      group,
    } satisfies FloatDraggableData,
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...(isTemp ? {} : listeners)}
      tabIndex={isTemp ? -1 : 0}
      aria-disabled={isTemp}
      onClick={() => {
        if (!isTemp && !isDragging) {
          onOpenJobDetails(job);
        }
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !isTemp) {
          e.preventDefault();
          onOpenJobDetails(job);
        }
      }}
      style={{ borderLeftColor: group.color }}
      className={`group/unsched flex flex-col justify-between gap-2 rounded-xl border border-[#26292E] border-l-[3px] bg-[#16181A] p-3 text-left transition-colors select-none ${
        isTemp
          ? 'cursor-default opacity-60'
          : 'touch-none cursor-grab hover:border-[#FACC15]/50 hover:bg-[#1D2024] active:cursor-grabbing'
      } ${isDragging ? 'border-dashed opacity-30' : ''}`}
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

        <p className="line-clamp-2 text-xs font-semibold text-[#F3F4F6] group-hover/unsched:text-white">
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

          <span
            title={
              hoursFormatted
                ? `Horas estimadas: ${hoursFormatted}`
                : 'Horas não informadas (usará 8h padrão ao agendar)'
            }
            className="inline-flex items-center gap-1 rounded-full border border-[#26292E] bg-[#0E1012] px-1.5 py-0.5 text-[10px] font-semibold text-[#D1D5DB] tabular-nums"
          >
            <Clock className="h-2.5 w-2.5 text-[#FACC15]" />
            {hoursFormatted || '8h padrão'}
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
  const [scale, setScale] = useState<TimelineScale>('week');
  const [hideWeekends, setHideWeekends] = useState(false);
  const [selectedPersonKeys, setSelectedPersonKeys] = useState<string[]>([]);
  const [sortOrder, setSortOrder] = useState<TimelineSortOrder>('asc');
  const [anchorDateKey, setAnchorDateKey] = useState<string>(() => getTodayDateKey());
  const [isUnscheduledOpen, setIsUnscheduledOpen] = useState(true);

  const [isPeopleMenuOpen, setIsPeopleMenuOpen] = useState(false);
  const [peopleSearch, setPeopleSearch] = useState('');
  const peopleFilterBtnRef = useRef<HTMLButtonElement | null>(null);

  const [hoveredBlock, setHoveredBlock] = useState<HoveredBlockState | null>(null);
  const [activeDrag, setActiveDrag] = useState<FloatDraggableData | null>(null);
  const [overCell, setOverCell] = useState<FloatDroppableCellData | null>(null);
  const [resizeSession, setResizeSession] = useState<ResizeSession | null>(null);
  const [hoursResizeSession, setHoursResizeSession] = useState<HoursResizeSession | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const headerTrackRef = useRef<HTMLDivElement | null>(null);
  const leftStickyRef = useRef<HTMLDivElement | null>(null);
  const todayCellRef = useRef<HTMLDivElement | null>(null);
  const resizeSessionRef = useRef<ResizeSession | null>(null);
  const hoursResizeSessionRef = useRef<HoursResizeSession | null>(null);
  const suppressNextClickRef = useRef(false);
  const pendingCenterTodayRef = useRef(true);

  const previewBoard = useMemo(() => {
    if (!hoursResizeSession?.activated) return board;
    const targetJobId = hoursResizeSession.job.id;
    const nextDailyHours: Record<string, number> = {
      ...hoursResizeSession.baseDailyHoursMap,
      [hoursResizeSession.dateKey]: hoursResizeSession.currentDayHours,
    };
    const nextEstimatedHours = sumDailyHoursRecord(nextDailyHours);
    return {
      ...board,
      groups: board.groups.map((g) => ({
        ...g,
        jobs: g.jobs.map((j) =>
          j.id === targetJobId
            ? { ...j, dailyHours: nextDailyHours, estimatedHours: nextEstimatedHours }
            : j,
        ),
      })),
    };
  }, [board, hoursResizeSession]);

  const floatData = useMemo(
    () =>
      buildBoardFloatData(previewBoard, users, filters, {
        anchorDateKey,
        scale,
        hideWeekends,
        selectedPersonKeys,
        sortOrder,
        includeAllUsers: canManageStructure,
        currentUserId,
      }),
    [
      previewBoard,
      users,
      filters,
      anchorDateKey,
      scale,
      hideWeekends,
      selectedPersonKeys,
      sortOrder,
      canManageStructure,
      currentUserId,
    ],
  );

  const statusLabels = useMemo(() => getBoardLabelsByKind(board.labels, 'STATUS'), [board.labels]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
  );

  const floatCollisionDetection: CollisionDetection = useCallback((args) => {
    const pointer = args.pointerCoordinates;
    if (pointer) {
      const stickyRect = leftStickyRef.current?.getBoundingClientRect();
      if (stickyRect && pointer.x <= stickyRect.right) {
        return [];
      }
      const containerRect = scrollContainerRef.current?.getBoundingClientRect();
      if (containerRect && (pointer.x < containerRect.left || pointer.x > containerRect.right)) {
        return [];
      }
    }
    return pointerWithin(args);
  }, []);

  const centerOnTodayColumn = useCallback(() => {
    const container = scrollContainerRef.current;
    const todayEl = todayCellRef.current;
    if (!container || !todayEl) return;

    const stickyWidth = leftStickyRef.current?.offsetWidth ?? 176;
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
    if (floatData.todayIndex === null) {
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
  }, [anchorDateKey, floatData.todayIndex, scale, hideWeekends, centerOnTodayColumn]);

  useEffect(() => {
    function clearTooltip() {
      setHoveredBlock(null);
    }
    window.addEventListener('scroll', clearTooltip, true);
    window.addEventListener('blur', clearTooltip);
    return () => {
      window.removeEventListener('scroll', clearTooltip, true);
      window.removeEventListener('blur', clearTooltip);
    };
  }, []);

  // --- Edge Resize Handlers ---

  const computeResizePreviewDates = useCallback(
    (session: ResizeSession): { startKey: string; endKey: string } => {
      const trackRect = headerTrackRef.current?.getBoundingClientRect();
      const totalDays = floatData.days.length;
      if (!trackRect || trackRect.width <= 0 || totalDays === 0) {
        return { startKey: session.rangeStartKey, endKey: session.rangeEndKey };
      }
      const hoverIdx = clampVisibleDayIndex(session.currentClientX, trackRect, totalDays);
      const targetKey = floatData.days[hoverIdx]?.dateKey ?? session.rangeStartKey;

      if (session.mode === 'resize-start') {
        const newStartKey = targetKey <= session.rangeEndKey ? targetKey : session.rangeEndKey;
        return { startKey: newStartKey, endKey: session.rangeEndKey };
      }
      const newEndKey = targetKey >= session.rangeStartKey ? targetKey : session.rangeStartKey;
      return { startKey: session.rangeStartKey, endKey: newEndKey };
    },
    [floatData.days],
  );

  const commitResizeSession = useCallback(
    (session: ResizeSession) => {
      const { startKey, endKey } = computeResizePreviewDates(session);
      if (startKey === session.rangeStartKey && endKey === session.rangeEndKey) {
        return;
      }

      const patch: JobUpdatePatch = {
        startDate: toDueDateIso(startKey),
        dueDate: toDueDateIso(endKey),
      };
      const reconciled = reconcileDailyHoursForNewSpan(session.job, startKey, endKey);
      if (reconciled) {
        patch.dailyHours = reconciled.dailyHours;
        patch.estimatedHours = reconciled.estimatedHours;
      }
      onUpdateJob(session.job.id, patch);
    },
    [computeResizePreviewDates, onUpdateJob],
  );

  const isResizing = resizeSession !== null;
  const isActivatedResize = resizeSession?.activated ?? false;

  useEffect(() => {
    if (!isActivatedResize) return;
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = 'ew-resize';
    return () => {
      document.body.style.cursor = prevCursor;
    };
  }, [isActivatedResize]);

  useEffect(() => {
    if (!isResizing) return;

    function finishResize(commit: boolean) {
      const current = resizeSessionRef.current;
      resizeSessionRef.current = null;
      setResizeSession(null);

      if (!current?.activated) return;
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
      if (commit) {
        commitResizeSession(current);
      }
    }

    function handlePointerMove(e: PointerEvent) {
      const current = resizeSessionRef.current;
      if (!current) return;
      const dx = e.clientX - current.startClientX;
      const activated = current.activated || Math.abs(dx) >= 3;
      if (!activated) return;
      if (!current.activated) {
        setHoveredBlock(null);
      }
      const updated: ResizeSession = {
        ...current,
        currentClientX: e.clientX,
        currentClientY: e.clientY,
        activated: true,
      };
      resizeSessionRef.current = updated;
      setResizeSession(updated);
    }

    function handlePointerUp() {
      finishResize(true);
    }

    function handlePointerCancel() {
      finishResize(false);
    }

    function handleKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishResize(false);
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
  }, [isResizing, commitResizeSession]);

  function handleStartResize(
    e: ReactPointerEvent<HTMLDivElement>,
    mode: 'resize-start' | 'resize-end',
    segment: FloatBlockSegment,
    rowKey: string,
  ) {
    if (e.button !== 0 || segment.job.id.startsWith('temp-')) return;
    e.stopPropagation();
    const session: ResizeSession = {
      mode,
      job: segment.job,
      rowKey,
      rangeStartKey: segment.rangeStartKey,
      rangeEndKey: segment.rangeEndKey,
      dateMode: segment.dateMode,
      startClientX: e.clientX,
      currentClientX: e.clientX,
      currentClientY: e.clientY,
      activated: false,
    };
    resizeSessionRef.current = session;
    setResizeSession(session);
  }

  // --- Vertical Hours Resize Handlers ---

  const isHoursResizing = hoursResizeSession !== null;
  const isActivatedHoursResize = hoursResizeSession?.activated ?? false;

  useEffect(() => {
    if (!isActivatedHoursResize) return;
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = 'ns-resize';
    return () => {
      document.body.style.cursor = prevCursor;
    };
  }, [isActivatedHoursResize]);

  useEffect(() => {
    if (!isHoursResizing) return;

    function finishHoursResize(commit: boolean) {
      const current = hoursResizeSessionRef.current;
      hoursResizeSessionRef.current = null;
      setHoursResizeSession(null);

      if (!current?.activated) return;
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);

      if (commit && current.currentDayHours !== current.baseDayHours) {
        const nextDailyHours: Record<string, number> = {
          ...current.baseDailyHoursMap,
          [current.dateKey]: current.currentDayHours,
        };
        const nextEstimatedHours = sumDailyHoursRecord(nextDailyHours);
        onUpdateJob(current.job.id, {
          dailyHours: nextDailyHours,
          estimatedHours: nextEstimatedHours,
        });
      }
    }

    function handlePointerMove(e: PointerEvent) {
      const current = hoursResizeSessionRef.current;
      if (!current) return;

      const dy = e.clientY - current.startClientY;
      const activated = current.activated || Math.abs(dy) >= 4;
      if (!activated) return;

      if (!current.activated) {
        setHoveredBlock(null);
      }

      const deltaDayHours = Math.round(dy / FLOAT_PX_PER_HOUR);
      const nextDayHours =
        deltaDayHours === 0
          ? current.baseDayHours
          : Math.max(1, Math.min(1000, Math.round(current.baseDayHours + deltaDayHours)));

      const updated: HoursResizeSession = {
        ...current,
        currentDayHours: nextDayHours,
        currentClientX: e.clientX,
        currentClientY: e.clientY,
        activated: true,
      };
      hoursResizeSessionRef.current = updated;
      setHoursResizeSession(updated);
    }

    function handlePointerUp() {
      finishHoursResize(true);
    }

    function handlePointerCancel() {
      finishHoursResize(false);
    }

    function handleKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishHoursResize(false);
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
  }, [isHoursResizing, onUpdateJob]);

  function handleStartHoursResize(
    e: ReactPointerEvent<HTMLDivElement>,
    segment: FloatBlockSegment,
    rowKey: string,
  ) {
    if (e.button !== 0 || segment.job.id.startsWith('temp-')) return;
    e.stopPropagation();
    e.preventDefault();
    const allocatedDays = getJobAllocatedDayKeys(segment.rangeStartKey, segment.rangeEndKey);
    const baseDailyHoursMap = buildEffectiveDailyHoursRecord(segment.job, allocatedDays);
    const baseDayHours = baseDailyHoursMap[segment.dateKey] ?? segment.dayHours;
    const session: HoursResizeSession = {
      job: segment.job,
      rowKey,
      dateKey: segment.dateKey,
      baseDayHours,
      currentDayHours: baseDayHours,
      baseDailyHoursMap,
      startClientY: e.clientY,
      currentClientX: e.clientX,
      currentClientY: e.clientY,
      activated: false,
    };
    hoursResizeSessionRef.current = session;
    setHoursResizeSession(session);
  }

  function handleExtendOneDay(segment: FloatBlockSegment) {
    if (segment.job.id.startsWith('temp-')) return;
    const nextEndKey = getNextEndDateKeyForExtend(segment.rangeStartKey, segment.rangeEndKey);
    const patch: JobUpdatePatch = {
      startDate: toDueDateIso(segment.rangeStartKey),
      dueDate: toDueDateIso(nextEndKey),
    };
    const reconciled = reconcileDailyHoursForNewSpan(
      segment.job,
      segment.rangeStartKey,
      nextEndKey,
    );
    if (reconciled) {
      patch.dailyHours = reconciled.dailyHours;
      patch.estimatedHours = reconciled.estimatedHours;
    }
    onUpdateJob(segment.job.id, patch);
  }

  function handleShortenOneDay(segment: FloatBlockSegment) {
    if (segment.job.id.startsWith('temp-')) return;
    const prevEndKey = getPrevEndDateKeyForShorten(segment.rangeStartKey, segment.rangeEndKey);
    if (!prevEndKey) return;
    const patch: JobUpdatePatch = {
      startDate: toDueDateIso(segment.rangeStartKey),
      dueDate: toDueDateIso(prevEndKey),
    };
    const reconciled = reconcileDailyHoursForNewSpan(
      segment.job,
      segment.rangeStartKey,
      prevEndKey,
    );
    if (reconciled) {
      patch.dailyHours = reconciled.dailyHours;
      patch.estimatedHours = reconciled.estimatedHours;
    }
    onUpdateJob(segment.job.id, patch);
  }

  // --- @dnd-kit Drag Handlers ---

  const dropPreview: DropPreviewInfo | null = useMemo(() => {
    if (!activeDrag || !overCell) return null;

    if (activeDrag.kind === 'unscheduled-job') {
      const rowAssigneeId = overCell.rowKind === 'user' ? (overCell.user?.id ?? null) : null;
      const isAlreadyAssignedToRow =
        overCell.rowKind === 'user' &&
        rowAssigneeId !== null &&
        activeDrag.job.assignees.some((a) => a.id === rowAssigneeId);
      const isUnassignedMatch =
        overCell.rowKind === 'unassigned' && activeDrag.job.assignees.length === 0;
      const assigneeDiffers = !isAlreadyAssignedToRow && !isUnassignedMatch;
      const isSelfAssignFromNull =
        overCell.rowKind === 'user' &&
        activeDrag.job.assignees.length === 0 &&
        currentUserId !== null &&
        rowAssigneeId === currentUserId;
      const isBlocked = !canManageStructure && assigneeDiffers && !isSelfAssignFromNull;

      return {
        targetRowKey: overCell.rowKey,
        targetRowLabel: overCell.rowLabel,
        newStartKey: overCell.dateKey,
        newEndKey: overCell.dateKey,
        allocatedDaySet: new Set([overCell.dateKey]),
        deltaDays: 0,
        datesChanged: true,
        rowChanged: assigneeDiffers,
        isBlocked,
        blockedMessage: isBlocked
          ? 'Apenas administradores e gestores podem atribuir a outro responsável'
          : null,
      };
    }

    const deltaDays = diffDateKeys(activeDrag.grabDateKey, overCell.dateKey);
    const newStartKey = shiftDateKey(activeDrag.rangeStartKey, deltaDays);
    const newEndKey = shiftDateKey(activeDrag.rangeEndKey, deltaDays);
    const rowChanged = overCell.rowKey !== activeDrag.sourceRowKey;
    const isBlocked = rowChanged && !canManageStructure;

    return {
      targetRowKey: overCell.rowKey,
      targetRowLabel: overCell.rowLabel,
      newStartKey,
      newEndKey,
      allocatedDaySet: new Set(getJobAllocatedDayKeys(newStartKey, newEndKey)),
      deltaDays,
      datesChanged: deltaDays !== 0,
      rowChanged: rowChanged && !isBlocked,
      isBlocked,
      blockedMessage: isBlocked ? 'Reatribuição de responsável restrita a gestores' : null,
    };
  }, [activeDrag, overCell, canManageStructure, currentUserId]);

  function handleDragStart(event: DragStartEvent) {
    const data = event.active.data.current;
    if (!isFloatDraggableData(data)) return;
    setHoveredBlock(null);
    setActiveDrag(data);
    setOverCell(null);
  }

  function handleDragOver(event: DragOverEvent) {
    const overData = event.over?.data.current;
    setOverCell(isFloatDroppableCellData(overData) ? overData : null);
  }

  function handleDragEnd(event: DragEndEvent) {
    const dragData = event.active.data.current;
    const overData = event.over?.data.current;

    setActiveDrag(null);
    setOverCell(null);

    if (!isFloatDraggableData(dragData) || !isFloatDroppableCellData(overData)) {
      return;
    }

    if (dragData.kind === 'unscheduled-job') {
      const rowAssigneeId = overData.rowKind === 'user' ? (overData.user?.id ?? null) : null;
      const isAlreadyAssignedToRow =
        overData.rowKind === 'user' &&
        rowAssigneeId !== null &&
        dragData.job.assignees.some((a) => a.id === rowAssigneeId);
      const isUnassignedMatch =
        overData.rowKind === 'unassigned' && dragData.job.assignees.length === 0;
      const assigneeDiffers = !isAlreadyAssignedToRow && !isUnassignedMatch;
      const isSelfAssignFromNull =
        overData.rowKind === 'user' &&
        dragData.job.assignees.length === 0 &&
        currentUserId !== null &&
        rowAssigneeId === currentUserId;

      if (!canManageStructure && assigneeDiffers && !isSelfAssignFromNull) {
        onToast?.(
          'error',
          'Apenas administradores e gestores podem atribuir jobs a outro responsável.',
        );
        return;
      }

      const isoDate = toDueDateIso(overData.dateKey);
      const patch: JobUpdatePatch = {
        startDate: isoDate,
        dueDate: isoDate,
      };

      if (overData.rowKind === 'user' && overData.user) {
        const targetUser = overData.user;
        if (!dragData.job.assignees.some((a) => a.id === targetUser.id)) {
          patch.assigneeIds = [targetUser.id];
          patch.assignees = [targetUser];
        }
      } else if (overData.rowKind === 'unassigned' && dragData.job.assignees.length > 0) {
        patch.assigneeIds = [];
        patch.assignees = [];
      }

      onUpdateJob(dragData.job.id, patch);
      return;
    }

    // dragData.kind === 'scheduled-job'
    const deltaDays = diffDateKeys(dragData.grabDateKey, overData.dateKey);
    const rowChanged = overData.rowKey !== dragData.sourceRowKey;
    const datesChanged = deltaDays !== 0;

    if (rowChanged && !canManageStructure) {
      onToast?.(
        'error',
        'Apenas administradores e gestores podem reatribuir o responsável do job.',
      );
      return;
    }

    const patch: JobUpdatePatch = {};

    if (datesChanged) {
      const newStartKey = shiftDateKey(dragData.rangeStartKey, deltaDays);
      const newEndKey = shiftDateKey(dragData.rangeEndKey, deltaDays);
      if (dragData.dateMode === 'range') {
        patch.startDate = toDueDateIso(newStartKey);
        patch.dueDate = toDueDateIso(newEndKey);
      } else if (dragData.dateMode === 'due-only') {
        patch.dueDate = toDueDateIso(newEndKey);
      } else {
        patch.startDate = toDueDateIso(newStartKey);
      }
      if (dragData.job.dailyHours) {
        const shiftedDaily = shiftDailyHoursRecord(dragData.job.dailyHours, deltaDays);
        if (shiftedDaily) {
          patch.dailyHours = shiftedDaily;
        }
      }
    }

    if (rowChanged && canManageStructure) {
      const assigneePatch = buildUpdatedAssigneesForRowMove(
        dragData.job,
        dragData.sourceRowKey,
        overData,
      );
      if (assigneePatch) {
        patch.assigneeIds = assigneePatch.assigneeIds;
        patch.assignees = assigneePatch.assignees;
      }
    }

    if (Object.keys(patch).length > 0) {
      onUpdateJob(dragData.job.id, patch);
    }
  }

  function handleDragCancel() {
    setActiveDrag(null);
    setOverCell(null);
  }

  // --- Navigation & Filter Controls ---

  function handlePrevPeriod() {
    setHoveredBlock(null);
    setAnchorDateKey((prev) => shiftDateKey(prev, -7));
  }

  function handleNextPeriod() {
    setHoveredBlock(null);
    setAnchorDateKey((prev) => shiftDateKey(prev, 7));
  }

  function handleGoToday() {
    setHoveredBlock(null);
    const todayKey = getTodayDateKey();
    pendingCenterTodayRef.current = true;
    if (anchorDateKey === todayKey && floatData.todayIndex !== null) {
      pendingCenterTodayRef.current = false;
      centerOnTodayColumn();
      return;
    }
    setAnchorDateKey(todayKey);
  }

  function handleTogglePersonKey(key: string) {
    setSelectedPersonKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  const resizePreview = useMemo(() => {
    if (!resizeSession?.activated) return null;
    const { startKey, endKey } = computeResizePreviewDates(resizeSession);
    return {
      rowKey: resizeSession.rowKey,
      startKey,
      endKey,
      allocatedDaySet: new Set(getJobAllocatedDayKeys(startKey, endKey)),
    };
  }, [resizeSession, computeResizePreviewDates]);

  const filteredPeopleOptions = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    if (!q) return floatData.filterPeopleOptions;
    return floatData.filterPeopleOptions.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [floatData.filterPeopleOptions, peopleSearch]);

  const selectedPeopleSummary = useMemo(() => {
    if (selectedPersonKeys.length === 0) return 'Todas as pessoas';
    if (selectedPersonKeys.length === 1) {
      const match = floatData.filterPeopleOptions.find((opt) => opt.key === selectedPersonKeys[0]);
      return match?.label ?? '1 pessoa';
    }
    return `${String(selectedPersonKeys.length)} pessoas`;
  }, [selectedPersonKeys, floatData.filterPeopleOptions]);

  const filtersActive = hasActiveFilters(filters);
  const totalDays = floatData.days.length;
  const dayMinWidthPx = scale === 'week' ? (hideWeekends ? 176 : 148) : hideWeekends ? 124 : 108;
  const gridMinWidthPx = totalDays * dayMinWidthPx;
  const isAnyDragActive = activeDrag !== null || isActivatedResize || isActivatedHoursResize;
  const hoursResizingJobId = hoursResizeSession?.activated ? hoursResizeSession.job.id : null;
  const hoursResizingDateKey = hoursResizeSession?.activated ? hoursResizeSession.dateKey : null;
  const hoveredRowKey = hoveredBlock?.rowKey ?? null;
  const hoveredJobId = hoveredBlock?.segment.job.id ?? null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={floatCollisionDetection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className={`space-y-4 pb-6 ${isAnyDragActive ? 'select-none' : ''}`}>
        {/* Top Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#26292E] bg-[#16181A] px-3.5 py-2.5">
          {/* Left: Navigation + Period Label */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#26292E] bg-[#0E1012]">
              <button
                type="button"
                onClick={handlePrevPeriod}
                title="Semana anterior"
                aria-label="Semana anterior"
                className="inline-flex items-center justify-center border-r border-[#26292E] px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={handleGoToday}
                title="Ir para a semana atual"
                className={`border-r border-[#26292E] px-3 py-1.5 text-xs font-semibold transition-colors ${
                  floatData.todayIndex !== null
                    ? 'bg-[#FACC15]/12 text-[#FACC15] hover:bg-[#FACC15]/20'
                    : 'text-[#F3F4F6] hover:bg-[#1D2024] hover:text-[#FACC15]'
                }`}
              >
                Hoje
              </button>

              <button
                type="button"
                onClick={handleNextPeriod}
                title="Próxima semana"
                aria-label="Próxima semana"
                className="inline-flex items-center justify-center px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-[#F3F4F6] tabular-nums">
                {floatData.periodLabel}
              </h2>
              <span className="rounded-md border border-[#26292E] bg-[#0E1012] px-2 py-0.5 text-[11px] font-medium text-[#9CA3AF] tabular-nums">
                {floatData.visibleScheduledJobs}{' '}
                {floatData.visibleScheduledJobs === 1 ? 'alocado' : 'alocados'}
              </span>
            </div>
          </div>

          {/* Right: Scale, Hide Weekends, People Filter, Sort */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Scale Selector */}
            <div
              role="group"
              aria-label="Escala da grade Float"
              className="inline-flex rounded-lg border border-[#26292E] bg-[#0E1012] p-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setHoveredBlock(null);
                  setScale('week');
                }}
                aria-pressed={scale === 'week'}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  scale === 'week'
                    ? 'bg-[#FACC15] font-semibold text-[#0E1012]'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                Semana (7d)
              </button>
              <button
                type="button"
                onClick={() => {
                  setHoveredBlock(null);
                  setScale('2weeks');
                }}
                aria-pressed={scale === '2weeks'}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  scale === '2weeks'
                    ? 'bg-[#FACC15] font-semibold text-[#0E1012]'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                2 Semanas (14d)
              </button>
            </div>

            {/* Hide Weekends Toggle */}
            <button
              type="button"
              onClick={() => {
                setHoveredBlock(null);
                setHideWeekends((prev) => !prev);
              }}
              aria-pressed={hideWeekends}
              title="Mostrar apenas dias úteis (Seg–Sex)"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                hideWeekends
                  ? 'border-[#FACC15]/50 bg-[#FACC15]/12 text-[#FACC15]'
                  : 'border-[#26292E] bg-[#0E1012] text-[#9CA3AF] hover:border-[#3A3F47] hover:text-[#F3F4F6]'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Ocultar fins de semana</span>
            </button>

            {/* Quick People Filter */}
            <button
              ref={peopleFilterBtnRef}
              type="button"
              onClick={() => {
                setPeopleSearch('');
                setIsPeopleMenuOpen((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                selectedPersonKeys.length > 0
                  ? 'border-[#FACC15]/50 bg-[#FACC15]/12 text-[#FACC15]'
                  : 'border-[#26292E] bg-[#0E1012] text-[#D1D5DB] hover:border-[#3A3F47] hover:text-[#F3F4F6]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span className="max-w-[144px] truncate">{selectedPeopleSummary}</span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>

            <FloatingPopover
              isOpen={isPeopleMenuOpen}
              anchorRef={peopleFilterBtnRef}
              onClose={() => {
                setIsPeopleMenuOpen(false);
              }}
              align="end"
              minWidth={248}
            >
              <div className="space-y-1.5 p-1">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#6B7280]" />
                  <input
                    type="text"
                    autoFocus
                    value={peopleSearch}
                    onChange={(e) => {
                      setPeopleSearch(e.target.value);
                    }}
                    placeholder="Filtrar pessoa..."
                    className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] py-1.5 pr-2.5 pl-8 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedPersonKeys([]);
                    setIsPeopleMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                    selectedPersonKeys.length === 0
                      ? 'bg-[#1D2024] font-semibold text-[#FACC15]'
                      : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                  }`}
                >
                  <span>Todas as pessoas</span>
                  {selectedPersonKeys.length === 0 && <Check className="h-3.5 w-3.5" />}
                </button>

                <div className="border-t border-[#26292E]" />

                <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
                  {filteredPeopleOptions.length === 0 ? (
                    <p className="px-2 py-3 text-center text-[11px] text-[#6B7280]">
                      Nenhuma pessoa encontrada.
                    </p>
                  ) : (
                    filteredPeopleOptions.map((option) => {
                      const checked = selectedPersonKeys.includes(option.key);
                      return (
                        <button
                          key={option.key}
                          type="button"
                          onClick={() => {
                            handleTogglePersonKey(option.key);
                          }}
                          className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                            checked
                              ? 'bg-[#1D2024] font-semibold text-[#F3F4F6]'
                              : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                              checked
                                ? 'border-[#FACC15] bg-[#FACC15] text-[#0E1012]'
                                : 'border-[#3A3F47] bg-[#0E1012] text-transparent'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>

                          {option.user ? (
                            <UserAvatar
                              id={option.user.id}
                              name={option.user.name}
                              avatarUrl={option.user.avatarUrl}
                              size="xs"
                            />
                          ) : (
                            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-dashed border-[#3A3F47] text-[#9CA3AF]">
                              <UserX className="h-3 w-3" />
                            </span>
                          )}

                          <span className="min-w-0 flex-1 truncate">{option.label}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </FloatingPopover>

            {/* Row Sort Order */}
            <button
              type="button"
              onClick={() => {
                setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
              }}
              title={
                sortOrder === 'asc'
                  ? 'Ordenado de A→Z (clique para Z→A)'
                  : 'Ordenado de Z→A (clique para A→Z)'
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs font-semibold text-[#D1D5DB] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15]"
            >
              {sortOrder === 'asc' ? (
                <ArrowUpAZ className="h-3.5 w-3.5 text-[#FACC15]" />
              ) : (
                <ArrowDownZA className="h-3.5 w-3.5 text-[#FACC15]" />
              )}
              <span>{sortOrder === 'asc' ? 'A→Z' : 'Z→A'}</span>
            </button>
          </div>
        </div>

        {/* Empty Filter Banner */}
        {filtersActive && floatData.totalFilteredJobs === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#26292E] bg-[#16181A]/80 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-[#9CA3AF]">
              <SearchX className="h-4 w-4 shrink-0 text-[#6B7280]" />
              <span>Nenhum job corresponde aos filtros ativos nesta Visão Float.</span>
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
        {floatData.totalScheduledJobs > 0 &&
          floatData.visibleScheduledJobs === 0 &&
          floatData.nearestScheduledDateKey && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#26292E] bg-[#16181A]/90 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-[#9CA3AF]">
                <Calendar className="h-4 w-4 shrink-0 text-[#FACC15]" />
                <span>
                  Nenhum job alocado neste intervalo, mas há{' '}
                  <strong className="text-[#F3F4F6] tabular-nums">
                    {floatData.totalScheduledJobs}
                  </strong>{' '}
                  {floatData.totalScheduledJobs === 1 ? 'job agendado' : 'jobs agendados'} em outro
                  período.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (floatData.nearestScheduledDateKey) {
                    setHoveredBlock(null);
                    setAnchorDateKey(floatData.nearestScheduledDateKey);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FACC15]/40 bg-[#FACC15]/10 px-2.5 py-1 text-xs font-semibold text-[#FACC15] transition-colors hover:bg-[#FACC15]/20"
              >
                Ir para {formatDateKeyShort(floatData.nearestScheduledDateKey)}
              </button>
            </div>
          )}

        {/* Main Float Capacity Grid */}
        <section
          aria-label="Grade de alocação de capacidade Float"
          className="overflow-hidden rounded-xl border border-[#26292E] bg-[#16181A] shadow-sm"
        >
          <div ref={scrollContainerRef} className="overflow-x-auto">
            <div className="w-max min-w-full">
              {/* Grid Header */}
              <div className="flex border-b border-[#26292E] bg-[#121417]">
                {/* Sticky Top-Left Cell */}
                <div
                  ref={leftStickyRef}
                  className="sticky left-0 z-30 flex w-[148px] shrink-0 flex-col items-center justify-center border-r border-[#26292E] bg-[#121417] px-3 py-3 text-center shadow-[4px_0_12px_rgba(0,0,0,0.35)] sm:w-[176px]"
                >
                  <span className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                    Equipe
                  </span>
                  <span className="mt-0.5 text-[11px] text-[#9CA3AF] tabular-nums">
                    {floatData.rows.length} {floatData.rows.length === 1 ? 'pessoa' : 'pessoas'}
                  </span>
                </div>

                {/* Day Columns Header */}
                <div
                  ref={headerTrackRef}
                  className="grid flex-1"
                  style={{
                    minWidth: `${String(gridMinWidthPx)}px`,
                    gridTemplateColumns: `repeat(${String(totalDays)}, minmax(0, 1fr))`,
                  }}
                >
                  {floatData.days.map((day, idx) => {
                    const isPreviewDay =
                      (dropPreview !== null &&
                        !dropPreview.isBlocked &&
                        dropPreview.allocatedDaySet.has(day.dateKey)) ||
                      (resizePreview !== null && resizePreview.allocatedDaySet.has(day.dateKey));

                    return (
                      <div
                        key={day.dateKey}
                        ref={day.isToday ? todayCellRef : undefined}
                        className={`relative flex flex-col items-center justify-center border-r border-[#26292E]/70 px-2 py-2.5 text-center transition-colors last:border-r-0 ${
                          isPreviewDay
                            ? 'bg-[#FACC15]/16'
                            : day.isToday
                              ? 'bg-[#FACC15]/10'
                              : day.isWeekend
                                ? 'bg-[#0B0C0E]/85'
                                : 'bg-[#121417]'
                        }`}
                      >
                        {(day.isToday || isPreviewDay) && (
                          <span
                            aria-hidden="true"
                            className="absolute top-0 right-0 left-0 h-[3px] bg-[#FACC15]"
                          />
                        )}

                        <span
                          className={`text-[11px] font-semibold tracking-wider uppercase ${
                            day.isToday || isPreviewDay
                              ? 'text-[#FACC15]'
                              : day.isWeekend
                                ? 'text-[#6B7280]'
                                : 'text-[#9CA3AF]'
                          }`}
                        >
                          {day.weekdayShort}
                        </span>

                        <div className="mt-1 flex items-baseline justify-center gap-1">
                          <span
                            className={`inline-flex min-w-[28px] items-center justify-center rounded-md px-1.5 py-0.5 text-lg leading-none font-bold tabular-nums ${
                              day.isToday
                                ? 'bg-[#FACC15] text-[#0E1012] shadow-sm'
                                : isPreviewDay
                                  ? 'text-[#FACC15]'
                                  : day.isWeekend
                                    ? 'text-[#6B7280]'
                                    : 'text-[#F3F4F6]'
                            }`}
                          >
                            {day.dayNumberShort}
                          </span>
                          {(day.isFirstOfMonth || idx === 0) && (
                            <span className="text-[10px] font-semibold text-[#6B7280] uppercase">
                              {day.monthShort}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Grid Body Rows */}
              {floatData.rows.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <Calendar className="h-7 w-7 text-[#4B5563]" />
                  <p className="mt-2.5 text-xs font-semibold text-[#D1D5DB]">
                    Nenhuma pessoa para exibir neste filtro
                  </p>
                  <p className="mt-1 max-w-md text-[11px] text-[#6B7280]">
                    Ajuste o filtro de pessoas ou os filtros do board para visualizar a capacidade
                    da equipe.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#26292E]/80">
                  {floatData.rows.map((row) => {
                    const isTargetDropRow =
                      dropPreview !== null && dropPreview.targetRowKey === row.key;
                    const isRowBlocked =
                      dropPreview !== null &&
                      dropPreview.targetRowKey === row.key &&
                      dropPreview.isBlocked;

                    const activeDraggedJobIdOnRow =
                      activeDrag?.kind === 'scheduled-job' && activeDrag.sourceRowKey === row.key
                        ? activeDrag.job.id
                        : null;

                    const activeHoveredJobIdOnRow = hoveredRowKey === row.key ? hoveredJobId : null;

                    return (
                      <div key={row.key} className="group/frow flex items-stretch">
                        {/* Sticky Left Person Vertical Card */}
                        <div
                          className={`sticky left-0 z-20 flex w-[148px] shrink-0 flex-col items-center justify-center gap-1.5 border-r border-[#26292E] px-3 py-3 text-center shadow-[4px_0_12px_rgba(0,0,0,0.35)] transition-colors sm:w-[176px] ${
                            isRowBlocked
                              ? 'bg-[#231518]'
                              : isTargetDropRow
                                ? 'bg-[#20221C]'
                                : 'bg-[#16181A] group-hover/frow:bg-[#1A1D22]'
                          }`}
                        >
                          {row.kind === 'user' && row.user ? (
                            <UserAvatar
                              id={row.user.id}
                              name={row.user.name}
                              avatarUrl={row.user.avatarUrl}
                              size="lg"
                            />
                          ) : (
                            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-[#3A3F47] bg-[#0E1012] text-[#9CA3AF]">
                              <UserX className="h-4 w-4" />
                            </span>
                          )}

                          <p
                            title={row.label}
                            className={`line-clamp-2 text-xs leading-tight font-semibold ${
                              isTargetDropRow && !isRowBlocked
                                ? 'text-[#FACC15]'
                                : row.kind === 'unassigned'
                                  ? 'text-[#9CA3AF] italic'
                                  : 'text-[#F3F4F6]'
                            }`}
                          >
                            {row.label}
                          </p>

                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                              row.hasOverload
                                ? 'border-[#EF4444]/45 bg-[#EF4444]/12 text-[#FCA5A5]'
                                : row.totalHoursInPeriod > 0
                                  ? 'border-[#26292E] bg-[#0E1012] text-[#D1D5DB]'
                                  : 'border-[#26292E]/70 bg-[#0E1012]/60 text-[#6B7280]'
                            }`}
                          >
                            {formatFloatHoursCompact(row.totalHoursInPeriod)}
                            {row.jobsInPeriodCount > 0 && (
                              <span className="text-[#6B7280]">
                                · {row.jobsInPeriodCount}{' '}
                                {row.jobsInPeriodCount === 1 ? 'job' : 'jobs'}
                              </span>
                            )}
                          </span>
                        </div>

                        {/* Day Cells Track */}
                        <div
                          className="grid flex-1"
                          style={{
                            minWidth: `${String(gridMinWidthPx)}px`,
                            gridTemplateColumns: `repeat(${String(totalDays)}, minmax(0, 1fr))`,
                          }}
                        >
                          {floatData.days.map((day) => {
                            const cell: FloatDayCellData = row.dayCells[day.dateKey] ?? {
                              dateKey: day.dateKey,
                              blocks: [],
                              totalHours: 0,
                              isOverloaded: false,
                            };

                            const isDropPreviewCell =
                              dropPreview !== null &&
                              dropPreview.targetRowKey === row.key &&
                              dropPreview.allocatedDaySet.has(day.dateKey);

                            const isResizePreviewCell =
                              resizePreview !== null &&
                              resizePreview.rowKey === row.key &&
                              resizePreview.allocatedDaySet.has(day.dateKey);

                            return (
                              <FloatDayCell
                                key={day.dateKey}
                                row={row}
                                day={day}
                                cell={cell}
                                board={previewBoard}
                                isPreviewTarget={isDropPreviewCell || isResizePreviewCell}
                                isPreviewBlocked={isDropPreviewCell && isRowBlocked}
                                draggedJobIdOnRow={activeDraggedJobIdOnRow}
                                hoveredJobIdOnRow={activeHoveredJobIdOnRow}
                                hoursResizingJobId={hoursResizingJobId}
                                hoursResizingDateKey={hoursResizingDateKey}
                                isAnyDragActive={isAnyDragActive}
                                suppressNextClickRef={suppressNextClickRef}
                                onHoverChange={setHoveredBlock}
                                onStartResize={handleStartResize}
                                onStartHoursResize={handleStartHoursResize}
                                onExtendOneDay={handleExtendOneDay}
                                onShortenOneDay={handleShortenOneDay}
                                onOpenJobDetails={onOpenJobDetails}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Status & Capacity Legend Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#26292E] bg-[#121417] px-3.5 py-2 text-[10px] text-[#9CA3AF]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {statusLabels.map((lbl) => (
                <span key={lbl.key} className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-sm ${lbl.isDone ? 'opacity-45' : ''}`}
                    style={{ backgroundColor: lbl.color }}
                  />
                  <span className={lbl.isDone ? 'text-[#6B7280]' : ''}>{lbl.label}</span>
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#6B7280]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-[#9CA3AF]" />
                Capacidade padrão: {DAILY_CAPACITY_HOURS}h/dia
              </span>
              <span className="inline-flex items-center gap-1 text-[#FCA5A5]">
                <AlertTriangle className="h-3 w-3 text-[#EF4444]" />
                Sobrecarga (&gt;{DAILY_CAPACITY_HOURS}h)
              </span>
              <span className="inline-flex items-center gap-1 text-[#FACC15]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#FACC15]" />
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
                  floatData.unscheduledJobs.length > 0
                    ? 'border-[#FACC15]/35 bg-[#FACC15]/10 text-[#FACC15]'
                    : 'border-[#26292E] bg-[#0E1012] text-[#6B7280]'
                }`}
              >
                {floatData.unscheduledJobs.length}
              </span>
            </div>

            <span className="hidden text-[11px] text-[#6B7280] sm:inline">
              Arraste um job para qualquer dia e pessoa na grade para agendar
            </span>
          </button>

          {isUnscheduledOpen && (
            <div className="border-t border-[#26292E] bg-[#121417]/60 p-3.5">
              {floatData.unscheduledJobs.length === 0 ? (
                <p className="py-2 text-center text-xs text-[#6B7280]">
                  {filtersActive && floatData.totalFilteredJobs === 0
                    ? 'Nenhum job sem datas corresponde aos filtros ativos.'
                    : 'Todos os jobs filtrados possuem data de início ou prazo definidos.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {floatData.unscheduledJobs.map(({ job, group }) => (
                    <FloatUnscheduledCard
                      key={job.id}
                      job={job}
                      group={group}
                      board={board}
                      onOpenJobDetails={onOpenJobDetails}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Tooltip & Resize HUD */}
        {hoveredBlock && !isAnyDragActive && (
          <FloatBlockTooltip hovered={hoveredBlock} board={board} />
        )}
        {resizeSession?.activated && resizePreview && (
          <FloatResizeHud
            session={resizeSession}
            previewStartKey={resizePreview.startKey}
            previewEndKey={resizePreview.endKey}
          />
        )}
        {hoursResizeSession?.activated && <FloatHoursResizeHud session={hoursResizeSession} />}
      </div>

      {/* @dnd-kit DragOverlay */}
      <DragOverlay dropAnimation={null}>
        {activeDrag ? (
          <FloatDragOverlayCard activeDrag={activeDrag} dropPreview={dropPreview} board={board} />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
