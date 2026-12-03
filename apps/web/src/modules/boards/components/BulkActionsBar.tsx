import {
  JOB_PRIORITY_META,
  JOB_PRIORITY_OPTIONS,
  JOB_STATUS_META,
  JOB_STATUS_OPTIONS,
  type BoardUserSummary,
  type JobPriority,
  type JobStatus,
} from '@9board/shared';
import {
  ArrowRightLeft,
  ChevronDown,
  CircleDot,
  Flag,
  Loader2,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { getContrastingTextColor } from '../board.utils';
import { FloatingPopover } from './FloatingPopover';
import { UserAvatar } from './UserAvatar';

interface BulkTargetGroup {
  id: string;
  name: string;
  color: string;
  jobsCount: number;
}

interface BulkActionsBarProps {
  selectedCount: number;
  groups: BulkTargetGroup[];
  users: BoardUserSummary[];
  isSubmitting: boolean;
  onClearSelection: () => void;
  onBulkStatus: (status: JobStatus) => void;
  onBulkPriority: (priority: JobPriority) => void;
  onBulkAssignee: (user: BoardUserSummary | null) => void;
  onBulkMoveToGroup: (groupId: string) => void;
  onRequestBulkDelete: () => void;
}

type BulkPopoverKind = 'status' | 'priority' | 'assignee' | 'group' | null;

export function BulkActionsBar({
  selectedCount,
  groups,
  users,
  isSubmitting,
  onClearSelection,
  onBulkStatus,
  onBulkPriority,
  onBulkAssignee,
  onBulkMoveToGroup,
  onRequestBulkDelete,
}: BulkActionsBarProps) {
  const [openPopover, setOpenPopover] = useState<BulkPopoverKind>(null);
  const [userSearch, setUserSearch] = useState('');

  const statusBtnRef = useRef<HTMLButtonElement | null>(null);
  const priorityBtnRef = useRef<HTMLButtonElement | null>(null);
  const assigneeBtnRef = useRef<HTMLButtonElement | null>(null);
  const groupBtnRef = useRef<HTMLButtonElement | null>(null);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
    );
  }, [users, userSearch]);

  if (selectedCount <= 0) return null;

  const countLabel =
    selectedCount === 1 ? '1 job selecionado' : `${String(selectedCount)} jobs selecionados`;

  return (
    <div
      role="region"
      aria-label="Ações em massa para jobs selecionados"
      className="fixed bottom-5 left-1/2 z-30 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2"
    >
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#2E333B] bg-[#16181A]/95 px-3 py-2 shadow-[0_18px_50px_rgba(0,0,0,0.72)] ring-1 ring-white/5 backdrop-blur-md">
        {/* Selected Counter + Clear */}
        <div className="flex items-center gap-2 pr-1">
          <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-[#FACC15] px-1.5 text-xs font-extrabold text-[#0E1012] tabular-nums">
            {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : selectedCount}
          </span>
          <span className="text-xs font-semibold text-[#F3F4F6] tabular-nums">{countLabel}</span>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              setOpenPopover(null);
              onClearSelection();
            }}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#9CA3AF] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6] disabled:opacity-50"
          >
            <X className="h-3 w-3" />
            <span>Limpar seleção</span>
          </button>
        </div>

        <span className="hidden h-5 w-px bg-[#26292E] sm:inline-block" aria-hidden="true" />

        {/* Bulk Status */}
        <button
          ref={statusBtnRef}
          type="button"
          disabled={isSubmitting}
          onClick={() => {
            setOpenPopover((prev) => (prev === 'status' ? null : 'status'));
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15] disabled:opacity-50"
        >
          <CircleDot className="h-3.5 w-3.5 text-[#9CA3AF]" />
          <span>Alterar Status</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>

        <FloatingPopover
          isOpen={openPopover === 'status'}
          anchorRef={statusBtnRef}
          onClose={() => {
            setOpenPopover(null);
          }}
          align="center"
          minWidth={196}
        >
          <div className="space-y-1 p-1">
            <p className="px-2 py-1 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              Definir status em massa
            </p>
            {JOB_STATUS_OPTIONS.map((option) => {
              const meta = JOB_STATUS_META[option.value];
              const textColor = getContrastingTextColor(meta.color);
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onBulkStatus(option.value);
                  }}
                  style={{ backgroundColor: meta.color, color: textColor }}
                  className="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-xs font-semibold transition-all hover:brightness-110"
                >
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </FloatingPopover>

        {/* Bulk Priority */}
        <button
          ref={priorityBtnRef}
          type="button"
          disabled={isSubmitting}
          onClick={() => {
            setOpenPopover((prev) => (prev === 'priority' ? null : 'priority'));
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15] disabled:opacity-50"
        >
          <Flag className="h-3.5 w-3.5 text-[#9CA3AF]" />
          <span>Alterar Prioridade</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>

        <FloatingPopover
          isOpen={openPopover === 'priority'}
          anchorRef={priorityBtnRef}
          onClose={() => {
            setOpenPopover(null);
          }}
          align="center"
          minWidth={184}
        >
          <div className="space-y-1 p-1">
            <p className="px-2 py-1 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              Definir prioridade em massa
            </p>
            {JOB_PRIORITY_OPTIONS.map((option) => {
              const meta = JOB_PRIORITY_META[option.value];
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onBulkPriority(option.value);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-[#1D2024]"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span style={{ color: meta.color }} className="font-semibold">
                    {meta.label}
                  </span>
                </button>
              );
            })}
          </div>
        </FloatingPopover>

        {/* Bulk Assignee */}
        <button
          ref={assigneeBtnRef}
          type="button"
          disabled={isSubmitting}
          onClick={() => {
            setUserSearch('');
            setOpenPopover((prev) => (prev === 'assignee' ? null : 'assignee'));
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15] disabled:opacity-50"
        >
          <UserPlus className="h-3.5 w-3.5 text-[#9CA3AF]" />
          <span>Atribuir Responsável</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>

        <FloatingPopover
          isOpen={openPopover === 'assignee'}
          anchorRef={assigneeBtnRef}
          onClose={() => {
            setOpenPopover(null);
          }}
          align="center"
          minWidth={248}
        >
          <div className="space-y-1.5 p-1">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#6B7280]" />
              <input
                type="text"
                autoFocus
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                }}
                placeholder="Buscar colaborador..."
                className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] py-1.5 pr-2.5 pl-8 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
              />
            </div>

            <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
              <button
                type="button"
                onClick={() => {
                  setOpenPopover(null);
                  onBulkAssignee(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/10"
              >
                <UserMinus className="h-3.5 w-3.5 shrink-0" />
                <span>Remover responsável</span>
              </button>

              <div className="my-1 border-t border-[#26292E]" />

              {filteredUsers.length === 0 ? (
                <p className="px-2.5 py-3 text-center text-[11px] text-[#6B7280]">
                  Nenhum usuário encontrado.
                </p>
              ) : (
                filteredUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setOpenPopover(null);
                      onBulkAssignee(u);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[#D1D5DB] transition-colors hover:bg-[#1D2024]"
                  >
                    <UserAvatar id={u.id} name={u.name} avatarUrl={u.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[#F3F4F6]">{u.name}</p>
                      <p className="truncate text-[10px] text-[#6B7280]">{u.email}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </FloatingPopover>

        {/* Bulk Move to Group */}
        <button
          ref={groupBtnRef}
          type="button"
          disabled={isSubmitting || groups.length === 0}
          onClick={() => {
            setOpenPopover((prev) => (prev === 'group' ? null : 'group'));
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs font-medium text-[#E5E7EB] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15] disabled:opacity-50"
        >
          <ArrowRightLeft className="h-3.5 w-3.5 text-[#9CA3AF]" />
          <span>Mover para Grupo</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>

        <FloatingPopover
          isOpen={openPopover === 'group'}
          anchorRef={groupBtnRef}
          onClose={() => {
            setOpenPopover(null);
          }}
          align="center"
          minWidth={224}
        >
          <div className="max-h-60 space-y-0.5 overflow-y-auto p-1">
            <p className="px-2 py-1 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              Mover selecionados para
            </p>
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setOpenPopover(null);
                  onBulkMoveToGroup(g.id);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#D1D5DB] transition-colors hover:bg-[#1D2024]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: g.color }}
                  />
                  <span className="truncate font-medium text-[#F3F4F6]">{g.name}</span>
                </span>
                <span className="shrink-0 text-[10px] text-[#6B7280] tabular-nums">
                  {g.jobsCount}
                </span>
              </button>
            ))}
          </div>
        </FloatingPopover>

        {/* Bulk Delete */}
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => {
            setOpenPopover(null);
            onRequestBulkDelete();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/12 px-2.5 py-1.5 text-xs font-semibold text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/20 hover:text-white disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Excluir</span>
        </button>
      </div>
    </div>
  );
}
