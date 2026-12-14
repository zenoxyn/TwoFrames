import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  FlipHorizontal2,
  Heart,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  BoothSession,
  EmoteStyle,
  Participant,
  ParticipantRole,
  ReactionKind,
} from '../shared/types';
import {
  areAllFramesCompleted,
  getActiveCaptureState,
  getCompletedFrameCount,
} from '../utils/sessionLogic';
import {
  playCountdownBeep,
  playShutterSound,
  unlockBoothAudio,
} from '../utils/soundEffects';
import { AvatarBadge } from './AvatarBadge';
import { ReactionBar } from './ReactionBar';
import samplePortraitOne from '../assets/images/sample_portrait_one_1796754141182.jpg';
import samplePortraitTwo from '../assets/images/sample_portrait_two_1796754141760.jpg';

interface PhotoboothStudioProps {
  session: BoothSession;
  yourRole: ParticipantRole;
  emoteStyle?: EmoteStyle;
  onSetActivity: (activity: Participant['activity']) => void;
  onSendReaction: (kind: ReactionKind) => void;
  onSubmitHalfShot: (frameIndex: number, imageDataUrl: string) => void;
  onAdvanceFrame: () => void;
  onRequestRetake: (frameIndex: number) => void;
  onReturnToStudio: () => void;
}

export const PhotoboothStudio: React.FC<PhotoboothStudioProps> = ({
  session,
  yourRole,
  emoteStyle = 'kawaii',
  onSetActivity,
  onSendReaction,
  onSubmitHalfShot,
  onAdvanceFrame,
  onRequestRetake,
  onReturnToStudio,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraStatus, setCameraStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [mirrorCamera, setMirrorCamera] = useState(true);
  const [useStudioSample, setUseStudioSample] = useState(false);

  const [countdown, setCountdown] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const captureState = getActiveCaptureState(session);
  const activeFrameIndex = captureState?.frameIndex ?? session.activeFrameIndex;
  const activeFrame = session.frames[activeFrameIndex];
  const isFrameCompleted = Boolean(captureState?.frameCompleted);
  const activeTurnRole = captureState?.role ?? null;
  const isMyTurn = Boolean(!isFrameCompleted && activeTurnRole === yourRole);

  const completedCount = getCompletedFrameCount(session);
  const allCompleted = areAllFramesCompleted(session);

  const partnerRole: ParticipantRole = yourRole === 'A' ? 'B' : 'A';
  const partner = session.participants[partnerRole];
  const me = session.participants[yourRole];
  const partnerA = session.participants.A;
  const partnerB = session.participants.B;
  const activeParticipant = activeTurnRole ? session.participants[activeTurnRole] : null;

  const samplePortraitUrl =
    yourRole === 'A' ? samplePortraitOne : samplePortraitTwo;

  const startWebcam = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus('unavailable');
      setCameraError('This browser does not support camera access.');
      return;
    }

    setCameraStatus('loading');
    setCameraError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 960 },
          height: { ideal: 1280 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraStatus('ready');
      setUseStudioSample(false);
    } catch (err) {
      setCameraStatus('unavailable');
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission denied. Allow access or use an upload/studio portrait.'
          : 'No webcam detected here. Upload a cute photo or use the studio sample camera!';
      setCameraError(msg);
    }
  }, []);

  useEffect(() => {
    startWebcam();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [startWebcam]);

  useEffect(() => {
    if (videoRef.current && streamRef.current && !previewDataUrl && cameraStatus === 'ready' && isMyTurn) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [previewDataUrl, cameraStatus, isMyTurn]);

  useEffect(() => {
    setPreviewDataUrl(null);
    setCountdown(null);
    setIsSubmitting(false);
  }, [activeFrameIndex, activeTurnRole, session.retakeTarget?.frameIndex, session.retakeTarget?.role]);

  // Capture at 3:4 portrait aspect ratio (540x720) to match each 50% split-frame half
  const captureHalfShotImage = useCallback(async () => {
    const canvas = document.createElement('canvas');
    const targetW = 540;
    const targetH = 720;
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (cameraStatus === 'ready' && !useStudioSample && videoRef.current && videoRef.current.videoWidth > 0) {
      const video = videoRef.current;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const targetAspect = targetW / targetH;
      const videoAspect = vw / vh;

      let sx = 0;
      let sy = 0;
      let sw = vw;
      let sh = vh;
      if (videoAspect > targetAspect) {
        sw = vh * targetAspect;
        sx = (vw - sw) / 2;
      } else {
        sh = vw / targetAspect;
        sy = Math.max(0, (vh - sh) * 0.35);
      }

      ctx.save();
      if (mirrorCamera) {
        ctx.translate(targetW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);
      ctx.restore();
      setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.9));
      return;
    }

    await new Promise<void>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const iw = img.width;
        const ih = img.height;
        const targetAspect = targetW / targetH;
        const imgAspect = iw / ih;
        let sx = 0;
        let sy = 0;
        let sw = iw;
        let sh = ih;
        if (imgAspect > targetAspect) {
          sw = ih * targetAspect;
          sx = (iw - sw) / 2;
        } else {
          sh = iw / targetAspect;
          sy = Math.max(0, (ih - sh) * 0.35);
        }
        ctx.save();
        if (mirrorCamera) {
          ctx.translate(targetW, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        ctx.restore();
        setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.9));
        resolve();
      };
      img.onerror = () => {
        const grad = ctx.createLinearGradient(0, 0, targetW, targetH);
        grad.addColorStop(0, yourRole === 'A' ? '#FFC2D1' : '#DCCBFF');
        grad.addColorStop(1, '#FCF8F4');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.fillStyle = '#3F2E36';
        ctx.font = '600 36px "Fraunces", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(me?.name || `Partner ${yourRole}`, targetW / 2, targetH / 2);
        setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.9));
        resolve();
      };
      img.src = samplePortraitUrl;
    });
  }, [cameraStatus, me?.name, mirrorCamera, samplePortraitUrl, useStudioSample, yourRole]);

  const handleStartCountdown = () => {
    if (!isMyTurn || countdown !== null) return;
    unlockBoothAudio();
    setPreviewDataUrl(null);
    setCountdown(3);
    onSetActivity('countdown');
  };

  useEffect(() => {
    if (!isFlashing) return;
    const flashTimer = window.setTimeout(() => setIsFlashing(false), 580);
    return () => window.clearTimeout(flashTimer);
  }, [isFlashing]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown > 0) {
      playCountdownBeep(countdown);
      const timer = window.setTimeout(() => {
        setCountdown((prev) => (prev !== null ? prev - 1 : null));
      }, 900);
      return () => window.clearTimeout(timer);
    }

    setCountdown(null);
    setIsFlashing(true);
    playShutterSound();
    captureHalfShotImage().then(() => {
      onSetActivity('reviewing');
    });
  }, [captureHalfShotImage, countdown, onSetActivity]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const targetW = 540;
        const targetH = 720;
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const targetAspect = targetW / targetH;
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
          sy = Math.max(0, (img.height - sh) * 0.35);
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.9));
        onSetActivity('reviewing');
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRetakePreview = () => {
    setPreviewDataUrl(null);
    onSetActivity('ready');
  };

  const handleConfirmPhoto = () => {
    if (!previewDataUrl || !isMyTurn || isSubmitting) return;
    setIsSubmitting(true);
    onSubmitHalfShot(activeFrameIndex, previewDataUrl);
  };

  const partnerActivityText =
    partner?.connected === false
      ? 'Reconnecting...'
      : partner?.activity === 'countdown'
        ? '3-2-1 posing!'
        : partner?.activity === 'reviewing'
          ? 'Checking their cute shot...'
          : 'Connected & watching ♡';

  const renderSplitHalf = (sideRole: ParticipantRole) => {
    const isLeft = sideRole === 'A';
    const sideLabel = isLeft ? 'LEFT' : 'RIGHT';
    const owner = isLeft ? partnerA : partnerB;
    const savedShot = isLeft ? activeFrame?.left : activeFrame?.right;
    const isRetakingThisSide =
      session.retakeTarget?.frameIndex === activeFrameIndex &&
      session.retakeTarget?.role === sideRole;
    const isTurnForThisSide = !isFrameCompleted && activeTurnRole === sideRole;
    const isMeOnThisSide = yourRole === sideRole;

    // 1. Confirmed half-shot
    if (savedShot && !isRetakingThisSide) {
      return (
        <div
          data-testid={`split-half-${sideLabel.toLowerCase()}`}
          className="relative w-full h-full overflow-hidden bg-[#3F2E36]"
        >
          <img
            src={savedShot.imageDataUrl}
            alt={`${owner?.name ?? `Partner ${sideRole}`} (${sideLabel})`}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 px-3.5 py-2.5 bg-gradient-to-t from-[#3F2E36]/75 to-transparent flex items-center justify-between text-[#FCF8F4] text-xs font-medium">
            <span className="truncate">
              {savedShot.authorName}
              {isMeOnThisSide ? ' (You)' : ''}
            </span>
            <span className="text-[10px] tracking-wider opacity-85">{sideLabel}</span>
          </div>
        </div>
      );
    }

    // 2. Active camera / preview when it is YOUR turn on this side
    if (isTurnForThisSide && isMeOnThisSide) {
      return (
        <div
          data-testid={`split-half-${sideLabel.toLowerCase()}`}
          className="relative w-full h-full overflow-hidden bg-[#3F2E36]"
        >
          {previewDataUrl ? (
            <img
              src={previewDataUrl}
              alt={`Your ${sideLabel.toLowerCase()} half preview`}
              className="w-full h-full object-cover"
            />
          ) : cameraStatus === 'ready' && !useStudioSample ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${mirrorCamera ? '-scale-x-100' : ''}`}
            />
          ) : useStudioSample ? (
            <img
              src={samplePortraitUrl}
              alt="Studio sample camera view"
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover ${mirrorCamera ? '-scale-x-100' : ''}`}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-[#3F2E36] text-[#FCF8F4]">
              <div className="w-11 h-11 rounded-2xl bg-[#FF8FAB]/15 border border-[#FFC2D1]/35 flex items-center justify-center mb-2.5">
                <Camera className="w-5 h-5 text-[#FFC2D1]" />
              </div>
              <p className="font-display text-base sm:text-lg font-semibold">
                {cameraStatus === 'loading' ? 'Starting camera...' : 'Camera unavailable'}
              </p>
              {cameraError && (
                <p className="text-[11px] sm:text-xs text-[#F5DCE4] max-w-[210px] mt-1 leading-relaxed">
                  {cameraError}
                </p>
              )}
              {cameraStatus === 'unavailable' && (
                <div className="mt-3.5 flex flex-col items-stretch gap-2 w-full max-w-[195px]">
                  <button
                    type="button"
                    onClick={() => startWebcam()}
                    className="px-3 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Webcam</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-2 rounded-full bg-[#FCF8F4] text-[#3F2E36] hover:bg-[#FFC2D1] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Upload Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseStudioSample(true)}
                    className="px-3 py-2 rounded-full bg-[#FF8FAB] hover:bg-[#F5799A] text-[#3F2E36] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Use Studio Portrait</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Countdown 3, 2, 1 pop overlay */}
          {countdown !== null && countdown > 0 && (
            <div
              aria-live="assertive"
              className="absolute inset-0 bg-[#3F2E36]/35 flex flex-col items-center justify-center pointer-events-none"
            >
              <span
                key={countdown}
                className="animate-countdown-pop font-display text-7xl sm:text-8xl font-semibold text-[#FCF8F4] drop-shadow-[0_6px_24px_rgba(63,46,54,0.55)] tabular-nums"
              >
                {countdown}
              </span>
              <p className="text-xs sm:text-sm font-medium text-[#FCF8F4] mt-1.5">
                Cute pose ready! ♡
              </p>
            </div>
          )}

          {/* Soft Camera Flash */}
          {isFlashing && (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[#FCF8F4] pointer-events-none animate-camera-flash"
            />
          )}

          {/* Subtle corner label */}
          <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-[#3F2E36]/75 text-[#FCF8F4] text-[11px] font-medium backdrop-blur-sm">
            Your Side · {sideLabel}
          </div>

          {!previewDataUrl && (cameraStatus === 'ready' || useStudioSample) && (
            <div className="absolute top-3 right-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMirrorCamera((v) => !v)}
                aria-label="Mirror camera preview"
                className="p-2 sm:px-3 sm:py-1.5 rounded-full bg-[#3F2E36]/75 hover:bg-[#3F2E36] text-[#FCF8F4] text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-sm transition cursor-pointer"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{mirrorCamera ? 'Mirrored' : 'Normal'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload a photo instead of webcam"
                className="p-2 sm:px-3 sm:py-1.5 rounded-full bg-[#3F2E36]/75 hover:bg-[#3F2E36] text-[#FCF8F4] text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-sm transition cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Upload</span>
              </button>
            </div>
          )}
        </div>
      );
    }

    // 3. Empty side waiting for partner
    return (
      <div
        data-testid={`split-half-${sideLabel.toLowerCase()}`}
        className="relative w-full h-full flex flex-col items-center justify-center p-4 text-center bg-[#FDF7F9] text-[#3F2E36]"
      >
        {owner && (
          <AvatarBadge
            avatar={owner.avatar}
            avatarIcon={owner.avatarIcon}
            emoteStyle={owner.emoteStyle ?? emoteStyle}
            name={owner.name}
            size="md"
          />
        )}
        <p className="font-display text-base sm:text-lg font-semibold mt-3 truncate max-w-full">
          {isTurnForThisSide
            ? `${owner?.name ?? `Partner ${sideRole}`}'s turn`
            : isMeOnThisSide
              ? 'Your turn is next ♡'
              : 'Waiting for Partner'}
        </p>
        <p className="text-xs text-[#7D636F] mt-1 max-w-[190px] leading-relaxed">
          {isTurnForThisSide
            ? partner?.activity === 'countdown'
              ? '3-2-1 posing...'
              : partner?.activity === 'reviewing'
                ? 'Checking their photo...'
                : 'Striking a cute pose...'
            : isMeOnThisSide
              ? `You fill the ${sideLabel.toLowerCase()} side right after ${partner?.name ?? 'your partner'}.`
              : `${owner?.name ?? `Partner ${sideRole}`} will fill the ${sideLabel.toLowerCase()} side.`}
        </p>
        <span className="mt-3 text-[10px] font-semibold tracking-[0.14em] text-[#9B5E73]">
          {sideLabel} HALF
        </span>
      </div>
    );
  };

  return (
    <main className="max-w-6xl mx-auto px-5 sm:px-8 py-6 sm:py-8 animate-page-in">
      {/* Top Minimalist Status Bar with Heart Progress */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/95 border border-[#EDE0E4] rounded-2xl px-5 py-3.5 shadow-[0_12px_30px_-24px_rgba(63,46,54,0.18)]">
        <div className="flex items-center gap-3.5 min-w-0">
          {activeParticipant ? (
            <AvatarBadge
              avatar={activeParticipant.avatar}
              avatarIcon={activeParticipant.avatarIcon}
              emoteStyle={activeParticipant.emoteStyle ?? emoteStyle}
              name={activeParticipant.name}
              size="sm"
            />
          ) : (
            me && (
              <AvatarBadge
                avatar={me.avatar}
                avatarIcon={me.avatarIcon}
                emoteStyle={me.emoteStyle ?? emoteStyle}
                name={me.name}
                size="sm"
              />
            )
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9B5E73]">
                Frame {activeFrameIndex + 1} of {session.frameCount} · 50:50 Split Booth
                {captureState?.isRetake ? ' · Retake' : ''}
              </p>
              {/* Hearts Progress Indicator */}
              <div
                aria-label={`Progress: ${completedCount} of ${session.frameCount} frames completed`}
                className="flex items-center gap-1"
              >
                {session.frames.map((f, idx) => {
                  const isCurrent = idx === activeFrameIndex && !f.completed;
                  return (
                    <Heart
                      key={f.frameIndex}
                      className={`w-3.5 h-3.5 transition-transform ${
                        f.completed
                          ? 'text-[#FF8FAB] fill-[#FF8FAB] scale-105'
                          : isCurrent
                            ? 'text-[#FF8FAB] fill-[#FFC2D1]/50 animate-heart-soft'
                            : 'text-[#DFC4CE]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#3F2E36] truncate mt-0.5">
              {isFrameCompleted
                ? `Frame ${activeFrameIndex + 1} complete — side by side`
                : isMyTurn
                  ? `Your turn (${yourRole === 'A' ? 'Left' : 'Right'} side), ${me?.name ?? 'You'}`
                  : `Waiting for ${activeParticipant?.name ?? 'Partner'} (${activeTurnRole === 'A' ? 'Left' : 'Right'} side)`}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs sm:text-sm font-medium text-[#7D636F] shrink-0">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full ${
                partner?.connected ? 'bg-[#489B6E]' : 'bg-[#E39D4D]'
              }`}
            />
            <span>
              {partner?.name ?? 'Partner'}: {partnerActivityText}
            </span>
          </div>
          {allCompleted && !isFrameCompleted && (
            <button
              type="button"
              onClick={onReturnToStudio}
              className="btn-cute px-4 py-2 rounded-full bg-[#3F2E36] text-[#FCF8F4] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Open Photo Strip</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Korean Photobooth Mat (Left A | Right B) + Live Shared Strip Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <section className="lg:col-span-8 space-y-4">
          {/* Clean gallery mat around the split-frame stage */}
          <div className="relative rounded-[28px] bg-white border border-[#EDE0E4] p-2.5 sm:p-3.5 shadow-[0_22px_50px_-28px_rgba(63,46,54,0.22)]">
            <div
              data-testid="split-frame-stage"
              className="relative aspect-[4/3] sm:aspect-[3/2] w-full rounded-[20px] overflow-hidden bg-[#3F2E36] grid grid-cols-2"
            >
              {renderSplitHalf('A')}
              {renderSplitHalf('B')}

              {/* Subtle photobooth center divider */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-px bg-white/75"
              />
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />

          {/* Capture / Retake / Confirm / Continue Bar */}
          <div className="bg-white/95 border border-[#EDE0E4] rounded-2xl p-4 sm:px-5 flex flex-wrap items-center justify-between gap-4">
            {isFrameCompleted ? (
              <>
                <p className="text-sm text-[#6B515E]">
                  Both sides of Frame {activeFrameIndex + 1} are combined together ♡
                </p>
                <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => onRequestRetake(activeFrameIndex)}
                    className="btn-cute px-4 py-2.5 rounded-full bg-[#FCF8F4] hover:bg-[#FDF7F9] border border-[#E6D5DC] text-sm font-medium text-[#3F2E36] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Retake My Side</span>
                  </button>
                  <button
                    type="button"
                    onClick={onAdvanceFrame}
                    className="btn-cute px-6 py-2.5 rounded-full bg-[#FF8FAB] hover:bg-[#F5799A] text-sm font-semibold text-[#3F2E36] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-[0_10px_22px_-10px_rgba(255,143,171,0.85)]"
                  >
                    <span>
                      {allCompleted
                        ? 'Finish & Open Strip Studio ♡'
                        : `Continue to Frame ${activeFrameIndex + 2}`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : previewDataUrl ? (
              <>
                <p className="text-sm text-[#6B515E]">
                  Keep your {yourRole === 'A' ? 'left' : 'right'} side for Frame {activeFrameIndex + 1}?
                </p>
                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={handleRetakePreview}
                    disabled={isSubmitting}
                    className="btn-cute px-4 py-2.5 rounded-full bg-[#FCF8F4] hover:bg-[#FDF7F9] border border-[#E6D5DC] text-sm font-medium text-[#3F2E36] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Retake</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmPhoto}
                    disabled={isSubmitting}
                    className="btn-cute px-6 py-2.5 rounded-full bg-[#3F2E36] hover:bg-[#523E48] text-sm font-semibold text-[#FCF8F4] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{isSubmitting ? 'Saving...' : 'Confirm Photo'}</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-[#7D636F]">
                  {isMyTurn
                    ? `Tap the shutter to snap your ${yourRole === 'A' ? 'left' : 'right'} side (3s countdown).`
                    : `${activeParticipant?.name ?? 'Your partner'} is posing for the ${activeTurnRole === 'A' ? 'left' : 'right'} side of Frame ${activeFrameIndex + 1}.`}
                </p>
                <button
                  type="button"
                  disabled={!isMyTurn || countdown !== null || (cameraStatus !== 'ready' && !useStudioSample)}
                  onClick={handleStartCountdown}
                  className="btn-cute ml-auto px-6 py-2.5 rounded-full bg-[#FF8FAB] hover:bg-[#F5799A] disabled:bg-[#EDE0E4] disabled:text-[#8E7480] text-[#3F2E36] text-sm font-semibold inline-flex items-center gap-2.5 cursor-pointer whitespace-nowrap shadow-[0_10px_22px_-10px_rgba(255,143,171,0.85)] disabled:shadow-none"
                >
                  <span className="w-6 h-6 rounded-full bg-white/80 flex items-center justify-center">
                    <Camera className="w-3.5 h-3.5 text-[#3F2E36]" />
                  </span>
                  <span>
                    {countdown !== null
                      ? `Taking in ${countdown}...`
                      : `Capture ${yourRole === 'A' ? 'Left' : 'Right'} Side`}
                  </span>
                </button>
              </>
            )}
          </div>

          <div className="flex justify-center sm:justify-start">
            <ReactionBar
              onSendReaction={onSendReaction}
              emoteStyle={me?.emoteStyle ?? emoteStyle}
            />
          </div>
        </section>

        {/* Right: Live Shared Split-Frame Strip Progress */}
        <aside className="lg:col-span-4 bg-white/95 border border-[#EDE0E4] rounded-[24px] p-5 space-y-4 shadow-[0_16px_38px_-26px_rgba(63,46,54,0.16)]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#3F2E36]">
              Live Shared Strip ♡
            </h2>
            <span className="text-xs font-semibold text-[#9B5E73] tabular-nums">
              {completedCount}/{session.frameCount} done
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
            {session.frames.map((frame, idx) => {
              const isActive = activeFrameIndex === idx;
              const myHalfSaved = yourRole === 'A' ? Boolean(frame.left) : Boolean(frame.right);

              return (
                <div
                  key={idx}
                  className={`rounded-2xl border p-2.5 transition-colors ${
                    isActive
                      ? 'border-[#F494AE] bg-[#FDF7F9]'
                      : 'border-[#EDE0E4] bg-[#FCF8F4]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2 px-1">
                    <span className="text-xs font-semibold text-[#3F2E36] truncate inline-flex items-center gap-1.5">
                      <Heart
                        className={`w-3 h-3 shrink-0 ${
                          frame.completed
                            ? 'text-[#FF8FAB] fill-[#FF8FAB]'
                            : 'text-[#DFC4CE]'
                        }`}
                      />
                      <span>
                        Frame {idx + 1} · {frame.completed ? 'Done' : isActive ? 'Posing' : 'Next'}
                      </span>
                    </span>
                    {myHalfSaved && (
                      <button
                        type="button"
                        onClick={() => onRequestRetake(idx)}
                        className="text-[11px] font-semibold text-[#9B5E73] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retake</span>
                      </button>
                    )}
                  </div>

                  {/* Unified 50:50 split thumbnail */}
                  <div className="relative aspect-[3/2] w-full rounded-xl overflow-hidden bg-[#F9EEF2] grid grid-cols-2">
                    <div className="w-full h-full overflow-hidden flex items-center justify-center bg-[#FDF2F5]">
                      {frame.left ? (
                        <img
                          src={frame.left.imageDataUrl}
                          alt={`Frame ${idx + 1} left by ${frame.left.authorName}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[10px] font-medium text-[#8E7480] px-1 text-center">
                          {partnerA?.name ?? 'A'}
                        </span>
                      )}
                    </div>
                    <div className="w-full h-full overflow-hidden flex items-center justify-center bg-[#F6F1FE]">
                      {frame.right ? (
                        <img
                          src={frame.right.imageDataUrl}
                          alt={`Frame ${idx + 1} right by ${frame.right.authorName}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[10px] font-medium text-[#8E7480] px-1 text-center">
                          {partnerB?.name ?? 'B'}
                        </span>
                      )}
                    </div>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-px bg-white/80"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </main>
  );
};
