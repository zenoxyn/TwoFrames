import type {
  FramePattern,
  FrameTheme,
  PhotoFilter,
  SplitFrame,
  StickerKind,
  StickerPlacement,
  StripLayout,
  StripSettings,
} from '../shared/types';
import { formatDateStamp, formatShortTime, formatStripHeaderTitle } from './sessionLogic';

export interface FrameBox {
  index: number;
  sourceSlotIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  labelX: number;
  labelY: number;
}

export interface StripGeometry {
  width: number;
  height: number;
  headerHeight: number;
  footerHeight: number;
  frames: FrameBox[];
  captionY: number;
  dateY: number;
  isTimeline: boolean;
}

export interface ThemePalette {
  id: FrameTheme;
  label: string;
  background: string;
  innerBorder: string;
  textPrimary: string;
  textMuted: string;
  badgeBg: string;
  accent: string;
}

export const THEME_PALETTES: Record<FrameTheme, ThemePalette> = {
  cream: {
    id: 'cream',
    label: 'Soft Cream',
    background: '#FFF8F0',
    innerBorder: '#F4CBD7',
    textPrimary: '#4B3540',
    textMuted: '#886776',
    badgeBg: '#FFEBF0',
    accent: '#FF8FAB',
  },
  blush: {
    id: 'blush',
    label: 'Baby Pink',
    background: '#FFE9EF',
    innerBorder: '#FFC2D1',
    textPrimary: '#4B3540',
    textMuted: '#8D6173',
    badgeBg: '#FFD6E0',
    accent: '#FF8FAB',
  },
  lavender: {
    id: 'lavender',
    label: 'Soft Lavender',
    background: '#F3ECFF',
    innerBorder: '#DCCBFF',
    textPrimary: '#4B3540',
    textMuted: '#7B6794',
    badgeBg: '#E6DAFF',
    accent: '#9D7CE8',
  },
  peach: {
    id: 'peach',
    label: 'Warm Peach',
    background: '#FFF0E2',
    innerBorder: '#FFD6B0',
    textPrimary: '#4B3540',
    textMuted: '#8C6858',
    badgeBg: '#FFE2C7',
    accent: '#FF8FAB',
  },
  charcoal: {
    id: 'charcoal',
    label: 'Dark Cocoa',
    background: '#4B3540',
    innerBorder: '#705161',
    textPrimary: '#FFF8F0',
    textMuted: '#DFC5D1',
    badgeBg: '#5C424F',
    accent: '#FFC2D1',
  },
  polaroid: {
    id: 'polaroid',
    label: 'Milk White',
    background: '#FFFFFF',
    innerBorder: '#F3DCE4',
    textPrimary: '#4B3540',
    textMuted: '#886776',
    badgeBg: '#FFF4F7',
    accent: '#FF8FAB',
  },
};

export const FRAME_PATTERNS: {
  id: FramePattern;
  label: string;
  detail: string;
}[] = [
  { id: 'solid', label: 'Solid', detail: 'Clean paper' },
  { id: 'gingham', label: 'Gingham', detail: 'Picnic check' },
  { id: 'polkadot', label: 'Polkadot', detail: 'Soft dots' },
  { id: 'hearts', label: 'Pastel Hearts', detail: 'Sweet hearts' },
  { id: 'ribbon', label: 'Ribbon Stripes', detail: 'Coquette stripes' },
];

export interface FilterConfig {
  id: PhotoFilter;
  label: string;
  cssFilter: string;
  overlayColor: string | null;
  overlayComposite: GlobalCompositeOperation;
}

export const FILTER_PRESETS: Record<PhotoFilter, FilterConfig> = {
  original: {
    id: 'original',
    label: 'Original',
    cssFilter: 'none',
    overlayColor: null,
    overlayComposite: 'source-over',
  },
  bw: {
    id: 'bw',
    label: 'Black & White',
    cssFilter: 'grayscale(100%) contrast(1.08) brightness(1.02)',
    overlayColor: null,
    overlayComposite: 'source-over',
  },
  vintage: {
    id: 'vintage',
    label: 'Vintage Film',
    cssFilter: 'sepia(28%) contrast(0.95) brightness(1.03) saturate(0.85)',
    overlayColor: 'rgba(235, 200, 150, 0.12)',
    overlayComposite: 'multiply',
  },
  'soft-pink': {
    id: 'soft-pink',
    label: 'Soft Pink',
    cssFilter: 'brightness(1.05) contrast(0.96) saturate(1.08)',
    overlayColor: 'rgba(247, 198, 215, 0.22)',
    overlayComposite: 'soft-light',
  },
  'warm-retro': {
    id: 'warm-retro',
    label: 'Warm Retro',
    cssFilter: 'sepia(18%) saturate(1.22) contrast(1.04) brightness(1.02)',
    overlayColor: 'rgba(250, 185, 140, 0.14)',
    overlayComposite: 'overlay',
  },
};

export const STICKER_CATALOG: { kind: StickerKind; label: string }[] = [
  { kind: 'heart', label: 'Sweet Heart' },
  { kind: 'sparkles', label: 'Sparkle Dust' },
  { kind: 'star', label: 'Lucky Star' },
  { kind: 'bow', label: 'Ribbon Bow' },
  { kind: 'clover', label: 'Four-Leaf' },
  { kind: 'moon', label: 'Night Moon' },
  { kind: 'kiss', label: 'Love Stamp' },
  { kind: 'film', label: 'Film Cut' },
];

export type StickerTemplateId =
  | 'none'
  | 'romantic-hearts'
  | 'starry-dream'
  | 'coquette-bow'
  | 'lucky-memories'
  | 'midnight-film';

export interface StickerTemplateMeta {
  id: StickerTemplateId;
  label: string;
  description: string;
}

export const STICKER_TEMPLATES: StickerTemplateMeta[] = [
  { id: 'none', label: 'Clean Frame', description: 'No stickers' },
  { id: 'romantic-hearts', label: 'Romantic Hearts', description: 'Hearts & love stamp' },
  { id: 'starry-dream', label: 'Starry Dream', description: 'Moons & sparkles' },
  { id: 'coquette-bow', label: 'Coquette Ribbon', description: 'Bows & soft hearts' },
  { id: 'lucky-memories', label: 'Lucky Clovers', description: 'Clovers & stars' },
  { id: 'midnight-film', label: 'Midnight Film', description: 'Moon, film & sparkles' },
];

export function buildStickerTemplate(
  templateId: StickerTemplateId,
  layout: StripLayout
): StickerPlacement[] {
  if (templateId === 'none') return [];

  const isWide = layout === 'collage-2x2' || layout === 'vertical-6';
  const isTimeline = layout === 'timeline';

  const make = (
    idx: number,
    kind: StickerKind,
    x: number,
    y: number,
    scale: number,
    rotation: number
  ): StickerPlacement => ({
    id: `tpl-${templateId}-${idx}`,
    kind,
    x,
    y,
    scale,
    rotation,
  });

  switch (templateId) {
    case 'romantic-hearts':
      return isTimeline
        ? [
            make(1, 'heart', 0.84, 0.14, 1.05, 12),
            make(2, 'kiss', 0.17, 0.36, 0.95, -9),
            make(3, 'sparkles', 0.83, 0.56, 1.0, 8),
            make(4, 'heart', 0.16, 0.78, 0.95, -14),
            make(5, 'heart', 0.86, 0.91, 0.85, 10),
          ]
        : isWide
          ? [
              make(1, 'heart', 0.11, 0.06, 1.0, -12),
              make(2, 'kiss', 0.87, 0.06, 0.92, 10),
              make(3, 'sparkles', 0.5, 0.49, 0.9, 6),
              make(4, 'heart', 0.12, 0.92, 0.95, -10),
              make(5, 'bow', 0.88, 0.92, 0.95, 12),
            ]
          : [
              make(1, 'heart', 0.13, 0.04, 0.95, -12),
              make(2, 'kiss', 0.84, 0.045, 0.88, 9),
              make(3, 'sparkles', 0.91, 0.39, 0.85, 12),
              make(4, 'heart', 0.09, 0.65, 0.85, -14),
              make(5, 'heart', 0.87, 0.94, 0.95, 11),
            ];
    case 'starry-dream':
      return isTimeline
        ? [
            make(1, 'moon', 0.83, 0.13, 1.0, -10),
            make(2, 'sparkles', 0.16, 0.34, 1.05, 14),
            make(3, 'star', 0.84, 0.57, 0.95, -12),
            make(4, 'sparkles', 0.15, 0.79, 0.95, 9),
            make(5, 'moon', 0.85, 0.92, 0.85, 15),
          ]
        : isWide
          ? [
              make(1, 'moon', 0.11, 0.06, 0.95, -14),
              make(2, 'sparkles', 0.89, 0.065, 1.0, 12),
              make(3, 'star', 0.5, 0.49, 0.92, -8),
              make(4, 'star', 0.11, 0.92, 0.9, 14),
              make(5, 'sparkles', 0.88, 0.92, 0.95, -10),
            ]
          : [
              make(1, 'moon', 0.13, 0.04, 0.92, -14),
              make(2, 'sparkles', 0.87, 0.045, 0.95, 10),
              make(3, 'star', 0.91, 0.42, 0.88, 16),
              make(4, 'sparkles', 0.09, 0.72, 0.85, -12),
              make(5, 'star', 0.13, 0.94, 0.9, -8),
            ];
    case 'coquette-bow':
      return isTimeline
        ? [
            make(1, 'bow', 0.83, 0.14, 1.05, 10),
            make(2, 'heart', 0.16, 0.35, 0.9, -12),
            make(3, 'bow', 0.84, 0.58, 0.95, -8),
            make(4, 'sparkles', 0.16, 0.79, 0.9, 10),
            make(5, 'kiss', 0.82, 0.92, 0.88, 7),
          ]
        : isWide
          ? [
              make(1, 'bow', 0.12, 0.06, 1.0, -10),
              make(2, 'bow', 0.88, 0.06, 1.0, 10),
              make(3, 'heart', 0.5, 0.49, 0.9, 0),
              make(4, 'kiss', 0.14, 0.92, 0.9, -8),
              make(5, 'sparkles', 0.88, 0.92, 0.92, 12),
            ]
          : [
              make(1, 'bow', 0.14, 0.04, 0.95, -10),
              make(2, 'bow', 0.86, 0.04, 0.95, 10),
              make(3, 'heart', 0.91, 0.38, 0.85, 12),
              make(4, 'sparkles', 0.09, 0.68, 0.85, -10),
              make(5, 'kiss', 0.83, 0.94, 0.88, 8),
            ];
    case 'lucky-memories':
      return isTimeline
        ? [
            make(1, 'clover', 0.83, 0.14, 1.0, 12),
            make(2, 'film', 0.17, 0.35, 0.95, -8),
            make(3, 'star', 0.84, 0.57, 0.92, 10),
            make(4, 'clover', 0.16, 0.78, 0.95, -12),
            make(5, 'film', 0.83, 0.92, 0.88, 6),
          ]
        : isWide
          ? [
              make(1, 'clover', 0.11, 0.06, 0.95, -12),
              make(2, 'film', 0.86, 0.06, 0.92, 8),
              make(3, 'star', 0.5, 0.49, 0.9, 12),
              make(4, 'film', 0.14, 0.92, 0.9, -7),
              make(5, 'clover', 0.88, 0.92, 0.95, 14),
            ]
          : [
              make(1, 'clover', 0.13, 0.04, 0.92, -12),
              make(2, 'film', 0.83, 0.045, 0.88, 8),
              make(3, 'star', 0.91, 0.4, 0.85, 14),
              make(4, 'clover', 0.09, 0.69, 0.88, -14),
              make(5, 'star', 0.87, 0.94, 0.9, 10),
            ];
    case 'midnight-film':
      return isTimeline
        ? [
            make(1, 'film', 0.82, 0.14, 0.95, 8),
            make(2, 'moon', 0.16, 0.35, 0.98, -14),
            make(3, 'sparkles', 0.84, 0.57, 0.92, 10),
            make(4, 'film', 0.17, 0.78, 0.92, -6),
            make(5, 'star', 0.84, 0.92, 0.88, 12),
          ]
        : isWide
          ? [
              make(1, 'film', 0.13, 0.06, 0.92, -8),
              make(2, 'moon', 0.88, 0.06, 0.95, 12),
              make(3, 'sparkles', 0.5, 0.49, 0.9, 6),
              make(4, 'star', 0.12, 0.92, 0.9, -10),
              make(5, 'film', 0.86, 0.92, 0.92, 7),
            ]
          : [
              make(1, 'film', 0.16, 0.045, 0.88, -8),
              make(2, 'moon', 0.87, 0.04, 0.92, 14),
              make(3, 'sparkles', 0.91, 0.41, 0.86, 12),
              make(4, 'star', 0.09, 0.71, 0.85, -14),
              make(5, 'film', 0.84, 0.94, 0.88, 6),
            ];
  }
}

export function detectStickerTemplate(stickers: StickerPlacement[]): StickerTemplateId | 'custom' {
  if (stickers.length === 0) return 'none';
  const firstId = stickers[0]?.id ?? '';
  if (firstId.startsWith('tpl-')) {
    const parts = firstId.split('-');
    // tpl-<templateId>-<idx> where templateId may contain a hyphen (e.g. romantic-hearts)
    const candidate = parts.slice(1, -1).join('-') as StickerTemplateId;
    if (STICKER_TEMPLATES.some((t) => t.id === candidate)) {
      const allMatch = stickers.every((s) => s.id.startsWith(`tpl-${candidate}-`));
      if (allMatch) return candidate;
    }
  }
  return 'custom';
}

/** Minimum photos a layout is designed for (timeline works with any count >= 1). */
export const LAYOUT_REQUIRED_FRAME_COUNTS: Record<StripLayout, number> = {
  'classic-4': 4,
  'vertical-6': 6,
  'collage-2x2': 4,
  timeline: 1,
};

export function requiredFrameCountForLayout(layout: StripLayout): number {
  return LAYOUT_REQUIRED_FRAME_COUNTS[layout];
}

/** Slots actually drawn: never exceed available photos (no silent duplication). */
export function clampedSlotCount(layout: StripLayout, availableFrameCount: number): number {
  const safeCount = Math.max(
    1,
    Number.isFinite(availableFrameCount) ? Math.floor(availableFrameCount) : 1
  );
  const maxSlots = layout === 'vertical-6' ? 6 : layout === 'timeline' ? safeCount : 4;
  return Math.min(maxSlots, safeCount);
}

export function isStripLayoutValidForFrameCount(
  layout: StripLayout,
  availableFrameCount: number
): boolean {
  const safeCount = Number.isFinite(availableFrameCount) ? Math.floor(availableFrameCount) : 0;
  return safeCount >= LAYOUT_REQUIRED_FRAME_COUNTS[layout];
}

export interface FittedText {
  text: string;
  fontSize: number;
}

/**
 * Pure text-fit helper: shrink stepwise to minFontSize, then ellipsis-truncate.
 * `measure(text, fontSize)` abstracts canvas measureText for testability.
 */
export function fitTextToWidth(
  text: string,
  initialFontSize: number,
  maxWidth: number,
  measure: (text: string, fontSize: number) => number,
  minFontSize = 12
): FittedText {
  const minSize = Math.max(1, minFontSize);
  let fontSize = Math.max(minSize, initialFontSize);
  if (!text) return { text, fontSize };
  if (!Number.isFinite(maxWidth) || maxWidth <= 0) return { text: '', fontSize: minSize };
  while (fontSize > minSize && measure(text, fontSize) > maxWidth) {
    fontSize -= 1;
  }
  if (measure(text, fontSize) <= maxWidth) return { text, fontSize };
  let truncated = text;
  while (truncated.length > 0 && measure(`${truncated}…`, fontSize) > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return { text: truncated ? `${truncated}…` : '', fontSize };
}

export function computeStripLayoutGeometry(
  layout: StripLayout,
  availableFrameCount: number
): StripGeometry {
  const safeCount = Math.max(1, availableFrameCount);

  if (layout === 'classic-4') {
    const width = 500;
    const padX = 30;
    const headerHeight = 68;
    const footerHeight = 124;
    const gapY = 18;
    const frameW = width - padX * 2;
    const frameH = Math.round(frameW * 0.68);
    const frames: FrameBox[] = [];
    const slotCount = clampedSlotCount(layout, safeCount);

    for (let i = 0; i < slotCount; i++) {
      const y = headerHeight + i * (frameH + gapY);
      frames.push({
        index: i,
        sourceSlotIndex: i,
        x: padX,
        y,
        width: frameW,
        height: frameH,
        labelX: padX + 10,
        labelY: y + frameH - 12,
      });
    }

    const totalHeight =
      headerHeight + slotCount * frameH + Math.max(0, slotCount - 1) * gapY + footerHeight;
    return {
      width,
      height: totalHeight,
      headerHeight,
      footerHeight,
      frames,
      captionY: totalHeight - 72,
      dateY: totalHeight - 36,
      isTimeline: false,
    };
  }

  if (layout === 'vertical-6') {
    const width = 720;
    const padX = 32;
    const headerHeight = 76;
    const footerHeight = 132;
    const gapX = 20;
    const gapY = 20;
    const frameW = Math.round((width - padX * 2 - gapX) / 2);
    const frameH = Math.round(frameW * 0.69);
    const frames: FrameBox[] = [];
    const slotCount = clampedSlotCount(layout, safeCount);
    const rows = Math.ceil(slotCount / 2);

    for (let i = 0; i < slotCount; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = padX + col * (frameW + gapX);
      const y = headerHeight + row * (frameH + gapY);
      frames.push({
        index: i,
        sourceSlotIndex: i,
        x,
        y,
        width: frameW,
        height: frameH,
        labelX: x + 10,
        labelY: y + frameH - 12,
      });
    }

    const totalHeight =
      headerHeight + rows * frameH + Math.max(0, rows - 1) * gapY + footerHeight;
    return {
      width,
      height: totalHeight,
      headerHeight,
      footerHeight,
      frames,
      captionY: totalHeight - 74,
      dateY: totalHeight - 38,
      isTimeline: false,
    };
  }

  if (layout === 'collage-2x2') {
    const width = 820;
    const padX = 36;
    const headerHeight = 82;
    const footerHeight = 136;
    const gap = 24;
    const frameW = Math.round((width - padX * 2 - gap) / 2);
    const frameH = Math.round(frameW * 0.7);
    const frames: FrameBox[] = [];
    const slotCount = clampedSlotCount(layout, safeCount);
    const rows = Math.ceil(slotCount / 2);

    for (let i = 0; i < slotCount; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = padX + col * (frameW + gap);
      const y = headerHeight + row * (frameH + gap);
      frames.push({
        index: i,
        sourceSlotIndex: i,
        x,
        y,
        width: frameW,
        height: frameH,
        labelX: x + 12,
        labelY: y + frameH - 12,
      });
    }

    const totalHeight =
      headerHeight + rows * frameH + Math.max(0, rows - 1) * gap + footerHeight;
    return {
      width,
      height: totalHeight,
      headerHeight,
      footerHeight,
      frames,
      captionY: totalHeight - 78,
      dateY: totalHeight - 40,
      isTimeline: false,
    };
  }

  // 'timeline': Couple photo timeline with alternating left/right Polaroid cards along a delicate center spine
  const count = safeCount;
  const width = 780;
  const headerHeight = 104;
  const footerHeight = 128;
  const rowStep = 240;
  const cardW = 312;
  const cardH = 216;
  const frames: FrameBox[] = [];

  for (let i = 0; i < count; i++) {
    const isLeft = i % 2 === 0;
    const x = isLeft ? 42 : width - 42 - cardW;
    const y = headerHeight + i * rowStep;
    frames.push({
      index: i,
      sourceSlotIndex: i,
      x,
      y,
      width: cardW,
      height: cardH,
      labelX: x + 12,
      labelY: y + cardH - 12,
    });
  }

  const totalHeight = headerHeight + count * rowStep + footerHeight - 18;
  return {
    width,
    height: totalHeight,
    headerHeight,
    footerHeight,
    frames,
    captionY: totalHeight - 72,
    dateY: totalHeight - 36,
    isTimeline: true,
  };
}

/** Short hash key for an image source (never keeps the full dataURL as a Map key). */
export function hashImageSource(src: string): string {
  let hash = 5381;
  for (let i = 0; i < src.length; i++) {
    hash = ((hash << 5) + hash + src.charCodeAt(i)) >>> 0;
  }
  return `${hash.toString(36)}-${src.length}`;
}

const LOADED_IMAGE_CACHE_CAP = 16;
const loadedImageCache = new Map<string, Promise<HTMLImageElement>>();

export function clearLoadedImageCache(): void {
  loadedImageCache.clear();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  const cacheKey = hashImageSource(src);
  const cached = loadedImageCache.get(cacheKey);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      loadedImageCache.delete(cacheKey);
      reject(err);
    };
    img.src = src;
  });

  while (loadedImageCache.size >= LOADED_IMAGE_CACHE_CAP) {
    const firstKey = loadedImageCache.keys().next().value;
    if (!firstKey) break;
    loadedImageCache.delete(firstKey);
  }
  loadedImageCache.set(cacheKey, promise);
  return promise;
}

/** Fonts actually drawn by the strip renderer (header, caption, labels, sticker text). */
const STRIP_FONT_SPECS: string[] = [
  '600 23px Fraunces',
  '600 29px Caveat',
  '500 12px "Plus Jakarta Sans"',
  '600 12px "Plus Jakarta Sans"',
  '500 11px "JetBrains Mono"',
  '600 12px "JetBrains Mono"',
];

/**
 * Cached fonts-ready promise: the same font specs are requested on every
 * render, so only the first call pays the document.fonts.load cost;
 * subsequent renders await the already-resolved promise.
 */
let stripFontsPromise: Promise<void> | null = null;

export async function ensureStripFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined') return;
  if (stripFontsPromise) return stripFontsPromise;
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (!fonts || typeof fonts.load !== 'function') return;
  stripFontsPromise = (async () => {
    try {
      await Promise.all(
        STRIP_FONT_SPECS.map((spec) =>
          Promise.resolve(fonts.load(spec)).catch(() => [] as FontFace[])
        )
      );
    } catch {
      // Font loading is best-effort: canvas falls back to generic families.
    }
  })();
  return stripFontsPromise;
}

export type FallbackFilterKind = 'bw' | 'sepia' | 'none';

export function getFallbackFilterForCssFilter(cssFilter: string): {
  kind: FallbackFilterKind;
  sepiaAmount: number;
} {
  if (cssFilter.includes('grayscale')) return { kind: 'bw', sepiaAmount: 0 };
  const match = cssFilter.match(/sepia\((\d+(?:\.\d+)?)%\)/);
  if (match) {
    const amount = Math.min(1, Math.max(0, Number.parseFloat(match[1]) / 100));
    return { kind: 'sepia', sepiaAmount: amount };
  }
  return { kind: 'none', sepiaAmount: 0 };
}

/** Approximate grayscale (bw) / sepia (vintage, warm-retro) on raw pixels. */
export function applyFallbackFilterToPixels(
  data: Uint8ClampedArray,
  kind: FallbackFilterKind,
  sepiaAmount = 0.28
): void {
  if (kind === 'none') return;
  const amount = Math.min(1, Math.max(0, sepiaAmount));
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (kind === 'bw') {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const adjusted = Math.min(255, Math.max(0, ((lum - 128) * 1.08 + 128) * 1.02));
      data[i] = adjusted;
      data[i + 1] = adjusted;
      data[i + 2] = adjusted;
    } else {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      data[i] = (1 - amount) * r + amount * sr;
      data[i + 1] = (1 - amount) * g + amount * sg;
      data[i + 2] = (1 - amount) * b + amount * sb;
    }
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawStickerVector(
  ctx: CanvasRenderingContext2D,
  sticker: StickerPlacement,
  canvasWidth: number,
  canvasHeight: number,
  accentColor: string
) {
  const cx = sticker.x * canvasWidth;
  const cy = sticker.y * canvasHeight;
  const size = 26 * sticker.scale;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((sticker.rotation * Math.PI) / 180);

  // Soft white sticker outline backing for scrapbook die-cut feel
  ctx.shadowColor = 'rgba(38, 35, 34, 0.14)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;

  switch (sticker.kind) {
    case 'heart': {
      ctx.fillStyle = '#E87396';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.35);
      ctx.bezierCurveTo(-size * 0.9, -size * 0.25, -size * 0.45, -size * 0.95, 0, -size * 0.42);
      ctx.bezierCurveTo(size * 0.45, -size * 0.95, size * 0.9, -size * 0.25, 0, size * 0.35);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      break;
    }
    case 'sparkles': {
      ctx.fillStyle = '#F5C451';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      const drawFourPoint = (ox: number, oy: number, r: number) => {
        ctx.beginPath();
        ctx.moveTo(ox, oy - r);
        ctx.quadraticCurveTo(ox, oy, ox + r, oy);
        ctx.quadraticCurveTo(ox, oy, ox, oy + r);
        ctx.quadraticCurveTo(ox, oy, ox - r, oy);
        ctx.quadraticCurveTo(ox, oy, ox, oy - r);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
      };
      drawFourPoint(-size * 0.18, -size * 0.1, size * 0.65);
      drawFourPoint(size * 0.48, size * 0.36, size * 0.34);
      break;
    }
    case 'star': {
      ctx.fillStyle = '#F3B749';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const radius = i % 2 === 0 ? size * 0.85 : size * 0.38;
        const angle = (i * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      break;
    }
    case 'bow': {
      ctx.fillStyle = '#F29BB3';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.5;
      // Left loop
      ctx.beginPath();
      ctx.ellipse(-size * 0.42, -size * 0.08, size * 0.42, size * 0.26, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();
      // Right loop
      ctx.beginPath();
      ctx.ellipse(size * 0.42, -size * 0.08, size * 0.42, size * 0.26, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();
      // Tails
      ctx.beginPath();
      ctx.moveTo(-size * 0.1, size * 0.08);
      ctx.lineTo(-size * 0.38, size * 0.65);
      ctx.lineTo(-size * 0.12, size * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(size * 0.1, size * 0.08);
      ctx.lineTo(size * 0.38, size * 0.65);
      ctx.lineTo(size * 0.12, size * 0.52);
      ctx.closePath();
      ctx.fill();
      // Center knot
      ctx.fillStyle = '#E26A8D';
      ctx.beginPath();
      ctx.arc(0, -size * 0.04, size * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'clover': {
      ctx.fillStyle = '#8BC38A';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.5;
      const leaves = [
        [-size * 0.26, -size * 0.26],
        [size * 0.26, -size * 0.26],
        [-size * 0.26, size * 0.2],
        [size * 0.26, size * 0.2],
      ];
      for (const [lx, ly] of leaves) {
        ctx.beginPath();
        ctx.arc(lx, ly, size * 0.28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
      }
      ctx.strokeStyle = '#6BA56A';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.25);
      ctx.quadraticCurveTo(size * 0.05, size * 0.65, size * 0.22, size * 0.8);
      ctx.stroke();
      break;
    }
    case 'moon': {
      ctx.fillStyle = '#B7A6DF';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.68, 0.3 * Math.PI, 1.75 * Math.PI);
      ctx.quadraticCurveTo(-size * 0.15, 0, 0.35 * size, size * 0.55);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      break;
    }
    case 'kiss': {
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRectPath(ctx, -size * 1.15, -size * 0.44, size * 2.3, size * 0.88, size * 0.44);
      ctx.fill();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = accentColor;
      ctx.font = `600 ${Math.round(size * 0.46)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MISS U', 0, 1);
      break;
    }
    case 'film': {
      ctx.fillStyle = '#262322';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      drawRoundedRectPath(ctx, -size * 1.1, -size * 0.42, size * 2.2, size * 0.84, 8);
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = '#FAF6F0';
      ctx.font = `600 ${Math.round(size * 0.42)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CUT · 01', 0, 1);
      break;
    }
  }

  ctx.restore();
}

function drawCoverHalfImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  cssFilter: string
) {
  const targetAspect = dw / dh;
  const imgAspect = img.width / img.height;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgAspect > targetAspect) {
    sw = img.height * targetAspect;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / targetAspect;
    // Slight upper bias so faces stay centered cleanly
    sy = Math.max(0, (img.height - sh) * 0.35);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  const supportsFilter = 'filter' in (ctx as unknown as Record<string, unknown>);
  if (supportsFilter) {
    ctx.filter = cssFilter;
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    const fallback = getFallbackFilterForCssFilter(cssFilter);
    if (fallback.kind !== 'none' && dw > 0 && dh > 0) {
      try {
        const transform =
          typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
        const scaleX = Math.abs(transform?.a || 1);
        const scaleY = Math.abs(transform?.d || 1);
        const px = Math.max(0, Math.round(dx * scaleX));
        const py = Math.max(0, Math.round(dy * scaleY));
        const pw = Math.min(ctx.canvas.width - px, Math.round(dw * scaleX));
        const ph = Math.min(ctx.canvas.height - py, Math.round(dh * scaleY));
        if (pw > 0 && ph > 0) {
          const imageData = ctx.getImageData(px, py, pw, ph);
          applyFallbackFilterToPixels(imageData.data, fallback.kind, fallback.sepiaAmount);
          ctx.putImageData(imageData, px, py);
        }
      } catch {
        // Tainted/blocked pixels: overlay-only fallback from the caller still applies.
      }
    }
  }
  ctx.restore();
}

function drawBackgroundPattern(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  pattern: FramePattern,
  palette: ThemePalette
) {
  if (pattern === 'solid') return;

  const isDark = palette.id === 'charcoal';
  const softTint = isDark ? 'rgba(255, 194, 209, 0.12)' : 'rgba(255, 143, 171, 0.12)';
  const secondaryTint = isDark ? 'rgba(220, 203, 255, 0.1)' : 'rgba(220, 203, 255, 0.22)';

  ctx.save();

  if (pattern === 'gingham') {
    const step = 28;
    ctx.fillStyle = softTint;
    for (let x = 0; x < width; x += step * 2) {
      ctx.fillRect(x, 0, step, height);
    }
    for (let y = 0; y < height; y += step * 2) {
      ctx.fillRect(0, y, width, step);
    }
  } else if (pattern === 'polkadot') {
    const gap = 34;
    ctx.fillStyle = isDark ? 'rgba(255, 194, 209, 0.18)' : 'rgba(255, 143, 171, 0.2)';
    for (let row = 0; row * gap < height + gap; row++) {
      const offsetX = row % 2 === 0 ? 0 : gap / 2;
      for (let x = offsetX; x < width + gap; x += gap) {
        ctx.beginPath();
        ctx.arc(x, row * gap, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'hearts') {
    const gapX = 46;
    const gapY = 44;
    ctx.fillStyle = isDark ? 'rgba(255, 194, 209, 0.18)' : 'rgba(255, 143, 171, 0.18)';
    for (let row = 0; row * gapY < height + gapY; row++) {
      const offsetX = row % 2 === 0 ? 12 : 12 + gapX / 2;
      for (let x = offsetX; x < width + gapX; x += gapX) {
        const y = row * gapY + 14;
        const r = 6;
        ctx.save();
        ctx.translate(x, y);
        ctx.beginPath();
        ctx.moveTo(0, r * 0.35);
        ctx.bezierCurveTo(-r * 0.9, -r * 0.25, -r * 0.45, -r * 0.95, 0, -r * 0.42);
        ctx.bezierCurveTo(r * 0.45, -r * 0.95, r * 0.9, -r * 0.25, 0, r * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (pattern === 'ribbon') {
    const stripeGap = 24;
    ctx.fillStyle = secondaryTint;
    for (let x = 0; x < width; x += stripeGap * 2) {
      ctx.fillRect(x, 0, 8, height);
    }
    ctx.fillStyle = softTint;
    for (let x = stripeGap; x < width; x += stripeGap * 2) {
      ctx.fillRect(x, 0, 3, height);
    }
  }

  ctx.restore();
}

export async function renderBasePhotoStripToCanvas(
  canvas: HTMLCanvasElement,
  options: {
    frames: SplitFrame[];
    settings: StripSettings;
    participantNames: { A: string; B: string };
    sessionDate?: number;
    /** Render scale (default 2 for export; preview callers pass ~1-1.25). */
    scale?: number;
  }
): Promise<StripGeometry> {
  const frameCount = Math.max(1, options.frames.length);
  const geometry = computeStripLayoutGeometry(options.settings.layout, frameCount);
  const palette = THEME_PALETTES[options.settings.theme];
  const filterCfg = FILTER_PRESETS[options.settings.filter];
  const pattern: FramePattern = options.settings.pattern ?? 'solid';

  const requestedScale = options.scale ?? 2;
  const scale = Number.isFinite(requestedScale)
    ? Math.min(2, Math.max(0.5, requestedScale))
    : 2;
  canvas.width = Math.round(geometry.width * scale);
  canvas.height = Math.round(geometry.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  await ensureStripFontsLoaded();

  ctx.save();
  ctx.scale(scale, scale);

  // Outer strip paper surface + cute procedural pattern
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, geometry.width, geometry.height);
  drawBackgroundPattern(ctx, geometry.width, geometry.height, pattern, palette);

  // Clean readable backing pill behind header & footer when patterned so typography stays crisp
  if (pattern !== 'solid') {
    ctx.fillStyle = palette.background;
    drawRoundedRectPath(ctx, 22, 18, geometry.width - 44, 42, 16);
    ctx.fill();

    const footerPillTop = geometry.captionY - 24;
    const footerPillH = geometry.height - 20 - footerPillTop;
    if (footerPillH > 20) {
      drawRoundedRectPath(ctx, 28, footerPillTop, geometry.width - 56, footerPillH, 16);
      ctx.fill();
    }
  }

  // Subtle decorative inner cute rounded border + corner dots
  ctx.strokeStyle = palette.innerBorder;
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, 14, 14, geometry.width - 28, geometry.height - 28, 22);
  ctx.stroke();

  // Tiny corner heart & star scrapbook doodles
  const drawMiniHeart = (hx: number, hy: number, r: number, color: string) => {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.35);
    ctx.bezierCurveTo(-r * 0.9, -r * 0.25, -r * 0.45, -r * 0.95, 0, -r * 0.42);
    ctx.bezierCurveTo(r * 0.45, -r * 0.95, r * 0.9, -r * 0.25, 0, r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Strip Header with custom synced title (or default couple nickname) & cute mini hearts
  ctx.fillStyle = palette.textPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const coupleHeader = formatStripHeaderTitle(
    options.settings.headerTitle,
    options.participantNames.A,
    options.participantNames.B
  );
  const fittedHeader = fitTextToWidth(
    coupleHeader,
    23,
    Math.max(40, geometry.width - 64),
    (text, fontSize) => {
      ctx.font = `600 ${fontSize}px "Fraunces", Georgia, serif`;
      return ctx.measureText(text).width;
    }
  );
  ctx.font = `600 ${fittedHeader.fontSize}px "Fraunces", Georgia, serif`;
  ctx.fillText(fittedHeader.text, geometry.width / 2, 39);

  const headerMetrics = ctx.measureText(fittedHeader.text);
  const heartOffset = Math.min(geometry.width / 2 - 34, headerMetrics.width / 2 + 18);
  drawMiniHeart(geometry.width / 2 - heartOffset, 39, 7, palette.accent);
  drawMiniHeart(geometry.width / 2 + heartOffset, 39, 7, palette.accent);

  if (geometry.isTimeline) {
    ctx.fillStyle = palette.textMuted;
    ctx.font = `600 12px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('OUR LITTLE PHOTO TIMELINE', geometry.width / 2, 66);

    // Center timeline spine
    const spineStart = geometry.headerHeight + 30;
    const spineEnd = geometry.height - geometry.footerHeight + 10;
    ctx.strokeStyle = palette.innerBorder;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(geometry.width / 2, spineStart);
    ctx.lineTo(geometry.width / 2, spineEnd);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Preload all unique half-shot images (left + right)
  const imageMap = new Map<string, HTMLImageElement>();
  const urlsToLoad: string[] = [];
  for (const frame of options.frames) {
    if (frame.left?.imageUrl) urlsToLoad.push(frame.left.imageUrl);
    if (frame.right?.imageUrl) urlsToLoad.push(frame.right.imageUrl);
  }
  await Promise.all(
    urlsToLoad.map(async (url) => {
      if (!imageMap.has(url)) {
        try {
          const img = await loadImage(url);
          imageMap.set(url, img);
        } catch {
          // Graceful fallback
        }
      }
    })
  );

  // Draw each composited 50:50 split frame
  for (const box of geometry.frames) {
    // Direct slot only: never silently repeat another photo to fill a slot.
    const splitFrame = options.frames[box.sourceSlotIndex] ?? null;

    if (geometry.isTimeline) {
      // Polaroid paper mat behind timeline frame
      ctx.save();
      ctx.fillStyle = palette.id === 'charcoal' ? '#2B2829' : '#FFFFFF';
      ctx.shadowColor = 'rgba(38, 35, 34, 0.08)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 6;
      drawRoundedRectPath(ctx, box.x - 10, box.y - 10, box.width + 20, box.height + 36, 12);
      ctx.fill();
      ctx.restore();

      // Timeline node dot on center spine
      const cy = box.y + box.height / 2;
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(geometry.width / 2, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.background;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Connector line
      const isLeft = box.index % 2 === 0;
      ctx.strokeStyle = palette.innerBorder;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(geometry.width / 2 + (isLeft ? -8 : 8), cy);
      ctx.lineTo(isLeft ? box.x + box.width + 10 : box.x - 10, cy);
      ctx.stroke();
    }

    // Unified single-frame container clip with cute rounded photo corners
    ctx.save();
    drawRoundedRectPath(ctx, box.x, box.y, box.width, box.height, 14);
    ctx.clip();

    ctx.fillStyle = palette.badgeBg;
    ctx.fillRect(box.x, box.y, box.width, box.height);

    const halfW = Math.round(box.width / 2);
    const rightW = box.width - halfW;

    const leftImg = splitFrame?.left ? imageMap.get(splitFrame.left.imageUrl) : null;
    const rightImg = splitFrame?.right ? imageMap.get(splitFrame.right.imageUrl) : null;

    if (leftImg && leftImg.width > 0 && leftImg.height > 0) {
      drawCoverHalfImage(ctx, leftImg, box.x, box.y, halfW, box.height, filterCfg.cssFilter);
    } else {
      ctx.fillStyle = palette.textMuted;
      ctx.font = `500 12px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(options.participantNames.A, box.x + halfW / 2, box.y + box.height / 2);
    }

    if (rightImg && rightImg.width > 0 && rightImg.height > 0) {
      drawCoverHalfImage(
        ctx,
        rightImg,
        box.x + halfW,
        box.y,
        rightW,
        box.height,
        filterCfg.cssFilter
      );
    } else {
      ctx.fillStyle = palette.textMuted;
      ctx.font = `500 12px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        options.participantNames.B,
        box.x + halfW + rightW / 2,
        box.y + box.height / 2
      );
    }

    // Unified filter overlay across both halves so lighting feels like one booth shot
    if (filterCfg.overlayColor && (leftImg || rightImg)) {
      ctx.save();
      ctx.globalCompositeOperation = filterCfg.overlayComposite;
      ctx.fillStyle = filterCfg.overlayColor;
      ctx.fillRect(box.x, box.y, box.width, box.height);
      ctx.restore();
    }

    // Subtle thin split seam between Left (A) and Right (B)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(box.x + halfW - 0.75, box.y, 1.5, box.height);

    // Unified frame label overlay (both names + timestamp)
    const frameTime = splitFrame?.right?.capturedAt ?? splitFrame?.left?.capturedAt;
    if (options.settings.showFrameLabels && splitFrame && frameTime) {
      if (!geometry.isTimeline) {
        const grad = ctx.createLinearGradient(0, box.y + box.height - 42, 0, box.y + box.height);
        grad.addColorStop(0, 'rgba(20, 16, 18, 0)');
        grad.addColorStop(1, 'rgba(20, 16, 18, 0.58)');
        ctx.fillStyle = grad;
        ctx.fillRect(box.x, box.y + box.height - 42, box.width, 42);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 12px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(
          `${options.participantNames.A} & ${options.participantNames.B}`,
          box.x + 12,
          box.y + box.height - 10
        );

        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = `500 11px "JetBrains Mono", monospace`;
        ctx.textAlign = 'right';
        ctx.fillText(formatShortTime(frameTime), box.x + box.width - 12, box.y + box.height - 10);
      }
    }

    ctx.restore();

    if (geometry.isTimeline && options.settings.showFrameLabels && splitFrame && frameTime) {
      ctx.fillStyle = palette.textPrimary;
      ctx.font = `600 12px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `${options.participantNames.A} & ${options.participantNames.B}`,
        box.x + 2,
        box.y + box.height + 14
      );

      ctx.fillStyle = palette.textMuted;
      ctx.font = `500 11px "JetBrains Mono", monospace`;
      ctx.textAlign = 'right';
      ctx.fillText(formatShortTime(frameTime), box.x + box.width - 2, box.y + box.height + 14);
    }
  }

  // Footer caption & date stamp
  const captionText = options.settings.caption.trim();
  if (captionText) {
    const fittedCaption = fitTextToWidth(
      captionText.slice(0, 48),
      29,
      Math.max(40, geometry.width - 56),
      (text, fontSize) => {
        ctx.font = `600 ${fontSize}px "Caveat", "Fraunces", cursive`;
        return ctx.measureText(text).width;
      }
    );
    ctx.fillStyle = palette.textPrimary;
    ctx.font = `600 ${fittedCaption.fontSize}px "Caveat", "Fraunces", cursive`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fittedCaption.text, geometry.width / 2, geometry.captionY);
  }

  if (options.settings.showDateStamp) {
    const stampDate = formatDateStamp(options.sessionDate ?? Date.now());
    ctx.fillStyle = palette.textMuted;
    ctx.font = `600 12px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`♡ ${stampDate} · TWOFRAMES BOOTH ♡`, geometry.width / 2, geometry.dateY);
  }

  ctx.restore();
  return geometry;
}

export function composeStripWithStickers(
  targetCanvas: HTMLCanvasElement,
  baseCanvas: HTMLCanvasElement,
  geometry: StripGeometry,
  stickers: StickerPlacement[],
  accentColor: string,
  excludeStickerId?: string | null
): boolean {
  if (
    targetCanvas.width !== baseCanvas.width ||
    targetCanvas.height !== baseCanvas.height
  ) {
    targetCanvas.width = baseCanvas.width;
    targetCanvas.height = baseCanvas.height;
  }

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return false;

  // Derive sticker scale from the base canvas so preview (1x) and export (2x) both align.
  const scale =
    baseCanvas.width > 0 && geometry.width > 0 ? baseCanvas.width / geometry.width : 2;

  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  if (baseCanvas.width > 0 && baseCanvas.height > 0) {
    ctx.drawImage(baseCanvas, 0, 0);
  }

  ctx.save();
  ctx.scale(scale, scale);
  for (const sticker of stickers) {
    if (excludeStickerId && sticker.id === excludeStickerId) continue;
    drawStickerVector(ctx, sticker, geometry.width, geometry.height, accentColor);
  }
  ctx.restore();
  return true;
}

export async function renderPhotoStripToCanvas(
  canvas: HTMLCanvasElement,
  options: {
    frames: SplitFrame[];
    settings: StripSettings;
    participantNames: { A: string; B: string };
    sessionDate?: number;
    scale?: number;
  }
): Promise<StripGeometry> {
  const geometry = await renderBasePhotoStripToCanvas(canvas, options);
  const palette = THEME_PALETTES[options.settings.theme];
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  if (options.settings.stickers.length > 0) {
    const scale = geometry.width > 0 ? canvas.width / geometry.width : 2;
    ctx.save();
    ctx.scale(scale, scale);
    for (const sticker of options.settings.stickers) {
      drawStickerVector(ctx, sticker, geometry.width, geometry.height, palette.accent);
    }
    ctx.restore();
  }
  return geometry;
}

export function exportCanvasAsDataUrl(
  canvas: HTMLCanvasElement,
  format: 'png' | 'jpeg'
): string {
  if (format === 'jpeg') {
    return canvas.toDataURL('image/jpeg', 0.95);
  }
  return canvas.toDataURL('image/png', 1.0);
}

export function exportCanvasAsBlob(
  canvas: HTMLCanvasElement,
  format: 'png' | 'jpeg'
): Promise<Blob | null> {
  const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = format === 'jpeg' ? 0.95 : 1.0;
  return new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}
