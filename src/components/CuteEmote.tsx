import React from 'react';
import type { AvatarIconId, EmoteStyle, ReactionKind } from '../shared/types';

export type CuteEmoteId = Exclude<AvatarIconId, 'initial'> | ReactionKind;

interface CuteEmoteProps {
  id: CuteEmoteId;
  styleMode?: EmoteStyle;
  size?: number;
  className?: string;
}

const COCOA = '#4B3540';
const PINK = '#FF8FAB';
const BABY_PINK = '#FFC2D1';
const CREAM = '#FFFDF9';
const LAVENDER = '#DCCBFF';
const LAVENDER_DEEP = '#B79CED';
const PEACH = '#FFD6B0';
const CARAMEL = '#F2B88C';
const SAGE = '#9BD2AC';
const GOLD = '#FFE082';

function renderKawaiiSvg(id: CuteEmoteId) {
  switch (id) {
    case 'bunny':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full" aria-hidden="true">
          {/* Ears */}
          <ellipse cx="11.5" cy="9.5" rx="3.3" ry="7" transform="rotate(-8 11.5 9.5)" fill={CREAM} stroke={COCOA} strokeWidth="1.8" />
          <ellipse cx="20.5" cy="9.5" rx="3.3" ry="7" transform="rotate(8 20.5 9.5)" fill={CREAM} stroke={COCOA} strokeWidth="1.8" />
          <ellipse cx="11.5" cy="9.8" rx="1.6" ry="4.4" transform="rotate(-8 11.5 9.8)" fill={BABY_PINK} />
          <ellipse cx="20.5" cy="9.8" rx="1.6" ry="4.4" transform="rotate(8 20.5 9.8)" fill={BABY_PINK} />
          {/* Head */}
          <ellipse cx="16" cy="20.5" rx="9.5" ry="7.8" fill={CREAM} stroke={COCOA} strokeWidth="1.8" />
          {/* Blush */}
          <ellipse cx="9.8" cy="21.8" rx="1.9" ry="1.2" fill={BABY_PINK} />
          <ellipse cx="22.2" cy="21.8" rx="1.9" ry="1.2" fill={BABY_PINK} />
          {/* Eyes & mouth */}
          <circle cx="12.6" cy="19.6" r="1.25" fill={COCOA} />
          <circle cx="19.4" cy="19.6" r="1.25" fill={COCOA} />
          <path d="M14.4 21.8 Q16 23.2 16 21.4 Q16 23.2 17.6 21.8" fill="none" stroke={COCOA} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'bear':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full" aria-hidden="true">
          {/* Ears */}
          <circle cx="8.5" cy="10.5" r="4" fill={CARAMEL} stroke={COCOA} strokeWidth="1.8" />
          <circle cx="23.5" cy="10.5" r="4" fill={CARAMEL} stroke={COCOA} strokeWidth="1.8" />
          <circle cx="8.5" cy="10.5" r="2" fill={PEACH} />
          <circle cx="23.5" cy="10.5" r="2" fill={PEACH} />
          {/* Head */}
          <ellipse cx="16" cy="17.5" rx="9.5" ry="8.4" fill={CARAMEL} stroke={COCOA} strokeWidth="1.8" />
          {/* Snout */}
          <ellipse cx="16" cy="19.4" rx="4.2" ry="3.1" fill={CREAM} />
          <ellipse cx="16" cy="18.3" rx="1.5" ry="1.05" fill={COCOA} />
          <path d="M14.5 20.2 Q16 21.3 17.5 20.2" fill="none" stroke={COCOA} strokeWidth="1.3" strokeLinecap="round" />
          {/* Eyes & blush */}
          <circle cx="11.7" cy="16.2" r="1.25" fill={COCOA} />
          <circle cx="20.3" cy="16.2" r="1.25" fill={COCOA} />
          <ellipse cx="9.2" cy="18.5" rx="1.6" ry="1" fill={PINK} opacity="0.65" />
          <ellipse cx="22.8" cy="18.5" rx="1.6" ry="1" fill={PINK} opacity="0.65" />
          {/* Cute bow */}
          <path d="M16 26.2 L11.5 24 L11.5 28.4 Z" fill={PINK} stroke={COCOA} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M16 26.2 L20.5 24 L20.5 28.4 Z" fill={PINK} stroke={COCOA} strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="16" cy="26.2" r="1.6" fill={BABY_PINK} stroke={COCOA} strokeWidth="1.3" />
        </svg>
      );

    case 'strawberry':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full" aria-hidden="true">
          {/* Berry body */}
          <path
            d="M16 27.5 C9.5 27.5 6.5 19.5 7.5 14 C8.3 9.8 12.2 8.5 16 8.5 C19.8 8.5 23.7 9.8 24.5 14 C25.5 19.5 22.5 27.5 16 27.5 Z"
            fill={PINK}
            stroke={COCOA}
            strokeWidth="1.8"
          />
          {/* Leaves */}
          <path d="M16 4.5 L16 8.5" stroke={COCOA} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M16 8.8 C13 6.2 9.5 7.5 9.5 10.2 C11.8 10.8 14 10.2 16 8.8 Z" fill={SAGE} stroke={COCOA} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M16 8.8 C19 6.2 22.5 7.5 22.5 10.2 C20.2 10.8 18 10.2 16 8.8 Z" fill={SAGE} stroke={COCOA} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M16 8.8 C14.4 6.4 17.6 6.4 16 11.2 Z" fill={SAGE} stroke={COCOA} strokeWidth="1.4" strokeLinejoin="round" />
          {/* Seeds */}
          <circle cx="11" cy="14" r="0.8" fill={CREAM} />
          <circle cx="21" cy="14" r="0.8" fill={CREAM} />
          <circle cx="12.5" cy="22.5" r="0.8" fill={CREAM} />
          <circle cx="19.5" cy="22.5" r="0.8" fill={CREAM} />
          {/* Face */}
          <circle cx="13" cy="17.2" r="1.2" fill={COCOA} />
          <circle cx="19" cy="17.2" r="1.2" fill={COCOA} />
          <path d="M14.5 19.1 Q16 20.6 17.5 19.1" fill="none" stroke={COCOA} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'ribbon':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full" aria-hidden="true">
          {/* Tails */}
          <path d="M14.5 17 L9 26.5 L12.8 24.5 L15.2 26.5 L16 18 Z" fill={PINK} stroke={COCOA} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M17.5 17 L23 26.5 L19.2 24.5 L16.8 26.5 L16 18 Z" fill={PINK} stroke={COCOA} strokeWidth="1.6" strokeLinejoin="round" />
          {/* Left & Right loops */}
          <path d="M15.5 15 C11 8.5 4.2 8.8 4.8 15.2 C5.3 20.5 11.5 19.5 15.5 16 Z" fill={BABY_PINK} stroke={COCOA} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M16.5 15 C21 8.5 27.8 8.8 27.2 15.2 C26.7 20.5 20.5 19.5 16.5 16 Z" fill={BABY_PINK} stroke={COCOA} strokeWidth="1.8" strokeLinejoin="round" />
          {/* Inner creases */}
          <path d="M9.5 14.2 L12.8 15" stroke={COCOA} strokeWidth="1.3" strokeLinecap="round" />
          <path d="M22.5 14.2 L19.2 15" stroke={COCOA} strokeWidth="1.3" strokeLinecap="round" />
          {/* Center knot */}
          <rect x="13.2" y="12.5" width="5.6" height="5.8" rx="2.6" fill={PINK} stroke={COCOA} strokeWidth="1.7" />
        </svg>
      );

    case 'kitty':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full" aria-hidden="true">
          {/* Ears */}
          <path d="M7.5 14 L8.5 6.8 L14 11 Z" fill={PEACH} stroke={COCOA} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M24.5 14 L23.5 6.8 L18 11 Z" fill={PEACH} stroke={COCOA} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9.2 12.6 L9.7 8.8 L12.8 11.3 Z" fill={BABY_PINK} />
          <path d="M22.8 12.6 L22.3 8.8 L19.2 11.3 Z" fill={BABY_PINK} />
          {/* Head */}
          <ellipse cx="16" cy="18.2" rx="9.8" ry="7.8" fill="#FFE6D5" stroke={COCOA} strokeWidth="1.8" />
          {/* Forehead stripes */}
          <path d="M16 10.8 V13.2" stroke={CARAMEL} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M13.5 11.2 V13" stroke={CARAMEL} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M18.5 11.2 V13" stroke={CARAMEL} strokeWidth="1.4" strokeLinecap="round" />
          {/* Sleepy happy eyes */}
          <path d="M10.8 17.8 Q12.3 19.3 13.8 17.8" fill="none" stroke={COCOA} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M18.2 17.8 Q19.7 19.3 21.2 17.8" fill="none" stroke={COCOA} strokeWidth="1.6" strokeLinecap="round" />
          {/* Blush & mouth */}
          <ellipse cx="9.6" cy="20.4" rx="1.7" ry="1" fill={PINK} opacity="0.7" />
          <ellipse cx="22.4" cy="20.4" rx="1.7" ry="1" fill={PINK} opacity="0.7" />
          <path d="M14.5 20.2 Q16 21.6 16 19.8 Q16 21.6 17.5 20.2" fill="none" stroke={COCOA} strokeWidth="1.35" strokeLinecap="round" />
          {/* Whiskers */}
          <path d="M4.8 17.5 L7.5 18 M4.8 20.2 L7.5 19.8" stroke={COCOA} strokeWidth="1.3" strokeLinecap="round" />
          <path d="M27.2 17.5 L24.5 18 M27.2 20.2 L24.5 19.8" stroke={COCOA} strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    case 'cloud':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full" aria-hidden="true">
          <path
            d="M9.5 23.5 H22.8 C25.8 23.5 28 21.4 28 18.6 C28 16.1 26.2 14.1 23.8 13.8 C23.3 10.2 20.2 7.8 16.5 7.8 C13.2 7.8 10.4 9.8 9.4 12.8 C6.4 13.1 4 15.5 4 18.4 C4 21.3 6.4 23.5 9.5 23.5 Z"
            fill={CREAM}
            stroke={COCOA}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M7.5 21.5 H24.5" stroke={LAVENDER} strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
          <circle cx="12.8" cy="16.5" r="1.15" fill={COCOA} />
          <circle cx="19.2" cy="16.5" r="1.15" fill={COCOA} />
          <ellipse cx="10.4" cy="18.2" rx="1.5" ry="0.9" fill={BABY_PINK} />
          <ellipse cx="21.6" cy="18.2" rx="1.5" ry="0.9" fill={BABY_PINK} />
          <path d="M14.7 17.8 Q16 19.1 17.3 17.8" fill="none" stroke={COCOA} strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    case 'heart':
    default:
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full" aria-hidden="true">
          {/* Small top-right floating heart */}
          <path
            d="M23.5 13 C23.5 13 19.2 10.2 19.2 7.5 C19.2 6.1 20.3 5 21.7 5 C22.5 5 23.2 5.4 23.5 6.1 C23.8 5.4 24.5 5 25.3 5 C26.7 5 27.8 6.1 27.8 7.5 C27.8 10.2 23.5 13 23.5 13 Z"
            fill={BABY_PINK}
            stroke={COCOA}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Main cherry heart */}
          <path
            d="M14 26.8 C14 26.8 5.2 21.2 5.2 14.5 C5.2 11.4 7.6 9.2 10.5 9.2 C12.2 9.2 13.5 10.1 14 11.3 C14.5 10.1 15.8 9.2 17.5 9.2 C20.4 9.2 22.8 11.4 22.8 14.5 C22.8 21.2 14 26.8 14 26.8 Z"
            fill={PINK}
            stroke={COCOA}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M8.2 13.8 C8.4 12.2 9.6 11.5 10.8 11.5" fill="none" stroke={CREAM} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'sparkle':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full" aria-hidden="true">
          <path
            d="M13 4.5 Q13.3 13 21.5 13.5 Q13.3 14 13 22.5 Q12.7 14 4.5 13.5 Q12.7 13 13 4.5 Z"
            fill={GOLD}
            stroke={COCOA}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M23 15.5 Q23.2 20.5 28 20.8 Q23.2 21.1 23 26.2 Q22.8 21.1 18 20.8 Q22.8 20.5 23 15.5 Z"
            fill={LAVENDER}
            stroke={COCOA}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'hug':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full" aria-hidden="true">
          {/* Floating pink heart above the hugging couple */}
          <path
            d="M16 9.8 C16 9.8 12.2 7.3 12.2 4.9 C12.2 3.6 13.2 2.6 14.5 2.6 C15.2 2.6 15.8 3 16 3.7 C16.2 3 16.8 2.6 17.5 2.6 C18.8 2.6 19.8 3.6 19.8 4.9 C19.8 7.3 16 9.8 16 9.8 Z"
            fill={PINK}
            stroke={COCOA}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          {/* Right character (pastel pink) leaning in */}
          <path
            d="M15.4 28.5 C15.4 22.2 17.6 19.4 21.4 19.4 C25.4 19.4 27.8 22.2 27.8 28.5 Z"
            fill="#FFD9E6"
            stroke={COCOA}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <circle cx="20.6" cy="15.1" r="6.4" fill="#FFD9E6" stroke={COCOA} strokeWidth="1.65" />
          <path d="M17.8 14.8 Q19.1 13.4 20.4 14.8" fill="none" stroke={COCOA} strokeWidth="1.45" strokeLinecap="round" />
          <ellipse cx="22.1" cy="16.9" rx="1.45" ry="0.9" fill={PINK} opacity="0.65" />
          {/* Left character (warm cream) snuggled cheek-to-cheek */}
          <path
            d="M4.2 28.5 C4.2 22.2 6.6 19.4 10.6 19.4 C14.4 19.4 16.6 22.2 16.6 28.5 Z"
            fill="#FFF8EE"
            stroke={COCOA}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <circle cx="11.4" cy="15.3" r="6.4" fill="#FFF8EE" stroke={COCOA} strokeWidth="1.65" />
          <path d="M11.6 14.9 Q12.9 13.5 14.2 14.9" fill="none" stroke={COCOA} strokeWidth="1.45" strokeLinecap="round" />
          <ellipse cx="9.7" cy="17.1" rx="1.45" ry="0.9" fill={BABY_PINK} />
          {/* Right character's hugging arm wrapping around left */}
          <path
            d="M21.8 20.8 C19.1 20 16.4 20.5 14.5 21.8 C13.6 22.4 14.2 23.8 15.4 23.5 C17.3 23 19.5 22.8 21.6 23.2"
            fill="#FFD9E6"
            stroke={COCOA}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Left character's hugging arm wrapping around right */}
          <path
            d="M11.8 23.4 C15.1 22.7 18.6 23.2 20.9 25 C21.8 25.7 21 27.2 19.6 26.9 C17.3 26.4 14.7 26.1 11.8 25.9"
            fill="#FFF8EE"
            stroke={COCOA}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'kiss':
      return (
        <svg viewBox="0 0 32 32" className="w-full h-full" aria-hidden="true">
          {/* Tiny floating sparkle above */}
          <path
            d="M20.5 6.2 Q20.7 8.4 22.8 8.6 Q20.7 8.8 20.5 11 Q20.3 8.8 18.2 8.6 Q20.3 8.4 20.5 6.2 Z"
            fill={GOLD}
            stroke={COCOA}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          {/* Chubby blushing face blowing a kiss */}
          <ellipse cx="13" cy="17.8" rx="9.4" ry="8.6" fill="#FFF7EC" stroke={COCOA} strokeWidth="1.75" />
          {/* Left happy winking eye & right sparkly eye */}
          <path d="M7.8 16.3 Q9.5 14.5 11.2 16.3" fill="none" stroke={COCOA} strokeWidth="1.55" strokeLinecap="round" />
          <circle cx="16.2" cy="16.1" r="1.3" fill={COCOA} />
          <circle cx="16.6" cy="15.6" r="0.45" fill={CREAM} />
          {/* Rosy cheeks */}
          <ellipse cx="7.9" cy="19.1" rx="1.7" ry="1.05" fill={BABY_PINK} />
          <ellipse cx="16.9" cy="19.1" rx="1.5" ry="0.95" fill={BABY_PINK} />
          {/* Cute puckered '3' kiss mouth */}
          <path
            d="M12.6 19.1 C14.3 18.9 14.3 20.5 13 20.7 C14.4 20.9 14.3 22.5 12.6 22.2"
            fill="none"
            stroke={COCOA}
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Floating cherry-pink kiss heart */}
          <g transform="rotate(10 25 18)">
            <path
              d="M25.2 22.6 C25.2 22.6 20.2 19.2 20.2 15.6 C20.2 13.8 21.6 12.5 23.3 12.5 C24.2 12.5 24.9 13 25.2 13.9 C25.5 13 26.2 12.5 27.1 12.5 C28.8 12.5 30.2 13.8 30.2 15.6 C30.2 19.2 25.2 22.6 25.2 22.6 Z"
              fill={PINK}
              stroke={COCOA}
              strokeWidth="1.55"
              strokeLinejoin="round"
            />
            <path
              d="M22.1 15.1 C22.3 14.2 23 13.8 23.7 13.8"
              fill="none"
              stroke={CREAM}
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </g>
        </svg>
      );
  }
}

function renderPixelSvg(id: CuteEmoteId) {
  switch (id) {
    case 'bunny':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full" aria-hidden="true">
          {/* Ears outline & fill */}
          <rect x="4" y="1" width="2" height="5" fill={COCOA} />
          <rect x="10" y="1" width="2" height="5" fill={COCOA} />
          <rect x="3" y="2" width="1" height="4" fill={COCOA} />
          <rect x="6" y="2" width="1" height="4" fill={COCOA} />
          <rect x="9" y="2" width="1" height="4" fill={COCOA} />
          <rect x="12" y="2" width="1" height="4" fill={COCOA} />
          <rect x="4" y="2" width="2" height="4" fill={CREAM} />
          <rect x="10" y="2" width="2" height="4" fill={CREAM} />
          <rect x="4" y="3" width="1" height="3" fill={BABY_PINK} />
          <rect x="11" y="3" width="1" height="3" fill={BABY_PINK} />
          {/* Head */}
          <rect x="3" y="6" width="10" height="7" fill={CREAM} />
          <rect x="2" y="7" width="1" height="5" fill={COCOA} />
          <rect x="13" y="7" width="1" height="5" fill={COCOA} />
          <rect x="6" y="6" width="4" height="1" fill={COCOA} />
          <rect x="3" y="13" width="10" height="1" fill={COCOA} />
          {/* Face */}
          <rect x="5" y="9" width="1" height="1" fill={COCOA} />
          <rect x="10" y="9" width="1" height="1" fill={COCOA} />
          <rect x="3" y="10" width="2" height="1" fill={BABY_PINK} />
          <rect x="11" y="10" width="2" height="1" fill={BABY_PINK} />
          <rect x="7" y="10" width="2" height="1" fill={PINK} />
        </svg>
      );

    case 'bear':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full" aria-hidden="true">
          {/* Ears */}
          <rect x="2" y="2" width="3" height="3" fill={COCOA} />
          <rect x="11" y="2" width="3" height="3" fill={COCOA} />
          <rect x="3" y="3" width="2" height="2" fill={CARAMEL} />
          <rect x="11" y="3" width="2" height="2" fill={CARAMEL} />
          {/* Head */}
          <rect x="3" y="4" width="10" height="8" fill={CARAMEL} />
          <rect x="4" y="3" width="8" height="1" fill={COCOA} />
          <rect x="2" y="5" width="1" height="6" fill={COCOA} />
          <rect x="13" y="5" width="1" height="6" fill={COCOA} />
          <rect x="3" y="12" width="10" height="1" fill={COCOA} />
          {/* Snout & eyes */}
          <rect x="6" y="8" width="4" height="3" fill={CREAM} />
          <rect x="7" y="8" width="2" height="1" fill={COCOA} />
          <rect x="5" y="7" width="1" height="1" fill={COCOA} />
          <rect x="10" y="7" width="1" height="1" fill={COCOA} />
          <rect x="4" y="9" width="1" height="1" fill={PINK} />
          <rect x="11" y="9" width="1" height="1" fill={PINK} />
          {/* Bow */}
          <rect x="5" y="13" width="2" height="2" fill={PINK} />
          <rect x="9" y="13" width="2" height="2" fill={PINK} />
          <rect x="7" y="13" width="2" height="2" fill={COCOA} />
        </svg>
      );

    case 'strawberry':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full" aria-hidden="true">
          {/* Stem & leaves */}
          <rect x="7" y="1" width="2" height="2" fill={COCOA} />
          <rect x="4" y="3" width="8" height="2" fill={SAGE} />
          <rect x="5" y="2" width="6" height="1" fill={COCOA} />
          {/* Berry */}
          <rect x="3" y="5" width="10" height="5" fill={PINK} />
          <rect x="4" y="10" width="8" height="2" fill={PINK} />
          <rect x="5" y="12" width="6" height="2" fill={PINK} />
          <rect x="7" y="14" width="2" height="1" fill={COCOA} />
          <rect x="2" y="5" width="1" height="5" fill={COCOA} />
          <rect x="13" y="5" width="1" height="5" fill={COCOA} />
          <rect x="3" y="10" width="1" height="2" fill={COCOA} />
          <rect x="12" y="10" width="1" height="2" fill={COCOA} />
          <rect x="4" y="12" width="1" height="2" fill={COCOA} />
          <rect x="11" y="12" width="1" height="2" fill={COCOA} />
          <rect x="5" y="14" width="6" height="1" fill={COCOA} />
          {/* Seeds & face */}
          <rect x="4" y="6" width="1" height="1" fill={CREAM} />
          <rect x="11" y="6" width="1" height="1" fill={CREAM} />
          <rect x="6" y="8" width="1" height="1" fill={COCOA} />
          <rect x="9" y="8" width="1" height="1" fill={COCOA} />
          <rect x="7" y="10" width="2" height="1" fill={COCOA} />
        </svg>
      );

    case 'ribbon':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full" aria-hidden="true">
          {/* Left loop */}
          <rect x="2" y="4" width="4" height="5" fill={BABY_PINK} />
          <rect x="1" y="5" width="1" height="3" fill={COCOA} />
          <rect x="2" y="3" width="4" height="1" fill={COCOA} />
          <rect x="2" y="9" width="4" height="1" fill={COCOA} />
          {/* Right loop */}
          <rect x="10" y="4" width="4" height="5" fill={BABY_PINK} />
          <rect x="14" y="5" width="1" height="3" fill={COCOA} />
          <rect x="10" y="3" width="4" height="1" fill={COCOA} />
          <rect x="10" y="9" width="4" height="1" fill={COCOA} />
          {/* Center knot */}
          <rect x="6" y="5" width="4" height="4" fill={PINK} />
          <rect x="6" y="4" width="4" height="1" fill={COCOA} />
          <rect x="6" y="9" width="4" height="1" fill={COCOA} />
          {/* Tails */}
          <rect x="4" y="10" width="2" height="3" fill={PINK} />
          <rect x="10" y="10" width="2" height="3" fill={PINK} />
          <rect x="3" y="12" width="1" height="2" fill={COCOA} />
          <rect x="12" y="12" width="1" height="2" fill={COCOA} />
        </svg>
      );

    case 'kitty':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full" aria-hidden="true">
          {/* Ears */}
          <rect x="3" y="2" width="2" height="3" fill={COCOA} />
          <rect x="11" y="2" width="2" height="3" fill={COCOA} />
          <rect x="3" y="3" width="2" height="2" fill={BABY_PINK} />
          <rect x="11" y="3" width="2" height="2" fill={BABY_PINK} />
          {/* Head */}
          <rect x="2" y="5" width="12" height="7" fill="#FFE6D5" />
          <rect x="5" y="4" width="6" height="1" fill={COCOA} />
          <rect x="1" y="6" width="1" height="5" fill={COCOA} />
          <rect x="14" y="6" width="1" height="5" fill={COCOA} />
          <rect x="2" y="12" width="12" height="1" fill={COCOA} />
          {/* Face */}
          <rect x="7" y="5" width="2" height="1" fill={CARAMEL} />
          <rect x="4" y="8" width="2" height="1" fill={COCOA} />
          <rect x="10" y="8" width="2" height="1" fill={COCOA} />
          <rect x="3" y="10" width="1" height="1" fill={PINK} />
          <rect x="12" y="10" width="1" height="1" fill={PINK} />
          <rect x="7" y="10" width="2" height="1" fill={COCOA} />
        </svg>
      );

    case 'cloud':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full" aria-hidden="true">
          <rect x="5" y="4" width="6" height="1" fill={COCOA} />
          <rect x="3" y="5" width="2" height="1" fill={COCOA} />
          <rect x="11" y="5" width="2" height="1" fill={COCOA} />
          <rect x="2" y="6" width="12" height="5" fill={CREAM} />
          <rect x="1" y="7" width="1" height="3" fill={COCOA} />
          <rect x="14" y="7" width="1" height="3" fill={COCOA} />
          <rect x="3" y="11" width="10" height="1" fill={LAVENDER} />
          <rect x="2" y="12" width="12" height="1" fill={COCOA} />
          <rect x="5" y="8" width="1" height="1" fill={COCOA} />
          <rect x="10" y="8" width="1" height="1" fill={COCOA} />
          <rect x="4" y="9" width="1" height="1" fill={BABY_PINK} />
          <rect x="11" y="9" width="1" height="1" fill={BABY_PINK} />
        </svg>
      );

    case 'heart':
    default:
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full" aria-hidden="true">
          <rect x="3" y="2" width="3" height="1" fill={COCOA} />
          <rect x="10" y="2" width="3" height="1" fill={COCOA} />
          <rect x="2" y="3" width="5" height="2" fill={PINK} />
          <rect x="9" y="3" width="5" height="2" fill={PINK} />
          <rect x="7" y="4" width="2" height="1" fill={COCOA} />
          <rect x="2" y="5" width="12" height="4" fill={PINK} />
          <rect x="4" y="9" width="8" height="2" fill={PINK} />
          <rect x="6" y="11" width="4" height="2" fill={PINK} />
          <rect x="7" y="13" width="2" height="1" fill={COCOA} />
          {/* Shine & outline */}
          <rect x="3" y="4" width="2" height="1" fill={CREAM} />
          <rect x="1" y="3" width="1" height="5" fill={COCOA} />
          <rect x="14" y="3" width="1" height="5" fill={COCOA} />
          <rect x="2" y="8" width="1" height="2" fill={COCOA} />
          <rect x="13" y="8" width="1" height="2" fill={COCOA} />
          <rect x="4" y="11" width="2" height="1" fill={COCOA} />
          <rect x="10" y="11" width="2" height="1" fill={COCOA} />
          <rect x="6" y="12" width="1" height="1" fill={COCOA} />
          <rect x="9" y="12" width="1" height="1" fill={COCOA} />
        </svg>
      );

    case 'sparkle':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full" aria-hidden="true">
          {/* Big gold pixel sparkle */}
          <rect x="5" y="1" width="2" height="10" fill={GOLD} />
          <rect x="1" y="5" width="10" height="2" fill={GOLD} />
          <rect x="3" y="3" width="6" height="6" fill={GOLD} />
          <rect x="5" y="1" width="2" height="1" fill={COCOA} />
          <rect x="5" y="10" width="2" height="1" fill={COCOA} />
          <rect x="1" y="5" width="1" height="2" fill={COCOA} />
          <rect x="10" y="5" width="1" height="2" fill={COCOA} />
          {/* Small lavender pixel sparkle */}
          <rect x="12" y="9" width="1" height="5" fill={LAVENDER_DEEP} />
          <rect x="10" y="11" width="5" height="1" fill={LAVENDER_DEEP} />
          <rect x="11" y="10" width="3" height="3" fill={LAVENDER} />
        </svg>
      );

    case 'hug':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full" aria-hidden="true">
          {/* Tiny top pixel heart */}
          <rect x="6" y="1" width="1" height="1" fill={PINK} />
          <rect x="9" y="1" width="1" height="1" fill={PINK} />
          <rect x="7" y="2" width="2" height="1" fill={PINK} />
          {/* Left cream character & right pink character hugging */}
          <rect x="2" y="5" width="6" height="9" fill="#FFF8EE" />
          <rect x="8" y="5" width="6" height="9" fill="#FFD9E6" />
          <rect x="2" y="4" width="5" height="1" fill={COCOA} />
          <rect x="9" y="4" width="5" height="1" fill={COCOA} />
          <rect x="1" y="5" width="1" height="9" fill={COCOA} />
          <rect x="14" y="5" width="1" height="9" fill={COCOA} />
          <rect x="4" y="7" width="2" height="1" fill={COCOA} />
          <rect x="10" y="7" width="2" height="1" fill={COCOA} />
          {/* Hugging arms across */}
          <rect x="6" y="10" width="5" height="2" fill="#FFF8EE" />
          <rect x="6" y="10" width="5" height="1" fill={COCOA} />
        </svg>
      );

    case 'kiss':
      return (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="w-full h-full" aria-hidden="true">
          {/* Pixel blushing face blowing a heart */}
          <rect x="2" y="4" width="8" height="8" fill="#FFF7EC" />
          <rect x="3" y="3" width="6" height="1" fill={COCOA} />
          <rect x="1" y="5" width="1" height="6" fill={COCOA} />
          <rect x="3" y="12" width="6" height="1" fill={COCOA} />
          <rect x="3" y="6" width="2" height="1" fill={COCOA} />
          <rect x="7" y="6" width="1" height="1" fill={COCOA} />
          <rect x="2" y="8" width="1" height="1" fill={BABY_PINK} />
          <rect x="6" y="9" width="2" height="1" fill={COCOA} />
          {/* Flying pixel heart */}
          <rect x="11" y="6" width="2" height="2" fill={PINK} />
          <rect x="14" y="6" width="2" height="2" fill={PINK} />
          <rect x="12" y="8" width="3" height="2" fill={PINK} />
          <rect x="13" y="10" width="1" height="1" fill={PINK} />
        </svg>
      );
  }
}

export const CuteEmote: React.FC<CuteEmoteProps> = ({
  id,
  styleMode = 'kawaii',
  size = 20,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {styleMode === 'pixel' ? renderPixelSvg(id) : renderKawaiiSvg(id)}
    </span>
  );
};
