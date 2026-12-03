import type { BoardUserSummary } from '@9board/shared';
import { Check, Search, UserMinus, UserPlus } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { FloatingPopover } from './FloatingPopover';
import { AssigneeAvatarGroup, UserAvatar } from './UserAvatar';

type AssigneeCellProps =
  | {
      multiple?: true | undefined;
      value: BoardUserSummary[];
      users: BoardUserSummary[];
      onChange: (users: BoardUserSummary[]) => void;
      compact?: boolean | undefined;
      avatarOnly?: boolean | undefined;
    }
  | {
      multiple: false;
      value: BoardUserSummary | null;
      users: BoardUserSummary[];
      onChange: (user: BoardUserSummary | null) => void;
      compact?: boolean | undefined;
      avatarOnly?: boolean | undefined;
    };

export function AssigneeCell(props: AssigneeCellProps) {
  const { users, compact = false, avatarOnly = false } = props;
  const isMultiple = props.multiple !== false;

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const selectedList: BoardUserSummary[] = useMemo(() => {
    if (props.multiple !== false) return props.value;
    return props.value ? [props.value] : [];
  }, [props.multiple, props.value]);

  const selectedIds = useMemo(() => new Set(selectedList.map((u) => u.id)), [selectedList]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
    );
  }, [users, search]);

  function handleOpenToggle() {
    setIsOpen((prev) => {
      if (!prev) setSearch('');
      return !prev;
    });
  }

  function handleSelectUser(target: BoardUserSummary) {
    if (props.multiple === false) {
      setIsOpen(false);
      if (props.value?.id !== target.id) {
        props.onChange(target);
      }
      return;
    }

    const alreadySelected = selectedIds.has(target.id);
    const nextList = alreadySelected
      ? props.value.filter((u) => u.id !== target.id)
      : [...props.value, target];
    props.onChange(nextList);
  }

  function handleClearAll() {
    if (props.multiple === false) {
      setIsOpen(false);
      props.onChange(null);
      return;
    }
    props.onChange([]);
  }

  const singleUser = selectedList.length === 1 ? (selectedList[0] ?? null) : null;
  const tooltipText =
    selectedList.length === 0
      ? isMultiple
        ? 'Atribuir responsáveis'
        : 'Atribuir responsável'
      : selectedList.length === 1 && singleUser
        ? `Responsável: ${singleUser.name}`
        : `Responsáveis (${String(selectedList.length)}): ${selectedList.map((u) => u.name).join(', ')}`;

  const triggerClassName = avatarOnly
    ? `group/cell inline-flex h-6 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105 focus:ring-2 focus:ring-[#FACC15]/60 focus:outline-hidden ${
        selectedList.length > 1 ? 'w-auto px-0.5' : 'w-6'
      }`
    : `group/cell flex w-full items-center gap-2 rounded-md text-left transition-colors hover:bg-[#1D2024] focus:ring-2 focus:ring-[#FACC15]/60 focus:outline-hidden ${
        compact ? 'h-7 px-1.5 text-[11px]' : 'h-8 px-2 text-xs'
      }`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleOpenToggle}
        className={triggerClassName}
        title={tooltipText}
        aria-label={tooltipText}
      >
        {avatarOnly ? (
          selectedList.length > 0 ? (
            <AssigneeAvatarGroup assignees={selectedList} maxVisible={3} size="sm" />
          ) : (
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-[#3A3F47] bg-[#0E1012]/80 text-[#6B7280] transition-colors group-hover/cell:border-[#FACC15]/60 group-hover/cell:text-[#FACC15]">
              <UserPlus className="h-3 w-3" />
            </span>
          )
        ) : singleUser ? (
          <>
            <UserAvatar
              id={singleUser.id}
              name={singleUser.name}
              avatarUrl={singleUser.avatarUrl}
              size={compact ? 'xs' : 'sm'}
            />
            <span className="min-w-0 flex-1 truncate font-medium text-[#E5E7EB]">
              {singleUser.name}
            </span>
          </>
        ) : selectedList.length > 1 ? (
          <div className="flex min-w-0 items-center gap-2">
            <AssigneeAvatarGroup
              assignees={selectedList}
              maxVisible={3}
              size={compact ? 'xs' : 'sm'}
            />
          </div>
        ) : (
          <span className="flex items-center gap-1.5 text-[#6B7280] group-hover/cell:text-[#9CA3AF]">
            <span
              className={`inline-flex items-center justify-center rounded-full border border-dashed border-[#3A3F47] ${
                compact ? 'h-5 w-5' : 'h-6 w-6'
              }`}
            >
              <UserPlus className="h-3 w-3" />
            </span>
            <span className="truncate text-[11px]">Atribuir</span>
          </span>
        )}
      </button>

      <FloatingPopover
        isOpen={isOpen}
        anchorRef={triggerRef}
        onClose={() => {
          setIsOpen(false);
        }}
        align={avatarOnly ? 'end' : 'start'}
        minWidth={260}
      >
        <div className="space-y-1.5 p-1">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-[#6B7280]" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
              placeholder="Buscar colaborador..."
              className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] py-1.5 pr-2.5 pl-8 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:border-[#FACC15] focus:outline-hidden"
            />
          </div>

          {selectedList.length > 0 && (
            <div className="flex items-center justify-between gap-2 border-b border-[#26292E]/80 px-1 pb-1.5">
              {isMultiple ? (
                <span className="text-[10px] font-medium text-[#9CA3AF] tabular-nums">
                  {selectedList.length} {selectedList.length === 1 ? 'selecionado' : 'selecionados'}
                </span>
              ) : (
                <span className="text-[10px] font-medium text-[#9CA3AF]">Atribuído</span>
              )}
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/12"
              >
                <UserMinus className="h-3 w-3 shrink-0" />
                <span>{isMultiple ? 'Limpar todos' : 'Remover responsável'}</span>
              </button>
            </div>
          )}

          <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
            {filteredUsers.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-[11px] text-[#6B7280]">
                Nenhum usuário encontrado.
              </p>
            ) : (
              filteredUsers.map((u) => {
                const isSelected = selectedIds.has(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      handleSelectUser(u);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#1D2024] text-[#F3F4F6]'
                        : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                    }`}
                  >
                    {isMultiple && (
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                          isSelected
                            ? 'border-[#FACC15] bg-[#FACC15] text-[#0E1012]'
                            : 'border-[#3A3F47] bg-[#0E1012] text-transparent'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                    )}
                    <UserAvatar id={u.id} name={u.name} avatarUrl={u.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[#F3F4F6]">{u.name}</p>
                      <p className="truncate text-[10px] text-[#6B7280]">{u.email}</p>
                    </div>
                    {!isMultiple && isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#FACC15]" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </FloatingPopover>
    </>
  );
}
