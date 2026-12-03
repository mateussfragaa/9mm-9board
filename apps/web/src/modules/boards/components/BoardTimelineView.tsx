import {
  JOB_PRIORITY_META,
  JOB_STATUS_META,
  JOB_STATUSES,
  type BoardDetail,
  type BoardUserSummary,
  type JobItem,
} from '@9board/shared';
import {
  AlertTriangle,
  Calendar,
  CalendarOff,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  Layers,
  RotateCcw,
  SearchX,
  UserX,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildBoardTimelineData,
  formatDateKeyFull,
  formatDateKeyShort,
  getMonthStartDateKey,
  getTodayDateKey,
  hasActiveFilters,
  shiftDateKey,
  shiftMonthDateKey,
  type BoardFiltersState,
  type TimelineBarItem,
  type TimelineGroupBy,
  type TimelineZoom,
} from '../board.utils';
import { UserAvatar } from './UserAvatar';

interface BoardTimelineViewProps {
  board: BoardDetail;
  users: BoardUserSummary[];
  filters: BoardFiltersState;
  onClearFilters: () => void;
  onOpenJobDetails: (job: JobItem) => void;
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

const ROW_PAD_Y = 10;
const BAR_HEIGHT = 34;
const BAR_GAP = 6;
const MIN_ROW_HEIGHT = 58;

function getBarTooltipTitle(bar: TimelineBarItem): string {
  const statusLabel = JOB_STATUS_META[bar.job.status].label;
  const priorityLabel = JOB_PRIORITY_META[bar.job.priority].label;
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

function TimelineBarTooltip({ hovered }: { hovered: HoveredBarState }) {
  const { bar, rect } = hovered;
  const statusMeta = JOB_STATUS_META[bar.job.status];
  const priorityMeta = JOB_PRIORITY_META[bar.job.priority];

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
            {bar.job.assignee ? (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-[#D1D5DB]">
                <UserAvatar
                  id={bar.job.assignee.id}
                  name={bar.job.assignee.name}
                  avatarUrl={bar.job.assignee.avatarUrl}
                  size="xs"
                />
                <span className="truncate">{bar.job.assignee.name}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#6B7280] italic">
                <UserX className="h-3 w-3" />
                Sem responsável
              </span>
            )}

            <span className="shrink-0 text-[10px] text-[#6B7280]">Clique para abrir</span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function BoardTimelineView({
  board,
  users,
  filters,
  onClearFilters,
  onOpenJobDetails,
}: BoardTimelineViewProps) {
  const [zoom, setZoom] = useState<TimelineZoom>('2weeks');
  const [groupBy, setGroupBy] = useState<TimelineGroupBy>('assignee');
  const [anchorDateKey, setAnchorDateKey] = useState<string>(() => getTodayDateKey());
  const [isUnscheduledOpen, setIsUnscheduledOpen] = useState(true);
  const [hoveredBar, setHoveredBar] = useState<HoveredBarState | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const todayCellRef = useRef<HTMLDivElement | null>(null);
  const leftStickyRef = useRef<HTMLDivElement | null>(null);
  const pendingCenterTodayRef = useRef(true);

  const timeline = useMemo(
    () =>
      buildBoardTimelineData(board, users, filters, {
        anchorDateKey,
        zoom,
        groupBy,
      }),
    [board, users, filters, anchorDateKey, zoom, groupBy],
  );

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

  return (
    <div className="space-y-4 pb-6">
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
                className="relative grid flex-1"
                style={{
                  minWidth: `${String(gridMinWidthPx)}px`,
                  gridTemplateColumns: `repeat(${String(totalDays)}, minmax(0, 1fr))`,
                }}
              >
                {timeline.days.map((day, idx) => (
                  <div
                    key={day.dateKey}
                    ref={day.isToday ? todayCellRef : undefined}
                    className={`relative flex flex-col items-center justify-center border-r border-[#26292E]/70 px-1 py-2 text-center last:border-r-0 ${
                      day.isToday
                        ? 'bg-[#FACC15]/12'
                        : day.isWeekend
                          ? 'bg-[#0B0C0E]/85'
                          : 'bg-[#121417]'
                    }`}
                  >
                    {day.isToday && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 right-0 left-0 h-[2px] bg-[#FACC15]"
                      />
                    )}

                    <span
                      className={`text-[10px] font-semibold tracking-wider uppercase ${
                        day.isToday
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
                ))}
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

                  return (
                    <div
                      key={row.key}
                      className="group/trow flex transition-colors hover:bg-[#1A1D22]/45"
                    >
                      {/* Sticky Left Cell */}
                      <div className="sticky left-0 z-20 flex w-[208px] shrink-0 items-center justify-between gap-2.5 border-r border-[#26292E] bg-[#16181A] px-3.5 py-2.5 shadow-[4px_0_12px_rgba(0,0,0,0.35)] transition-colors group-hover/trow:bg-[#1B1E23] sm:w-[248px]">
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
                                row.kind === 'unassigned'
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
                          {timeline.days.map((day) => (
                            <div
                              key={day.dateKey}
                              className={`h-full border-r border-[#26292E]/45 last:border-r-0 ${
                                day.isToday
                                  ? 'bg-[#FACC15]/[0.045]'
                                  : day.isWeekend
                                    ? 'bg-[#0B0C0E]/60'
                                    : ''
                              }`}
                            />
                          ))}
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
                          const statusMeta = JOB_STATUS_META[bar.job.status];
                          const isTemp = bar.job.id.startsWith('temp-');
                          const spanDays = bar.endIndex - bar.startIndex + 1;
                          const leftPercent = (bar.startIndex / totalDays) * 100;
                          const widthPercent = (spanDays / totalDays) * 100;
                          const insetLeft = bar.clippedLeft ? 0 : 3;
                          const insetRight = bar.clippedRight ? 0 : 3;
                          const topPx = ROW_PAD_Y + bar.laneIndex * (BAR_HEIGHT + BAR_GAP);
                          const isNarrowCell = zoom === 'month' && spanDays === 1;

                          return (
                            <button
                              key={bar.job.id}
                              type="button"
                              disabled={isTemp}
                              title={getBarTooltipTitle(bar)}
                              onMouseEnter={(e) => {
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
                                setHoveredBar(null);
                                onOpenJobDetails(bar.job);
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
                              className={`group/bar absolute z-10 flex items-center gap-1.5 overflow-hidden border px-2 text-left shadow-xs transition-all hover:z-20 hover:brightness-125 hover:ring-1 hover:ring-[#FACC15]/70 focus:z-20 focus:ring-2 focus:ring-[#FACC15] focus:outline-hidden disabled:cursor-default disabled:opacity-60 ${
                                bar.clippedLeft ? 'rounded-l-none' : 'rounded-l-md'
                              } ${bar.clippedRight ? 'rounded-r-none' : 'rounded-r-md'}`}
                            >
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

                              {groupBy === 'group' && bar.job.assignee && !isNarrowCell && (
                                <span className="shrink-0">
                                  <UserAvatar
                                    id={bar.job.assignee.id}
                                    name={bar.job.assignee.name}
                                    avatarUrl={bar.job.assignee.avatarUrl}
                                    size="xs"
                                  />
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
                            </button>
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

        {/* Compact Status & Indicators Legend Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#26292E] bg-[#121417] px-3.5 py-2 text-[10px] text-[#9CA3AF]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {JOB_STATUSES.map((status) => {
              const meta = JOB_STATUS_META[status];
              return (
                <span key={status} className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
                  <span>{meta.label}</span>
                </span>
              );
            })}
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
            Clique em um job para definir início ou prazo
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
                  const statusMeta = JOB_STATUS_META[job.status];
                  const priorityMeta = JOB_PRIORITY_META[job.priority];
                  const isTemp = job.id.startsWith('temp-');

                  return (
                    <button
                      key={job.id}
                      type="button"
                      disabled={isTemp}
                      onClick={() => {
                        onOpenJobDetails(job);
                      }}
                      style={{ borderLeftColor: group.color }}
                      className="group/unsched flex flex-col justify-between gap-2 rounded-xl border border-[#26292E] border-l-[3px] bg-[#16181A] p-3 text-left transition-colors hover:border-[#FACC15]/50 hover:bg-[#1D2024] disabled:cursor-default disabled:opacity-60"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex min-w-0 items-center gap-1.5 text-[10px] font-medium text-[#9CA3AF]">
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

                        {job.assignee ? (
                          <div
                            title={job.assignee.name}
                            className="flex min-w-0 items-center gap-1.5"
                          >
                            <UserAvatar
                              id={job.assignee.id}
                              name={job.assignee.name}
                              avatarUrl={job.assignee.avatarUrl}
                              size="xs"
                            />
                          </div>
                        ) : (
                          <span
                            title="Sem responsável"
                            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#26292E] bg-[#0E1012] text-[#6B7280]"
                          >
                            <UserX className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {hoveredBar && <TimelineBarTooltip hovered={hoveredBar} />}
    </div>
  );
}
