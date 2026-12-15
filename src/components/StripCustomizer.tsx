import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  LayoutGrid,
  Palette,
  Printer,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  BoothSession,
  FramePattern,
  FrameTheme,
  ParticipantRole,
  PhotoFilter,
  ReactionKind,
  StickerKind,
  StickerPlacement,
  StripLayout,
  StripSettings,
} from '../shared/types';
import {
  buildStickerTemplate,
  clearLoadedImageCache,
  composeStripWithStickers,
  computeStripLayoutGeometry,
  detectStickerTemplate,
  exportCanvasAsBlob,
  exportCanvasAsDataUrl,
  FILTER_PRESETS,
  FRAME_PATTERNS,
  isStripLayoutValidForFrameCount,
  renderBasePhotoStripToCanvas,
  requiredFrameCountForLayout,
  STICKER_CATALOG,
  STICKER_TEMPLATES,
  type StickerTemplateId,
  type StripGeometry,
  THEME_PALETTES,
} from '../utils/stripRenderer';
import { playPrintRevealChime } from '../utils/soundEffects';
import { ReactionBar } from './ReactionBar';
import { StickerGraphic } from './StickerGraphic';

interface StripCustomizerProps {
  session: BoothSession;
  yourRole: ParticipantRole;
  onUpdateSettings: (settings: StripSettings) => void;
  onRequestRetake: (frameIndex: number) => void;
  onShowToast?: (message: string) => void;
  /** Optional live-emote sender; rendered only when provided (App owns wiring). */
  onSendReaction?: (kind: ReactionKind) => boolean | Promise<boolean> | void;
}

const LAYOUT_OPTIONS: { id: StripLayout; label: string; detail: string }[] = [
  { id: 'classic-4', label: 'Classic 4-Frame', detail: 'Vertical strip' },
  { id: 'vertical-6', label: '6-Frame Strip', detail: 'Double vertical' },
  { id: 'collage-2x2', label: '2x2 Collage', detail: 'Square grid' },
  { id: 'timeline', label: 'Couple Timeline', detail: 'Scrapbook spine' },
];

const CAPTION_PRESETS: string[] = [
  'Our little photo date ♡',
  'Different places, same silly faces.',
  "Distance can't stop our photobooth!",
  'A little memory from two places.',
];

const HEADER_PRESETS: string[] = [
  'Day 300 Together ♡',
  'Bestie Photo Date',
  'Miles Apart, Close at Heart',
  'Our Cute Four-Cut',
];

export const MAX_STICKERS = 30;
const EXPORT_SCALE = 2;

function frameFingerprint(
  frame: BoothSession['frames'][number] | null | undefined
): string {
  if (!frame) return 'none';
  const side = (shot: { imageUrl: string; capturedAt: number } | null | undefined) =>
    shot ? `${shot.imageUrl.length}:${shot.capturedAt}` : 'empty';
  return `${frame.frameIndex}:${frame.completed ? 1 : 0}:${side(frame.left)}:${side(frame.right)}`;
}

/** Key of everything that affects the BASE render (settings minus stickers + frames/names/date). */
function baseSettingsKey(
  settings: StripSettings,
  frames: BoothSession['frames'],
  names: { A: string; B: string },
  sessionDate: number
): string {
  return JSON.stringify({
    layout: settings.layout,
    filter: settings.filter,
    theme: settings.theme,
    pattern: settings.pattern ?? 'solid',
    headerTitle: settings.headerTitle ?? '',
    caption: settings.caption ?? '',
    showDateStamp: settings.showDateStamp,
    showFrameLabels: settings.showFrameLabels,
    frames: frames.map(frameFingerprint),
    names,
    sessionDate,
  });
}

function geometryKey(geometry: StripGeometry): string {
  return `${geometry.width}x${geometry.height}x${geometry.frames.length}`;
}

/**
 * Canonical key of the FULL settings object (fixed field order, so key order
 * in server-parsed objects cannot affect equality). Used for local/server
 * echo suppression and the debounced-commit no-op guard.
 */
function settingsSyncKey(settings: StripSettings): string {
  return JSON.stringify({
    layout: settings.layout,
    filter: settings.filter,
    theme: settings.theme,
    pattern: settings.pattern ?? 'solid',
    headerTitle: settings.headerTitle ?? '',
    caption: settings.caption ?? '',
    showDateStamp: settings.showDateStamp,
    showFrameLabels: settings.showFrameLabels,
    stickers: settings.stickers.map((s) => ({
      id: s.id,
      kind: s.kind,
      x: s.x,
      y: s.y,
      scale: s.scale,
      rotation: s.rotation,
    })),
  });
}

export const StripCustomizer: React.FC<StripCustomizerProps> = ({
  session,
  yourRole,
  onUpdateSettings,
  onRequestRetake,
  onShowToast,
  onSendReaction,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const geometryRef = useRef<StripGeometry | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const stickerButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const dragRafRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    id: string;
    startNx: number;
    startNy: number;
    currentNx: number;
    currentNy: number;
    rect: DOMRect;
  } | null>(null);

  // Latest-value refs for async completions / timers (avoid stale closures).
  // settingsRef always points at the latest LOCAL settings (see localSettings
  // state below); every existing ref/effect consumer keeps working unchanged.
  const settingsRef = useRef(session.stripSettings);
  const onUpdateSettingsRef = useRef(onUpdateSettings);
  const onShowToastRef = useRef(onShowToast);
  const renderGenerationRef = useRef(0);
  const lastRenderPromiseRef = useRef<Promise<StripGeometry | null> | null>(null);
  const renderedSettingsKeyRef = useRef<string | null>(null);
  const renderedBaseSettingsKeyRef = useRef<string | null>(null);
  const renderScheduleTimerRef = useRef<number | null>(null);
  const renderErrorRef = useRef<string | null>(null);
  const draggingStickerIdRef = useRef<string | null>(null);
  // Debounced server-commit bookkeeping (local UI updates instantly; the
  // server POST is trailing-debounced ~400ms to coalesce click bursts).
  const serverCommitTimerRef = useRef<number | null>(null);
  const pendingServerSettingsRef = useRef<StripSettings | null>(null);
  const lastSentSettingsKeyRef = useRef<string | null>(null);
  const localSettingsSessionCodeRef = useRef(session.code);
  // Preview backing-store scale: capped at 1.25 (was min(1.5, dpr)) — cuts
  // preview canvas pixels ~30% on retina vs 1.5 while staying acceptably
  // sharp at CSS display sizes here. Export path stays at EXPORT_SCALE (2).
  const previewScaleRef = useRef<number>(
    typeof window !== 'undefined'
      ? Math.min(1.25, Math.max(1, window.devicePixelRatio || 1))
      : 1
  );
  const prevSessionCodeRef = useRef(session.code);

  const [activeTab, setActiveTab] = useState<'layout' | 'look' | 'stickers'>('layout');
  const [draggingStickerId, setDraggingStickerId] = useState<string | null>(null);
  const [dragPreviewScale, setDragPreviewScale] = useState<number>(1);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'png' | 'jpeg' | null>(null);
  const [printAnimKey, setPrintAnimKey] = useState<number>(0);
  const [renderPending, setRenderPending] = useState(false);
  const [renderError, setRenderErrorState] = useState<string | null>(null);
  const [previewGeometry, setPreviewGeometry] = useState<StripGeometry | null>(null);
  // Local mirror of session.stripSettings: updatePartial edits this instantly
  // (UI never waits for the server); the prop only overwrites it on a genuine
  // remote change (echo suppression via settingsSyncKey — see sync effect).
  const [localSettings, setLocalSettings] = useState<StripSettings>(session.stripSettings);

  // --- Local text drafts (commit onBlur + ~400ms debounce) ---
  const [headerDraft, setHeaderDraft] = useState(session.stripSettings.headerTitle ?? '');
  const [captionDraft, setCaptionDraft] = useState(session.stripSettings.caption ?? '');
  const headerDraftRef = useRef(headerDraft);
  const captionDraftRef = useRef(captionDraft);
  const headerFocusedRef = useRef(false);
  const captionFocusedRef = useRef(false);
  const headerDirtyRef = useRef(false);
  const captionDirtyRef = useRef(false);
  const headerTimerRef = useRef<number | null>(null);
  const captionTimerRef = useRef<number | null>(null);

  // --- Local sticker tweak previews (slider/keyboard; commit debounced ~300ms) ---
  const [scalePreview, setScalePreview] = useState<Record<string, number>>({});
  const [positionPreview, setPositionPreview] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const scalePreviewRef = useRef(scalePreview);
  const positionPreviewRef = useRef(positionPreview);
  const stickerTimerRef = useRef<number | null>(null);

  const settings = localSettings;
  settingsRef.current = settings;
  onUpdateSettingsRef.current = onUpdateSettings;
  onShowToastRef.current = onShowToast;
  const nameA = session.participants.A?.name ?? 'Partner A';
  const nameB = session.participants.B?.name ?? 'Partner B';
  const palette = THEME_PALETTES[settings.theme];
  const activeTemplate = detectStickerTemplate(settings.stickers);

  const availablePhotoCount = useMemo(() => {
    const withPhotos = session.frames.filter((f) => f && (f.left || f.right)).length;
    return withPhotos > 0 ? withPhotos : session.frameCount;
  }, [session.frames, session.frameCount]);

  const displayStickers = useMemo<StickerPlacement[]>(
    () =>
      settings.stickers.map((s) => {
        const pos = positionPreview[s.id];
        const scale = scalePreview[s.id];
        if (!pos && scale === undefined) return s;
        return {
          ...s,
          ...(pos ? { x: pos.x, y: pos.y } : {}),
          ...(scale !== undefined ? { scale } : {}),
        };
      }),
    [settings.stickers, positionPreview, scalePreview]
  );
  const displayStickersRef = useRef(displayStickers);
  displayStickersRef.current = displayStickers;
  draggingStickerIdRef.current = draggingStickerId;

  /**
   * Single synchronous compose step used by BOTH the base-render completion
   * and the sticker layer effect. The canvas backing store is resized
   * imperatively here (geometry * previewScale) and painted in the SAME
   * synchronous block, so the canvas is never presented between a resize
   * (which clears the bitmap) and the draw — no blank/white frame can render.
   * Reads only refs, so it is stable (useCallback []) and never stale.
   */
  const composeNow = useCallback((geometry: StripGeometry): boolean => {
    const canvas = canvasRef.current;
    const baseCanvas = baseCanvasRef.current;
    if (!canvas || !baseCanvas) return false;
    const targetWidth = Math.round(geometry.width * previewScaleRef.current);
    const targetHeight = Math.round(geometry.height * previewScaleRef.current);
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }
    return composeStripWithStickers(
      canvas,
      baseCanvas,
      geometry,
      displayStickersRef.current,
      THEME_PALETTES[settingsRef.current.theme].accent,
      draggingStickerIdRef.current
    );
  }, []);

  /** Flush any pending debounced server commit immediately (idempotent). */
  const flushPendingServerCommit = () => {
    if (serverCommitTimerRef.current !== null) {
      window.clearTimeout(serverCommitTimerRef.current);
      serverCommitTimerRef.current = null;
    }
    const pending = pendingServerSettingsRef.current;
    pendingServerSettingsRef.current = null;
    if (!pending) return;
    const key = settingsSyncKey(pending);
    if (key === lastSentSettingsKeyRef.current) return;
    lastSentSettingsKeyRef.current = key;
    onUpdateSettingsRef.current(pending);
  };

  /** Trailing-debounce the server commit ~400ms, coalescing click bursts. */
  const scheduleServerCommit = () => {
    if (serverCommitTimerRef.current !== null) {
      window.clearTimeout(serverCommitTimerRef.current);
    }
    serverCommitTimerRef.current = window.setTimeout(flushPendingServerCommit, 400);
  };

  const setRenderError = (message: string | null) => {
    renderErrorRef.current = message;
    setRenderErrorState(message);
  };

  useEffect(() => {
    playPrintRevealChime();
  }, []);

  // Clear the renderer image cache when the session changes / on unmount.
  useEffect(() => {
    if (prevSessionCodeRef.current !== session.code) {
      prevSessionCodeRef.current = session.code;
      clearLoadedImageCache();
      renderedSettingsKeyRef.current = null;
      renderedBaseSettingsKeyRef.current = null;
    }
  }, [session.code]);

  useEffect(() => {
    return () => {
      clearLoadedImageCache();
      if (headerTimerRef.current !== null) window.clearTimeout(headerTimerRef.current);
      if (captionTimerRef.current !== null) window.clearTimeout(captionTimerRef.current);
      if (stickerTimerRef.current !== null) window.clearTimeout(stickerTimerRef.current);
      // Flush any pending debounced settings commit so the last burst of
      // clicks/drags is not lost when leaving this screen.
      flushPendingServerCommit();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync LOCAL settings FROM the session prop — only on a genuine remote
  // change: the prop key must differ from BOTH the current local key AND the
  // last-sent key. A prop equal to last-sent is the server echoing our own
  // debounced commit; adopting it would clobber newer local edits made while
  // the echo was in flight, so it is ignored (the pending local commit that
  // follows will be sent on its own timer). A prop equal to local is a no-op.
  useEffect(() => {
    const propSettings = session.stripSettings;
    const propKey = settingsSyncKey(propSettings);
    const sessionChanged = localSettingsSessionCodeRef.current !== session.code;
    if (sessionChanged) {
      localSettingsSessionCodeRef.current = session.code;
    }
    if (!sessionChanged) {
      const localKey = settingsSyncKey(settingsRef.current);
      if (propKey === localKey || propKey === lastSentSettingsKeyRef.current) return;
    }
    // Genuine remote (or new-session) settings win over any unsent local
    // commit (<400ms old): drop the pending timer/snapshot so it cannot
    // flush stale local state over the remote values afterwards.
    if (serverCommitTimerRef.current !== null) {
      window.clearTimeout(serverCommitTimerRef.current);
      serverCommitTimerRef.current = null;
    }
    pendingServerSettingsRef.current = null;
    if (sessionChanged) lastSentSettingsKeyRef.current = null;
    settingsRef.current = propSettings;
    setLocalSettings(propSettings);
  }, [session.stripSettings, session.code]);

  // Sync text drafts from external settings only when not focused/dirty (never overwrite typing).
  useEffect(() => {
    if (!headerFocusedRef.current && !headerDirtyRef.current) {
      const next = settings.headerTitle ?? '';
      headerDraftRef.current = next;
      setHeaderDraft(next);
    }
  }, [settings.headerTitle]);

  useEffect(() => {
    if (!captionFocusedRef.current && !captionDirtyRef.current) {
      captionDraftRef.current = settings.caption ?? '';
      setCaptionDraft(settings.caption ?? '');
    }
  }, [settings.caption]);

  // Base strip render (photos, filters, borders, caption, date). Excludes stickers for zero-lag drag.
  // Coalesced: each change (re)schedules a trailing ~100ms timer instead of
  // starting a render immediately, so a burst of rapid clicks only renders
  // the final state. The OLD bitmap stays on screen throughout (the visible
  // canvas is never cleared at render start); composeNow swaps it atomically.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!baseCanvasRef.current) {
      baseCanvasRef.current = document.createElement('canvas');
    }
    const baseCanvas = baseCanvasRef.current;

    // Skip scheduling entirely when the base-relevant snapshot is unchanged
    // since the last successful render (e.g. a burst that reverted in 100ms).
    const scheduledKey = baseSettingsKey(settingsRef.current, session.frames, {
      A: nameA,
      B: nameB,
    }, session.createdAt);
    if (renderedBaseSettingsKeyRef.current === scheduledKey && geometryRef.current) {
      setRenderPending(false);
      return;
    }

    const generation = ++renderGenerationRef.current;
    setRenderPending(true);
    if (renderErrorRef.current) setRenderError(null);
    if (renderScheduleTimerRef.current !== null) {
      window.clearTimeout(renderScheduleTimerRef.current);
      renderScheduleTimerRef.current = null;
    }

    renderScheduleTimerRef.current = window.setTimeout(() => {
      renderScheduleTimerRef.current = null;
      if (generation !== renderGenerationRef.current) return;
      // Snapshot the LATEST settings at fire time, not at schedule time.
      const snapshotSettings = settingsRef.current;
      const snapshotKey = baseSettingsKey(snapshotSettings, session.frames, {
        A: nameA,
        B: nameB,
      }, session.createdAt);
      if (renderedBaseSettingsKeyRef.current === snapshotKey && geometryRef.current) {
        setRenderPending(false);
        return;
      }

      const promise: Promise<StripGeometry | null> = (async () => {
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => resolve());
        });
        if (generation !== renderGenerationRef.current) return null;
        return renderBasePhotoStripToCanvas(baseCanvas, {
          frames: session.frames,
          settings: snapshotSettings,
          participantNames: { A: nameA, B: nameB },
          sessionDate: session.createdAt,
          scale: previewScaleRef.current,
        });
      })();
      lastRenderPromiseRef.current = promise;

      promise
        .then((geometry) => {
          if (generation !== renderGenerationRef.current) return;
          setRenderPending(false);
          if (!geometry) return;
          geometryRef.current = geometry;
          setPreviewGeometry(geometry);
          renderedSettingsKeyRef.current = `${snapshotKey}|${geometryKey(geometry)}`;
          renderedBaseSettingsKeyRef.current = snapshotKey;
          // Synchronous resize+compose: canvas never shows the cleared
          // bitmap. composeNow reads latest stickers/theme/drag from refs,
          // so sticker-only changes since this render started are preserved.
          const composed = composeNow(geometry);
          if (!composed) {
            const message = 'Could not render your photo strip. Please try again.';
            setRenderError(message);
            onShowToastRef.current?.(message);
          }
        })
        .catch(() => {
          if (generation !== renderGenerationRef.current) return;
          setRenderPending(false);
          const message = 'Could not render your photo strip. Please try again.';
          setRenderError(message);
          onShowToastRef.current?.(message);
        });
    }, 100);

    return () => {
      if (renderScheduleTimerRef.current !== null) {
        window.clearTimeout(renderScheduleTimerRef.current);
        renderScheduleTimerRef.current = null;
      }
      if (generation === renderGenerationRef.current) {
        renderGenerationRef.current += 1;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    session.frames,
    settings.layout,
    settings.filter,
    settings.theme,
    settings.pattern,
    settings.headerTitle,
    settings.caption,
    settings.showDateStamp,
    settings.showFrameLabels,
    nameA,
    nameB,
    session.createdAt,
  ]);

  // Synchronous <1ms sticker composite layer (uses local preview tweaks for instant visuals).
  // previewGeometry identity is a dep so a geometry change recomposes right
  // after the base render swaps in new dimensions.
  useEffect(() => {
    const geometry = geometryRef.current ?? previewGeometry;
    if (!canvasRef.current || !baseCanvasRef.current || !geometry) return;

    composeNow(geometry);
  }, [displayStickers, palette.accent, draggingStickerId, printAnimKey, previewGeometry, composeNow]);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current);
      }
    };
  }, []);

  const updatePartial = (patch: Partial<StripSettings>) => {
    // Compose onto the ref latest value so back-to-back synchronous patches
    // (e.g. draft flush + sticker flush on download) don't overwrite each other.
    // Local UI updates IMMEDIATELY (settingsRef + local state drive every
    // control/render); only the server commit is trailing-debounced ~400ms
    // so a burst of clicks/drag-ends costs one POST, not one per click.
    // Note: text drafts already debounce 400ms before reaching here, so a
    // typed character reaches the server ~800ms later — accepted trade-off;
    // the local preview still updates at the first (draft) commit.
    const next: StripSettings = { ...settingsRef.current, ...patch };
    if (settingsSyncKey(next) === settingsSyncKey(settingsRef.current)) return;
    settingsRef.current = next;
    setLocalSettings(next);
    pendingServerSettingsRef.current = next;
    scheduleServerCommit();
  };

  // --- Text draft commits ---
  const commitHeaderDraft = (value: string = headerDraftRef.current) => {
    if (headerTimerRef.current !== null) {
      window.clearTimeout(headerTimerRef.current);
      headerTimerRef.current = null;
    }
    headerDirtyRef.current = false;
    if (value !== (settingsRef.current.headerTitle ?? '')) {
      updatePartial({ headerTitle: value });
    }
  };

  const commitCaptionDraft = (value: string = captionDraftRef.current) => {
    if (captionTimerRef.current !== null) {
      window.clearTimeout(captionTimerRef.current);
      captionTimerRef.current = null;
    }
    captionDirtyRef.current = false;
    if (value !== (settingsRef.current.caption ?? '')) {
      updatePartial({ caption: value });
    }
  };

  const scheduleHeaderCommit = () => {
    if (headerTimerRef.current !== null) window.clearTimeout(headerTimerRef.current);
    headerTimerRef.current = window.setTimeout(() => commitHeaderDraft(), 400);
  };

  const scheduleCaptionCommit = () => {
    if (captionTimerRef.current !== null) window.clearTimeout(captionTimerRef.current);
    captionTimerRef.current = window.setTimeout(() => commitCaptionDraft(), 400);
  };

  const applyHeaderValue = (value: string) => {
    headerDraftRef.current = value;
    setHeaderDraft(value);
    headerDirtyRef.current = true;
    commitHeaderDraft(value);
  };

  const applyCaptionValue = (value: string) => {
    captionDraftRef.current = value;
    setCaptionDraft(value);
    captionDirtyRef.current = true;
    commitCaptionDraft(value);
  };

  // --- Sticker tweak previews (scale slider / keyboard nudge), debounced commit ---
  const flushStickerPreview = (): StickerPlacement[] => {
    if (stickerTimerRef.current !== null) {
      window.clearTimeout(stickerTimerRef.current);
      stickerTimerRef.current = null;
    }
    const scales = scalePreviewRef.current;
    const positions = positionPreviewRef.current;
    const current = settingsRef.current.stickers;
    const merged = current.map((s) => {
      const pos = positions[s.id];
      const scale = scales[s.id];
      if (!pos && scale === undefined) return s;
      return {
        ...s,
        ...(pos ? { x: pos.x, y: pos.y } : {}),
        ...(scale !== undefined ? { scale } : {}),
      };
    });
    const hasPending = Object.keys(scales).length > 0 || Object.keys(positions).length > 0;
    if (hasPending) {
      scalePreviewRef.current = {};
      positionPreviewRef.current = {};
      setScalePreview({});
      setPositionPreview({});
      updatePartial({ stickers: merged });
    }
    return merged;
  };

  const scheduleStickerPreviewCommit = () => {
    if (stickerTimerRef.current !== null) window.clearTimeout(stickerTimerRef.current);
    stickerTimerRef.current = window.setTimeout(() => flushStickerPreview(), 300);
  };

  const previewStickerScale = (id: string, scale: number) => {
    scalePreviewRef.current = { ...scalePreviewRef.current, [id]: scale };
    setScalePreview(scalePreviewRef.current);
    scheduleStickerPreviewCommit();
  };

  const previewStickerPosition = (id: string, x: number, y: number) => {
    const clamped = {
      x: Math.min(0.95, Math.max(0.05, x)),
      y: Math.min(0.95, Math.max(0.05, y)),
    };
    positionPreviewRef.current = { ...positionPreviewRef.current, [id]: clamped };
    setPositionPreview(positionPreviewRef.current);
    scheduleStickerPreviewCommit();
  };

  const handleSelectLayout = (layout: StripLayout) => {
    if (activeTemplate !== 'none' && activeTemplate !== 'custom') {
      updatePartial({
        layout,
        stickers: buildStickerTemplate(activeTemplate, layout),
      });
      return;
    }
    updatePartial({ layout });
  };

  const handleApplyTemplate = (templateId: StickerTemplateId) => {
    updatePartial({
      stickers: buildStickerTemplate(templateId, settings.layout),
    });
  };

  const handleAddSticker = (kind: StickerKind) => {
    if (settingsRef.current.stickers.length >= MAX_STICKERS) return;
    const marginSpots: [number, number][] = [
      [0.84, 0.14],
      [0.14, 0.34],
      [0.86, 0.48],
      [0.14, 0.72],
      [0.84, 0.84],
      [0.16, 0.12],
    ];
    const count = settings.stickers.length;
    const [presetX, presetY] = marginSpots[count % marginSpots.length];
    const nextSticker: StickerPlacement = {
      id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      x: presetX,
      y: presetY,
      scale: 1,
      rotation: (count % 2 === 0 ? -1 : 1) * ((count * 7 + 8) % 18),
    };
    updatePartial({
      stickers: [...settings.stickers, nextSticker],
    });
  };

  const handleRemoveSticker = (id: string) => {
    updatePartial({
      stickers: settings.stickers.filter((s) => s.id !== id),
    });
  };

  const handlePointerMoveOnCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const { rect } = drag;
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(0.95, Math.max(0.05, (e.clientY - rect.top) / rect.height));
    drag.currentNx = nx;
    drag.currentNy = ny;

    if (dragRafRef.current === null) {
      dragRafRef.current = window.requestAnimationFrame(() => {
        dragRafRef.current = null;
        const activeDrag = dragStateRef.current;
        if (!activeDrag) return;
        const el = stickerButtonRefs.current[activeDrag.id];
        if (!el) return;
        const dxPx = (activeDrag.currentNx - activeDrag.startNx) * activeDrag.rect.width;
        const dyPx = (activeDrag.currentNy - activeDrag.startNy) * activeDrag.rect.height;
        el.style.transform = `translate3d(${dxPx}px, ${dyPx}px, 0) translate(-50%, -50%)`;
      });
    }
  };

  const commitStickerDrag = () => {
    if (dragRafRef.current !== null) {
      window.cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    const drag = dragStateRef.current;
    if (!drag) return;
    dragStateRef.current = null;

    const el = stickerButtonRefs.current[drag.id];
    if (el) {
      el.style.transform = 'translate(-50%, -50%)';
    }

    setDraggingStickerId(null);

    const moved =
      Math.abs(drag.currentNx - drag.startNx) > 0.001 ||
      Math.abs(drag.currentNy - drag.startNy) > 0.001;
    if (moved) {
      updatePartial({
        stickers: settingsRef.current.stickers.map((s) =>
          s.id === drag.id
            ? {
                ...s,
                id: s.id.startsWith('tpl-') ? `custom-${s.id}` : s.id,
                x: Number(drag.currentNx.toFixed(4)),
                y: Number(drag.currentNy.toFixed(4)),
              }
            : s
        ),
      });
    }
  };

  const handleStickerKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    sticker: StickerPlacement
  ) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    let dx = 0;
    let dy = 0;
    switch (e.key) {
      case 'ArrowLeft':
        dx = -step;
        break;
      case 'ArrowRight':
        dx = step;
        break;
      case 'ArrowUp':
        dy = -step;
        break;
      case 'ArrowDown':
        dy = step;
        break;
      default:
        return;
    }
    e.preventDefault();
    const current = positionPreviewRef.current[sticker.id] ?? {
      x: sticker.x,
      y: sticker.y,
    };
    previewStickerPosition(
      sticker.id,
      Number((current.x + dx).toFixed(4)),
      Number((current.y + dy).toFixed(4))
    );
  };

  const handleDownload = async (format: 'png' | 'jpeg') => {
    if (exportingFormat || renderPending || renderErrorRef.current) return;
    setExportingFormat(format);
    try {
      // Flush pending local drafts/previews into the effective export settings,
      // then flush the debounced server commit so the saved state is synced.
      commitHeaderDraft();
      commitCaptionDraft();
      const effectiveStickers = flushStickerPreview();
      flushPendingServerCommit();
      const effectiveSettings: StripSettings = {
        ...settingsRef.current,
        headerTitle: headerDraftRef.current,
        caption: captionDraftRef.current,
        stickers: effectiveStickers,
      };
      const names = { A: nameA, B: nameB };
      const currentKey = baseSettingsKey(
        effectiveSettings,
        session.frames,
        names,
        session.createdAt
      );
      const expectedGeometry = computeStripLayoutGeometry(
        effectiveSettings.layout,
        Math.max(1, session.frames.length)
      );
      const expectedKey = `${currentKey}|${geometryKey(expectedGeometry)}`;
      const accent = THEME_PALETTES[effectiveSettings.theme].accent;

      // Wait for any in-flight preview render before deciding whether base is stale.
      if (lastRenderPromiseRef.current) {
        try {
          await lastRenderPromiseRef.current;
        } catch {
          // Fall through: a fresh export-scale render below either succeeds or surfaces its own error.
        }
      }

      let exportCanvas: HTMLCanvasElement;
      const baseCanvas = baseCanvasRef.current;
      const geometry = geometryRef.current;
      const baseIsExportQuality =
        !!baseCanvas &&
        !!geometry &&
        baseCanvas.width === Math.round(geometry.width * EXPORT_SCALE) &&
        baseCanvas.height === Math.round(geometry.height * EXPORT_SCALE);
      if (
        baseCanvas &&
        geometry &&
        baseCanvas.width > 0 &&
        renderedSettingsKeyRef.current === expectedKey &&
        baseIsExportQuality
      ) {
        exportCanvas = document.createElement('canvas');
        const composed = composeStripWithStickers(
          exportCanvas,
          baseCanvas,
          geometry,
          effectiveSettings.stickers,
          accent,
          null
        );
        if (!composed) throw new Error('Canvas 2D context unavailable');
      } else {
        // Stale (or preview-scale) base: re-render at export scale 2 before composing.
        const exportBase = document.createElement('canvas');
        const exportGeometry = await renderBasePhotoStripToCanvas(exportBase, {
          frames: session.frames,
          settings: effectiveSettings,
          participantNames: names,
          sessionDate: session.createdAt,
          scale: EXPORT_SCALE,
        });
        exportCanvas = document.createElement('canvas');
        const composed = composeStripWithStickers(
          exportCanvas,
          exportBase,
          exportGeometry,
          effectiveSettings.stickers,
          accent,
          null
        );
        if (!composed) throw new Error('Canvas 2D context unavailable');
      }

      const canvas = exportCanvas;
      const blob = await exportCanvasAsBlob(canvas, format);
      const objectUrl = blob ? URL.createObjectURL(blob) : null;
      const href = objectUrl ?? exportCanvasAsDataUrl(canvas, format);

      const link = document.createElement('a');
      link.download = `twoframes-${session.code.toLowerCase()}.${format === 'jpeg' ? 'jpg' : 'png'}`;
      link.href = href;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (objectUrl) {
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
      }

      const notice = `Saved as ${format.toUpperCase()}`;
      setDownloadNotice(notice);
      onShowToastRef.current?.(`Saved your keepsake strip (${format.toUpperCase()}) ♡`);
      window.setTimeout(() => setDownloadNotice(null), 2200);
    } catch {
      onShowToastRef.current?.('Could not save photo strip. Please try again.');
    } finally {
      setExportingFormat(null);
    }
  };

  const canvasGeometry =
    previewGeometry ??
    computeStripLayoutGeometry(settings.layout, Math.max(1, session.frames.length));
  const layoutLabel =
    LAYOUT_OPTIONS.find((o) => o.id === settings.layout)?.label ?? settings.layout;
  const headerForA11y = headerDraft.trim() || `${nameA} ♡ ${nameB}`;
  const canvasAriaLabel = `Photo strip preview: ${layoutLabel} layout, ${FILTER_PRESETS[settings.filter].label} filter, ${palette.label} theme, header "${headerForA11y}", caption "${captionDraft}", featuring ${nameA} and ${nameB}.`;
  const atStickerCap = settings.stickers.length >= MAX_STICKERS;

  return (
    <main className="max-w-6xl mx-auto px-3 sm:px-8 py-2 sm:py-8 pb-28 sm:pb-8 animate-page-in">
      <div className="mb-3 sm:mb-7 flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4">
        <div>
          <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9B5E73]">
            Collectible Photo Strip · Live Co-Design
          </p>
          <h1 className="font-display text-xl sm:text-4xl leading-tight font-semibold tracking-tight text-[#3F2E36] mt-1">
            Customize your keepsake strip <span className="italic font-normal text-[#E97897]">♡</span>
          </h1>
        </div>
        <div className="fixed inset-x-0 bottom-0 z-30 sm:static bg-white/95 sm:bg-transparent backdrop-blur-sm sm:backdrop-blur-0 border-t border-[#EDE0E4] sm:border-0 px-3 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] sm:p-0 flex flex-nowrap items-center gap-2 sm:gap-2.5">
          {downloadNotice && (
            <span className="hidden sm:inline basis-full sm:basis-auto text-xs font-semibold text-[#2C6847] mr-1">
              {downloadNotice}
            </span>
          )}
          <button
            type="button"
            disabled={exportingFormat !== null || renderPending || !!renderError}
            title={
              renderError
                ? 'Preview failed to render — try another option'
                : renderPending
                  ? 'Rendering preview…'
                  : 'Download PNG'
            }
            onClick={() => handleDownload('png')}
            className="btn-cute min-h-12 sm:min-h-11 min-w-0 flex-1 sm:flex-none justify-center px-3 sm:px-5 py-2.5 rounded-full bg-[#3F2E36] hover:bg-[#523E48] disabled:opacity-65 disabled:cursor-wait text-[#FCF8F4] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shadow-[0_10px_22px_-12px_rgba(63,46,54,0.45)]"
          >
            <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">{exportingFormat === 'png' ? 'Saving PNG...' : 'Download PNG'}</span>
          </button>
          <button
            type="button"
            disabled={exportingFormat !== null || renderPending || !!renderError}
            title={
              renderError
                ? 'Preview failed to render — try another option'
                : renderPending
                  ? 'Rendering preview…'
                  : 'Download JPEG'
            }
            onClick={() => handleDownload('jpeg')}
            className="btn-cute min-h-12 sm:min-h-11 min-w-0 w-12 sm:w-auto flex-none px-0 sm:px-5 py-2.5 rounded-full bg-white hover:bg-[#FDF7F9] disabled:opacity-65 disabled:cursor-wait border border-[#E6D5DC] text-[#3F2E36] text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden sm:inline truncate">{exportingFormat === 'jpeg' ? 'Saving JPEG...' : 'Download JPEG'}</span>
          </button>
        </div>
      </div>

      {renderError && (
        <div
          role="alert"
          className="mb-5 rounded-2xl border border-[#E6B8C6] bg-[#FDF2F5] px-3 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm font-medium text-[#7A3049]"
        >
          {renderError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-8 items-start">
        {/* Left: Live Collectible Strip Preview with Minimalist Booth Print Slot Reveal */}
        <section className="lg:col-span-6 bg-white/80 border border-[#EDE0E4] rounded-xl sm:rounded-[28px] p-2 sm:p-8 flex flex-col items-center justify-center shadow-[0_18px_40px_-28px_rgba(63,46,54,0.16)]">
          {/* Sleek Booth Dispenser Slot Bar */}
          <div className="w-full sm:max-w-[340px] mb-2 sm:mb-3.5 flex items-center justify-between gap-2 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full bg-[#3F2E36] text-[#FCF8F4] shadow-sm">
            <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-medium">
              <Printer className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FF8FAB]" />
              <span>Photo Dispenser ♡</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setPrintAnimKey((k) => k + 1);
                playPrintRevealChime();
              }}
              className="min-h-8 sm:min-h-11 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[10px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center"
            >
              Replay Print
            </button>
          </div>

          <div className="relative w-full flex justify-center overflow-hidden py-1">
            <div
              key={printAnimKey}
              ref={previewContainerRef}
              onPointerMove={handlePointerMoveOnCanvas}
              onPointerUp={commitStickerDrag}
              onPointerCancel={commitStickerDrag}
              style={{ aspectRatio: `${canvasGeometry.width} / ${canvasGeometry.height}` }}
              className="animate-strip-print relative inline-flex max-w-full justify-center select-none touch-pan-y"
            >
              {/* No width/height attrs: backing-store size is set imperatively
                  in composeNow() in the same synchronous block that paints,
                  so a React commit can never present a cleared bitmap. The
                  container aspectRatio + CSS sizing above govern layout. */}
              <canvas
                ref={canvasRef}
                data-testid="photostrip-canvas"
                role="img"
                aria-label={canvasAriaLabel}
                className="max-h-[40dvh] sm:max-h-[76vh] w-auto max-w-full rounded-xl sm:rounded-2xl shadow-[0_24px_54px_-18px_rgba(63,46,54,0.24)]"
              />
              {/* Shadows live INSIDE the clipped/animated container so their
                  width is exactly the strip's and they inherit its transform:
                  the top gradient sits at the strip's top edge (emerging from
                  the slot), and the leading-edge band's keyframes use the same
                  stops/easing as the clip reveal, so its bottom edge tracks
                  the reveal edge exactly instead of floating detached. */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 z-10 h-5 rounded-t-xl bg-gradient-to-b from-black/25 to-transparent sm:rounded-t-2xl"
              />
              {/* Bottom-edge shadow anchored to the strip's own bottom edge:
                  it translates/clips with the strip by construction, so it can
                  never detach from the frame. */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-10 rounded-b-xl bg-gradient-to-t from-black/20 to-transparent sm:rounded-b-2xl"
              />
              {/* Lightweight GPU-composited drag handles */}
              {displayStickers.map((sticker) => {
                const isDragging = draggingStickerId === sticker.id;
                const pos = positionPreview[sticker.id] ?? { x: sticker.x, y: sticker.y };
                return (
                  <button
                    key={sticker.id}
                    ref={(el) => {
                      stickerButtonRefs.current[sticker.id] = el;
                    }}
                    type="button"
                    data-testid={`sticker-handle-${sticker.kind}`}
                    aria-label={`Drag ${sticker.kind} sticker. Use arrow keys to move this sticker, hold Shift for larger steps.`}
                    onKeyDown={(e) => handleStickerKeyDown(e, sticker)}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const canvas = canvasRef.current ?? previewContainerRef.current;
                      if (!canvas) return;
                      const rect = canvas.getBoundingClientRect();
                      const geom = geometryRef.current;
                      if (geom && rect.width > 0) {
                        setDragPreviewScale(rect.width / geom.width);
                      }
                      dragStateRef.current = {
                        id: sticker.id,
                        startNx: sticker.x,
                        startNy: sticker.y,
                        currentNx: sticker.x,
                        currentNy: sticker.y,
                        rect,
                      };
                      (e.currentTarget as HTMLButtonElement).setPointerCapture?.(e.pointerId);
                      setDraggingStickerId(sticker.id);
                    }}
                    style={{
                      // Visual-only clamp: keep the 44px handle (half = 22px)
                      // fully inside the canvas even for edge stickers
                      // (x/y ~0.02 or ~0.98). Drag math is pointer-based on
                      // the container rect and is unaffected.
                      left: `clamp(22px, ${pos.x * 100}%, calc(100% - 22px))`,
                      top: `clamp(22px, ${pos.y * 100}%, calc(100% - 22px))`,
                      transform: 'translate(-50%, -50%)',
                      willChange: isDragging ? 'transform' : 'auto',
                    }}
                    className={`absolute touch-none min-h-11 min-w-11 w-11 h-11 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-[#3F2E36] ${
                      isDragging ? 'z-20 sm:scale-105' : ''
                    }`}
                  >
                    {isDragging && (
                      <StickerGraphic
                        kind={sticker.kind}
                        scale={sticker.scale}
                        rotation={sticker.rotation}
                        accentColor={palette.accent}
                        sizePx={Math.round(52 * dragPreviewScale)}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          {onSendReaction && (
            <div className="mt-2 sm:mt-3 flex justify-center">
              <ReactionBar
                onSendReaction={onSendReaction}
                emoteStyle={session.participants[yourRole]?.emoteStyle}
              />
            </div>
          )}
          {settings.stickers.length > 0 && (
            <p className="text-[11px] sm:text-xs font-medium text-[#7D636F] mt-2 sm:mt-4">
              Pick a sticker template or drag any sticker smoothly on your strip ♡
            </p>
          )}
        </section>

        {/* Right: Customization Controls & Retake Drawer */}
        <section className="lg:col-span-6 space-y-3 sm:space-y-6">
          <div className="bg-white/95 border border-[#EDE0E4] rounded-2xl sm:rounded-[28px] p-3 sm:p-6 space-y-3 sm:space-y-6 shadow-[0_16px_38px_-26px_rgba(63,46,54,0.16)]">
            {/* Section Tabs */}
            <div
              role="group"
              aria-label="Strip customization panels"
              className="grid grid-cols-3 gap-1 p-1 bg-[#F7EFF1] rounded-full"
            >
              <button
                type="button"
                aria-pressed={activeTab === 'layout'}
                onClick={() => setActiveTab('layout')}
                className={`min-h-9 sm:min-h-11 py-1 sm:py-2 px-1.5 sm:px-3 text-[10px] sm:text-sm font-semibold rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
                  activeTab === 'layout'
                    ? 'bg-white text-[#3F2E36] shadow-sm'
                    : 'text-[#7D636F] hover:text-[#3F2E36]'
                }`}
              >
                <LayoutGrid className="hidden sm:inline w-4 h-4 shrink-0" />
                <span className="truncate min-w-0">Layout</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'look'}
                onClick={() => setActiveTab('look')}
                className={`min-h-9 sm:min-h-11 py-1 sm:py-2 px-1.5 sm:px-3 text-[10px] sm:text-sm font-semibold rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
                  activeTab === 'look'
                    ? 'bg-white text-[#3F2E36] shadow-sm'
                    : 'text-[#7D636F] hover:text-[#3F2E36]'
                }`}
              >
                <Palette className="hidden sm:inline w-4 h-4 shrink-0" />
                <span className="sm:hidden">Look</span><span className="hidden sm:inline">Filter &amp; Paper</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'stickers'}
                onClick={() => setActiveTab('stickers')}
                className={`min-h-9 sm:min-h-11 py-1 sm:py-2 px-1.5 sm:px-3 text-[10px] sm:text-sm font-semibold rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
                  activeTab === 'stickers'
                    ? 'bg-white text-[#3F2E36] shadow-sm'
                    : 'text-[#7D636F] hover:text-[#3F2E36]'
                }`}
              >
                <Sparkles className="hidden sm:inline w-4 h-4 shrink-0" />
                <span className="sm:hidden">Stickers</span><span className="hidden sm:inline">Stickers &amp; Text</span>
              </button>
            </div>

            {/* Tab 1: Layout */}
            {activeTab === 'layout' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-[13px] sm:text-lg font-semibold text-[#3F2E36] mb-3">
                    Photostrip Layout
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-2 gap-2 sm:gap-3">
                    {LAYOUT_OPTIONS.map((opt) => {
                      const active = settings.layout === opt.id;
                      const required = requiredFrameCountForLayout(opt.id);
                      const valid = isStripLayoutValidForFrameCount(
                        opt.id,
                        availablePhotoCount
                      );
                      // Keep the currently-chosen layout selectable even if invalid
                      // (renderer clamps slots); disable other invalid choices.
                      const disabled = !valid && !active;
                      const reason = valid
                        ? opt.detail
                        : `Needs ${required} photos · you have ${availablePhotoCount}`;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          disabled={disabled}
                          title={disabled ? reason : undefined}
                          onClick={() => handleSelectLayout(opt.id)}
                          className={`btn-cute min-h-9 sm:min-h-11 p-2.5 sm:p-4 rounded-2xl border text-left ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${
                            active
                              ? 'bg-[#3F2E36] text-[#FCF8F4] border-[#3F2E36]'
                              : 'bg-[#FCF8F4] text-[#3F2E36] border-[#EDE0E4] hover:border-[#F494AE]'
                          }`}
                        >
                          <p className="font-semibold text-xs sm:text-sm">{opt.label}</p>
                          <p
                            className={`text-[10px] sm:text-xs mt-0.5 truncate ${
                              active ? 'text-[#DFC5D1]' : 'text-[#7D636F]'
                            }`}
                          >
                            {reason}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  {!isStripLayoutValidForFrameCount(settings.layout, availablePhotoCount) && (
                    <p className="text-xs text-[#9B5E73] mt-2.5">
                      Current layout needs {requiredFrameCountForLayout(settings.layout)}{' '}
                      photos — showing a strip with your {availablePhotoCount} photos until you
                      pick another layout.
                    </p>
                  )}
                </div>

                {/* Metadata toggles */}
                <div className="pt-4 border-t border-[#EDE0E4] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    aria-pressed={settings.showFrameLabels}
                    onClick={() =>
                      updatePartial({ showFrameLabels: !settings.showFrameLabels })
                    }
                    className={`btn-cute min-h-9 sm:min-h-11 px-3 sm:px-4 py-2 sm:py-3 rounded-2xl border text-left text-xs sm:text-sm flex items-center justify-between cursor-pointer ${
                      settings.showFrameLabels
                        ? 'bg-[#FDF7F9] border-[#F494AE] text-[#3F2E36]'
                        : 'bg-[#FCF8F4] border-[#EDE0E4] text-[#7D636F]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <Tag className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      <span>Name &amp; Time Labels</span>
                    </span>
                    <span className="text-xs font-semibold">
                      {settings.showFrameLabels ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={settings.showDateStamp}
                    onClick={() =>
                      updatePartial({ showDateStamp: !settings.showDateStamp })
                    }
                    className={`btn-cute min-h-9 sm:min-h-11 px-3 sm:px-4 py-2 sm:py-3 rounded-2xl border text-left text-xs sm:text-sm flex items-center justify-between cursor-pointer ${
                      settings.showDateStamp
                        ? 'bg-[#F8F5FE] border-[#CFC0FA] text-[#3F2E36]'
                        : 'bg-[#FCF8F4] border-[#EDE0E4] text-[#7D636F]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      <span>Date Stamp</span>
                    </span>
                    <span className="text-xs font-semibold">
                      {settings.showDateStamp ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Filter & Paper Theme */}
            {activeTab === 'look' && (
              <div className="space-y-3 sm:space-y-6">
                <div>
                  <h2 className="font-display text-[13px] sm:text-lg font-semibold text-[#3F2E36] mb-3">
                    Photo Filter
                  </h2>
                  <div className="flex gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none pb-1 sm:pb-0 sm:flex-wrap sm:overflow-visible">
                    {(Object.keys(FILTER_PRESETS) as PhotoFilter[]).map((filterId) => {
                      const preset = FILTER_PRESETS[filterId];
                      const active = settings.filter === filterId;
                      return (
                        <button
                          key={filterId}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updatePartial({ filter: filterId })}
                          className={`btn-cute shrink-0 min-h-9 sm:min-h-11 px-3 sm:px-4 py-2 rounded-full text-[11px] sm:text-sm font-medium border cursor-pointer whitespace-nowrap inline-flex items-center ${
                            active
                              ? 'bg-[#FF8FAB] text-[#3F2E36] border-[#FF8FAB] font-semibold'
                              : 'bg-[#FCF8F4] text-[#6B515E] border-[#EDE0E4] hover:border-[#F494AE]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#EDE0E4]">
                  <h2 className="font-display text-[13px] sm:text-lg font-semibold text-[#3F2E36] mb-3">
                    Photobooth Paper Color
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
                    {(Object.keys(THEME_PALETTES) as FrameTheme[]).map((themeId) => {
                      const pal = THEME_PALETTES[themeId];
                      const active = settings.theme === themeId;
                      return (
                        <button
                          key={themeId}
                          type="button"
                          onClick={() => updatePartial({ theme: themeId })}
                          className={`btn-cute min-h-9 sm:min-h-11 min-w-0 p-2 sm:p-2.5 rounded-2xl border flex items-center gap-2 sm:gap-2.5 text-left cursor-pointer ${
                            active
                              ? 'border-[#3F2E36] bg-[#FDF7F9]'
                              : 'border-[#EDE0E4] bg-[#FCF8F4] hover:border-[#F494AE]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="w-5 h-5 sm:w-6 sm:h-6 rounded-full shrink-0 border"
                            style={{
                              backgroundColor: pal.background,
                              borderColor: pal.innerBorder,
                            }}
                          />
                          <span className="text-[11px] sm:text-xs font-medium text-[#3F2E36] truncate">
                            {pal.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#EDE0E4]">
                  <h2 className="font-display text-[13px] sm:text-lg font-semibold text-[#3F2E36] mb-3">
                    Cute Frame Pattern
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
                    {FRAME_PATTERNS.map((pat) => {
                      const active = (settings.pattern ?? 'solid') === pat.id;
                      return (
                        <button
                          key={pat.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updatePartial({ pattern: pat.id as FramePattern })}
                          className={`btn-cute min-h-9 sm:min-h-11 p-2 sm:p-3 rounded-2xl border text-left cursor-pointer ${
                            active
                              ? 'bg-[#3F2E36] text-[#FCF8F4] border-[#3F2E36]'
                              : 'bg-[#FCF8F4] text-[#3F2E36] border-[#EDE0E4] hover:border-[#F494AE]'
                          }`}
                        >
                          <p className="text-[11px] sm:text-sm font-semibold truncate">{pat.label}</p>
                          <p
                            className={`text-[10px] sm:text-[11px] truncate ${
                              active ? 'text-[#DFC5D1]' : 'text-[#7D636F]'
                            }`}
                          >
                            {pat.detail}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Stickers & Text */}
            {activeTab === 'stickers' && (
              <div className="space-y-3 sm:space-y-6">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="strip-header-title"
                      className="block font-display text-[13px] sm:text-lg font-semibold text-[#3F2E36]"
                    >
                      Custom Couple Header (Synced)
                    </label>
                    {(headerDraft || settings.headerTitle) && (
                      <button
                        type="button"
                        onClick={() => applyHeaderValue('')}
                        className="min-h-9 sm:min-h-11 inline-flex items-center px-1 sm:px-2 text-[11px] sm:text-xs font-semibold text-[#9B5E73] hover:underline cursor-pointer shrink-0"
                      >
                        Reset to names
                      </button>
                    )}
                  </div>
                  <input
                    id="strip-header-title"
                    type="text"
                    value={headerDraft}
                    maxLength={32}
                    onFocus={() => {
                      headerFocusedRef.current = true;
                    }}
                    onBlur={() => {
                      headerFocusedRef.current = false;
                      commitHeaderDraft();
                    }}
                    onChange={(e) => {
                      headerDraftRef.current = e.target.value;
                      setHeaderDraft(e.target.value);
                      headerDirtyRef.current = true;
                      scheduleHeaderCommit();
                    }}
                    placeholder={`${nameA} ♡ ${nameB}`}
                    className="min-h-10 sm:min-h-11 w-full px-3.5 sm:px-4 py-1.5 sm:py-2.5 rounded-xl sm:rounded-2xl bg-[#FCF8F4] border border-[#E6D5DC] text-base sm:text-sm font-medium leading-snug text-[#3F2E36] focus:outline-none focus:ring-2 focus:ring-[#F494AE]/40 focus:border-[#F494AE]"
                  />
                  <div className="mt-2.5 flex flex-nowrap sm:flex-wrap gap-1.5 overflow-x-auto scrollbar-none pb-1 sm:pb-0 sm:overflow-visible">
                    {HEADER_PRESETS.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => applyHeaderValue(sample)}
                        className="shrink-0 min-h-8 sm:min-h-11 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-[#F6F1FE] hover:bg-[#EAE0FD] text-[9px] sm:text-[11px] font-medium text-[#3F2E36] transition-colors cursor-pointer inline-flex items-center"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 sm:pt-4 border-t border-[#EDE0E4]">
                  <label
                    htmlFor="strip-caption"
                    className="block font-display text-[13px] sm:text-lg font-semibold text-[#3F2E36] mb-2"
                  >
                    Handwritten Diary Caption
                  </label>
                  <input
                    id="strip-caption"
                    type="text"
                    value={captionDraft}
                    maxLength={48}
                    onFocus={() => {
                      captionFocusedRef.current = true;
                    }}
                    onBlur={() => {
                      captionFocusedRef.current = false;
                      commitCaptionDraft();
                    }}
                    onChange={(e) => {
                      captionDraftRef.current = e.target.value;
                      setCaptionDraft(e.target.value);
                      captionDirtyRef.current = true;
                      scheduleCaptionCommit();
                    }}
                    placeholder="Write a sweet memory..."
                    className="min-h-10 sm:min-h-11 w-full px-3.5 sm:px-4 py-1.5 sm:py-2.5 rounded-xl sm:rounded-2xl bg-[#FCF8F4] border border-[#E6D5DC] text-base sm:text-sm font-medium leading-snug text-[#3F2E36] focus:outline-none focus:ring-2 focus:ring-[#F494AE]/40 focus:border-[#F494AE]"
                  />
                  {/* Quick Caption Suggestions */}
                  <div className="mt-2.5 flex flex-nowrap sm:flex-wrap gap-1.5 overflow-x-auto scrollbar-none pb-1 sm:pb-0 sm:overflow-visible">
                    {CAPTION_PRESETS.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => applyCaptionValue(sample)}
                        className="shrink-0 min-h-8 sm:min-h-11 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-[#FDF7F9] hover:bg-[#F9E6ED] border border-[#EDE0E4] text-[9px] sm:text-[11px] font-medium text-[#6B515E] transition-colors cursor-pointer inline-flex items-center"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 sm:pt-4 border-t border-[#EDE0E4] space-y-3.5 sm:space-y-5">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h2 className="font-display text-[13px] sm:text-lg font-semibold text-[#3F2E36]">
                          Sticker Templates
                        </h2>
                        <p className="text-[11px] sm:text-xs leading-snug text-[#7D636F]">
                          One-tap cute frames placed neatly around your photos
                        </p>
                      </div>
                      {settings.stickers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate('none')}
                          className="min-h-9 sm:min-h-11 inline-flex items-center px-1 sm:px-2 text-[11px] sm:text-xs font-semibold text-[#9B5E73] hover:underline cursor-pointer shrink-0"
                        >
                          Clear all ({settings.stickers.length})
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-2 gap-2 sm:gap-2.5">
                      {STICKER_TEMPLATES.map((tpl) => {
                        const selected = activeTemplate === tpl.id;
                        const previewKind: StickerKind =
                          tpl.id === 'romantic-hearts'
                            ? 'heart'
                            : tpl.id === 'starry-dream'
                              ? 'moon'
                              : tpl.id === 'coquette-bow'
                                ? 'bow'
                                : tpl.id === 'lucky-memories'
                                  ? 'clover'
                                  : tpl.id === 'midnight-film'
                                    ? 'film'
                                    : 'sparkles';
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => handleApplyTemplate(tpl.id)}
                            className={`btn-cute min-h-9 sm:min-h-11 p-2 sm:p-2.5 rounded-2xl border text-left cursor-pointer flex items-center gap-2 sm:gap-2.5 ${
                              selected
                                ? 'bg-[#3F2E36] text-[#FCF8F4] border-[#3F2E36]'
                                : 'bg-[#FCF8F4] text-[#3F2E36] border-[#EDE0E4] hover:border-[#F494AE]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 ${
                                selected ? 'bg-white/15' : 'bg-white border border-[#EDE0E4]'
                              }`}
                            >
                              {tpl.id === 'none' ? (
                                <span className="text-xs opacity-60">—</span>
                              ) : (
                                <StickerGraphic kind={previewKind} sizePx={18} />
                              )}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[10px] sm:text-xs font-semibold leading-tight truncate">
                                {tpl.label}
                              </span>
                              <span
                                className={`block text-[9px] sm:text-[11px] leading-tight truncate ${
                                  selected ? 'text-[#DFC5D1]' : 'text-[#7D636F]'
                                }`}
                              >
                                {tpl.description}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-3 sm:pt-4 border-t border-[#EDE0E4]">
                    <div className="flex items-center justify-between mb-2 sm:mb-3">
                      <h3 className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8E7480]">
                        Add Extra Sticker
                      </h3>
                      <span className="text-[11px] text-[#8E7480]">
                        {settings.stickers.length}/{MAX_STICKERS}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 sm:gap-2">
                      {STICKER_CATALOG.map((item) => (
                        <button
                          key={item.kind}
                          type="button"
                          disabled={atStickerCap}
                          title={
                            atStickerCap
                              ? `Maximum ${MAX_STICKERS} stickers reached`
                              : `Add ${item.label.toLowerCase()} sticker`
                          }
                          onClick={() => handleAddSticker(item.kind)}
                          className="btn-cute min-h-8 sm:min-h-11 min-w-0 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-full bg-[#FCF8F4] hover:bg-[#FDF7F9] border border-[#EDE0E4] hover:border-[#F494AE] text-[10px] sm:text-xs font-medium text-[#3F2E36] inline-flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <StickerGraphic kind={item.kind} sizePx={14} />
                          <span className="truncate min-w-0">{item.label}</span>
                        </button>
                      ))}
                    </div>
                    {atStickerCap && (
                      <p className="text-[11px] text-[#9B5E73] mt-2">
                        Maximum {MAX_STICKERS} stickers reached — remove one to add another.
                      </p>
                    )}
                  </div>

                  {settings.stickers.length > 0 && (
                    <div className="mt-2 space-y-2 max-h-40 overflow-y-auto pr-1">
                      {settings.stickers.map((s, idx) => (
                        <div
                          key={s.id}
                          className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-2xl bg-[#FDF7F9] border border-[#EDE0E4] text-xs"
                        >
                          <span className="font-medium text-[#3F2E36] capitalize min-w-0">
                            {idx + 1}. {s.kind} sticker
                          </span>
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="range"
                              aria-label={`Resize ${s.kind} sticker`}
                              min={0.6}
                              max={1.7}
                              step={0.1}
                              value={scalePreview[s.id] ?? s.scale}
                              onChange={(e) => {
                                previewStickerScale(s.id, Number(e.target.value));
                              }}
                              onBlur={() => flushStickerPreview()}
                              className="w-16 sm:w-20 min-w-0 min-h-9 sm:min-h-11 accent-[#FF8FAB]"
                            />
                            <button
                              type="button"
                              aria-label={`Remove ${s.kind} sticker`}
                              onClick={() => handleRemoveSticker(s.id)}
                              className="min-h-9 min-w-9 sm:min-h-11 sm:min-w-11 p-1 text-[#9B5E73] hover:bg-white rounded-full cursor-pointer inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Individual Retake Strip Drawer */}
          <div className="bg-white/95 border border-[#EDE0E4] rounded-2xl sm:rounded-[24px] p-3 sm:p-5 space-y-3 shadow-[0_16px_38px_-26px_rgba(63,46,54,0.16)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-[13px] sm:text-lg font-semibold text-[#3F2E36]">
                Retake Your Side
              </h2>
              <span className="text-[11px] sm:text-xs text-[#7D636F]">
                Re-shoot your {yourRole === 'A' ? 'left' : 'right'} half in any frame
              </span>
            </div>
            <div
              className={`grid gap-2 sm:gap-3 ${
                session.frameCount === 4 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
              }`}
            >
              {session.frames.map((frame, idx) => {
                if (!frame) return null;
                const myHalf = yourRole === 'A' ? frame.left : frame.right;
                const sideLabel = yourRole === 'A' ? 'Left' : 'Right';
                const frameStateLabel = `Frame ${idx + 1}: ${nameA} ${frame.left ? 'photo captured' : 'photo pending'}, ${nameB} ${frame.right ? 'photo captured' : 'photo pending'}`;
                return (
                  <div
                    key={frame.frameIndex}
                    role="group"
                    aria-label={frameStateLabel}
                    className="rounded-2xl border border-[#EDE0E4] bg-[#FCF8F4] p-2 sm:p-2.5 flex flex-col justify-between gap-2"
                  >
                    <div className="relative aspect-[3/2] rounded-xl overflow-hidden bg-[#FDF2F5] grid grid-cols-2">
                      {frame.left ? (
                        <img
                          src={frame.left.imageUrl}
                          alt={`Frame ${idx + 1} left side by ${nameA}`}
                          className="w-full h-full object-cover object-[50%_35%]"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#FDF2F5]" />
                      )}
                      {frame.right ? (
                        <img
                          src={frame.right.imageUrl}
                          alt={`Frame ${idx + 1} right side by ${nameB}`}
                          className="w-full h-full object-cover object-[50%_35%]"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#F6F1FE]" />
                      )}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-px bg-white/80"
                      />
                    </div>
                    <div className="space-y-1.5 px-0.5">
                      <div className="flex items-center justify-between text-xs text-[#3F2E36]">
                        <span className="font-semibold shrink-0">Frame #{idx + 1}</span>
                        <span className="text-[11px] text-[#7D636F] truncate">
                          {nameA} ♡ {nameB}
                        </span>
                      </div>
                      {myHalf ? (
                        <button
                          type="button"
                          onClick={() => onRequestRetake(idx)}
                          aria-label={`Retake ${sideLabel.toLowerCase()} half of frame ${idx + 1} for ${yourRole === 'A' ? nameA : nameB}. ${frameStateLabel}.`}
                          className="btn-cute min-h-9 sm:min-h-11 w-full py-1.5 px-2 rounded-full bg-white hover:bg-[#FDF7F9] border border-[#E6D5DC] text-[11px] sm:text-xs font-semibold text-[#3F2E36] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retake {sideLabel}</span>
                        </button>
                      ) : (
                        <p className="min-h-9 sm:min-h-11 py-1.5 text-[11px] sm:text-xs text-[#8E7480] inline-flex items-center">
                          Pending side
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
