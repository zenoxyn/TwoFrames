export type ParticipantRole = 'A' | 'B';

export type AvatarId =
  | 'rose'
  | 'peach'
  | 'lavender'
  | 'butter'
  | 'sage'
  | 'sky';

export type AvatarIconId =
  | 'initial'
  | 'bunny'
  | 'bear'
  | 'strawberry'
  | 'ribbon'
  | 'kitty'
  | 'cloud';

export type EmoteStyle = 'kawaii' | 'pixel';

export type TurnOrderPreset = 'a-first' | 'b-first' | 'alternating-lead' | 'custom';

export type FrameCount = 4 | 6;

export type SessionPhase = 'waiting' | 'capturing' | 'studio';

export type StripLayout = 'classic-4' | 'vertical-6' | 'collage-2x2' | 'timeline';

export type PhotoFilter =
  | 'original'
  | 'bw'
  | 'vintage'
  | 'soft-pink'
  | 'warm-retro';

export type FrameTheme =
  | 'cream'
  | 'blush'
  | 'lavender'
  | 'peach'
  | 'charcoal'
  | 'polaroid';

export type FramePattern =
  | 'solid'
  | 'gingham'
  | 'polkadot'
  | 'hearts'
  | 'ribbon';

export type StickerKind =
  | 'heart'
  | 'sparkles'
  | 'star'
  | 'bow'
  | 'clover'
  | 'moon'
  | 'kiss'
  | 'film';

export type ReactionKind = 'heart' | 'sparkle' | 'hug' | 'kiss';

export interface ReactionBurst {
  id: string;
  senderRole: ParticipantRole;
  senderName: string;
  senderAvatar: AvatarId;
  senderIcon: AvatarIconId;
  senderEmoteStyle?: EmoteStyle;
  kind: ReactionKind;
  createdAt: number;
}

export interface StickerPlacement {
  id: string;
  kind: StickerKind;
  x: number; // normalized 0..1 across strip width
  y: number; // normalized 0..1 across strip height
  scale: number; // 0.6..1.8
  rotation: number; // degrees -30..30
}

export interface Participant {
  role: ParticipantRole;
  participantId: string;
  name: string;
  avatar: AvatarId;
  avatarIcon?: AvatarIconId;
  emoteStyle?: EmoteStyle;
  connected: boolean;
  activity: 'idle' | 'ready' | 'countdown' | 'reviewing';
  joinedAt: number;
}

export interface HalfShot {
  role: ParticipantRole;
  authorName: string;
  imageUrl: string;
  capturedAt: number;
}

export interface SplitFrame {
  frameIndex: number;
  firstTurn: ParticipantRole;
  left: HalfShot | null; // User A
  right: HalfShot | null; // User B
  completed: boolean;
}

export interface RetakeTarget {
  frameIndex: number;
  role: ParticipantRole;
}

export interface StripSettings {
  layout: StripLayout;
  filter: PhotoFilter;
  theme: FrameTheme;
  pattern?: FramePattern;
  headerTitle?: string;
  caption: string;
  showDateStamp: boolean;
  showFrameLabels: boolean;
  stickers: StickerPlacement[];
}

export interface BoothSession {
  code: string;
  phase: SessionPhase;
  frameCount: FrameCount;
  turnOrderPreset: TurnOrderPreset;
  leadSequence: ParticipantRole[]; // Who shoots first in each split frame
  activeFrameIndex: number;
  retakeTarget: RetakeTarget | null;
  participants: {
    A: Participant | null;
    B: Participant | null;
  };
  frames: SplitFrame[];
  stripSettings: StripSettings;
  createdAt: number;
  updatedAt: number;
}

export type ClientMessage =
  | {
      type: 'session:create';
      name: string;
      avatar: AvatarId;
      avatarIcon?: AvatarIconId;
      emoteStyle?: EmoteStyle;
      participantId: string;
    }
  | {
      type: 'session:join';
      code: string;
      name: string;
      avatar: AvatarId;
      avatarIcon?: AvatarIconId;
      emoteStyle?: EmoteStyle;
      participantId: string;
    }
  | {
      type: 'session:reconnect';
      code: string;
      participantId: string;
    }
  | {
      type: 'session:update_config';
      code: string;
      participantId: string;
      frameCount: FrameCount;
      turnOrderPreset: TurnOrderPreset;
      leadSequence?: ParticipantRole[];
    }
  | {
      type: 'session:start';
      code: string;
      participantId: string;
    }
  | {
      type: 'participant:activity';
      code: string;
      participantId: string;
      activity: Participant['activity'];
    }
  | {
      type: 'reaction:send';
      code: string;
      participantId: string;
      kind: ReactionKind;
    }
  | {
      type: 'frame:submit_half';
      code: string;
      participantId: string;
      frameIndex: number;
      imageUrl: string;
    }
  | {
      type: 'frame:advance';
      code: string;
      participantId: string;
    }
  | {
      type: 'frame:request_retake';
      code: string;
      participantId: string;
      frameIndex: number;
    }
  | {
      type: 'strip:update_settings';
      code: string;
      participantId: string;
      stripSettings: StripSettings;
    }
  | {
      type: 'session:back_to_studio';
      code: string;
      participantId: string;
    }
  | {
      type: 'session:leave';
      code: string;
      participantId: string;
    };

export type ServerMessage =
  | {
      type: 'session:state';
      session: BoothSession;
      yourRole: ParticipantRole;
    }
  | {
      type: 'reaction:burst';
      reaction: ReactionBurst;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    };

// Runtime allowlists (single source of truth for server-side validation).
export const FRAME_COUNTS: readonly FrameCount[] = [4, 6];

export const TURN_ORDER_PRESETS: readonly TurnOrderPreset[] = [
  'a-first',
  'b-first',
  'alternating-lead',
  'custom',
];

export const AVATAR_IDS: readonly AvatarId[] = ['rose', 'peach', 'lavender', 'butter', 'sage', 'sky'];

export const AVATAR_ICON_IDS: readonly AvatarIconId[] = [
  'initial',
  'bunny',
  'bear',
  'strawberry',
  'ribbon',
  'kitty',
  'cloud',
];

export const EMOTE_STYLES: readonly EmoteStyle[] = ['kawaii', 'pixel'];

export const REACTION_KINDS: readonly ReactionKind[] = ['heart', 'sparkle', 'hug', 'kiss'];

export const PARTICIPANT_ACTIVITIES: readonly Participant['activity'][] = [
  'idle',
  'ready',
  'countdown',
  'reviewing',
];

export const STRIP_LAYOUTS: readonly StripLayout[] = [
  'classic-4',
  'vertical-6',
  'collage-2x2',
  'timeline',
];

export const PHOTO_FILTERS: readonly PhotoFilter[] = [
  'original',
  'bw',
  'vintage',
  'soft-pink',
  'warm-retro',
];

export const FRAME_THEMES: readonly FrameTheme[] = [
  'cream',
  'blush',
  'lavender',
  'peach',
  'charcoal',
  'polaroid',
];

export const FRAME_PATTERNS: readonly FramePattern[] = [
  'solid',
  'gingham',
  'polkadot',
  'hearts',
  'ribbon',
];

export const STICKER_KINDS: readonly StickerKind[] = [
  'heart',
  'sparkles',
  'star',
  'bow',
  'clover',
  'moon',
  'kiss',
  'film',
];
