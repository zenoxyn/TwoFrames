import React, { useEffect, useRef, useState } from 'react';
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
  StickerKind,
  StickerPlacement,
  StripLayout,
  StripSettings,
} from '../shared/types';
import {
  buildStickerTemplate,
  composeStripWithStickers,
  detectStickerTemplate,
  exportCanvasAsBlob,
  exportCanvasAsDataUrl,
  FILTER_PRESETS,
  FRAME_PATTERNS,
  renderBasePhotoStripToCanvas,
  renderPhotoStripToCanvas,
  STICKER_CATALOG,
  STICKER_TEMPLATES,
  type StickerTemplateId,
  type StripGeometry,
  THEME_PALETTES,
} from '../utils/stripRenderer';
import { playPrintRevealChime } from '../utils/soundEffects';
import { StickerGraphic } from './StickerGraphic';

interface StripCustomizerProps {
  session: BoothSession;
  yourRole: ParticipantRole;
  onUpdateSettings: (settings: StripSettings) => void;
  onRequestRetake: (frameIndex: number) => void;
  onShowToast?: (message: string) => void;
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

export const StripCustomizer: React.FC<StripCustomizerProps> = ({
  session,
  yourRole,
  onUpdateSettings,
  onRequestRetake,
  onShowToast,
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

  const [activeTab, setActiveTab] = useState<'layout' | 'look' | 'stickers'>('layout');
  const [draggingStickerId, setDraggingStickerId] = useState<string | null>(null);
  const [dragPreviewScale, setDragPreviewScale] = useState<number>(1);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'png' | 'jpeg' | null>(null);
  const [printAnimKey, setPrintAnimKey] = useState<number>(0);

  const settings = session.stripSettings;
  const nameA = session.participants.A?.name ?? 'Partner A';
  const nameB = session.participants.B?.name ?? 'Partner B';
  const palette = THEME_PALETTES[settings.theme];
  const activeTemplate = detectStickerTemplate(settings.stickers);

  useEffect(() => {
    playPrintRevealChime();
  }, []);

  // Base strip render (photos, filters, borders, caption, date). Excludes stickers for zero-lag drag.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!baseCanvasRef.current) {
      baseCanvasRef.current = document.createElement('canvas');
    }
    const baseCanvas = baseCanvasRef.current;
    let cancelled = false;

    const rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      renderBasePhotoStripToCanvas(baseCanvas, {
        frames: session.frames,
        settings,
        participantNames: { A: nameA, B: nameB },
        sessionDate: session.createdAt,
      })
        .then((geometry) => {
          if (cancelled) return;
          geometryRef.current = geometry;
          composeStripWithStickers(
            canvas,
            baseCanvas,
            geometry,
            settings.stickers,
            THEME_PALETTES[settings.theme].accent,
            draggingStickerId
          );
        })
        .catch(() => {
          if (cancelled) return;
        });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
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

  // Synchronous <1ms sticker composite layer
  useEffect(() => {
    const canvas = canvasRef.current;
    const baseCanvas = baseCanvasRef.current;
    const geometry = geometryRef.current;
    if (!canvas || !baseCanvas || !geometry) return;

    composeStripWithStickers(
      canvas,
      baseCanvas,
      geometry,
      settings.stickers,
      palette.accent,
      draggingStickerId
    );
  }, [settings.stickers, palette.accent, draggingStickerId, printAnimKey]);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current);
      }
    };
  }, []);

  const updatePartial = (patch: Partial<StripSettings>) => {
    onUpdateSettings({
      ...settings,
      ...patch,
    });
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
        stickers: settings.stickers.map((s) =>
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

  const handleDownload = async (format: 'png' | 'jpeg') => {
    const canvas = canvasRef.current;
    if (!canvas || exportingFormat) return;
    setExportingFormat(format);
    try {
      if (baseCanvasRef.current && geometryRef.current && baseCanvasRef.current.width > 0) {
        composeStripWithStickers(
          canvas,
          baseCanvasRef.current,
          geometryRef.current,
          settings.stickers,
          palette.accent,
          null
        );
      } else {
        await renderPhotoStripToCanvas(canvas, {
          frames: session.frames,
          settings,
          participantNames: { A: nameA, B: nameB },
          sessionDate: session.createdAt,
        });
      }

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
      onShowToast?.(`Saved your keepsake strip (${format.toUpperCase()}) ♡`);
      window.setTimeout(() => setDownloadNotice(null), 2200);
    } catch {
      onShowToast?.('Could not save photo strip. Please try again.');
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-5 sm:px-8 py-8 animate-page-in">
      <div className="mb-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9B5E73]">
            Collectible Photo Strip · Live Co-Design
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#3F2E36] mt-1">
            Customize your keepsake strip <span className="italic font-normal text-[#E97897]">♡</span>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {downloadNotice && (
            <span className="text-xs font-semibold text-[#2C6847] mr-1">
              {downloadNotice}
            </span>
          )}
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleDownload('png')}
            className="btn-cute px-5 py-2.5 rounded-full bg-[#3F2E36] hover:bg-[#523E48] disabled:opacity-65 disabled:cursor-wait text-[#FCF8F4] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-[0_10px_22px_-12px_rgba(63,46,54,0.45)]"
          >
            <Download className="w-4 h-4" />
            <span>{exportingFormat === 'png' ? 'Saving PNG...' : 'Download PNG'}</span>
          </button>
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => handleDownload('jpeg')}
            className="btn-cute px-5 py-2.5 rounded-full bg-white hover:bg-[#FDF7F9] disabled:opacity-65 disabled:cursor-wait border border-[#E6D5DC] text-[#3F2E36] text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>{exportingFormat === 'jpeg' ? 'Saving JPEG...' : 'Download JPEG'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Live Collectible Strip Preview with Minimalist Booth Print Slot Reveal */}
        <section className="lg:col-span-6 bg-white/80 border border-[#EDE0E4] rounded-[28px] p-6 sm:p-8 flex flex-col items-center justify-center shadow-[0_18px_40px_-28px_rgba(63,46,54,0.16)]">
          {/* Sleek Booth Dispenser Slot Bar */}
          <div className="w-full max-w-[340px] mb-3.5 flex items-center justify-between gap-2 px-4 py-2 rounded-full bg-[#3F2E36] text-[#FCF8F4] shadow-sm">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
              <Printer className="w-3.5 h-3.5 text-[#FF8FAB]" />
              <span>Photo Dispenser ♡</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setPrintAnimKey((k) => k + 1);
                playPrintRevealChime();
              }}
              className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              Replay Print
            </button>
          </div>

          <div className="w-full flex justify-center overflow-hidden py-1">
            <div
              key={printAnimKey}
              ref={previewContainerRef}
              onPointerMove={handlePointerMoveOnCanvas}
              onPointerUp={commitStickerDrag}
              onPointerCancel={commitStickerDrag}
              className="animate-strip-print relative inline-flex max-w-full justify-center select-none touch-none"
            >
              <canvas
                ref={canvasRef}
                data-testid="photostrip-canvas"
                className="max-h-[76vh] w-auto max-w-full rounded-2xl shadow-[0_24px_54px_-18px_rgba(63,46,54,0.24)]"
              />
              {/* Lightweight GPU-composited drag handles */}
              {settings.stickers.map((sticker) => {
                const isDragging = draggingStickerId === sticker.id;
                return (
                  <button
                    key={sticker.id}
                    ref={(el) => {
                      stickerButtonRefs.current[sticker.id] = el;
                    }}
                    type="button"
                    data-testid={`sticker-handle-${sticker.kind}`}
                    aria-label={`Drag ${sticker.kind} sticker`}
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
                      left: `${sticker.x * 100}%`,
                      top: `${sticker.y * 100}%`,
                      transform: 'translate(-50%, -50%)',
                      willChange: isDragging ? 'transform' : 'auto',
                    }}
                    className={`absolute w-11 h-11 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-[#3F2E36] ${
                      isDragging ? 'z-20 scale-105' : ''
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
          {settings.stickers.length > 0 && (
            <p className="text-xs font-medium text-[#7D636F] mt-4">
              Pick a sticker template or drag any sticker smoothly on your strip ♡
            </p>
          )}
        </section>

        {/* Right: Customization Controls & Retake Drawer */}
        <section className="lg:col-span-6 space-y-6">
          <div className="bg-white/95 border border-[#EDE0E4] rounded-[28px] p-6 space-y-6 shadow-[0_16px_38px_-26px_rgba(63,46,54,0.16)]">
            {/* Section Tabs */}
            <div
              role="tablist"
              aria-label="Strip customization panels"
              className="grid grid-cols-3 gap-1 p-1 bg-[#F7EFF1] rounded-full"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'layout'}
                onClick={() => setActiveTab('layout')}
                className={`py-2 px-2 sm:px-3 text-[11px] sm:text-sm font-semibold rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
                  activeTab === 'layout'
                    ? 'bg-white text-[#3F2E36] shadow-sm'
                    : 'text-[#7D636F] hover:text-[#3F2E36]'
                }`}
              >
                <LayoutGrid className="hidden sm:inline w-4 h-4 shrink-0" />
                <span>Layout</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'look'}
                onClick={() => setActiveTab('look')}
                className={`py-2 px-2 sm:px-3 text-[11px] sm:text-sm font-semibold rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
                  activeTab === 'look'
                    ? 'bg-white text-[#3F2E36] shadow-sm'
                    : 'text-[#7D636F] hover:text-[#3F2E36]'
                }`}
              >
                <Palette className="hidden sm:inline w-4 h-4 shrink-0" />
                <span>Filter &amp; Paper</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'stickers'}
                onClick={() => setActiveTab('stickers')}
                className={`py-2 px-2 sm:px-3 text-[11px] sm:text-sm font-semibold rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap min-w-0 ${
                  activeTab === 'stickers'
                    ? 'bg-white text-[#3F2E36] shadow-sm'
                    : 'text-[#7D636F] hover:text-[#3F2E36]'
                }`}
              >
                <Sparkles className="hidden sm:inline w-4 h-4 shrink-0" />
                <span>Stickers &amp; Text</span>
              </button>
            </div>

            {/* Tab 1: Layout */}
            {activeTab === 'layout' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#3F2E36] mb-3">
                    Photostrip Layout
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {LAYOUT_OPTIONS.map((opt) => {
                      const active = settings.layout === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleSelectLayout(opt.id)}
                          className={`btn-cute p-4 rounded-2xl border text-left cursor-pointer ${
                            active
                              ? 'bg-[#3F2E36] text-[#FCF8F4] border-[#3F2E36]'
                              : 'bg-[#FCF8F4] text-[#3F2E36] border-[#EDE0E4] hover:border-[#F494AE]'
                          }`}
                        >
                          <p className="font-semibold text-sm">{opt.label}</p>
                          <p
                            className={`text-xs mt-0.5 ${
                              active ? 'text-[#DFC5D1]' : 'text-[#7D636F]'
                            }`}
                          >
                            {opt.detail}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Metadata toggles */}
                <div className="pt-4 border-t border-[#EDE0E4] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    aria-pressed={settings.showFrameLabels}
                    onClick={() =>
                      updatePartial({ showFrameLabels: !settings.showFrameLabels })
                    }
                    className={`btn-cute px-4 py-3 rounded-2xl border text-left text-sm flex items-center justify-between cursor-pointer ${
                      settings.showFrameLabels
                        ? 'bg-[#FDF7F9] border-[#F494AE] text-[#3F2E36]'
                        : 'bg-[#FCF8F4] border-[#EDE0E4] text-[#7D636F]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <Tag className="w-4 h-4" />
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
                    className={`btn-cute px-4 py-3 rounded-2xl border text-left text-sm flex items-center justify-between cursor-pointer ${
                      settings.showDateStamp
                        ? 'bg-[#F8F5FE] border-[#CFC0FA] text-[#3F2E36]'
                        : 'bg-[#FCF8F4] border-[#EDE0E4] text-[#7D636F]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <Calendar className="w-4 h-4" />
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
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#3F2E36] mb-3">
                    Photo Filter
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(FILTER_PRESETS) as PhotoFilter[]).map((filterId) => {
                      const preset = FILTER_PRESETS[filterId];
                      const active = settings.filter === filterId;
                      return (
                        <button
                          key={filterId}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updatePartial({ filter: filterId })}
                          className={`btn-cute px-4 py-2 rounded-full text-xs sm:text-sm font-medium border cursor-pointer whitespace-nowrap ${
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
                  <h2 className="font-display text-lg font-semibold text-[#3F2E36] mb-3">
                    Photobooth Paper Color
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {(Object.keys(THEME_PALETTES) as FrameTheme[]).map((themeId) => {
                      const pal = THEME_PALETTES[themeId];
                      const active = settings.theme === themeId;
                      return (
                        <button
                          key={themeId}
                          type="button"
                          onClick={() => updatePartial({ theme: themeId })}
                          className={`btn-cute min-w-0 p-2.5 rounded-2xl border flex items-center gap-2.5 text-left cursor-pointer ${
                            active
                              ? 'border-[#3F2E36] bg-[#FDF7F9]'
                              : 'border-[#EDE0E4] bg-[#FCF8F4] hover:border-[#F494AE]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="w-6 h-6 rounded-full shrink-0 border"
                            style={{
                              backgroundColor: pal.background,
                              borderColor: pal.innerBorder,
                            }}
                          />
                          <span className="text-xs font-medium text-[#3F2E36] truncate">
                            {pal.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#EDE0E4]">
                  <h2 className="font-display text-lg font-semibold text-[#3F2E36] mb-3">
                    Cute Frame Pattern
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {FRAME_PATTERNS.map((pat) => {
                      const active = (settings.pattern ?? 'solid') === pat.id;
                      return (
                        <button
                          key={pat.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updatePartial({ pattern: pat.id as FramePattern })}
                          className={`btn-cute p-3 rounded-2xl border text-left cursor-pointer ${
                            active
                              ? 'bg-[#3F2E36] text-[#FCF8F4] border-[#3F2E36]'
                              : 'bg-[#FCF8F4] text-[#3F2E36] border-[#EDE0E4] hover:border-[#F494AE]'
                          }`}
                        >
                          <p className="text-xs sm:text-sm font-semibold truncate">{pat.label}</p>
                          <p
                            className={`text-[11px] truncate ${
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
              <div className="space-y-6">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="strip-header-title"
                      className="block font-display text-lg font-semibold text-[#3F2E36]"
                    >
                      Custom Couple Header (Synced)
                    </label>
                    {settings.headerTitle && (
                      <button
                        type="button"
                        onClick={() => updatePartial({ headerTitle: '' })}
                        className="text-xs font-semibold text-[#9B5E73] hover:underline cursor-pointer shrink-0"
                      >
                        Reset to names
                      </button>
                    )}
                  </div>
                  <input
                    id="strip-header-title"
                    type="text"
                    value={settings.headerTitle ?? ''}
                    maxLength={32}
                    onChange={(e) => updatePartial({ headerTitle: e.target.value })}
                    placeholder={`${nameA} ♡ ${nameB}`}
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FCF8F4] border border-[#E6D5DC] text-sm font-medium text-[#3F2E36] focus:outline-none focus:ring-2 focus:ring-[#F494AE]/40 focus:border-[#F494AE]"
                  />
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {HEADER_PRESETS.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => updatePartial({ headerTitle: sample })}
                        className="px-3 py-1.5 rounded-full bg-[#F6F1FE] hover:bg-[#EAE0FD] text-[11px] font-medium text-[#3F2E36] transition-colors cursor-pointer"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#EDE0E4]">
                  <label
                    htmlFor="strip-caption"
                    className="block font-display text-lg font-semibold text-[#3F2E36] mb-2"
                  >
                    Handwritten Diary Caption
                  </label>
                  <input
                    id="strip-caption"
                    type="text"
                    value={settings.caption}
                    maxLength={48}
                    onChange={(e) => updatePartial({ caption: e.target.value })}
                    placeholder="Write a sweet memory..."
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FCF8F4] border border-[#E6D5DC] text-sm font-medium text-[#3F2E36] focus:outline-none focus:ring-2 focus:ring-[#F494AE]/40 focus:border-[#F494AE]"
                  />
                  {/* Quick Caption Suggestions */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {CAPTION_PRESETS.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => updatePartial({ caption: sample })}
                        className="px-3 py-1.5 rounded-full bg-[#FDF7F9] hover:bg-[#F9E6ED] border border-[#EDE0E4] text-[11px] font-medium text-[#6B515E] transition-colors cursor-pointer"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#EDE0E4] space-y-5">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h2 className="font-display text-lg font-semibold text-[#3F2E36]">
                          Sticker Templates
                        </h2>
                        <p className="text-xs text-[#7D636F]">
                          One-tap cute frames placed neatly around your photos
                        </p>
                      </div>
                      {settings.stickers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate('none')}
                          className="text-xs font-semibold text-[#9B5E73] hover:underline cursor-pointer shrink-0"
                        >
                          Clear all ({settings.stickers.length})
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                            className={`btn-cute p-3 rounded-2xl border text-left cursor-pointer flex items-center gap-2.5 ${
                              selected
                                ? 'bg-[#3F2E36] text-[#FCF8F4] border-[#3F2E36]'
                                : 'bg-[#FCF8F4] text-[#3F2E36] border-[#EDE0E4] hover:border-[#F494AE]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                selected ? 'bg-white/15' : 'bg-white border border-[#EDE0E4]'
                              }`}
                            >
                              {tpl.id === 'none' ? (
                                <span className="text-xs opacity-60">—</span>
                              ) : (
                                <StickerGraphic kind={previewKind} sizePx={22} />
                              )}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs font-semibold truncate">
                                {tpl.label}
                              </span>
                              <span
                                className={`block text-[11px] truncate ${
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

                  <div className="pt-4 border-t border-[#EDE0E4]">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8E7480]">
                        Add Extra Sticker
                      </h3>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {STICKER_CATALOG.map((item) => (
                        <button
                          key={item.kind}
                          type="button"
                          onClick={() => handleAddSticker(item.kind)}
                          className="btn-cute px-2.5 py-2 rounded-full bg-[#FCF8F4] hover:bg-[#FDF7F9] border border-[#EDE0E4] hover:border-[#F494AE] text-xs font-medium text-[#3F2E36] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <StickerGraphic kind={item.kind} sizePx={16} />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {settings.stickers.length > 0 && (
                    <div className="mt-2 space-y-2 max-h-40 overflow-y-auto pr-1">
                      {settings.stickers.map((s, idx) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-2xl bg-[#FDF7F9] border border-[#EDE0E4] text-xs"
                        >
                          <span className="font-medium text-[#3F2E36] capitalize">
                            {idx + 1}. {s.kind} sticker
                          </span>
                          <div className="flex items-center gap-2">
                            <input
                              type="range"
                              aria-label={`Resize ${s.kind} sticker`}
                              min={0.6}
                              max={1.7}
                              step={0.1}
                              value={s.scale}
                              onChange={(e) => {
                                const scale = Number(e.target.value);
                                updatePartial({
                                  stickers: settings.stickers.map((item) =>
                                    item.id === s.id ? { ...item, scale } : item
                                  ),
                                });
                              }}
                              className="w-20 accent-[#FF8FAB]"
                            />
                            <button
                              type="button"
                              aria-label={`Remove ${s.kind} sticker`}
                              onClick={() => handleRemoveSticker(s.id)}
                              className="p-1 text-[#9B5E73] hover:bg-white rounded-full cursor-pointer"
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
          <div className="bg-white/95 border border-[#EDE0E4] rounded-[24px] p-5 space-y-3 shadow-[0_16px_38px_-26px_rgba(63,46,54,0.16)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#3F2E36]">
                Retake Your Side
              </h2>
              <span className="text-xs text-[#7D636F]">
                Re-shoot your {yourRole === 'A' ? 'left' : 'right'} half in any frame
              </span>
            </div>
            <div
              className={`grid gap-3 ${
                session.frameCount === 4 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
              }`}
            >
              {session.frames.map((frame, idx) => {
                if (!frame) return null;
                const myHalf = yourRole === 'A' ? frame.left : frame.right;
                const sideLabel = yourRole === 'A' ? 'Left' : 'Right';
                return (
                  <div
                    key={frame.frameIndex}
                    className="rounded-2xl border border-[#EDE0E4] bg-[#FCF8F4] p-2.5 flex flex-col justify-between gap-2"
                  >
                    <div className="relative aspect-[3/2] rounded-xl overflow-hidden bg-[#FDF2F5] grid grid-cols-2">
                      {frame.left ? (
                        <img
                          src={frame.left.imageDataUrl}
                          alt={`Frame ${idx + 1} left side by ${nameA}`}
                          className="w-full h-full object-cover object-[50%_35%]"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#FDF2F5]" />
                      )}
                      {frame.right ? (
                        <img
                          src={frame.right.imageDataUrl}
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
                        <span className="font-semibold">Frame #{idx + 1}</span>
                        <span className="text-[11px] text-[#7D636F] truncate">
                          {nameA} ♡ {nameB}
                        </span>
                      </div>
                      {myHalf ? (
                        <button
                          type="button"
                          onClick={() => onRequestRetake(idx)}
                          aria-label={`Retake frame ${idx + 1}`}
                          className="btn-cute w-full py-1.5 px-2 rounded-full bg-white hover:bg-[#FDF7F9] border border-[#E6D5DC] text-[11px] font-semibold text-[#3F2E36] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retake {sideLabel}</span>
                        </button>
                      ) : (
                        <p className="py-1.5 text-[11px] text-[#8E7480]">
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
