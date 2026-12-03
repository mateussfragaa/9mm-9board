import {
  BOARD_COLUMN_TYPE_META,
  BOARD_COLUMN_TYPES,
  type BoardColumnItem,
  type BoardColumnType,
  type BoardLabelItem,
  type BoardUserSummary,
  type JobItem,
} from '@9board/shared';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Hash,
  Link2,
  Minus,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  Trash2,
  Type,
} from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import {
  getBoardLabelsByKind,
  GROUP_PALETTE_COLORS,
  resolveLabelMeta,
  type TableSectionView,
} from '../board.utils';
import { FloatingPopover } from './FloatingPopover';
import { JobRow, type JobUpdatePatch, type StepUpdatePatch } from './JobRow';
import type { LabelManagementHandlers } from './LabelEditorPopover';

interface BoardGroupSectionProps extends LabelManagementHandlers {
  section: TableSectionView;
  columns: BoardColumnItem[];
  labels: BoardLabelItem[];
  users: BoardUserSummary[];
  expandedJobIds: Set<string>;
  selectedJobIds: Set<string>;
  isDndEnabled: boolean;
  canManageStructure: boolean;
  quickAddInputRef?: ((el: HTMLInputElement | null) => void) | undefined;
  onToggleCollapse: (section: TableSectionView) => void;
  onUpdateGroup: (groupId: string, patch: { name?: string; color?: string }) => void;
  onRequestDeleteGroup: (groupId: string, groupName: string, jobsCount: number) => void;
  onCreateColumn: (name: string, type: BoardColumnType) => void;
  onUpdateColumn: (columnId: string, patch: { name?: string; position?: number }) => void;
  onRequestDeleteColumn: (column: BoardColumnItem) => void;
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

function ColumnTypeIcon({ type }: { type: BoardColumnType }) {
  switch (type) {
    case 'LINK':
      return <Link2 className="h-3 w-3 shrink-0 text-[#60A5FA]" />;
    case 'NUMBER':
      return <Hash className="h-3 w-3 shrink-0 text-[#FACC15]" />;
    case 'DATE':
      return <Calendar className="h-3 w-3 shrink-0 text-[#A25DDC]" />;
    case 'TEXT':
      return <Type className="h-3 w-3 shrink-0 text-[#9CA3AF]" />;
  }
}

function CustomColumnHeader({
  column,
  index,
  totalColumns,
  canManageStructure,
  onUpdateColumn,
  onRequestDeleteColumn,
}: {
  column: BoardColumnItem;
  index: number;
  totalColumns: number;
  canManageStructure: boolean;
  onUpdateColumn: (columnId: string, patch: { name?: string; position?: number }) => void;
  onRequestDeleteColumn: (column: BoardColumnItem) => void;
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState(column.name);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  function openRename() {
    setDraftName(column.name);
    setIsRenaming(true);
  }

  function handleRenameSubmit(e: SyntheticEvent) {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) return;
    if (trimmed !== column.name) {
      onUpdateColumn(column.id, { name: trimmed });
    }
    setIsRenaming(false);
    setIsMenuOpen(false);
  }

  return (
    <th className="group/col border-r border-[#26292E]/60 px-2.5 py-2.5 text-center">
      <div className="flex items-center justify-center gap-1.5">
        <ColumnTypeIcon type={column.type} />
        <span
          className="truncate"
          title={`${column.name} (${BOARD_COLUMN_TYPE_META[column.type].label})`}
        >
          {column.name}
        </span>

        {canManageStructure && !column.id.startsWith('temp-') && (
          <>
            <button
              ref={btnRef}
              type="button"
              onClick={() => {
                setIsRenaming(false);
                setIsMenuOpen((prev) => !prev);
              }}
              title={`Opções da coluna ${column.name}`}
              aria-label={`Opções da coluna ${column.name}`}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#6B7280] opacity-0 transition-opacity group-hover/col:opacity-100 hover:bg-[#26292E] hover:text-[#F3F4F6] focus:opacity-100"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </button>

            <FloatingPopover
              isOpen={isMenuOpen}
              anchorRef={btnRef}
              onClose={() => {
                setIsMenuOpen(false);
                setIsRenaming(false);
              }}
              align="center"
              minWidth={210}
            >
              {isRenaming ? (
                <form onSubmit={handleRenameSubmit} className="space-y-2 p-1.5">
                  <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                    Renomear coluna
                  </p>
                  <input
                    type="text"
                    autoFocus
                    maxLength={80}
                    value={draftName}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                    }}
                    className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs text-[#F3F4F6] focus:border-[#FACC15] focus:outline-hidden"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsRenaming(false);
                      }}
                      className="rounded-md border border-[#26292E] px-2 py-1 text-[11px] text-[#9CA3AF] hover:text-[#F3F4F6]"
                    >
                      Voltar
                    </button>
                    <button
                      type="submit"
                      disabled={draftName.trim().length === 0}
                      className="rounded-md bg-[#FACC15] px-2.5 py-1 text-[11px] font-semibold text-[#0E1012] hover:bg-[#EAB308] disabled:opacity-50"
                    >
                      Salvar
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-0.5 p-1">
                  <button
                    type="button"
                    onClick={openRename}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#D1D5DB] transition-colors hover:bg-[#1D2024]"
                  >
                    <Pencil className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    Renomear coluna
                  </button>
                  {index > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onUpdateColumn(column.id, { position: index - 1 });
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#D1D5DB] transition-colors hover:bg-[#1D2024]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5 text-[#9CA3AF]" />
                      Mover para esquerda
                    </button>
                  )}
                  {index < totalColumns - 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onUpdateColumn(column.id, { position: index + 1 });
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-[#D1D5DB] transition-colors hover:bg-[#1D2024]"
                    >
                      <ArrowRight className="h-3.5 w-3.5 text-[#9CA3AF]" />
                      Mover para direita
                    </button>
                  )}
                  <div className="my-1 border-t border-[#26292E]" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onRequestDeleteColumn(column);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Excluir coluna
                  </button>
                </div>
              )}
            </FloatingPopover>
          </>
        )}
      </div>
    </th>
  );
}

function AddColumnHeaderButton({
  onCreateColumn,
}: {
  onCreateColumn: (name: string, type: BoardColumnType) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<BoardColumnType>('LINK');
  const btnRef = useRef<HTMLButtonElement | null>(null);

  function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreateColumn(trimmed, type);
    setName('');
    setType('LINK');
    setIsOpen(false);
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => {
          setName('');
          setType('LINK');
          setIsOpen((prev) => !prev);
        }}
        title="Adicionar coluna"
        aria-label="Adicionar coluna"
        className="mx-auto flex h-6 w-6 items-center justify-center rounded-md border border-[#26292E] bg-[#0E1012] text-[#9CA3AF] transition-colors hover:border-[#FACC15]/60 hover:text-[#FACC15]"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>

      <FloatingPopover
        isOpen={isOpen}
        anchorRef={btnRef}
        onClose={() => {
          setIsOpen(false);
        }}
        align="end"
        minWidth={264}
      >
        <form onSubmit={handleSubmit} className="space-y-3 p-2">
          <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
            Nova coluna no board
          </p>

          <div className="space-y-1">
            <label
              htmlFor="new-column-name"
              className="block text-[11px] font-medium text-[#9CA3AF]"
            >
              Nome da coluna
            </label>
            <input
              id="new-column-name"
              type="text"
              autoFocus
              required
              maxLength={80}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
              }}
              placeholder="Ex.: Link do Figma, Orçamento..."
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-[#9CA3AF]">Tipo de campo</span>
            <div className="grid grid-cols-2 gap-1.5">
              {BOARD_COLUMN_TYPES.map((colType) => {
                const active = type === colType;
                return (
                  <button
                    key={colType}
                    type="button"
                    onClick={() => {
                      setType(colType);
                    }}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#FACC15] bg-[#FACC15]/10 text-[#FACC15]'
                        : 'border-[#26292E] bg-[#0E1012] text-[#D1D5DB] hover:border-[#3A3F47]'
                    }`}
                  >
                    <ColumnTypeIcon type={colType} />
                    <span>{BOARD_COLUMN_TYPE_META[colType].label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
              }}
              className="rounded-md border border-[#26292E] bg-[#0E1012] px-2.5 py-1 text-xs text-[#9CA3AF] hover:text-[#F3F4F6]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={name.trim().length === 0}
              className="rounded-md bg-[#FACC15] px-3 py-1 text-xs font-semibold text-[#0E1012] hover:bg-[#EAB308] disabled:opacity-50"
            >
              Criar coluna
            </button>
          </div>
        </form>
      </FloatingPopover>
    </>
  );
}

export function BoardGroupSection({
  section,
  columns,
  labels,
  users,
  expandedJobIds,
  selectedJobIds,
  isDndEnabled,
  canManageStructure,
  quickAddInputRef,
  onToggleCollapse,
  onUpdateGroup,
  onRequestDeleteGroup,
  onCreateColumn,
  onUpdateColumn,
  onRequestDeleteColumn,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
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

    const statusLabels = getBoardLabelsByKind(labels, 'STATUS');
    const knownKeys = new Set(statusLabels.map((l) => l.key));
    const segments = statusLabels
      .map((item) => {
        const count = counts.get(item.key) ?? 0;
        if (count === 0) return null;
        return {
          status: item.key,
          label: item.label,
          color: item.color,
          count,
          percent: (count / total) * 100,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    for (const [statusKey, count] of counts.entries()) {
      if (knownKeys.has(statusKey)) continue;
      const meta = resolveLabelMeta(labels, 'STATUS', statusKey);
      segments.push({
        status: statusKey,
        label: meta.label,
        color: meta.color,
        count,
        percent: (count / total) * 100,
      });
    }

    return segments;
  }, [section.jobs, labels]);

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

  const totalColumnsCount = 7 + columns.length;
  const tableMinWidth = 1008 + columns.length * 160;

  const rowNodes =
    section.jobs.length === 0 ? (
      <tr
        className={`border-b border-[#26292E] transition-colors ${
          isOverGroup ? 'bg-[#FACC15]/8' : ''
        }`}
      >
        <td
          colSpan={totalColumnsCount}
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
          columns={columns}
          labels={labels}
          users={users}
          isExpanded={expandedJobIds.has(job.id)}
          isDndEnabled={isDndEnabled && section.isRealGroup}
          isSelected={selectedJobIds.has(job.id)}
          canManageLabels={canManageStructure}
          onToggleSelect={onToggleSelectJob}
          onToggleExpand={onToggleExpandJob}
          onUpdateJob={onUpdateJob}
          onRequestDeleteJob={onRequestDeleteJob}
          {...(onOpenJobDetails ? { onOpenJobDetails } : {})}
          onCreateStep={onCreateStep}
          onUpdateStep={onUpdateStep}
          onDeleteStep={onDeleteStep}
          onCreateLabel={onCreateLabel}
          onUpdateLabel={onUpdateLabel}
          onDeleteLabel={onDeleteLabel}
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
            <table
              style={{ minWidth: `${String(tableMinWidth)}px` }}
              className="w-full table-fixed border-collapse text-left"
            >
              <colgroup>
                <col className="w-[340px]" />
                <col className="w-[186px]" />
                <col className="w-[152px]" />
                <col className="w-[130px]" />
                <col className="w-[104px]" />
                <col className="w-[88px]" />
                {columns.map((column) => (
                  <col
                    key={column.id}
                    className={
                      column.type === 'NUMBER' || column.type === 'DATE' ? 'w-[128px]' : 'w-[164px]'
                    }
                  />
                ))}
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
                  <th className="border-r border-[#26292E]/60 px-3 py-2.5">Responsáveis</th>
                  <th className="border-r border-[#26292E]/60 px-3 py-2.5 text-center">Status</th>
                  <th className="border-r border-[#26292E]/60 px-3 py-2.5 text-center">
                    Prioridade
                  </th>
                  <th className="border-r border-[#26292E]/60 px-3 py-2.5 text-center">Prazo</th>
                  <th className="border-r border-[#26292E]/60 px-3 py-2.5 text-center">Horas</th>
                  {columns.map((column, colIdx) => (
                    <CustomColumnHeader
                      key={column.id}
                      column={column}
                      index={colIdx}
                      totalColumns={columns.length}
                      canManageStructure={canManageStructure}
                      onUpdateColumn={onUpdateColumn}
                      onRequestDeleteColumn={onRequestDeleteColumn}
                    />
                  ))}
                  <th className="px-2 py-2.5 text-center" aria-label="Ações e adicionar coluna">
                    {canManageStructure && (
                      <AddColumnHeaderButton onCreateColumn={onCreateColumn} />
                    )}
                  </th>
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
                    <td
                      colSpan={totalColumnsCount}
                      className="sticky left-0 bg-inherit px-4 py-1.5"
                    >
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
