import type { BoardDetail, JobItem, JobStatus } from '@9board/shared';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Flame,
  Layers,
  RotateCcw,
  SearchX,
  UserX,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  buildBoardDashboardData,
  formatDueDateShort,
  getBoardLabelsByKind,
  hasActiveFilters,
  resolveLabelMeta,
  type BoardFiltersState,
  type DashboardCriticalJobItem,
  type DashboardStatusMetric,
} from '../board.utils';
import { UserAvatar } from './UserAvatar';

interface BoardDashboardViewProps {
  board: BoardDetail;
  filters: BoardFiltersState;
  onClearFilters: () => void;
  onOpenJobDetails: (job: JobItem) => void;
}

const DONUT_RADIUS = 64;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

function formatCriticalBadge(item: DashboardCriticalJobItem): {
  label: string;
  badgeClass: string;
} {
  if (item.daysDiff < 0) {
    const overdueDays = Math.abs(item.daysDiff);
    return {
      label: overdueDays === 1 ? 'Atrasado 1d' : `Atrasado ${String(overdueDays)}d`,
      badgeClass: 'border-[#E2445C]/45 bg-[#E2445C]/15 text-[#FCA5A5]',
    };
  }
  if (item.daysDiff === 0) {
    return {
      label: 'Vence hoje',
      badgeClass: 'border-[#FDAB3D]/45 bg-[#FDAB3D]/15 text-[#FCD34D]',
    };
  }
  if (item.daysDiff === 1) {
    return {
      label: 'Amanhã',
      badgeClass: 'border-[#FACC15]/40 bg-[#FACC15]/12 text-[#FDE047]',
    };
  }
  return {
    label: `Em ${String(item.daysDiff)}d`,
    badgeClass: 'border-[#579BFC]/35 bg-[#579BFC]/12 text-[#93C5FD]',
  };
}

interface StatusDonutChartProps {
  totalJobs: number;
  filtersActive: boolean;
  breakdown: DashboardStatusMetric[];
}

function StatusDonutChart({ totalJobs, filtersActive, breakdown }: StatusDonutChartProps) {
  const [hoveredStatus, setHoveredStatus] = useState<JobStatus | null>(null);

  const nonZeroSlices = useMemo(() => {
    if (totalJobs === 0) return [];
    let offsetAcc = 0;
    return breakdown
      .filter((item) => item.count > 0)
      .map((item) => {
        const arcLength = (item.count / totalJobs) * DONUT_CIRCUMFERENCE;
        const slice = {
          ...item,
          arcLength,
          dashOffset: -offsetAcc,
        };
        offsetAcc += arcLength;
        return slice;
      });
  }, [breakdown, totalJobs]);

  const hoveredItem = hoveredStatus
    ? (breakdown.find((item) => item.status === hoveredStatus) ?? null)
    : null;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      {/* SVG Donut */}
      <div className="relative flex h-[176px] w-[176px] shrink-0 items-center justify-center">
        <svg viewBox="0 0 176 176" className="h-full w-full -rotate-90">
          {/* Base Ring */}
          <circle cx="88" cy="88" r={DONUT_RADIUS} fill="none" stroke="#0E1012" strokeWidth="22" />
          <circle
            cx="88"
            cy="88"
            r={DONUT_RADIUS}
            fill="none"
            stroke="#26292E"
            strokeWidth="20"
            strokeOpacity={totalJobs === 0 ? 0.8 : 0.25}
          />

          {nonZeroSlices.map((slice) => {
            const isHovered = hoveredStatus === slice.status;
            const isDimmed = hoveredStatus !== null && !isHovered;
            // Subtract tiny visual gap when multiple slices exist
            const gap = nonZeroSlices.length > 1 ? Math.min(2.5, slice.arcLength * 0.25) : 0;
            const visibleLength = Math.max(0.5, slice.arcLength - gap);

            return (
              <circle
                key={slice.status}
                cx="88"
                cy="88"
                r={DONUT_RADIUS}
                fill="none"
                stroke={slice.color}
                strokeWidth={isHovered ? 24 : 20}
                strokeDasharray={`${String(visibleLength)} ${String(DONUT_CIRCUMFERENCE)}`}
                strokeDashoffset={slice.dashOffset}
                strokeLinecap="butt"
                onMouseEnter={() => {
                  setHoveredStatus(slice.status);
                }}
                onMouseLeave={() => {
                  setHoveredStatus(null);
                }}
                className="cursor-pointer transition-all duration-150"
                style={{ opacity: isDimmed ? 0.35 : 1 }}
              />
            );
          })}
        </svg>

        {/* Center Readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          {hoveredItem ? (
            <>
              <span
                className="text-2xl font-bold tracking-tight tabular-nums"
                style={{ color: hoveredItem.color }}
              >
                {hoveredItem.count}
              </span>
              <span className="mt-0.5 max-w-[96px] truncate text-[11px] font-semibold text-[#F3F4F6]">
                {hoveredItem.label}
              </span>
              <span className="text-[10px] font-medium text-[#9CA3AF] tabular-nums">
                {hoveredItem.percentage}%
              </span>
            </>
          ) : (
            <>
              <span className="text-2xl font-bold tracking-tight text-[#F3F4F6] tabular-nums">
                {totalJobs}
              </span>
              <span className="mt-0.5 text-[10px] font-semibold tracking-wider text-[#9CA3AF] uppercase">
                {filtersActive ? 'Filtrados' : totalJobs === 1 ? 'Job' : 'Jobs'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Status Breakdown List */}
      <div className="w-full min-w-0 flex-1 space-y-1.5">
        {breakdown.map((item) => {
          const isHovered = hoveredStatus === item.status;
          const isDimmed = hoveredStatus !== null && !isHovered;
          return (
            <div
              key={item.status}
              onMouseEnter={() => {
                setHoveredStatus(item.status);
              }}
              onMouseLeave={() => {
                setHoveredStatus(null);
              }}
              className={`flex items-center justify-between gap-3 rounded-lg border px-2.5 py-1.5 text-xs transition-all ${
                isHovered
                  ? 'border-[#3A3F47] bg-[#1D2024]'
                  : 'border-transparent bg-[#0E1012]/50 hover:border-[#26292E]'
              } ${isDimmed ? 'opacity-50' : 'opacity-100'}`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate font-medium text-[#E5E7EB]">{item.label}</span>
              </div>

              <div className="flex shrink-0 items-center gap-2.5 tabular-nums">
                <span className="font-bold text-[#F3F4F6]">{item.count}</span>
                <span className="w-9 text-right text-[11px] text-[#9CA3AF]">
                  {item.percentage}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BoardDashboardView({
  board,
  filters,
  onClearFilters,
  onOpenJobDetails,
}: BoardDashboardViewProps) {
  const data = useMemo(() => buildBoardDashboardData(board, filters), [board, filters]);
  const statusLabels = useMemo(() => getBoardLabelsByKind(board.labels, 'STATUS'), [board.labels]);
  const filtersActive = hasActiveFilters(filters);

  return (
    <div className="space-y-5 pb-6">
      {filtersActive && data.totalJobs === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#26292E] bg-[#16181A]/80 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-[#9CA3AF]">
            <SearchX className="h-4 w-4 shrink-0 text-[#6B7280]" />
            <span>Nenhum job corresponde aos filtros ativos no Dashboard.</span>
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

      {/* 1. KPI Row (4 Cards) */}
      <section
        aria-label="Indicadores principais do board"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* KPI 1: Total de Jobs */}
        <article className="flex flex-col justify-between rounded-xl border border-[#26292E] bg-[#16181A] p-4 shadow-xs transition-colors hover:border-[#32363E]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-[0.06em] text-[#9CA3AF] uppercase">
              Total de Jobs
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#26292E] bg-[#0E1012] text-[#FACC15]">
              <Layers className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-bold tracking-tight text-[#F3F4F6] tabular-nums">
              {data.totalJobs}
            </p>
            <p className="mt-1 text-xs text-[#9CA3AF] tabular-nums">
              {filtersActive
                ? `em ${String(data.activeGroups)} de ${String(data.totalGroups)} ${data.totalGroups === 1 ? 'grupo' : 'grupos'}`
                : `distribuídos em ${String(data.totalGroups)} ${data.totalGroups === 1 ? 'grupo' : 'grupos'}`}
            </p>
          </div>
        </article>

        {/* KPI 2: Concluídos */}
        <article className="flex flex-col justify-between rounded-xl border border-[#26292E] bg-[#16181A] p-4 shadow-xs transition-colors hover:border-[#32363E]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-[0.06em] text-[#9CA3AF] uppercase">
              Concluídos
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#00C875]/30 bg-[#00C875]/10 text-[#00C875]">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-3xl font-bold tracking-tight text-[#F3F4F6] tabular-nums">
                {data.doneCount}
              </p>
              <span className="rounded-full border border-[#00C875]/35 bg-[#00C875]/12 px-2 py-0.5 text-[11px] font-bold text-[#6EE7B7] tabular-nums">
                {data.completionPercent}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={data.completionPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Percentual de conclusão"
              className="h-1.5 w-full overflow-hidden rounded-full bg-[#0E1012]"
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${String(data.completionPercent)}%`,
                  backgroundColor: data.doneColor,
                }}
              />
            </div>
          </div>
        </article>

        {/* KPI 3: Em Produção */}
        <article className="flex flex-col justify-between rounded-xl border border-[#26292E] bg-[#16181A] p-4 shadow-xs transition-colors hover:border-[#32363E]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-[0.06em] text-[#9CA3AF] uppercase">
              Em Produção
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#FDAB3D]/30 bg-[#FDAB3D]/10 text-[#FDAB3D]">
              <Flame className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <p className="text-3xl font-bold tracking-tight text-[#F3F4F6] tabular-nums">
              {data.inProductionCount}
            </p>
            <p className="mt-1 text-xs text-[#9CA3AF] tabular-nums">
              {data.inProgressCount} em produção · {data.inReviewCount} em revisão
            </p>
          </div>
        </article>

        {/* KPI 4: Atrasados */}
        <article
          className={`flex flex-col justify-between rounded-xl border p-4 shadow-xs transition-colors ${
            data.overdueCount > 0
              ? 'border-[#E2445C]/50 bg-[#E2445C]/[0.08] hover:border-[#E2445C]/70'
              : 'border-[#26292E] bg-[#16181A] hover:border-[#32363E]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-semibold tracking-[0.06em] uppercase ${
                data.overdueCount > 0 ? 'text-[#FCA5A5]' : 'text-[#9CA3AF]'
              }`}
            >
              Atrasados
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                data.overdueCount > 0
                  ? 'border-[#E2445C]/45 bg-[#E2445C]/15 text-[#E2445C]'
                  : 'border-[#26292E] bg-[#0E1012] text-[#6B7280]'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <p
              className={`text-3xl font-bold tracking-tight tabular-nums ${
                data.overdueCount > 0 ? 'text-[#FCA5A5]' : 'text-[#F3F4F6]'
              }`}
            >
              {data.overdueCount}
            </p>
            <p
              className={`mt-1 text-xs ${
                data.overdueCount > 0 ? 'font-medium text-[#FDA4AF]' : 'text-[#9CA3AF]'
              }`}
            >
              {data.overdueCount > 0
                ? data.overdueCount === 1
                  ? '1 job com prazo vencido'
                  : `${String(data.overdueCount)} jobs com prazo vencido`
                : 'Nenhum prazo vencido'}
            </p>
          </div>
        </article>
      </section>

      {/* Main Analytics Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 2. Jobs por Status (Donut + Breakdown) */}
        <section className="flex flex-col rounded-xl border border-[#26292E] bg-[#16181A] p-5 lg:col-span-5">
          <header className="mb-4 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                Distribuição
              </p>
              <h2 className="mt-0.5 text-sm font-semibold text-[#F3F4F6]">Jobs por Status</h2>
            </div>
            <span className="rounded-md border border-[#26292E] bg-[#0E1012] px-2 py-0.5 text-[11px] font-medium text-[#9CA3AF] tabular-nums">
              {data.totalJobs} {data.totalJobs === 1 ? 'job' : 'jobs'}
            </span>
          </header>

          <div className="my-auto">
            <StatusDonutChart
              totalJobs={data.totalJobs}
              filtersActive={filtersActive}
              breakdown={data.statusBreakdown}
            />
          </div>
        </section>

        {/* 3. Carga de Trabalho por Responsável (Workload) */}
        <section className="flex flex-col rounded-xl border border-[#26292E] bg-[#16181A] p-5 lg:col-span-7">
          <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                Capacidade da Equipe
              </p>
              <h2 className="mt-0.5 text-sm font-semibold text-[#F3F4F6]">
                Carga de Trabalho por Responsável
              </h2>
            </div>

            {/* Compact Status Color Legend */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {statusLabels.map((lbl) => (
                <span
                  key={lbl.key}
                  className="inline-flex items-center gap-1.5 text-[10px] font-medium text-[#9CA3AF]"
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: lbl.color }} />
                  <span>{lbl.label}</span>
                </span>
              ))}
            </div>
          </header>

          {data.workloadRows.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#26292E] bg-[#0E1012]/40 px-4 py-10 text-center">
              <p className="text-xs font-medium text-[#D1D5DB]">Nenhum job para exibir</p>
              <p className="mt-1 text-[11px] text-[#6B7280]">
                Adicione jobs ao board ou ajuste os filtros para visualizar a carga da equipe.
              </p>
            </div>
          ) : (
            <div className="max-h-[296px] space-y-3 overflow-y-auto pr-1">
              {data.workloadRows.map((row) => {
                const barWidthPercent =
                  data.maxWorkloadTotal > 0 ? (row.total / data.maxWorkloadTotal) * 100 : 0;

                const rowStatuses = data.statusBreakdown.filter(
                  (metric) => (row.statusCounts[metric.status] ?? 0) > 0,
                );

                return (
                  <div
                    key={row.key}
                    className="rounded-lg border border-transparent bg-[#0E1012]/45 px-3 py-2.5 transition-colors hover:border-[#26292E] hover:bg-[#0E1012]/80"
                  >
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {row.user ? (
                          <UserAvatar
                            id={row.user.id}
                            name={row.user.name}
                            avatarUrl={row.user.avatarUrl}
                            size="sm"
                          />
                        ) : (
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#26292E] bg-[#16181A] text-[#9CA3AF]">
                            <UserX className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <span
                          className={`truncate text-xs font-medium ${
                            row.user ? 'text-[#F3F4F6]' : 'text-[#9CA3AF] italic'
                          }`}
                        >
                          {row.label}
                        </span>
                        {row.overdueCount > 0 && (
                          <span className="shrink-0 rounded-full border border-[#E2445C]/40 bg-[#E2445C]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#FCA5A5] tabular-nums">
                            {row.overdueCount} atras.
                          </span>
                        )}
                      </div>

                      <span className="shrink-0 text-xs font-bold text-[#F3F4F6] tabular-nums">
                        {row.total}{' '}
                        <span className="font-normal text-[#9CA3AF]">
                          {row.total === 1 ? 'job' : 'jobs'}
                        </span>
                      </span>
                    </div>

                    {/* Stacked Horizontal Bar */}
                    <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#26292E]/70 bg-[#16181A]">
                      <div
                        className="flex h-full overflow-hidden rounded-full transition-all duration-300"
                        style={{ width: `${String(barWidthPercent)}%` }}
                      >
                        {rowStatuses.map((metric) => {
                          const count = row.statusCounts[metric.status] ?? 0;
                          if (count === 0) return null;
                          const segmentPercent = (count / row.total) * 100;
                          return (
                            <div
                              key={metric.status}
                              title={`${metric.label}: ${String(count)}`}
                              style={{
                                width: `${String(segmentPercent)}%`,
                                backgroundColor: metric.color,
                              }}
                              className="h-full border-r border-[#0E1012]/40 last:border-r-0"
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. Jobs por Prioridade */}
        <section className="flex flex-col rounded-xl border border-[#26292E] bg-[#16181A] p-5 lg:col-span-5">
          <header className="mb-4 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                Criticidade
              </p>
              <h2 className="mt-0.5 text-sm font-semibold text-[#F3F4F6]">Jobs por Prioridade</h2>
            </div>
          </header>

          <div className="my-auto space-y-3.5">
            {data.priorityBreakdown.map((item) => (
              <div key={item.priority} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium text-[#E5E7EB]">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2.5 tabular-nums">
                    <span className="font-bold text-[#F3F4F6]">{item.count}</span>
                    <span className="w-9 text-right text-[11px] text-[#9CA3AF]">
                      {item.percentage}%
                    </span>
                  </div>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full border border-[#26292E]/70 bg-[#0E1012]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${String(item.percentage)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Atenção Imediata (Prazos Críticos) */}
        <section className="flex flex-col rounded-xl border border-[#26292E] bg-[#16181A] p-5 lg:col-span-7">
          <header className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                Prazos Críticos
              </p>
              <h2 className="mt-0.5 text-sm font-semibold text-[#F3F4F6]">
                Atenção Imediata{' '}
                <span className="text-xs font-normal text-[#9CA3AF]">
                  (atrasados e próximos 3 dias)
                </span>
              </h2>
            </div>

            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                data.criticalJobs.length > 0
                  ? 'border-[#E2445C]/40 bg-[#E2445C]/12 text-[#FCA5A5]'
                  : 'border-[#00C875]/30 bg-[#00C875]/10 text-[#6EE7B7]'
              }`}
            >
              {data.criticalJobs.length}{' '}
              {data.criticalJobs.length === 1 ? 'pendência' : 'pendências'}
            </span>
          </header>

          {data.criticalJobs.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#26292E] bg-[#0E1012]/40 px-4 py-10 text-center">
              <CheckCircle2 className="h-7 w-7 text-[#00C875]/80" />
              <p className="mt-2.5 text-xs font-medium text-[#D1D5DB]">
                Nenhum prazo crítico no momento
              </p>
              <p className="mt-1 text-[11px] text-[#6B7280]">
                Não há jobs atrasados nem vencendo nos próximos 3 dias para os filtros atuais.
              </p>
            </div>
          ) : (
            <div className="max-h-[308px] space-y-2 overflow-y-auto pr-1">
              {data.criticalJobs.map((item) => {
                const { job, group } = item;
                const statusMeta = resolveLabelMeta(board.labels, 'STATUS', job.status);
                const criticalBadge = formatCriticalBadge(item);
                const formattedDate = formatDueDateShort(job.dueDate);
                const isTemp = job.id.startsWith('temp-');

                return (
                  <button
                    key={job.id}
                    type="button"
                    disabled={isTemp}
                    onClick={() => {
                      onOpenJobDetails(job);
                    }}
                    className="group flex w-full items-center justify-between gap-3 rounded-xl border border-[#26292E] bg-[#0E1012]/65 px-3.5 py-2.5 text-left transition-colors hover:border-[#FACC15]/50 hover:bg-[#1D2024] disabled:cursor-default disabled:opacity-60"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${criticalBadge.badgeClass}`}
                        >
                          <CalendarClock className="h-3 w-3 shrink-0" />
                          <span>{criticalBadge.label}</span>
                          {formattedDate && <span className="opacity-80">· {formattedDate}</span>}
                        </span>

                        <span className="inline-flex min-w-0 items-center gap-1 text-[10px] font-medium text-[#9CA3AF]">
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: group.color }}
                          />
                          <span className="truncate">{group.name}</span>
                        </span>
                      </div>

                      <p className="truncate text-xs font-medium text-[#F3F4F6] transition-colors group-hover:text-[#FACC15]">
                        {job.title}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span
                        style={{
                          backgroundColor: `${statusMeta.color}1F`,
                          borderColor: `${statusMeta.color}55`,
                          color: statusMeta.color,
                        }}
                        className="hidden rounded-full border px-2 py-0.5 text-[10px] font-semibold sm:inline-flex"
                      >
                        {statusMeta.label}
                      </span>

                      {job.assignee ? (
                        <UserAvatar
                          id={job.assignee.id}
                          name={job.assignee.name}
                          avatarUrl={job.assignee.avatarUrl}
                          size="xs"
                        />
                      ) : (
                        <span
                          title="Sem responsável"
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#26292E] bg-[#16181A] text-[#6B7280]"
                        >
                          <UserX className="h-3 w-3" />
                        </span>
                      )}

                      <ChevronRight className="h-4 w-4 text-[#6B7280] transition-transform group-hover:translate-x-0.5 group-hover:text-[#FACC15]" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
