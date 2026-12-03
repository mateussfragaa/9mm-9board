import type { BoardUserSummary } from '@9board/shared';
import { UserX } from 'lucide-react';
import { useState } from 'react';
import { getAvatarAccentColor, getUserInitials } from '../board.utils';

interface UserAvatarProps {
  id: string;
  name: string;
  avatarUrl: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | undefined;
  className?: string | undefined;
}

export function UserAvatar({ id, name, avatarUrl, size = 'sm', className = '' }: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeClass =
    size === 'xs'
      ? 'h-5 w-5 text-[9px]'
      : size === 'md'
        ? 'h-7 w-7 text-[11px]'
        : size === 'lg'
          ? 'h-9 w-9 text-xs'
          : 'h-6 w-6 text-[10px]';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        onError={() => {
          setImgFailed(true);
        }}
        className={`${sizeClass} shrink-0 rounded-full border border-[#26292E] object-cover ${className}`}
      />
    );
  }

  const accent = getAvatarAccentColor(id);
  return (
    <span
      style={{ backgroundColor: `${accent}24`, color: accent, borderColor: `${accent}55` }}
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full border font-bold ${className}`}
    >
      {getUserInitials(name)}
    </span>
  );
}

interface AssigneeAvatarGroupProps {
  assignees: ReadonlyArray<BoardUserSummary>;
  maxVisible?: number | undefined;
  size?: 'xs' | 'sm' | 'md' | undefined;
  showEmpty?: boolean | undefined;
  ringClassName?: string | undefined;
}

export function AssigneeAvatarGroup({
  assignees,
  maxVisible = 3,
  size = 'sm',
  showEmpty = false,
  ringClassName = 'ring-2 ring-[#16181A]',
}: AssigneeAvatarGroupProps) {
  if (assignees.length === 0) {
    if (!showEmpty) return null;
    const emptySize = size === 'xs' ? 'h-5 w-5' : size === 'md' ? 'h-7 w-7' : 'h-6 w-6';
    return (
      <span
        title="Sem responsável"
        className={`inline-flex ${emptySize} shrink-0 items-center justify-center rounded-full border border-[#26292E] bg-[#16181A] text-[#6B7280]`}
      >
        <UserX className="h-3 w-3" />
      </span>
    );
  }

  const visible = assignees.slice(0, maxVisible);
  const extraCount = assignees.length - visible.length;
  const allNamesTooltip = assignees.map((a) => a.name).join(', ');
  const badgeSizeClass =
    size === 'xs'
      ? 'h-5 w-5 text-[9px]'
      : size === 'md'
        ? 'h-7 w-7 text-[11px]'
        : 'h-6 w-6 text-[10px]';

  if (assignees.length === 1 && visible[0]) {
    return (
      <span title={visible[0].name} className="inline-flex shrink-0 items-center">
        <UserAvatar
          id={visible[0].id}
          name={visible[0].name}
          avatarUrl={visible[0].avatarUrl}
          size={size}
        />
      </span>
    );
  }

  return (
    <span title={allNamesTooltip} className="inline-flex shrink-0 items-center -space-x-1.5">
      {visible.map((user) => (
        <span key={user.id} className={`inline-flex rounded-full bg-[#16181A] ${ringClassName}`}>
          <UserAvatar id={user.id} name={user.name} avatarUrl={user.avatarUrl} size={size} />
        </span>
      ))}
      {extraCount > 0 && (
        <span
          className={`inline-flex ${badgeSizeClass} shrink-0 items-center justify-center rounded-full border border-[#3A3F47] bg-[#1D2024] font-bold text-[#FACC15] tabular-nums ${ringClassName}`}
        >
          +{extraCount}
        </span>
      )}
    </span>
  );
}
