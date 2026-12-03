import type { BoardUserSummary } from '@9board/shared';
import { Check, Search, UserMinus, UserPlus } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { FloatingPopover } from './FloatingPopover';
import { UserAvatar } from './UserAvatar';

interface AssigneeCellProps {
  value: BoardUserSummary | null;
  users: BoardUserSummary[];
  onChange: (user: BoardUserSummary | null) => void;
  compact?: boolean;
  avatarOnly?: boolean;
}

export function AssigneeCell({
  value,
  users,
  onChange,
  compact = false,
  avatarOnly = false,
}: AssigneeCellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);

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

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleOpenToggle}
        className={
          avatarOnly
            ? 'group/cell inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-105 focus:ring-2 focus:ring-[#FACC15]/60 focus:outline-hidden'
            : `group/cell flex w-full items-center gap-2 rounded-md text-left transition-colors hover:bg-[#1D2024] focus:ring-2 focus:ring-[#FACC15]/60 focus:outline-hidden ${
                compact ? 'h-7 px-1.5 text-[11px]' : 'h-8 px-2 text-xs'
              }`
        }
        title={value ? `Responsável: ${value.name}` : 'Atribuir responsável'}
        aria-label={value ? `Responsável: ${value.name}` : 'Atribuir responsável'}
      >
        {avatarOnly ? (
          value ? (
            <UserAvatar id={value.id} name={value.name} avatarUrl={value.avatarUrl} size="sm" />
          ) : (
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-[#3A3F47] bg-[#0E1012]/80 text-[#6B7280] transition-colors group-hover/cell:border-[#FACC15]/60 group-hover/cell:text-[#FACC15]">
              <UserPlus className="h-3 w-3" />
            </span>
          )
        ) : value ? (
          <>
            <UserAvatar
              id={value.id}
              name={value.name}
              avatarUrl={value.avatarUrl}
              size={compact ? 'xs' : 'sm'}
            />
            <span className="min-w-0 flex-1 truncate font-medium text-[#E5E7EB]">{value.name}</span>
          </>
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
        minWidth={248}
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

          <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
            {value && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onChange(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/10"
              >
                <UserMinus className="h-3.5 w-3.5 shrink-0" />
                <span>Remover responsável</span>
              </button>
            )}

            {filteredUsers.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-[11px] text-[#6B7280]">
                Nenhum usuário encontrado.
              </p>
            ) : (
              filteredUsers.map((u) => {
                const isSelected = value?.id === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      if (!isSelected) {
                        onChange(u);
                      }
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#1D2024] text-[#F3F4F6]'
                        : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                    }`}
                  >
                    <UserAvatar id={u.id} name={u.name} avatarUrl={u.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[#F3F4F6]">{u.name}</p>
                      <p className="truncate text-[10px] text-[#6B7280]">{u.email}</p>
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#FACC15]" />}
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
