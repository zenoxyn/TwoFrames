import React from 'react';
import type { StickerKind } from '../shared/types';

interface StickerGraphicProps {
  kind: StickerKind;
  scale?: number;
  rotation?: number;
  accentColor?: string;
  sizePx?: number;
}

export const StickerGraphic: React.FC<StickerGraphicProps> = ({
  kind,
  scale = 1,
  rotation = 0,
  accentColor = '#D96B8C',
  sizePx = 42,
}) => {
  const px = Math.round(sizePx * scale);

  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center pointer-events-none select-none drop-shadow-[0_3px_6px_rgba(38,35,34,0.22)]"
      style={{
        width: px,
        height: px,
        transform: `rotate(${rotation}deg)`,
      }}
    >
      {kind === 'heart' && (
        <svg viewBox="-32 -32 64 64" className="w-full h-full overflow-visible">
          <path
            d="M0 10 C-24 -7 -12 -26 0 -11 C12 -26 24 -7 0 10 Z"
            fill="#E87396"
            stroke="#FFFFFF"
            strokeWidth="4"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {kind === 'sparkles' && (
        <svg viewBox="-32 -32 64 64" className="w-full h-full overflow-visible">
          <path
            d="M-5 -20 Q-5 -3 12 -3 Q-5 -3 -5 14 Q-5 -3 -22 -3 Q-5 -3 -5 -20 Z"
            fill="#F5C451"
            stroke="#FFFFFF"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M13 1 Q13 10 22 10 Q13 10 13 19 Q13 10 4 10 Q13 10 13 1 Z"
            fill="#F5C451"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {kind === 'star' && (
        <svg viewBox="-32 -32 64 64" className="w-full h-full overflow-visible">
          <polygon
            points="0,-22 6,-8 21,-7 10,3 13,18 0,10 -13,18 -10,3 -21,-7 -6,-8"
            fill="#F3B749"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {kind === 'bow' && (
        <svg viewBox="-32 -32 64 64" className="w-full h-full overflow-visible">
          <ellipse
            cx="-11"
            cy="-2"
            rx="11"
            ry="7"
            transform="rotate(-20 -11 -2)"
            fill="#F29BB3"
            stroke="#FFFFFF"
            strokeWidth="3.5"
          />
          <ellipse
            cx="11"
            cy="-2"
            rx="11"
            ry="7"
            transform="rotate(20 11 -2)"
            fill="#F29BB3"
            stroke="#FFFFFF"
            strokeWidth="3.5"
          />
          <polygon points="-3,2 -10,17 -3,14" fill="#F29BB3" />
          <polygon points="3,2 10,17 3,14" fill="#F29BB3" />
          <circle cx="0" cy="-1" r="4.5" fill="#E26A8D" />
        </svg>
      )}
      {kind === 'clover' && (
        <svg viewBox="-32 -32 64 64" className="w-full h-full overflow-visible">
          <circle cx="-7" cy="-7" r="7.5" fill="#8BC38A" stroke="#FFFFFF" strokeWidth="3.5" />
          <circle cx="7" cy="-7" r="7.5" fill="#8BC38A" stroke="#FFFFFF" strokeWidth="3.5" />
          <circle cx="-7" cy="5" r="7.5" fill="#8BC38A" stroke="#FFFFFF" strokeWidth="3.5" />
          <circle cx="7" cy="5" r="7.5" fill="#8BC38A" stroke="#FFFFFF" strokeWidth="3.5" />
          <path d="M0 7 Q1.5 17 6 21" stroke="#6BA56A" strokeWidth="3" fill="none" strokeLinecap="round" />
        </svg>
      )}
      {kind === 'moon' && (
        <svg viewBox="-32 -32 64 64" className="w-full h-full overflow-visible">
          <path
            d="M8 -16 A17 17 0 1 0 11 14 Q-4 0 8 -16 Z"
            fill="#B7A6DF"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {kind === 'kiss' && (
        <svg viewBox="-38 -18 76 36" className="w-full h-full overflow-visible">
          <rect
            x="-30"
            y="-12"
            width="60"
            height="24"
            rx="12"
            fill="#FFFFFF"
            stroke={accentColor}
            strokeWidth="2.5"
          />
          <text
            x="0"
            y="4"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fontFamily='"Plus Jakarta Sans", sans-serif'
            fill={accentColor}
          >
            MISS U
          </text>
        </svg>
      )}
      {kind === 'film' && (
        <svg viewBox="-38 -18 76 36" className="w-full h-full overflow-visible">
          <rect
            x="-29"
            y="-11"
            width="58"
            height="22"
            rx="6"
            fill="#262322"
            stroke="#FFFFFF"
            strokeWidth="3"
          />
          <text
            x="0"
            y="3.5"
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fontFamily='"JetBrains Mono", monospace'
            fill="#FAF6F0"
          >
            CUT · 01
          </text>
        </svg>
      )}
    </span>
  );
};
