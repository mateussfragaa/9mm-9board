import { JOB_STATUS_META, JOB_STATUSES, type BoardUserSummary, type JobItem } from '@9board/shared';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Minus,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { GROUP_PALETTE_COLORS, type TableSectionView } from '../board.utils';
import { FloatingPopover } from './FloatingPopover';
import { JobRow, type JobUpdatePatch, type StepUpdatePatch } from './JobRow';

interface BoardGroupSectionProps {
  section: TableSectionView;
  users: BoardUserSummary[];
  expandedJobIds: Set<string>;
  selectedJobIds: Set<string>;
  isDndEnabled: boolean;
  canManageStructure: boolean;
  quickAddInputRef?: ((el: HTMLInputElement | null) => void) | undefined;
  onToggleCollapse: (section: TableSectionView) => void;
  onUpdateGroup: (groupId: string, patch: { name?: string; color?: string }) => void;
  onRequestDeleteGroup: (groupId: string, groupName: string, jobsCount: number) => void;
  onCreateJob: (groupId: string, title: string) => void;
  onToggleExpandJob: (jobId: string) => void;
  onToggleSelectJob: (jobId: string) => void;
  onToggleSelectGroup: (jobIds: string[], selectAll: boolean) => void;
  onUpdateJob: (jobId: string, patch: JobUpdatePatch) => void;
  onRequestDeleteJob: (job: JobItem) => void;
  onOpenJobDetails?: (job: JobItem) => void;
  onCreateStep: (jobId: string, title: string) => void;
  onUpdateStep: (jobId: string, stepId: string, patch: StepUpdatePatch) => void;
  onDeleteStep: (jobId: string, stepId: string) => void;
}

export function BoardGroupSection({
  section,
  users,
  expandedJobIds,
  selectedJobIds,
  isDndEnabled,
  canManageStructure,
  quickAddInputRef,
  onToggleCollapse,
  onUpdateGroup,
  onRequestDeleteGroup,
  onCreateJob,
  onToggleExpandJob,
  onToggleSelectJob,
  onToggleSelectGroup,
  onUpdateJob,
  onRequestDeleteJob,
  onOpenJobDetails,
  onCreateStep,
  onUpdateStep,
  onDeleteStep,
}: BoardGroupSectionProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(section.title);
  const skipBlurRef = useRef(false);

  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const colorBtnRef = useRef<HTMLButtonElement | null>(null);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);

  const [quickJobTitle, setQuickJobTitle] = useState('');

  const { setNodeRef: setGroupDropRef, isOver: isOverGroup } = useDroppable({
    id: `group:${section.id}`,
    disabled: !isDndEnabled || !section.isRealGroup,
    data: {
      type: 'group',
      groupId: section.id,
    },
  });

  const selectableJobIds = useMemo(
    () => section.jobs.filter((j) => !j.id.startsWith('temp-')).map((j) => j.id),
    [section.jobs],
  );

  const selectedInGroupCount = useMemo(
    () => selectableJobIds.filter((id) => selectedJobIds.has(id)).length,
    [selectableJobIds, selectedJobIds],
  );

  const allInGroupSelected =
    selectableJobIds.length > 0 && selectedInGroupCount === selectableJobIds.length;
  const someInGroupSelected = selectedInGroupCount > 0 && !allInGroupSelected;

  const statusDistribution = useMemo(() => {
    const total = section.jobs.length;
    if (total === 0) return [];
    const counts = new Map<string, number>();
    for (const job of section.jobs) {
      counts.set(job.status, (counts.get(job.status) ?? 0) + 1);
    }
    return JOB_STATUSES.map((status) => {
      const count = counts.get(status) ?? 0;
      if (count === 0) return null;
      const meta = JOB_STATUS_META[status];
      return {
        status,
        label: meta.label,
        color: meta.color,
        count,
        percent: (count / total) * 100,
      };
    }).filter((item): item is NonNullable<typeof item> => item !== null);
  }, [section.jobs]);

  function startTitleEdit() {
    if (!section.isRealGroup) return;
    setDraftTitle(section.title);
    setIsEditingTitle(true);
  }

  function commitTitleEdit() {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    const trimmed = draftTitle.trim();
    setIsEditingTitle(false);
    if (section.isRealGroup && trimmed && trimmed !== section.title) {
      onUpdateGroup(section.id, { name: trimmed });
    } else {
      setDraftTitle(section.title);
    }
  }

  function handleTitleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      skipBlurRef.current = true;
      setDraftTitle(section.title);
      setIsEditingTitle(false);
    }
  }

  function handleQuickAddKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = quickJobTitle.trim();
      if (!trimmed) return;
      onCreateJob(section.id, trimmed);
      setQuickJobTitle('');
    } else if (e.key === 'Escape') {
      setQuickJobTitle('');
      e.currentTarget.blur();
    }
  }

  function handleSelectAllGroupClick() {
    if (selectableJobIds.length === 0) return;
    onToggleSelectGroup(selectableJobIds, !allInGroupSelected);
  }

  const jobsCountLabel =
    section.jobs.length === 1 ? '1 job' : `${String(section.jobs.length)} jobs`;

  const rowNodes =
    section.jobs.length === 0 ? (
      <tr
        className={`border-b border-[#26292E] transition-colors ${
          isOverGroup ? 'bg-[#FACC15]/8' : ''
        }`}
      >
        <td
          colSpan={6}
          className={`px-4 py-4 text-center text-xs ${
            isOverGroup ? 'font-medium text-[#FACC15]' : 'text-[#6B7280]'
          }`}
        >
          {isOverGroup
            ? 'Solte aqui para mover o job para este grupo.'
            : 'Nenhum job neste grupo ainda.'}
        </td>
      </tr>
    ) : (
      section.jobs.map((job) => (
        <JobRow
          key={job.id}
          job={job}
          groupColor={section.color}
          users={users}
          isExpanded={expandedJobIds.has(job.id)}
          isDndEnabled={isDndEnabled && section.isRealGroup}
          isSelected={selectedJobIds.has(job.id)}
          onToggleSelect={onToggleSelectJob}
          onToggleExpand={onToggleExpandJob}
          onUpdateJob={onUpdateJob}
          onRequestDeleteJob={onRequestDeleteJob}
          {...(onOpenJobDetails ? { onOpenJobDetails } : {})}
          onCreateStep={onCreateStep}
          onUpdateStep={onUpdateStep}
          onDeleteStep={onDeleteStep}
        />
      ))
    );

  return (
    <section className="space-y-2">
      {/* Group Header */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onToggleCollapse(section);
            }}
            aria-expanded={!section.isCollapsed}
            title={section.isCollapsed ? 'Expandir grupo' : 'Recolher grupo'}
            style={{ color: section.color }}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[#1D2024]"
          >
            {section.isCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {section.isRealGroup && canManageStructure ? (
            <>
              <button
                ref={colorBtnRef}
                type="button"
                onClick={() => {
                  setIsColorPickerOpen((prev) => !prev);
                }}
                style={{ backgroundColor: section.color }}
                title="Alterar cor do grupo"
                aria-label="Alterar cor do grupo"
                className="h-3 w-3 shrink-0 rounded-full ring-2 ring-[#26292E] transition-transform hover:scale-125 focus:outline-hidden"
              />
              <FloatingPopover
                isOpen={isColorPickerOpen}
                anchorRef={colorBtnRef}
                onClose={() => {
                  setIsColorPickerOpen(false);
                }}
                align="start"
                minWidth={184}
              >
                <div className="p-2">
                  <p className="mb-2 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                    Cor do grupo
                  </p>
                  <div className="grid grid-cols-5 gap-2">
                    {GROUP_PALETTE_COLORS.map((color) => {
                      const active = color.toLowerCase() === section.color.toLowerCase();
                      return (
                        <button
                          key={color}
                          type="button"
                          onClick={() => {
                            setIsColorPickerOpen(false);
                            if (!active) {
                              onUpdateGroup(section.id, { color });
                            }
                          }}
                          style={{ backgroundColor: color }}
                          aria-label={`Selecionar cor ${color}`}
                          className={`h-6 w-6 rounded-full transition-transform hover:scale-110 ${
                            active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#16181A]' : ''
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </FloatingPopover>
            </>
          ) : (
            <span
              style={{ backgroundColor: section.color }}
              className="h-3 w-3 shrink-0 rounded-full"
            />
          )}

          {canManageStructure && isEditingTitle ? (
            <input
              type="text"
              autoFocus
              value={draftTitle}
              onChange={(e) => {
                setDraftTitle(e.target.value);
              }}
              onBlur={commitTitleEdit}
              onKeyDown={handleTitleKeyDown}
              className="rounded-md border border-[#FACC15] bg-[#0E1012] px-2 py-0.5 text-sm font-bold text-[#F3F4F6] focus:outline-hidden"
            />
          ) : section.isRealGroup && canManageStructure ? (
            <button
              type="button"
              onClick={startTitleEdit}
              style={{ color: section.color }}
              className="truncate rounded px-1.5 py-0.5 text-sm font-bold tracking-tight transition-colors hover:bg-[#1D2024]"
              title="Clique para renomear o grupo"
            >
              {section.title}
            </button>
          ) : (
            <h3
              style={{ color: section.color }}
              className="truncate text-sm font-bold tracking-tight"
            >
              {section.title}
            </h3>
          )}

          <span className="rounded-full border border-[#26292E] bg-[#16181A] px-2 py-0.5 text-[11px] font-medium text-[#9CA3AF] tabular-nums">
            {jobsCountLabel}
          </span>
        </div>

        {section.isRealGroup && canManageStructure && (
          <div>
            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => {
                setIsMenuOpen((prev) => !prev);
              }}
              title="Ações do grupo"
              aria-label={`Ações do grupo ${section.title}`}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            <FloatingPopover
              isOpen={isMenuOpen}
              anchorRef={menuBtnRef}
              onClose={() => {
                setIsMenuOpen(false);
              }}
              align="end"
              minWidth={176}
            >
              <div className="space-y-0.5 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    startTitleEdit();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#D1D5DB] transition-colors hover:bg-[#1D2024]"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#9CA3AF]" />
                  Renomear grupo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    setIsColorPickerOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#D1D5DB] transition-colors hover:bg-[#1D2024]"
                >
                  <Palette className="h-3.5 w-3.5 text-[#9CA3AF]" />
                  Alterar cor
                </button>
                <div className="my-1 border-t border-[#26292E]" />
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onRequestDeleteGroup(section.id, section.title, section.jobs.length);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Excluir grupo
                </button>
              </div>
            </FloatingPopover>
          </div>
        )}
      </div>

      {/* Collapsed compact summary vs Expanded Monday table */}
      {section.isCollapsed ? (
        <div
          ref={setGroupDropRef}
          style={{ borderLeftColor: section.color }}
          className={`flex items-center justify-between gap-4 rounded-xl border border-l-4 bg-[#16181A] px-4 py-2.5 transition-colors ${
            isOverGroup ? 'border-[#FACC15] ring-1 ring-[#FACC15]/40' : 'border-[#26292E]'
          }`}
        >
          <span className="text-xs text-[#9CA3AF]">
            Grupo recolhido ·{' '}
            <span className="font-medium text-[#F3F4F6] tabular-nums">{jobsCountLabel}</span>
            {isOverGroup && (
              <span className="ml-2 font-medium text-[#FACC15]">· Solte para mover para cá</span>
            )}
          </span>
          {statusDistribution.length > 0 && (
            <div className="flex h-2 w-48 overflow-hidden rounded-full bg-[#0E1012]">
              {statusDistribution.map((seg) => (
                <div
                  key={seg.status}
                  style={{ width: `${String(seg.percent)}%`, backgroundColor: seg.color }}
                  title={`${seg.label}: ${String(seg.count)}`}
                  className="h-full transition-all"
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          ref={setGroupDropRef}
          style={{ borderLeftColor: section.color }}
          className={`overflow-hidden rounded-xl border border-l-4 bg-[#16181A] shadow-sm transition-colors ${
            isOverGroup ? 'border-[#FACC15]/80 ring-1 ring-[#FACC15]/30' : 'border-[#26292E]'
          }`}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] table-fixed border-collapse text-left">
              <colgroup>
                <col className="w-[40%]" />
                <col className="w-[186px]" />
                <col className="w-[152px]" />
                <col className="w-[130px]" />
                <col className="w-[104px]" />
                <col className="w-[44px]" />
              </colgroup>

              <thead>
                <tr className="border-b border-[#26292E] bg-[#1A1D21] text-[11px] font-semibold tracking-wider text-[#9CA3AF] uppercase">
                  <th className="sticky left-0 z-20 border-r border-[#26292E] bg-[#1A1D21] px-2.5 py-2.5">
                    <div className="flex items-center gap-1.5">
                      {isDndEnabled && section.isRealGroup && (
                        <span className="w-4 shrink-0" aria-hidden="true" />
                      )}
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={
                          allInGroupSelected ? 'true' : someInGroupSelected ? 'mixed' : 'false'
                        }
                        disabled={selectableJobIds.length === 0}
                        onClick={handleSelectAllGroupClick}
                        title={
                          allInGroupSelected
                            ? `Desmarcar todos de ${section.title}`
                            : `Selecionar todos de ${section.title}`
                        }
                        aria-label={`Selecionar todos os jobs de ${section.title}`}
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors focus:ring-2 focus:ring-[#FACC15]/60 focus:outline-hidden disabled:cursor-not-allowed disabled:opacity-35 ${
                          allInGroupSelected || someInGroupSelected
                            ? 'border-[#FACC15] bg-[#FACC15] text-[#0E1012]'
                            : 'border-[#3A3F47] bg-[#0E1012]/80 text-transparent hover:border-[#FACC15]/70'
                        }`}
                      >
                        {allInGroupSelected ? (
                          <Check className="h-3 w-3 stroke-[3]" />
                        ) : someInGroupSelected ? (
                          <Minus className="h-3 w-3 stroke-[3]" />
                        ) : null}
                      </button>
                      <span className="pl-1">Job</span>
                    </div>
                  </th>
                  <th className="border-r border-[#26292E]/60 px-3 py-2.5">Responsável</th>
                  <th className="border-r border-[#26292E]/60 px-3 py-2.5 text-center">Status</th>
                  <th className="border-r border-[#26292E]/60 px-3 py-2.5 text-center">
                    Prioridade
                  </th>
                  <th className="border-r border-[#26292E]/60 px-3 py-2.5 text-center">Prazo</th>
                  <th className="px-2 py-2.5" aria-label="Ações" />
                </tr>
              </thead>

              <tbody>
                {isDndEnabled && section.isRealGroup ? (
                  <SortableContext
                    items={section.jobs.map((j) => j.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {rowNodes}
                  </SortableContext>
                ) : (
                  rowNodes
                )}

                {section.isRealGroup && (
                  <tr className="border-b border-[#26292E] bg-[#131518] transition-colors focus-within:bg-[#191C21] hover:bg-[#191C21]">
                    <td colSpan={6} className="sticky left-0 bg-inherit px-4 py-1.5">
                      <div className="flex items-center gap-2">
                        <Plus className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
                        <input
                          ref={quickAddInputRef}
                          type="text"
                          value={quickJobTitle}
                          onChange={(e) => {
                            setQuickJobTitle(e.target.value);
                          }}
                          onKeyDown={handleQuickAddKeyDown}
                          placeholder="+ Adicionar job..."
                          className="w-full bg-transparent py-1 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:outline-hidden"
                        />
                        {quickJobTitle.trim().length > 0 && (
                          <span className="shrink-0 rounded border border-[#26292E] bg-[#0E1012] px-1.5 py-0.5 text-[10px] text-[#9CA3AF]">
                            Enter ↵
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Group Summary Progress Footer */}
          <div className="flex items-center justify-between gap-4 bg-[#131518] px-4 py-2">
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6B7280]">
              {statusDistribution.length === 0 ? (
                <span>Sem jobs para resumir</span>
              ) : (
                statusDistribution.map((seg) => (
                  <span key={seg.status} className="inline-flex items-center gap-1.5 tabular-nums">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: seg.color }} />
                    <span className="text-[#9CA3AF]">{seg.label}:</span>
                    <span className="font-semibold text-[#E5E7EB]">{seg.count}</span>
                  </span>
                ))
              )}
            </div>

            {statusDistribution.length > 0 && (
              <div
                className="flex h-2.5 w-52 shrink-0 overflow-hidden rounded-full bg-[#0E1012] ring-1 ring-[#26292E]"
                aria-label="Resumo de progresso do grupo"
              >
                {statusDistribution.map((seg) => (
                  <div
                    key={seg.status}
                    style={{ width: `${String(seg.percent)}%`, backgroundColor: seg.color }}
                    title={`${seg.label}: ${String(seg.count)}`}
                    className="h-full transition-all duration-300"
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
