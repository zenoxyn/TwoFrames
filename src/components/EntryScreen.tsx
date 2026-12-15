import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Camera, Heart } from 'lucide-react';
import type { AvatarIconId, AvatarId } from '../shared/types';
import {
  AVATAR_ICONS,
  AVATAR_OPTIONS,
  normalizeSessionCode,
  validateParticipantName,
} from '../utils/sessionLogic';
import { AvatarBadge } from './AvatarBadge';
import { CuteEmote } from './CuteEmote';
import heroBoothImage from '../assets/images/cute_pastel_photobooth_hero_1796902128071.jpg';

interface EntryScreenProps {
  initialMode: 'create' | 'join';
  initialCode?: string;
  socketReady: boolean;
  serverError: string | null;
  onClearError: () => void;
  onCreateSession: (
    name: string,
    avatar: AvatarId,
    avatarIcon: AvatarIconId,
    emoteStyle: 'kawaii'
  ) => void;
  onJoinSession: (
    code: string,
    name: string,
    avatar: AvatarId,
    avatarIcon: AvatarIconId,
    emoteStyle: 'kawaii'
  ) => void;
}

export const EntryScreen: React.FC<EntryScreenProps> = ({
  initialMode,
  initialCode = '',
  socketReady,
  serverError,
  onClearError,
  onCreateSession,
  onJoinSession,
}) => {
  const [mode, setMode] = useState<'create' | 'join'>(initialMode);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>('rose');
  const [avatarIcon, setAvatarIcon] = useState<AvatarIconId>('initial');
  const [joinCode, setJoinCode] = useState(() => normalizeSessionCode(initialCode));
  const [localError, setLocalError] = useState<string | null>(null);
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const [invalidField, setInvalidField] = useState<'name' | 'code' | null>(null);
  const [socketTimedOut, setSocketTimedOut] = useState(false);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSubmitRef = useRef(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialCode) {
      setJoinCode(normalizeSessionCode(initialCode));
      setMode('join');
    }
  }, [initialCode]);

  useEffect(() => {
    if (socketReady) {
      setSocketTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => setSocketTimedOut(true), 8000);
    return () => window.clearTimeout(timer);
  }, [socketReady]);

  const activeError = localError || serverError;

  useEffect(() => {
    if (serverError && pendingSubmitRef.current) {
      pendingSubmitRef.current = false;
      const target = mode === 'join' ? codeInputRef.current : nameInputRef.current;
      window.setTimeout(() => target?.focus(), 0);
    }
  }, [serverError, mode]);

  const handleModeChange = (targetMode: 'create' | 'join') => {
    setMode(targetMode);
    setLocalError(null);
    setInvalidField(null);
    onClearError();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    const nameErr = validateParticipantName(name);
    if (nameErr) {
      setInvalidField('name');
      setLocalError(nameErr);
      window.setTimeout(() => nameInputRef.current?.focus(), 0);
      return;
    }

    if (mode === 'join') {
      const cleaned = normalizeSessionCode(joinCode);
      if (cleaned.length !== 8) {
        setInvalidField('code');
        setLocalError('Please enter the 8-character session code from your partner.');
        window.setTimeout(() => codeInputRef.current?.focus(), 0);
        return;
      }
      setInvalidField(null);
      setLocalError(null);
      pendingSubmitRef.current = true;
      onJoinSession(cleaned, name.trim(), avatar, avatarIcon, 'kawaii');
      return;
    }

    setInvalidField(null);
    setLocalError(null);
    pendingSubmitRef.current = true;
    onCreateSession(name.trim(), avatar, avatarIcon, 'kawaii');
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-2 sm:py-12 animate-page-in">
      {/* Minimalist Atelier Hero + Session Setup Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-8 lg:gap-12 items-stretch">
        {/* Left Column: Editorial Headline + Single Sleek Booth Card */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-3 sm:gap-6">
          <div className="space-y-3">
            <p className="text-[10px] sm:text-xs font-medium tracking-wide text-[#7A4A5E]">
              Korean Four-Cut Atelier · Two Devices · One Strip
            </p>
            <h1 className="font-display text-[20px] sm:text-[2.85rem] font-semibold tracking-tight text-[#3F2E36] leading-[1.12] sm:leading-[1.08]">
              A little photo date, even{' '}
              <em className="italic font-medium text-[#C85C7D]">miles apart</em> ♡
            </h1>
            <p className="text-sm sm:text-base text-[#6E5661] leading-relaxed max-w-lg line-clamp-2 sm:line-clamp-none">
              Two cameras, two places, one quiet little photobooth. Pose side-by-side
              in split frames and keep the memory as a custom strip.
            </p>
          </div>

          {/* Minimalist Cute Booth Form Card */}
          <div
            id="session-setup"
            className="bg-white/95 border border-[#EDE0E4] rounded-2xl sm:rounded-3xl p-3 sm:p-7 shadow-[0_14px_38px_-26px_rgba(63,46,54,0.18)]"
          >
            {/* Segmented Mode Switch */}
            <div
              role="group"
              aria-label="Session mode"
              className="grid grid-cols-2 gap-1 p-1 bg-[#F7EFF1] rounded-full mb-5"
            >
              <button
                type="button"
                aria-pressed={mode === 'create'}
                onClick={() => handleModeChange('create')}
                className={`min-h-10 sm:min-h-11 min-w-0 py-1.5 px-2.5 sm:py-2 sm:px-4 text-[11px] sm:text-sm font-semibold rounded-full transition-all sm:whitespace-nowrap cursor-pointer ${
                  mode === 'create'
                    ? 'bg-white text-[#3F2E36] shadow-xs'
                    : 'text-[#755668] hover:text-[#3F2E36]'
                }`}
              >
                Create a Session
              </button>
              <button
                type="button"
                aria-pressed={mode === 'join'}
                onClick={() => handleModeChange('join')}
                className={`min-h-10 sm:min-h-11 min-w-0 py-1.5 px-2.5 sm:py-2 sm:px-4 text-[11px] sm:text-sm font-semibold rounded-full transition-all sm:whitespace-nowrap cursor-pointer ${
                  mode === 'join'
                    ? 'bg-white text-[#3F2E36] shadow-xs'
                    : 'text-[#755668] hover:text-[#3F2E36]'
                }`}
              >
                Join Your Partner
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-2.5 sm:space-y-4" noValidate>
              <div>
                <label
                  htmlFor="participant-name"
                  className="block text-xs font-semibold text-[#5E4752] mb-1 sm:mb-1.5"
                >
                  Your nickname
                </label>
                <input
                  ref={nameInputRef}
                  id="participant-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (localError) setLocalError(null);
                    if (invalidField === 'name') setInvalidField(null);
                  }}
                  placeholder={mode === 'create' ? 'e.g. Jisoo' : 'e.g. Minho'}
                  maxLength={24}
                  autoComplete="name"
                  aria-invalid={invalidField === 'name' || (!invalidField && Boolean(serverError))}
                  aria-describedby={
                    activeError && (invalidField === 'name' || (!invalidField && Boolean(serverError)))
                      ? 'entry-error'
                      : undefined
                  }
                  className="w-full px-4 py-1.5 min-h-11 sm:min-h-0 sm:py-2.5 rounded-xl bg-[#FCF8F4] border border-[#7A5566] text-base sm:text-sm text-[#3F2E36] placeholder:text-[#755668] focus:outline-none focus:ring-2 focus:ring-[#7A2742] focus:border-[#7A2742] transition"
                />
              </div>

              {mode === 'join' && (
                <div>
                  <label
                    htmlFor="session-code"
                    className="block text-xs font-semibold text-[#5E4752] mb-1 sm:mb-1.5"
                  >
                    8-character booth code
                  </label>
                  <input
                    ref={codeInputRef}
                    id="session-code"
                    type="text"
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(normalizeSessionCode(e.target.value));
                      if (localError) setLocalError(null);
                      if (invalidField === 'code') setInvalidField(null);
                    }}
                    placeholder="K7PX4M2A"
                    maxLength={8}
                    aria-invalid={invalidField === 'code'}
                    aria-describedby={
                      activeError && invalidField === 'code' ? 'entry-error' : undefined
                    }
                    className="w-full px-4 py-1.5 min-h-11 sm:min-h-0 sm:py-2.5 rounded-xl bg-[#FCF8F4] border border-[#7A5566] text-base sm:text-sm text-[#3F2E36] font-mono tracking-[0.14em] sm:tracking-[0.22em] uppercase placeholder:tracking-normal placeholder:font-sans placeholder:text-[#755668] focus:outline-none focus:ring-2 focus:ring-[#7A2742] focus:border-[#7A2742] transition"
                  />
                </div>
              )}

              <fieldset className="pt-0.5">
                <legend className="block text-xs font-semibold text-[#5E4752] mb-1 sm:mb-2">
                  Booth tint
                </legend>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
                    {AVATAR_OPTIONS.map((opt) => {
                      const selected = avatar === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAvatar(opt.id)}
                          aria-label={`Select ${opt.label} avatar tint`}
                          aria-pressed={selected}
                          className={`w-9 h-9 min-w-9 min-h-9 sm:w-11 sm:h-11 sm:min-w-11 sm:min-h-11 rounded-full transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F2E36] ${
                            selected
                              ? 'scale-100 sm:scale-110 ring-2 ring-[#3F2E36] ring-offset-1 sm:ring-offset-2 ring-offset-white'
                              : 'hover:scale-100 sm:hover:scale-105'
                          }`}
                          style={{ backgroundColor: opt.bg, border: `1.5px solid ${opt.ring}` }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-[#6E5661] min-w-0">
                    <AvatarBadge
                      avatar={avatar}
                      avatarIcon={avatarIcon}
                      emoteStyle="kawaii"
                      name={name}
                      size="sm"
                    />
                    <span className="truncate max-w-[110px] min-w-0">
                      {name.trim() || 'Preview'}
                    </span>
                  </div>
                </div>
              </fieldset>

              <fieldset>
                <legend className="block text-xs font-semibold text-[#5E4752] mb-1 sm:mb-2">
                  Cute avatar charm
                </legend>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  {AVATAR_ICONS.map((item) => {
                    const selected = avatarIcon === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setAvatarIcon(item.id)}
                        aria-label={`Select ${item.label} avatar charm`}
                        title={item.label}
                        aria-pressed={selected}
                        className={`w-9 h-9 min-w-9 min-h-9 sm:w-11 sm:h-11 sm:min-w-11 sm:min-h-11 shrink-0 rounded-2xl border transition-all cursor-pointer inline-flex items-center justify-center ${
                          selected
                            ? 'bg-[#FFF0F4] border-[#F494AE] ring-2 ring-[#3F2E36]/85 ring-offset-1 sm:ring-offset-2 ring-offset-white scale-100 sm:scale-105'
                            : 'bg-[#FCF8F4] border-[#EDE0E4] hover:border-[#F494AE] hover:scale-100 sm:hover:scale-105'
                        }`}
                      >
                        {item.id === 'initial' ? (
                          <span aria-hidden="true" className="font-display text-xs sm:text-sm font-semibold text-[#3F2E36] leading-none">
                            Ab
                          </span>
                        ) : (
                          <CuteEmote id={item.id} styleMode="kawaii" size={22} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {activeError && (
                <p
                  id="entry-error"
                  role="alert"
                  className="text-xs sm:text-sm font-medium text-[#7A2742] bg-[#FFF0F4] border border-[#F494AE] rounded-xl px-4 py-2.5"
                >
                  {activeError}
                </p>
              )}

              <button
                type="submit"
                disabled={!socketReady}
                className="btn-cute w-full py-3.5 px-6 rounded-full bg-[#3F2E36] hover:bg-[#543E48] disabled:bg-[#7D5E6E] text-[#FCF8F4] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {!socketReady
                    ? 'Warming up the camera booth...'
                    : mode === 'create'
                      ? 'Open New Photobooth ♡'
                      : 'Enter Waiting Space ♡'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div aria-live="polite" className="min-h-5">
                {!socketReady && !socketTimedOut && (
                  <p className="text-xs font-medium text-[#755668]">Connecting…</p>
                )}
                {!socketReady && socketTimedOut && (
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#755668]">
                    <span>
                      Still connecting — please check your connection and try again.
                    </span>
                    <button
                      type="button"
                      onClick={() => window.location.reload()}
                      className="min-h-11 px-3 rounded-full border border-[#7A5566] text-[#3F2E36] font-semibold cursor-pointer bg-white"
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* Right Column: Minimalist Framed Scrapbook Print */}
        <div className="hidden sm:flex lg:col-span-6">
          <div className="w-full rounded-2xl sm:rounded-[28px] border border-[#EDE0E4] bg-white p-4 flex flex-col justify-between shadow-[0_18px_46px_-28px_rgba(63,46,54,0.18)]">
            <div className="relative flex-1 aspect-[16/7] sm:aspect-auto rounded-[20px] overflow-hidden bg-[#FCF8F4] border border-[#F2E7EB] sm:min-h-[300px]">
              {!heroImageFailed ? (
                <img
                  src={heroBoothImage}
                  alt="Cute pastel pink instant camera surrounded by four-cut couple photo strips, lavender washi tape, peach hearts, and stars"
                  width={1200}
                  height={896}
                  sizes="(max-width: 1024px) 100vw, 560px"
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImageFailed(true)}
                  className="h-full w-full object-cover sm:h-full"
                />
              ) : (
                <div className="w-full h-full aspect-[16/7] sm:aspect-auto sm:min-h-[340px] flex flex-col items-center justify-center p-8 text-center bg-[#FCF8F4]">
                  <div className="w-16 h-16 rounded-2xl bg-[#FFF0F4] border border-[#F494AE] flex items-center justify-center mb-4">
                    <Camera className="w-8 h-8 text-[#3F2E36]" />
                  </div>
                  <p className="font-display text-xl sm:text-2xl font-semibold text-[#3F2E36]">
                    TwoFrames Photo Date
                  </p>
                  <p className="text-sm text-[#705963] mt-1">
                    Cute 50:50 split snapshots from anywhere in the world.
                  </p>
                </div>
              )}
            </div>

            {/* Quiet handwritten diary signature footer */}
            <div className="pt-4 px-2 pb-1 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-hand text-xl sm:text-2xl text-[#3F2E36] leading-none">
                  same smile, two cities! ♡
                </p>
                <p className="text-xs text-[#755668] mt-1">
                  Left half for you · Right half for your partner · 1 keepsake strip
                </p>
              </div>
              <Heart className="w-4 h-4 text-[#E97897] fill-[#FFC2D1] shrink-0" aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      {/* Editorial 4-Step Story Strip (Clean unboxed hairline columns) */}
      <section
        id="how-it-works"
        className="mt-6 sm:mt-16 pt-5 sm:pt-10 border-t border-[#EDE0E4] flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 scrollbar-none sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-8 sm:overflow-visible sm:pb-0"
      >
        <div className="space-y-2 min-w-[230px] snap-start sm:min-w-0">
          <p className="text-xs font-medium text-[#9C4A62]">01 · Invite</p>
          <h2 className="font-display text-sm sm:text-lg font-semibold text-[#3F2E36]">
            Share a sweet booth link
          </h2>
          <p className="text-sm text-[#6E5661] leading-relaxed">
            Open a private couple room and send the 6-letter code or invite link to your favorite person.
          </p>
        </div>

        <div className="space-y-2 min-w-[230px] snap-start sm:min-w-0">
          <p className="text-xs font-medium text-[#6B4CA0]">02 · Pose Together</p>
          <h2 className="font-display text-sm sm:text-lg font-semibold text-[#3F2E36]">
            50:50 split-frame turns
          </h2>
          <p className="text-sm text-[#6E5661] leading-relaxed">
            You fill the left side, your partner fills the right side — each frame stitches you side-by-side.
          </p>
        </div>

        <div id="layouts" className="space-y-2 min-w-[230px] snap-start sm:min-w-0">
          <p className="text-xs font-medium text-[#8A5535]">03 · Four-Cut Style</p>
          <h2 className="font-display text-sm sm:text-lg font-semibold text-[#3F2E36]">
            4 minimalist strip layouts
          </h2>
          <p className="text-sm text-[#6E5661] leading-relaxed">
            Switch between Classic 4-Frame, 6-Frame Strip, 2x2 Collage, or Couple Timeline.
          </p>
        </div>

        <div className="space-y-2 min-w-[230px] snap-start sm:min-w-0">
          <p className="text-xs font-medium text-[#9C4A62]">04 · Keepsake</p>
          <h2 className="font-display text-sm sm:text-lg font-semibold text-[#3F2E36]">
            Stickers, notes &amp; save
          </h2>
          <p className="text-sm text-[#6E5661] leading-relaxed">
            Add delicate sticker templates, soft filters, and handwritten captions before saving in HD.
          </p>
        </div>
      </section>

      <footer className="mt-8 sm:mt-14 pt-6 border-t border-[#EDE0E4] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#755668]">
        <div className="flex items-center gap-2">
          <Heart className="w-3.5 h-3.5 text-[#E97897] fill-[#FFC2D1]" />
          <span>TwoFrames · Made for long-distance photo dates &amp; besties</span>
        </div>
        <span>Photos stay private inside your live booth room</span>
      </footer>
    </main>
  );
};
