import { BOARD_TYPE_META, type BoardDetail, type BoardUserSummary } from '@9board/shared';
import {
  Check,
  ChevronDown,
  Filter,
  FolderPlus,
  Layers,
  LayoutGrid,
  RotateCcw,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import {
  getBoardLabelsByKind,
  GROUP_PALETTE_COLORS,
  hasActiveFilters,
  resolveLabelMeta,
  type BoardFiltersState,
  type BoardViewKey,
  type GroupByMode,
} from '../board.utils';
import { FloatingPopover } from './FloatingPopover';
import { UserAvatar } from './UserAvatar';

interface BoardHeaderProps {
  board: BoardDetail;
  users: BoardUserSummary[];
  activeView: BoardViewKey;
  filters: BoardFiltersState;
  groupBy: GroupByMode;
  totalJobsCount: number;
  filteredJobsCount: number;
  canManageStructure: boolean;
  onUpdateBoard: (patch: { name?: string; description?: string | null }) => void;
  onFiltersChange: (nextFilters: BoardFiltersState) => void;
  onGroupByChange: (nextMode: GroupByMode) => void;
  onCreateGroup: (name: string, color: string) => void;
}

const GROUP_BY_OPTIONS: Array<{ value: GroupByMode; label: string }> = [
  { value: 'group', label: 'Grupos do Board' },
  { value: 'status', label: 'Status' },
  { value: 'priority', label: 'Prioridade' },
  { value: 'assignee', label: 'Responsável' },
];

export function BoardHeader({
  board,
  users,
  activeView,
  filters,
  groupBy,
  totalJobsCount,
  filteredJobsCount,
  canManageStructure,
  onUpdateBoard,
  onFiltersChange,
  onGroupByChange,
  onCreateGroup,
}: BoardHeaderProps) {
  // Inline board title editing
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(board.name);
  const skipTitleBlurRef = useRef(false);

  // Inline board description editing
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [draftDesc, setDraftDesc] = useState(board.description ?? '');
  const skipDescBlurRef = useRef(false);

  // Toolbar popovers
  const [openMenu, setOpenMenu] = useState<
    'status' | 'priority' | 'assignee' | 'groupBy' | 'newGroup' | null
  >(null);
  const statusBtnRef = useRef<HTMLButtonElement | null>(null);
  const priorityBtnRef = useRef<HTMLButtonElement | null>(null);
  const assigneeBtnRef = useRef<HTMLButtonElement | null>(null);
  const groupByBtnRef = useRef<HTMLButtonElement | null>(null);
  const newGroupBtnRef = useRef<HTMLButtonElement | null>(null);

  const [assigneeQuery, setAssigneeQuery] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupColor, setNewGroupColor] = useState<string>(GROUP_PALETTE_COLORS[0]);

  const filtersActive = hasActiveFilters(filters);
  const statusLabels = getBoardLabelsByKind(board.labels, 'STATUS');
  const priorityLabels = getBoardLabelsByKind(board.labels, 'PRIORITY');

  function startEditTitle() {
    setDraftTitle(board.name);
    setIsEditingTitle(true);
  }

  function commitTitle() {
    if (skipTitleBlurRef.current) {
      skipTitleBlurRef.current = false;
      return;
    }
    const trimmed = draftTitle.trim();
    setIsEditingTitle(false);
    if (trimmed.length >= 2 && trimmed !== board.name) {
      onUpdateBoard({ name: trimmed });
    } else {
      setDraftTitle(board.name);
    }
  }

  function handleTitleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      skipTitleBlurRef.current = true;
      setDraftTitle(board.name);
      setIsEditingTitle(false);
    }
  }

  function startEditDesc() {
    setDraftDesc(board.description ?? '');
    setIsEditingDesc(true);
  }

  function commitDesc() {
    if (skipDescBlurRef.current) {
      skipDescBlurRef.current = false;
      return;
    }
    const trimmed = draftDesc.trim();
    const nextValue = trimmed.length > 0 ? trimmed : null;
    setIsEditingDesc(false);
    if (nextValue !== board.description) {
      onUpdateBoard({ description: nextValue });
    }
  }

  function handleDescKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      skipDescBlurRef.current = true;
      setDraftDesc(board.description ?? '');
      setIsEditingDesc(false);
    }
  }

  function handleCreateGroupSubmit(e: SyntheticEvent) {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    onCreateGroup(trimmed, newGroupColor);
    setNewGroupName('');
    setOpenMenu(null);
  }

  const selectedAssignee =
    filters.assigneeId !== 'ALL' && filters.assigneeId !== 'UNASSIGNED'
      ? users.find((u) => u.id === filters.assigneeId)
      : undefined;

  const filteredUsers = users.filter((u) => {
    const q = assigneeQuery.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  const activeGroupByLabel =
    GROUP_BY_OPTIONS.find((item) => item.value === groupBy)?.label ?? 'Grupos do Board';

  return (
    <header className="space-y-4 border-b border-[#26292E] pb-4">
      {/* Board Identity Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <div
            style={{
              backgroundColor: `${board.color}20`,
              borderColor: `${board.color}55`,
              color: board.color,
            }}
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-sm"
          >
            <LayoutGrid className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              {canManageStructure && isEditingTitle ? (
                <input
                  type="text"
                  autoFocus
                  minLength={2}
                  maxLength={120}
                  value={draftTitle}
                  onChange={(e) => {
                    setDraftTitle(e.target.value);
                  }}
                  onBlur={commitTitle}
                  onKeyDown={handleTitleKeyDown}
                  className="min-w-[220px] rounded-lg border border-[#FACC15] bg-[#0E1012] px-2.5 py-0.5 text-xl font-bold tracking-tight text-[#F3F4F6] focus:outline-hidden"
                />
              ) : canManageStructure ? (
                <button
                  type="button"
                  onClick={startEditTitle}
                  title="Clique para editar o nome do board"
                  className="-ml-1.5 truncate rounded-md px-1.5 py-0.5 text-left text-xl font-bold tracking-tight text-[#F3F4F6] transition-colors hover:bg-[#1D2024]"
                >
                  {board.name}
                </button>
              ) : (
                <h2 className="truncate text-xl font-bold tracking-tight text-[#F3F4F6]">
                  {board.name}
                </h2>
              )}

              <span className="inline-flex items-center rounded-md border border-[#26292E] bg-[#16181A] px-2 py-0.5 text-[11px] font-semibold text-[#9CA3AF]">
                {BOARD_TYPE_META[board.type].label}
              </span>

              <span className="text-xs text-[#6B7280] tabular-nums">
                {filtersActive
                  ? `${String(filteredJobsCount)} de ${String(totalJobsCount)} jobs`
                  : `${String(totalJobsCount)} ${totalJobsCount === 1 ? 'job' : 'jobs'}`}
              </span>
            </div>

            {canManageStructure && isEditingDesc ? (
              <input
                type="text"
                autoFocus
                maxLength={500}
                value={draftDesc}
                onChange={(e) => {
                  setDraftDesc(e.target.value);
                }}
                onBlur={commitDesc}
                onKeyDown={handleDescKeyDown}
                placeholder="Adicione uma descrição para este board..."
                className="w-full max-w-2xl rounded border border-[#FACC15] bg-[#0E1012] px-2 py-0.5 text-xs text-[#D1D5DB] placeholder-[#6B7280] focus:outline-hidden"
              />
            ) : canManageStructure ? (
              <button
                type="button"
                onClick={startEditDesc}
                title="Clique para editar a descrição"
                className="-ml-1.5 block max-w-2xl truncate rounded px-1.5 py-0.5 text-left text-xs text-[#9CA3AF] transition-colors hover:bg-[#1D2024] hover:text-[#D1D5DB]"
              >
                {board.description ?? 'Adicionar descrição do board...'}
              </button>
            ) : (
              board.description && (
                <p className="max-w-2xl truncate text-xs text-[#9CA3AF]">{board.description}</p>
              )
            )}
          </div>
        </div>
      </div>

      {/* Toolbar: Search, Filters, Group By, + Novo Grupo */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Instant Search */}
          <div className="relative min-w-[210px] sm:w-64">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#6B7280]" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => {
                onFiltersChange({ ...filters, search: e.target.value });
              }}
              placeholder="Buscar job por título..."
              className="w-full rounded-lg border border-[#26292E] bg-[#16181A] py-1.5 pr-8 pl-8 text-xs text-[#F3F4F6] placeholder-[#6B7280] transition-colors focus:border-[#FACC15] focus:bg-[#0E1012] focus:outline-hidden"
            />
            {filters.search.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onFiltersChange({ ...filters, search: '' });
                }}
                aria-label="Limpar busca"
                className="absolute top-2 right-2 rounded p-0.5 text-[#6B7280] hover:text-[#F3F4F6]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Filter: Status */}
          <button
            ref={statusBtnRef}
            type="button"
            onClick={() => {
              setOpenMenu((prev) => (prev === 'status' ? null : 'status'));
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              filters.status !== 'ALL'
                ? 'border-[#FACC15]/50 bg-[#FACC15]/10 text-[#FACC15]'
                : 'border-[#26292E] bg-[#16181A] text-[#9CA3AF] hover:border-[#3A3F47] hover:text-[#F3F4F6]'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>
              {filters.status === 'ALL'
                ? 'Status'
                : resolveLabelMeta(board.labels, 'STATUS', filters.status).label}
            </span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>

          <FloatingPopover
            isOpen={openMenu === 'status'}
            anchorRef={statusBtnRef}
            onClose={() => {
              setOpenMenu(null);
            }}
            minWidth={196}
          >
            <div className="space-y-0.5 p-1">
              <button
                type="button"
                onClick={() => {
                  onFiltersChange({ ...filters, status: 'ALL' });
                  setOpenMenu(null);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                  filters.status === 'ALL'
                    ? 'bg-[#1D2024] font-semibold text-[#F3F4F6]'
                    : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                }`}
              >
                <span>Todos os status</span>
                {filters.status === 'ALL' && <Check className="h-3.5 w-3.5 text-[#FACC15]" />}
              </button>
              {statusLabels.map((opt) => {
                const active = filters.status === opt.key;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onFiltersChange({ ...filters, status: opt.key });
                      setOpenMenu(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                      active
                        ? 'bg-[#1D2024] font-semibold text-[#F3F4F6]'
                        : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: opt.color }}
                      />
                      <span>{opt.label}</span>
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-[#FACC15]" />}
                  </button>
                );
              })}
            </div>
          </FloatingPopover>

          {/* Filter: Priority */}
          <button
            ref={priorityBtnRef}
            type="button"
            onClick={() => {
              setOpenMenu((prev) => (prev === 'priority' ? null : 'priority'));
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              filters.priority !== 'ALL'
                ? 'border-[#FACC15]/50 bg-[#FACC15]/10 text-[#FACC15]'
                : 'border-[#26292E] bg-[#16181A] text-[#9CA3AF] hover:border-[#3A3F47] hover:text-[#F3F4F6]'
            }`}
          >
            <span>
              {filters.priority === 'ALL'
                ? 'Prioridade'
                : resolveLabelMeta(board.labels, 'PRIORITY', filters.priority).label}
            </span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>

          <FloatingPopover
            isOpen={openMenu === 'priority'}
            anchorRef={priorityBtnRef}
            onClose={() => {
              setOpenMenu(null);
            }}
            minWidth={184}
          >
            <div className="space-y-0.5 p-1">
              <button
                type="button"
                onClick={() => {
                  onFiltersChange({ ...filters, priority: 'ALL' });
                  setOpenMenu(null);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                  filters.priority === 'ALL'
                    ? 'bg-[#1D2024] font-semibold text-[#F3F4F6]'
                    : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                }`}
              >
                <span>Todas as prioridades</span>
                {filters.priority === 'ALL' && <Check className="h-3.5 w-3.5 text-[#FACC15]" />}
              </button>
              {priorityLabels.map((opt) => {
                const active = filters.priority === opt.key;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onFiltersChange({ ...filters, priority: opt.key });
                      setOpenMenu(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                      active
                        ? 'bg-[#1D2024] font-semibold text-[#F3F4F6]'
                        : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: opt.color }}
                      />
                      <span>{opt.label}</span>
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-[#FACC15]" />}
                  </button>
                );
              })}
            </div>
          </FloatingPopover>

          {/* Filter: Assignee */}
          <button
            ref={assigneeBtnRef}
            type="button"
            onClick={() => {
              setAssigneeQuery('');
              setOpenMenu((prev) => (prev === 'assignee' ? null : 'assignee'));
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              filters.assigneeId !== 'ALL'
                ? 'border-[#FACC15]/50 bg-[#FACC15]/10 text-[#FACC15]'
                : 'border-[#26292E] bg-[#16181A] text-[#9CA3AF] hover:border-[#3A3F47] hover:text-[#F3F4F6]'
            }`}
          >
            <UserIcon className="h-3.5 w-3.5" />
            <span className="max-w-[140px] truncate">
              {filters.assigneeId === 'ALL'
                ? 'Responsável'
                : filters.assigneeId === 'UNASSIGNED'
                  ? 'Sem responsável'
                  : (selectedAssignee?.name ?? 'Responsável')}
            </span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>

          <FloatingPopover
            isOpen={openMenu === 'assignee'}
            anchorRef={assigneeBtnRef}
            onClose={() => {
              setOpenMenu(null);
            }}
            minWidth={240}
          >
            <div className="space-y-1.5 p-1">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#6B7280]" />
                <input
                  type="text"
                  autoFocus
                  value={assigneeQuery}
                  onChange={(e) => {
                    setAssigneeQuery(e.target.value);
                  }}
                  placeholder="Filtrar pessoa..."
                  className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] py-1.5 pr-2.5 pl-8 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
                />
              </div>
              <div className="max-h-56 space-y-0.5 overflow-y-auto">
                <button
                  type="button"
                  onClick={() => {
                    onFiltersChange({ ...filters, assigneeId: 'ALL' });
                    setOpenMenu(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                    filters.assigneeId === 'ALL'
                      ? 'bg-[#1D2024] font-semibold text-[#F3F4F6]'
                      : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                  }`}
                >
                  <span>Todos os responsáveis</span>
                  {filters.assigneeId === 'ALL' && <Check className="h-3.5 w-3.5 text-[#FACC15]" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onFiltersChange({ ...filters, assigneeId: 'UNASSIGNED' });
                    setOpenMenu(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                    filters.assigneeId === 'UNASSIGNED'
                      ? 'bg-[#1D2024] font-semibold text-[#F3F4F6]'
                      : 'text-[#9CA3AF] hover:bg-[#1D2024]/70'
                  }`}
                >
                  <span>Sem responsável</span>
                  {filters.assigneeId === 'UNASSIGNED' && (
                    <Check className="h-3.5 w-3.5 text-[#FACC15]" />
                  )}
                </button>
                <div className="my-1 border-t border-[#26292E]" />
                {filteredUsers.map((u) => {
                  const active = filters.assigneeId === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        onFiltersChange({ ...filters, assigneeId: u.id });
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs ${
                        active
                          ? 'bg-[#1D2024] font-semibold text-[#F3F4F6]'
                          : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                      }`}
                    >
                      <UserAvatar id={u.id} name={u.name} avatarUrl={u.avatarUrl} size="xs" />
                      <span className="min-w-0 flex-1 truncate">{u.name}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#FACC15]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </FloatingPopover>

          {filtersActive && (
            <button
              type="button"
              onClick={() => {
                onFiltersChange({
                  search: '',
                  status: 'ALL',
                  priority: 'ALL',
                  assigneeId: 'ALL',
                });
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#EF4444]/40 hover:text-[#FCA5A5]"
            >
              <RotateCcw className="h-3 w-3" />
              Limpar filtros
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Group By Selector (Table view only; Kanban groups by Status and Float has its own toggle) */}
          {activeView === 'table' && (
            <>
              <button
                ref={groupByBtnRef}
                type="button"
                onClick={() => {
                  setOpenMenu((prev) => (prev === 'groupBy' ? null : 'groupBy'));
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  groupBy !== 'group'
                    ? 'border-[#FACC15]/50 bg-[#FACC15]/10 text-[#FACC15]'
                    : 'border-[#26292E] bg-[#16181A] text-[#D1D5DB] hover:border-[#3A3F47]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Agrupar por: {activeGroupByLabel}</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
              </button>

              <FloatingPopover
                isOpen={openMenu === 'groupBy'}
                anchorRef={groupByBtnRef}
                onClose={() => {
                  setOpenMenu(null);
                }}
                align="end"
                minWidth={204}
              >
                <div className="space-y-0.5 p-1">
                  <p className="px-2 py-1 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
                    Agrupar visualização
                  </p>
                  {GROUP_BY_OPTIONS.map((opt) => {
                    const active = groupBy === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onGroupByChange(opt.value);
                          setOpenMenu(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                          active
                            ? 'bg-[#1D2024] font-semibold text-[#F3F4F6]'
                            : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {active && <Check className="h-3.5 w-3.5 text-[#FACC15]" />}
                      </button>
                    );
                  })}
                </div>
              </FloatingPopover>
            </>
          )}

          {/* + Novo Grupo */}
          {canManageStructure && (
            <>
              <button
                ref={newGroupBtnRef}
                type="button"
                onClick={() => {
                  setNewGroupName('');
                  setNewGroupColor(GROUP_PALETTE_COLORS[0]);
                  setOpenMenu((prev) => (prev === 'newGroup' ? null : 'newGroup'));
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FACC15] px-3 py-1.5 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308]"
              >
                <FolderPlus className="h-3.5 w-3.5" />+ Novo Grupo
              </button>

              <FloatingPopover
                isOpen={openMenu === 'newGroup'}
                anchorRef={newGroupBtnRef}
                onClose={() => {
                  setOpenMenu(null);
                }}
                align="end"
                minWidth={264}
              >
                <form onSubmit={handleCreateGroupSubmit} className="space-y-3 p-2">
                  <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                    Novo grupo no board
                  </p>
                  <input
                    type="text"
                    autoFocus
                    required
                    maxLength={100}
                    value={newGroupName}
                    onChange={(e) => {
                      setNewGroupName(e.target.value);
                    }}
                    placeholder="Ex.: Em Revisão, Urgências..."
                    className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
                  />
                  <div>
                    <span className="mb-1.5 block text-[11px] text-[#9CA3AF]">Cor do grupo</span>
                    <div className="flex flex-wrap gap-1.5">
                      {GROUP_PALETTE_COLORS.map((swatch) => {
                        const active = newGroupColor === swatch;
                        return (
                          <button
                            key={swatch}
                            type="button"
                            onClick={() => {
                              setNewGroupColor(swatch);
                            }}
                            style={{ backgroundColor: swatch }}
                            aria-label={`Cor ${swatch}`}
                            className={`h-5 w-5 rounded-full transition-transform hover:scale-110 ${
                              active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#16181A]' : ''
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                      }}
                      className="rounded-md border border-[#26292E] bg-[#0E1012] px-2.5 py-1 text-xs text-[#9CA3AF] hover:text-[#F3F4F6]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={newGroupName.trim().length === 0}
                      className="rounded-md bg-[#FACC15] px-3 py-1 text-xs font-semibold text-[#0E1012] hover:bg-[#EAB308] disabled:opacity-50"
                    >
                      Criar grupo
                    </button>
                  </div>
                </form>
              </FloatingPopover>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
