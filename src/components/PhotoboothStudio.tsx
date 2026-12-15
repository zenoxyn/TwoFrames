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

// Capture at 3:4 portrait aspect ratio (540x720) to match each 50% split-frame half.
const TARGET_W = 540;
const TARGET_H = 720;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const COUNTDOWN_STEP_MS = 900;

type CaptureContext = {
  token: number;
  frameIndex: number;
  role: ParticipantRole | null;
};

function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // ignore stop failures
    }
  });
}

function mapCameraError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError') {
    return (
      'Camera permission was denied. To allow it: click the camera/site icon in your browser address bar, ' +
      'choose Allow for this site, then tap Retry Webcam. You can also upload a photo or use the studio portrait.'
    );
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No webcam was found on this device. You can upload a photo or use the studio portrait instead.';
  }
  if (name === 'NotReadableError') {
    return (
      'Your camera seems to be in use by another app. Close other apps using the camera (video calls, other tabs), ' +
      'then tap Retry Webcam. You can also upload a photo or use the studio portrait.'
    );
  }
  return 'Could not start the camera. Check your browser permissions and tap Retry Webcam, or upload a photo / use the studio portrait.';
}

/** Shared crop+draw used for webcam video, the studio sample, and uploads. */
function drawCroppedToDataUrl(
  source: HTMLVideoElement | HTMLImageElement,
  mirror: boolean
): string | null {
  const isVideo = source instanceof HTMLVideoElement;
  const sourceW = isVideo ? source.videoWidth : source.naturalWidth || source.width;
  const sourceH = isVideo ? source.videoHeight : source.naturalHeight || source.height;
  if (!sourceW || !sourceH) return null;

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_W;
  canvas.height = TARGET_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const targetAspect = TARGET_W / TARGET_H;
  const sourceAspect = sourceW / sourceH;
  let sx = 0;
  let sy = 0;
  let sw = sourceW;
  let sh = sourceH;
  if (sourceAspect > targetAspect) {
    sw = sourceH * targetAspect;
    sx = (sourceW - sw) / 2;
  } else {
    sh = sourceW / targetAspect;
    sy = Math.max(0, (sourceH - sh) * 0.35);
  }

  ctx.save();
  if (mirror) {
    ctx.translate(TARGET_W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, TARGET_W, TARGET_H);
  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.9);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

interface PhotoboothStudioProps {
  session: BoothSession;
  yourRole: ParticipantRole;
  emoteStyle?: EmoteStyle;
  onSetActivity: (activity: Participant['activity']) => Promise<boolean> | boolean | void;
  onSendReaction: (kind: ReactionKind) => Promise<boolean> | boolean | void;
  onSubmitHalfShot: (
    frameIndex: number,
    imageDataUrl: string
  ) => Promise<boolean> | boolean | void;
  onAdvanceFrame: () => Promise<boolean> | boolean | void;
  onRequestRetake: (frameIndex: number) => Promise<boolean> | boolean | void;
  onReturnToStudio: () => Promise<boolean> | boolean | void;
  socketReady?: boolean;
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
  socketReady = true,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraGenerationRef = useRef(0);
  const mountedRef = useRef(true);
  const captureTokenRef = useRef(0);
  const captureContextRef = useRef<CaptureContext | null>(null);
  const countdownDeadlineRef = useRef<number | null>(null);
  const beepedStepsRef = useRef(new Set<number>());
  const finishedCaptureTokenRef = useRef<number | null>(null);
  const activeFrameIndexRef = useRef(0);
  const activeTurnRoleRef = useRef<ParticipantRole | null>(null);
  const pendingActionRef = useRef<string | null>(null);
  const pendingTimerRef = useRef<number | null>(null);

  const [cameraStatus, setCameraStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [mirrorCamera, setMirrorCamera] = useState(true);
  const [useStudioSample, setUseStudioSample] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  const [countdown, setCountdown] = useState<number | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);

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

  useEffect(() => {
    activeFrameIndexRef.current = activeFrameIndex;
    activeTurnRoleRef.current = activeTurnRole;
  }, [activeFrameIndex, activeTurnRole]);

  const stopCamera = useCallback(() => {
    // Invalidate any in-flight getUserMedia before stopping tracks so a
    // late-resolving stream (or a track 'ended' event from our own stop)
    // can never resurrect the camera.
    cameraGenerationRef.current += 1;
    if (streamRef.current) {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // ignore detach failures
      }
    }
  }, []);

  const startWebcam = useCallback(async () => {
    const generation = cameraGenerationRef.current + 1;
    cameraGenerationRef.current = generation;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (generation !== cameraGenerationRef.current || !mountedRef.current) return;
      setCameraStatus('unavailable');
      setCameraError('This browser does not support camera access. You can upload a photo or use the studio portrait.');
      return;
    }

    // Stop the previous stream before acquiring a new one.
    if (streamRef.current) {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    }

    if (mountedRef.current) {
      setCameraStatus('loading');
      setCameraError(null);
      setUseStudioSample(false);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 960 },
          height: { ideal: 1280 },
        },
        audio: false,
      });

      // Superseded or unmounted while awaiting: kill the late stream's
      // tracks immediately (camera light off) and never touch state.
      if (generation !== cameraGenerationRef.current || !mountedRef.current) {
        stopMediaStream(stream);
        return;
      }

      streamRef.current = stream;
      stream.getTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          if (generation !== cameraGenerationRef.current || streamRef.current !== stream) return;
          streamRef.current = null;
          if (videoRef.current) {
            try {
              videoRef.current.srcObject = null;
            } catch {
              // ignore detach failures
            }
          }
          setCameraStatus('unavailable');
          setCameraError('Your camera was disconnected. Tap Retry Webcam, upload a photo, or use the studio portrait.');
        });
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      if (generation !== cameraGenerationRef.current || !mountedRef.current) {
        if (streamRef.current === stream) streamRef.current = null;
        stopMediaStream(stream);
        return;
      }

      setCameraStatus('ready');
      setUseStudioSample(false);
    } catch (err) {
      if (generation !== cameraGenerationRef.current || !mountedRef.current) return;
      setCameraStatus('unavailable');
      setCameraError(mapCameraError(err));
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void startWebcam();
    return () => {
      mountedRef.current = false;
      cameraGenerationRef.current += 1;
      captureTokenRef.current += 1;
      if (pendingTimerRef.current !== null) window.clearTimeout(pendingTimerRef.current);
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    };
  }, [startWebcam]);

  useEffect(() => {
    if (
      videoRef.current &&
      streamRef.current &&
      !previewDataUrl &&
      !useStudioSample &&
      cameraStatus === 'ready' &&
      isMyTurn
    ) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [previewDataUrl, cameraStatus, isMyTurn, useStudioSample]);

  const clearPendingAction = useCallback(() => {
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
    pendingActionRef.current = null;
    setPendingAction(null);
  }, []);

  const beginPendingAction = useCallback(
    (key: string, onTimeout?: () => void): boolean => {
      if (pendingActionRef.current) return false;
      pendingActionRef.current = key;
      setPendingAction(key);
      if (pendingTimerRef.current !== null) window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = window.setTimeout(() => {
        pendingTimerRef.current = null;
        if (pendingActionRef.current === key) {
          pendingActionRef.current = null;
          setPendingAction(null);
        }
        onTimeout?.();
      }, 1500);
      return true;
    },
    []
  );

  // A fresh session broadcast is the ack we were waiting for.
  useEffect(() => {
    clearPendingAction();
  }, [session, clearPendingAction]);

  useEffect(() => {
    // Invalidate any in-flight capture/upload for the previous turn.
    captureTokenRef.current += 1;
    countdownDeadlineRef.current = null;
    beepedStepsRef.current.clear();
    finishedCaptureTokenRef.current = null;
    setPreviewDataUrl(null);
    setCountdown(null);
    setIsCapturing(false);
    setIsSubmitting(false);
    setCaptureError(null);
  }, [activeFrameIndex, activeTurnRole, session.retakeTarget?.frameIndex, session.retakeTarget?.role]);

  useEffect(() => {
    if (!previewDataUrl) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [previewDataUrl]);

  const isCurrentCaptureContext = useCallback((context: CaptureContext): boolean => {
    return (
      mountedRef.current &&
      context.token === captureTokenRef.current &&
      context.frameIndex === activeFrameIndexRef.current &&
      context.role === activeTurnRoleRef.current
    );
  }, []);

  const handleUseStudioSample = useCallback(() => {
    stopCamera();
    setUseStudioSample(true);
    setCameraStatus('unavailable');
    setCameraError(null);
    setCaptureError(null);
  }, [stopCamera]);

  const handleUseWebcam = useCallback(() => {
    setUseStudioSample(false);
    setCaptureError(null);
    void startWebcam();
  }, [startWebcam]);

  const handlePickUpload = useCallback(() => {
    stopCamera();
    setUseStudioSample(false);
    setCameraStatus('unavailable');
    setCameraError(null);
    fileInputRef.current?.click();
  }, [stopCamera]);

  /**
   * Fail-closed capture: returns a data URL or null. In camera mode a
   * not-ready video is an error — never a sample/gradient fallback. The
   * sample portrait is used only when the user explicitly chose sample mode.
   * Callers validate the capture context before applying the result.
   */
  const captureHalfShotImage = useCallback(
    async (context: CaptureContext): Promise<string | null> => {
      if (useStudioSample) {
        try {
          const img = await loadImage(samplePortraitUrl);
          const dataUrl = drawCroppedToDataUrl(img, mirrorCamera);
          if (!dataUrl && isCurrentCaptureContext(context)) {
            setCaptureError('The studio portrait could not be captured. Try again or use your webcam.');
          }
          return dataUrl;
        } catch {
          if (isCurrentCaptureContext(context)) {
            setCaptureError('The studio portrait could not be loaded. Try again or use your webcam.');
          }
          return null;
        }
      }

      const video = videoRef.current;
      if (
        cameraStatus !== 'ready' ||
        !video ||
        video.videoWidth === 0 ||
        video.videoHeight === 0 ||
        video.readyState < 2
      ) {
        if (isCurrentCaptureContext(context)) {
          const message =
            'Camera is not ready yet. Wait for the preview, tap Retry Webcam, upload a photo, or use the studio portrait.';
          setCameraStatus('unavailable');
          setCameraError(message);
          setCaptureError(message);
        }
        return null;
      }

      const dataUrl = drawCroppedToDataUrl(video, mirrorCamera);
      if (!dataUrl && isCurrentCaptureContext(context)) {
        const message = 'Could not capture from your camera. Tap Retry Webcam, upload a photo, or use the studio portrait.';
        setCameraStatus('unavailable');
        setCameraError(message);
        setCaptureError(message);
      }
      return dataUrl;
    },
    [cameraStatus, mirrorCamera, samplePortraitUrl, useStudioSample, isCurrentCaptureContext]
  );

  const handleStartCountdown = () => {
    if (!isMyTurn || countdown !== null || isCapturing || pendingActionRef.current) return;
    unlockBoothAudio();
    setPreviewDataUrl(null);
    setCaptureError(null);
    const token = captureTokenRef.current + 1;
    captureTokenRef.current = token;
    captureContextRef.current = { token, frameIndex: activeFrameIndex, role: activeTurnRole };
    countdownDeadlineRef.current = Date.now() + COUNTDOWN_STEP_MS * 3;
    beepedStepsRef.current.clear();
    finishedCaptureTokenRef.current = null;
    setIsCapturing(true);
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
      if (!beepedStepsRef.current.has(countdown)) {
        beepedStepsRef.current.add(countdown);
        playCountdownBeep(countdown);
      }
      // Deadline-based step: however often this effect re-runs, the next
      // tick lands on the original 900ms grid and beeps never replay.
      const deadline = countdownDeadlineRef.current;
      let delay = COUNTDOWN_STEP_MS;
      if (deadline !== null) {
        const remaining = deadline - Date.now();
        delay = Math.min(
          COUNTDOWN_STEP_MS,
          Math.max(50, remaining - (countdown - 1) * COUNTDOWN_STEP_MS)
        );
      }
      const timer = window.setTimeout(() => {
        setCountdown((prev) => (prev !== null ? prev - 1 : null));
      }, delay);
      return () => window.clearTimeout(timer);
    }

    // countdown === 0: finish exactly once per capture token. isCapturing
    // stays true until the async capture below settles.
    const context = captureContextRef.current;
    if (!context) {
      setCountdown(null);
      setIsCapturing(false);
      return;
    }
    if (finishedCaptureTokenRef.current === context.token) return;
    finishedCaptureTokenRef.current = context.token;

    setCountdown(null);
    setIsFlashing(true);
    playShutterSound();
    void (async () => {
      try {
        const dataUrl = await captureHalfShotImage(context);
        if (!dataUrl) return;
        // Stale capture (turn changed / superseded): discard silently.
        if (!isCurrentCaptureContext(context)) return;
        setPreviewDataUrl(dataUrl);
        setCaptureError(null);
        onSetActivity('reviewing');
      } finally {
        if (captureTokenRef.current === context.token) {
          setIsCapturing(false);
          countdownDeadlineRef.current = null;
          beepedStepsRef.current.clear();
        }
      }
    })();
  }, [captureHalfShotImage, countdown, isCurrentCaptureContext, onSetActivity]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCaptureError('Please choose an image file for your half of the frame.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setCaptureError('That image is too large — please choose one under 10 MB.');
      e.target.value = '';
      return;
    }

    setCaptureError(null);
    const token = captureTokenRef.current + 1;
    captureTokenRef.current = token;
    const context: CaptureContext = {
      token,
      frameIndex: activeFrameIndexRef.current,
      role: activeTurnRoleRef.current,
    };
    captureContextRef.current = context;

    const reader = new FileReader();
    reader.onerror = () => {
      if (!isCurrentCaptureContext(context)) return;
      setCaptureError('Could not read that file. Please try a different image.');
    };
    reader.onload = () => {
      if (!isCurrentCaptureContext(context)) return;
      if (typeof reader.result !== 'string') {
        setCaptureError('Could not read that file. Please try a different image.');
        return;
      }
      const img = new Image();
      img.onerror = () => {
        if (!isCurrentCaptureContext(context)) return;
        setCaptureError('That image could not be loaded. Please try a different image.');
      };
      img.onload = () => {
        if (!isCurrentCaptureContext(context)) return;
        const dataUrl = drawCroppedToDataUrl(img, mirrorCamera);
        if (!dataUrl) {
          setCaptureError('That image could not be used. Please try a different image.');
          return;
        }
        setPreviewDataUrl(dataUrl);
        setCaptureError(null);
        onSetActivity('reviewing');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRetakePreview = () => {
    setPreviewDataUrl(null);
    setCaptureError(null);
    onSetActivity('ready');
  };

  const handleConfirmPhoto = async () => {
    if (!previewDataUrl || !isMyTurn || isSubmitting || pendingActionRef.current) return;
    const context: CaptureContext = {
      token: captureTokenRef.current,
      frameIndex: activeFrameIndex,
      role: activeTurnRole,
    };
    setCaptureError(null);
    const began = beginPendingAction('confirm', () => {
      // No session ack within ~1.5s: unstick so the user can retry.
      if (isCurrentCaptureContext(context)) setIsSubmitting(false);
    });
    if (!began) return;
    setIsSubmitting(true);
    let result: boolean | void;
    try {
      result = await onSubmitHalfShot(activeFrameIndex, previewDataUrl);
    } catch {
      result = false;
    }
    if (result === false) {
      clearPendingAction();
      setIsSubmitting(false);
      if (isCurrentCaptureContext(context)) {
        setCaptureError('Could not send your photo. Please try Confirm again.');
      }
    }
  };

  const handleAdvanceFrame = async () => {
    if (!beginPendingAction('advance')) return;
    let result: boolean | void;
    try {
      result = await onAdvanceFrame();
    } catch {
      result = false;
    }
    if (result === false) {
      clearPendingAction();
      setCaptureError('Could not continue yet — still connecting? Please try again.');
    }
  };

  const handleRequestRetake = async (frameIndex: number) => {
    if (session.retakeTarget) return;
    if (!beginPendingAction(`retake-${frameIndex}`)) return;
    let result: boolean | void;
    try {
      result = await onRequestRetake(frameIndex);
    } catch {
      result = false;
    }
    if (result === false) {
      clearPendingAction();
      setCaptureError('Could not request a retake — still connecting? Please try again.');
    }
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
            src={savedShot.imageUrl}
            alt={`${owner?.name ?? `Partner ${sideRole}`} (${sideLabel})`}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 px-2 py-1 sm:px-3.5 sm:py-2.5 bg-gradient-to-t from-[#3F2E36]/75 to-transparent flex items-center justify-between gap-2 sm:gap-0 text-[#FCF8F4] text-[9px] sm:text-xs font-medium">
            <span className="min-w-0 truncate">
              {savedShot.authorName}
              {isMeOnThisSide ? ' (You)' : ''}
            </span>
            <span className="shrink-0 text-[9px] sm:text-[10px] tracking-wider opacity-85">{sideLabel}</span>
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
              aria-label="Your camera preview"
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
            <div className="w-full h-full flex flex-col items-center justify-start overflow-y-auto p-3 sm:justify-center sm:p-4 text-center bg-[#3F2E36] text-[#FCF8F4]">
              <div className="w-8 h-8 sm:w-11 sm:h-11 shrink-0 rounded-2xl bg-[#FF8FAB]/15 border border-[#FFC2D1]/35 flex items-center justify-center mb-2 sm:mb-2.5">
                <Camera className="w-4 h-4 sm:w-5 sm:h-5 text-[#FFC2D1]" />
              </div>
              <p className="shrink-0 font-display text-[13px] sm:text-lg font-semibold">
                {cameraStatus === 'loading' ? 'Starting camera...' : 'Camera unavailable'}
              </p>
              {cameraError && (
                <p className="shrink-0 text-[10px] sm:text-xs text-[#F5DCE4] max-w-[260px] mt-1 leading-snug sm:leading-relaxed whitespace-pre-line">
                  {cameraError}
                </p>
              )}
              {cameraStatus === 'unavailable' && (
                <div className="mt-2.5 sm:mt-3.5 shrink-0 flex flex-col items-stretch gap-1.5 sm:gap-2 w-full max-w-[170px] sm:max-w-[195px]">
                  <button
                    type="button"
                    onClick={() => startWebcam()}
                    className="min-h-9 sm:min-h-10 px-3 py-1.5 sm:py-2 rounded-full bg-white/15 hover:bg-white/25 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Webcam</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePickUpload}
                    className="min-h-9 sm:min-h-10 px-3 py-1.5 sm:py-2 rounded-full bg-[#FCF8F4] text-[#3F2E36] hover:bg-[#FFC2D1] text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Upload Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUseStudioSample}
                    className="min-h-9 sm:min-h-10 px-3 py-1.5 sm:py-2 rounded-full bg-[#FF8FAB] hover:bg-[#F5799A] text-[#3F2E36] text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Use Studio Portrait</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Countdown 3, 2, 1 pop overlay (visual only; announced by the
              always-mounted polite live region at the top of PhotoboothStudio) */}
          {countdown !== null && countdown > 0 && (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[#3F2E36]/35 flex flex-col items-center justify-center pointer-events-none"
            >
              <span
                key={countdown}
                className="animate-countdown-pop font-display text-5xl sm:text-8xl font-semibold text-[#FCF8F4] drop-shadow-[0_6px_24px_rgba(63,46,54,0.55)] tabular-nums"
              >
                {countdown}
              </span>
              <p className="px-2 text-center sm:px-0 text-[11px] sm:text-sm font-medium text-[#FCF8F4] mt-1.5">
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
          <div className="absolute top-2 left-2 sm:top-3 sm:left-3 px-1.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-[#3F2E36]/75 text-[#FCF8F4] text-[9px] sm:text-[11px] font-medium backdrop-blur-sm">
            Your Side · {sideLabel}
          </div>

          {!previewDataUrl && (cameraStatus === 'ready' || useStudioSample) && (
            <div className="absolute bottom-2 right-1.5 sm:bottom-auto sm:top-3 sm:right-3 flex flex-wrap sm:flex-nowrap items-center justify-end gap-1 sm:gap-1.5">
              {useStudioSample && (
                <button
                  type="button"
                  onClick={handleUseWebcam}
                  aria-label="Use webcam instead of studio portrait"
                  className="h-9 w-9 min-h-9 justify-center sm:h-auto sm:w-auto sm:min-h-0 sm:justify-start p-1.5 sm:px-3 sm:py-1.5 rounded-full bg-[#3F2E36]/75 hover:bg-[#3F2E36] text-[#FCF8F4] text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-sm transition cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Use webcam</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setMirrorCamera((v) => !v)}
                disabled={countdown !== null || isCapturing}
                aria-label="Mirror camera preview"
                className="h-9 w-9 justify-center sm:h-auto sm:w-auto sm:justify-start p-1.5 sm:px-3 sm:py-1.5 rounded-full bg-[#3F2E36]/75 hover:bg-[#3F2E36] disabled:opacity-50 text-[#FCF8F4] text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-sm transition cursor-pointer"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{mirrorCamera ? 'Mirrored' : 'Normal'}</span>
              </button>
              <button
                type="button"
                onClick={handlePickUpload}
                aria-label="Upload a photo instead of webcam"
                className="h-9 w-9 justify-center sm:h-auto sm:w-auto sm:justify-start p-1.5 sm:px-3 sm:py-1.5 rounded-full bg-[#3F2E36]/75 hover:bg-[#3F2E36] text-[#FCF8F4] text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-sm transition cursor-pointer"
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
        className="relative w-full h-full flex flex-col items-center justify-center p-3 sm:p-4 text-center bg-[#FDF7F9] text-[#3F2E36]"
      >
        {owner && (
          <>
            <span className="sm:hidden">
              <AvatarBadge
                avatar={owner.avatar}
                avatarIcon={owner.avatarIcon}
                emoteStyle={owner.emoteStyle ?? emoteStyle}
                name={owner.name}
                size="sm"
              />
            </span>
            <span className="hidden sm:block">
              <AvatarBadge
                avatar={owner.avatar}
                avatarIcon={owner.avatarIcon}
                emoteStyle={owner.emoteStyle ?? emoteStyle}
                name={owner.name}
                size="md"
              />
            </span>
          </>
        )}
        <p className="font-display text-sm sm:text-lg font-semibold mt-1.5 sm:mt-3 truncate max-w-full leading-snug sm:leading-7">
          {isTurnForThisSide
            ? `${owner?.name ?? `Partner ${sideRole}`}'s turn`
            : isMeOnThisSide
              ? 'Your turn is next ♡'
              : 'Waiting for Partner'}
        </p>
        <p className="text-[10px] sm:text-xs text-[#7D636F] mt-1 max-w-[160px] sm:max-w-[190px] leading-snug sm:leading-relaxed">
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
        <span className="mt-1.5 sm:mt-3 text-[9px] sm:text-[10px] font-semibold tracking-[0.14em] text-[#9B5E73]">
          {sideLabel} HALF
        </span>
      </div>
    );
  };

  return (
    <main className="max-w-6xl mx-auto px-3 sm:px-8 py-2 sm:py-8 pb-28 sm:pb-8 animate-page-in">
      {/* Persistent polite live region for the countdown (always mounted) */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {countdown !== null && countdown > 0 ? `Capturing in ${countdown}` : ''}
      </div>
      {/* Top Minimalist Status Bar with Heart Progress */}
      <div className="mb-3 sm:mb-6 flex flex-row md:flex-row md:items-center justify-between gap-2 sm:gap-4 bg-white/95 border border-[#EDE0E4] rounded-xl sm:rounded-2xl px-3 py-2 sm:px-5 sm:py-3.5 shadow-[0_12px_30px_-24px_rgba(63,46,54,0.18)]">
        <div className="flex flex-1 items-center gap-2 sm:gap-3.5 min-w-0">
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
            <div className="flex items-center gap-1.5 sm:gap-3 flex-wrap">
              <p className="min-w-0 truncate text-[9px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9B5E73]">
                Frame {activeFrameIndex + 1} of {session.frameCount} · 50:50 Split Booth
                {captureState?.isRetake ? ' · Retake' : ''}
              </p>
              {/* Hearts Progress Indicator */}
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={session.frameCount}
                aria-valuenow={completedCount}
                aria-label={`Progress: ${completedCount} of ${session.frameCount} frames completed`}
                className="flex shrink-0 items-center gap-0.5 sm:gap-1"
              >
                {session.frames.map((f, idx) => {
                  const isCurrent = idx === activeFrameIndex && !f.completed;
                  return (
                    <Heart
                      aria-hidden="true"
                      key={f.frameIndex}
                      className={`w-3 h-3 sm:w-3.5 sm:h-3.5 transition-transform ${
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
            <h1 className="font-display text-sm sm:text-2xl font-semibold tracking-tight text-[#3F2E36] truncate mt-0.5">
              {isFrameCompleted
                ? `Frame ${activeFrameIndex + 1} complete — side by side`
                : isMyTurn
                  ? `Your turn (${yourRole === 'A' ? 'Left' : 'Right'} side), ${me?.name ?? 'You'}`
                  : `Waiting for ${activeParticipant?.name ?? 'Partner'} (${activeTurnRole === 'A' ? 'Left' : 'Right'} side)`}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs sm:text-sm font-medium text-[#7D636F] min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full ${
                partner?.connected ? 'bg-[#489B6E]' : 'bg-[#E39D4D]'
              }`}
            />
            <span className="min-w-0 truncate">
              {partner?.name ?? 'Partner'}:<span className="hidden sm:inline"> {partnerActivityText}</span>
            </span>
          </div>
          {allCompleted && !isFrameCompleted && (
            <button
              type="button"
              onClick={onReturnToStudio}
              className="btn-cute min-h-9 sm:min-h-10 shrink-0 px-2.5 sm:px-4 py-2 rounded-full bg-[#3F2E36] text-[#FCF8F4] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span className="hidden sm:inline">Open Photo Strip</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Korean Photobooth Mat (Left A | Right B) + Live Shared Strip Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-7 items-start">
        <section className="lg:col-span-8 space-y-4">
          {/* Clean gallery mat around the split-frame stage */}
          <div className="relative w-full sm:max-w-none sm:mx-auto rounded-xl sm:rounded-[28px] bg-white border border-[#EDE0E4] p-0 sm:p-3.5 shadow-[0_22px_50px_-28px_rgba(63,46,54,0.22)]">
            <div
              data-testid="split-frame-stage"
              className="relative aspect-[3/2] w-full rounded-lg sm:rounded-[20px] overflow-hidden bg-[#3F2E36] grid grid-cols-2"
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
            aria-label="Upload a photo for your half of the frame"
            onChange={handleFileUpload}
            className="hidden"
          />

          {captureError && (
            <div
              role="alert"
              className="bg-[#FFF0F4] border border-[#F494AE] text-[#7A2742] text-xs sm:text-sm font-medium rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3"
            >
              {captureError}
            </div>
          )}

          {/* Capture / Retake / Confirm / Continue Bar */}
          <div className="fixed inset-x-0 bottom-0 z-30 sm:static bg-white/95 backdrop-blur-sm sm:backdrop-blur-0 border-t border-x-0 border-b-0 border-[#EDE0E4] sm:border sm:border-[#EDE0E4] sm:rounded-2xl px-3 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] sm:p-4 sm:px-5 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
            {isFrameCompleted ? (
              <>
                <p className="hidden sm:block text-sm text-[#6B515E]">
                  Both sides of Frame {activeFrameIndex + 1} are combined together ♡
                </p>
                <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto sm:ml-auto">
                  <button
                    type="button"
                    onClick={() => handleRequestRetake(activeFrameIndex)}
                    disabled={
                      Boolean(session.retakeTarget) ||
                      pendingAction !== null ||
                      (!isFrameCompleted && session.phase !== 'studio')
                    }
                    className="btn-cute min-h-12 sm:min-h-11 w-12 sm:w-auto px-0 sm:px-4 py-2 sm:py-2.5 rounded-full bg-[#FCF8F4] hover:bg-[#FDF7F9] disabled:opacity-50 border border-[#E6D5DC] text-sm font-medium text-[#3F2E36] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span className="hidden sm:inline">Retake My Side</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAdvanceFrame}
                    disabled={pendingAction !== null}
                    className="btn-cute flex-1 sm:flex-none min-h-12 sm:min-h-11 justify-center max-w-full px-3 sm:px-6 py-2 sm:py-2.5 rounded-full bg-[#FF8FAB] hover:bg-[#F5799A] disabled:opacity-50 text-sm font-semibold text-[#3F2E36] inline-flex items-center gap-2 cursor-pointer whitespace-normal sm:whitespace-nowrap shadow-[0_10px_22px_-10px_rgba(255,143,171,0.85)]"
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
                <p className="text-xs sm:text-sm text-center sm:text-left text-[#6B515E]">
                  Keep your {yourRole === 'A' ? 'left' : 'right'} side for Frame {activeFrameIndex + 1}?
                </p>
                <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto sm:ml-auto">
                  <button
                    type="button"
                    onClick={handleRetakePreview}
                    disabled={isSubmitting || pendingAction !== null}
                    className="btn-cute min-h-12 sm:min-h-11 w-12 sm:w-auto px-0 sm:px-4 py-2 sm:py-2.5 rounded-full bg-[#FCF8F4] hover:bg-[#FDF7F9] disabled:opacity-50 border border-[#E6D5DC] text-sm font-medium text-[#3F2E36] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span className="hidden sm:inline">Retake</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmPhoto}
                    disabled={isSubmitting || pendingAction !== null}
                    className="btn-cute flex-1 sm:flex-none min-h-12 sm:min-h-11 justify-center px-3 sm:px-6 py-2 sm:py-2.5 rounded-full bg-[#3F2E36] hover:bg-[#523E48] text-sm font-semibold text-[#FCF8F4] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{isSubmitting ? 'Saving...' : 'Confirm Photo'}</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-[11px] sm:text-sm text-center sm:text-left line-clamp-2 sm:line-clamp-none px-0 sm:px-0 text-[#7D636F]">
                  {isMyTurn
                    ? `Tap the shutter to snap your ${yourRole === 'A' ? 'left' : 'right'} side (3s countdown).`
                    : `${activeParticipant?.name ?? 'Your partner'} is posing for the ${activeTurnRole === 'A' ? 'left' : 'right'} side of Frame ${activeFrameIndex + 1}.`}
                </p>
                <button
                  type="button"
                  disabled={
                    !isMyTurn ||
                    countdown !== null ||
                    isCapturing ||
                    pendingAction !== null ||
                    (cameraStatus !== 'ready' && !useStudioSample)
                  }
                  onClick={handleStartCountdown}
                  className="btn-cute w-full sm:w-auto sm:ml-auto justify-center min-h-12 sm:min-h-11 max-w-full px-4 sm:px-6 py-2 sm:py-2.5 rounded-full bg-[#FF8FAB] hover:bg-[#F5799A] disabled:bg-[#EDE0E4] disabled:text-[#8E7480] text-[#3F2E36] text-sm font-semibold inline-flex items-center gap-2.5 cursor-pointer whitespace-normal sm:whitespace-nowrap shadow-[0_10px_22px_-10px_rgba(255,143,171,0.85)] disabled:shadow-none"
                >
                  <span className="w-5 h-5 sm:w-6 sm:h-6 shrink-0 rounded-full bg-white/80 flex items-center justify-center">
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

          <div className="mt-2 flex justify-center sm:justify-start">
            <ReactionBar
              onSendReaction={onSendReaction}
              emoteStyle={me?.emoteStyle ?? emoteStyle}
              socketReady={socketReady}
            />
          </div>
        </section>

        {/* Right: Live Shared Split-Frame Strip Progress */}
        <aside className="lg:col-span-4 bg-white/95 border border-[#EDE0E4] rounded-xl sm:rounded-[24px] p-2.5 sm:p-5 space-y-2.5 sm:space-y-4 shadow-[0_16px_38px_-26px_rgba(63,46,54,0.16)]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm sm:text-lg font-semibold text-[#3F2E36]">
              Live Shared Strip ♡
            </h2>
            <span className="text-[11px] sm:text-xs font-semibold text-[#9B5E73] tabular-nums">
              {completedCount}/{session.frameCount} done
            </span>
          </div>

          <div className="flex items-start gap-2 overflow-x-auto snap-x snap-mandatory pb-1 scrollbar-none sm:grid sm:grid-cols-4 lg:grid-cols-1 sm:items-stretch sm:gap-3 sm:overflow-visible sm:pb-0 sm:snap-none">
            {session.frames.map((frame, idx) => {
              const isActive = activeFrameIndex === idx;
              const myHalfSaved = yourRole === 'A' ? Boolean(frame.left) : Boolean(frame.right);

              return (
                <div
                  key={idx}
                  className={`rounded-2xl border min-w-[104px] w-[104px] shrink-0 snap-start sm:min-w-0 sm:w-auto p-1.5 sm:p-2.5 flex flex-col transition-colors ${
                    isActive
                      ? 'border-[#F494AE] bg-[#FDF7F9]'
                      : 'border-[#EDE0E4] bg-[#FCF8F4]'
                  }`}
                >
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1 sm:gap-2 mb-1.5 sm:mb-2 px-0 sm:px-1">
                    <span className="min-w-0 text-[10px] sm:text-xs font-semibold text-[#3F2E36] truncate inline-flex items-center gap-1.5">
                      <Heart
                        className={`w-3 h-3 shrink-0 ${
                          frame.completed
                            ? 'text-[#FF8FAB] fill-[#FF8FAB]'
                            : 'text-[#DFC4CE]'
                        }`}
                      />
                      <span className="min-w-0 truncate">
                        Frame {idx + 1} · {frame.completed ? 'Done' : isActive ? 'Posing' : 'Next'}
                      </span>
                    </span>
                    {myHalfSaved && (
                      <button
                        type="button"
                        onClick={() => handleRequestRetake(idx)}
                        disabled={
                          Boolean(session.retakeTarget) ||
                          pendingAction !== null ||
                          (!frame.completed && session.phase !== 'studio')
                        }
                        className="hidden sm:min-h-0 px-1.5 sm:px-0 mt-0.5 sm:mt-0 text-[10px] sm:text-[11px] font-semibold text-[#9B5E73] hover:underline disabled:opacity-50 disabled:no-underline sm:inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        <span>Retake</span>
                      </button>
                    )}
                  </div>

                  {/* Unified 50:50 split thumbnail */}
                  <div className="relative aspect-[3/2] w-full rounded-xl overflow-hidden bg-[#F9EEF2] grid grid-cols-2">
                    <div className="w-full h-full overflow-hidden flex items-center justify-center bg-[#FDF2F5]">
                      {frame.left ? (
                        <img
                          src={frame.left.imageUrl}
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
                          src={frame.right.imageUrl}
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

                  {myHalfSaved && (
                    <button
                      type="button"
                      onClick={() => handleRequestRetake(idx)}
                      disabled={
                        Boolean(session.retakeTarget) ||
                        pendingAction !== null ||
                        (!frame.completed && session.phase !== 'studio')
                      }
                      className="mt-1 inline-flex min-h-8 items-center justify-center gap-1 px-2 text-[10px] font-semibold text-[#9B5E73] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer self-center sm:hidden"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>Retake</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </main>
  );
};
