import { useState } from 'react';
import { getAvatarAccentColor, getUserInitials } from '../board.utils';

interface UserAvatarProps {
  id: string;
  name: string;
  avatarUrl: string | null;
  size?: 'xs' | 'sm' | 'md';
}

export function UserAvatar({ id, name, avatarUrl, size = 'sm' }: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeClass =
    size === 'xs'
      ? 'h-5 w-5 text-[9px]'
      : size === 'md'
        ? 'h-7 w-7 text-[11px]'
        : 'h-6 w-6 text-[10px]';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        onError={() => {
          setImgFailed(true);
        }}
        className={`${sizeClass} shrink-0 rounded-full border border-[#26292E] object-cover`}
      />
    );
  }

  const accent = getAvatarAccentColor(id);
  return (
    <span
      style={{ backgroundColor: `${accent}24`, color: accent, borderColor: `${accent}55` }}
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full border font-bold`}
    >
      {getUserInitials(name)}
    </span>
  );
}
