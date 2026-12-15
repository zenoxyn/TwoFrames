import React from 'react';
import type { AvatarIconId, AvatarId, EmoteStyle } from '../shared/types';
import { AVATAR_OPTIONS } from '../utils/sessionLogic';
import { CuteEmote } from './CuteEmote';

interface AvatarBadgeProps {
  avatar: AvatarId;
  avatarIcon?: AvatarIconId;
  emoteStyle?: EmoteStyle;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const AvatarBadge: React.FC<AvatarBadgeProps> = ({
  avatar,
  avatarIcon = 'initial',
  emoteStyle = 'kawaii',
  name,
  size = 'md',
}) => {
  const option = AVATAR_OPTIONS.find((a) => a.id === avatar) ?? AVATAR_OPTIONS[0];
  const initial = name?.trim() ? name.trim()[0].toUpperCase() : '♡';

  const dimensions =
    size === 'xs'
      ? 'w-10 h-10 text-base'
      : size === 'sm'
        ? 'w-9 h-9 text-sm'
        : size === 'lg'
          ? 'w-20 h-20 text-3xl'
          : 'w-12 h-12 text-lg';

  const iconPx = size === 'xs' || size === 'sm' ? 24 : size === 'lg' ? 54 : 32;

  return (
    <div
      className={`${dimensions} rounded-full flex items-center justify-center font-display font-semibold shrink-0 select-none transition-transform duration-200`}
      style={{
        backgroundColor: option.bg,
        color: option.accent,
        boxShadow: `inset 0 0 0 1.5px ${option.ring}, 0 6px 14px -8px rgba(63, 46, 54, 0.2)`,
      }}
      role="presentation"
      aria-hidden="true"
    >
      {avatarIcon !== 'initial' ? (
        <CuteEmote id={avatarIcon} styleMode={emoteStyle} size={iconPx} />
      ) : (
        initial
      )}
    </div>
  );
};
