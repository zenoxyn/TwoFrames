import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Camera, Heart, Sparkles, Star } from 'lucide-react';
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

  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (initialCode) {
      setJoinCode(normalizeSessionCode(initialCode));
      setMode('join');
    }
  }, [initialCode]);

  const activeError = localError || serverError;

  const focusEntryMode = (targetMode: 'create' | 'join') => {
    setMode(targetMode);
    setLocalError(null);
    onClearError();
    window.setTimeout(() => {
      nameInputRef.current?.focus();
    }, 60);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    const nameErr = validateParticipantName(name);
    if (nameErr) {
      setLocalError(nameErr);
      return;
    }

    if (mode === 'join') {
      const cleaned = normalizeSessionCode(joinCode);
      if (cleaned.length !== 6) {
        setLocalError('Please enter the 6-character session code from your partner.');
        return;
      }
      setLocalError(null);
      onJoinSession(cleaned, name.trim(), avatar, avatarIcon, 'kawaii');
      return;
    }

    setLocalError(null);
    onCreateSession(name.trim(), avatar, avatarIcon, 'kawaii');
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 animate-page-in">
      {/* Minimalist Atelier Hero + Session Setup Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        {/* Left Column: Editorial Headline + Single Sleek Booth Card */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wide text-[#9A6879]">
              Korean Four-Cut Atelier · Two Devices · One Strip
            </p>
            <h1 className="font-display text-4xl sm:text-[2.85rem] font-semibold tracking-tight text-[#3F2E36] leading-[1.08]">
              A little photo date, even{' '}
              <em className="italic font-medium text-[#C85C7D]">miles apart</em> ♡
            </h1>
            <p className="text-[15px] sm:text-base text-[#6E5661] leading-relaxed max-w-lg">
              Two cameras, two places, one quiet little photobooth. Pose side-by-side
              in split frames and keep the memory as a custom strip.
            </p>
          </div>

          {/* Minimalist Cute Booth Form Card */}
          <div
            id="session-setup"
            className="bg-white/95 border border-[#EDE0E4] rounded-3xl p-6 sm:p-7 shadow-[0_14px_38px_-26px_rgba(63,46,54,0.18)]"
          >
            {/* Segmented Mode Switch */}
            <div
              role="tablist"
              aria-label="Session mode"
              className="grid grid-cols-2 gap-1 p-1 bg-[#F7EFF1] rounded-full mb-5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'create'}
                onClick={() => focusEntryMode('create')}
                className={`py-2 px-4 text-xs sm:text-sm font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
                  mode === 'create'
                    ? 'bg-white text-[#3F2E36] shadow-xs'
                    : 'text-[#846A74] hover:text-[#3F2E36]'
                }`}
              >
                Create a Session
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'join'}
                onClick={() => focusEntryMode('join')}
                className={`py-2 px-4 text-xs sm:text-sm font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
                  mode === 'join'
                    ? 'bg-white text-[#3F2E36] shadow-xs'
                    : 'text-[#846A74] hover:text-[#3F2E36]'
                }`}
              >
                Join Your Partner
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="participant-name"
                  className="block text-xs font-semibold text-[#5E4752] mb-1.5"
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
                  }}
                  placeholder={mode === 'create' ? 'e.g. Jisoo' : 'e.g. Minho'}
                  maxLength={24}
                  autoComplete="name"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#FCF8F4] border border-[#E6D7DC] text-sm text-[#3F2E36] placeholder:text-[#B49BA5] focus:outline-none focus:ring-2 focus:ring-[#F494AE]/40 focus:border-[#F494AE] transition"
                />
              </div>

              {mode === 'join' && (
                <div>
                  <label
                    htmlFor="session-code"
                    className="block text-xs font-semibold text-[#5E4752] mb-1.5"
                  >
                    6-character booth code
                  </label>
                  <input
                    id="session-code"
                    type="text"
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(normalizeSessionCode(e.target.value));
                      if (localError) setLocalError(null);
                    }}
                    placeholder="LUV428"
                    maxLength={6}
                    className="w-full px-4 py-2.5 rounded-xl bg-[#FCF8F4] border border-[#E6D7DC] text-sm text-[#3F2E36] font-mono tracking-[0.22em] uppercase placeholder:tracking-normal placeholder:font-sans placeholder:text-[#B49BA5] focus:outline-none focus:ring-2 focus:ring-[#F494AE]/40 focus:border-[#F494AE] transition"
                  />
                </div>
              )}

              <div className="pt-0.5">
                <span className="block text-xs font-semibold text-[#5E4752] mb-2">
                  Booth tint
                </span>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    {AVATAR_OPTIONS.map((opt) => {
                      const selected = avatar === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAvatar(opt.id)}
                          aria-label={`Select ${opt.label} avatar tint`}
                          aria-pressed={selected}
                          className={`w-8 h-8 rounded-full transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F2E36] ${
                            selected
                              ? 'scale-110 ring-2 ring-[#3F2E36] ring-offset-2 ring-offset-white'
                              : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: opt.bg, border: `1.5px solid ${opt.ring}` }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-[#6E5661]">
                    <AvatarBadge
                      avatar={avatar}
                      avatarIcon={avatarIcon}
                      emoteStyle="kawaii"
                      name={name}
                      size="sm"
                    />
                    <span className="truncate max-w-[110px]">
                      {name.trim() || 'Preview'}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#5E4752] mb-2">
                  Cute avatar charm
                </span>

                <div className="flex flex-wrap items-center gap-2">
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
                        className={`w-11 h-11 rounded-2xl border transition-all cursor-pointer inline-flex items-center justify-center ${
                          selected
                            ? 'bg-[#FFF0F4] border-[#F494AE] ring-2 ring-[#3F2E36]/85 ring-offset-2 ring-offset-white scale-105'
                            : 'bg-[#FCF8F4] border-[#EDE0E4] hover:border-[#F494AE] hover:scale-105'
                        }`}
                      >
                        {item.id === 'initial' ? (
                          <span aria-hidden="true" className="font-display text-sm font-semibold text-[#3F2E36] leading-none">
                            Ab
                          </span>
                        ) : (
                          <CuteEmote id={item.id} styleMode="kawaii" size={30} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeError && (
                <p
                  role="alert"
                  className="text-xs sm:text-sm font-medium text-[#7A2742] bg-[#FFF0F4] border border-[#F494AE] rounded-xl px-4 py-2.5"
                >
                  {activeError}
                </p>
              )}

              <button
                type="submit"
                disabled={!socketReady}
                className="btn-cute w-full py-3.5 px-6 rounded-full bg-[#3F2E36] hover:bg-[#543E48] disabled:bg-[#C6B1BB] text-[#FCF8F4] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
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
            </form>
          </div>
        </div>

        {/* Right Column: Minimalist Framed Scrapbook Print */}
        <div className="lg:col-span-6 flex">
          <div className="w-full rounded-[28px] border border-[#EDE0E4] bg-white p-4 flex flex-col justify-between shadow-[0_18px_46px_-28px_rgba(63,46,54,0.18)]">
            <div className="relative flex-1 rounded-[20px] overflow-hidden bg-[#FCF8F4] border border-[#F2E7EB] min-h-[300px]">
              {!heroImageFailed ? (
                <img
                  src={heroBoothImage}
                  alt="Cute pastel pink instant camera surrounded by four-cut couple photo strips, lavender washi tape, peach hearts, and stars"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImageFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[340px] flex flex-col items-center justify-center p-8 text-center bg-[#FCF8F4]">
                  <div className="w-16 h-16 rounded-2xl bg-[#FFF0F4] border border-[#F494AE] flex items-center justify-center mb-4">
                    <Camera className="w-8 h-8 text-[#3F2E36]" />
                  </div>
                  <p className="font-display text-2xl font-semibold text-[#3F2E36]">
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
                <p className="font-hand text-2xl text-[#3F2E36] leading-none">
                  same smile, two cities! ♡
                </p>
                <p className="text-xs text-[#8A717B] mt-1">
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
        className="mt-16 pt-10 border-t border-[#EDE0E4] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8"
      >
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#B85D78]">01 · Invite</p>
          <h2 className="font-display text-lg font-semibold text-[#3F2E36]">
            Share a sweet booth link
          </h2>
          <p className="text-sm text-[#6E5661] leading-relaxed">
            Open a private couple room and send the 6-letter code or invite link to your favorite person.
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[#7C62AD]">02 · Pose Together</p>
          <h2 className="font-display text-lg font-semibold text-[#3F2E36]">
            50:50 split-frame turns
          </h2>
          <p className="text-sm text-[#6E5661] leading-relaxed">
            You fill the left side, your partner fills the right side — each frame stitches you side-by-side.
          </p>
        </div>

        <div id="layouts" className="space-y-2">
          <p className="text-xs font-medium text-[#A46846]">03 · Four-Cut Style</p>
          <h2 className="font-display text-lg font-semibold text-[#3F2E36]">
            4 minimalist strip layouts
          </h2>
          <p className="text-sm text-[#6E5661] leading-relaxed">
            Switch between Classic 4-Frame, 6-Frame Strip, 2x2 Collage, or Couple Timeline.
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[#B85D78]">04 · Keepsake</p>
          <h2 className="font-display text-lg font-semibold text-[#3F2E36]">
            Stickers, notes &amp; save
          </h2>
          <p className="text-sm text-[#6E5661] leading-relaxed">
            Add delicate sticker templates, soft filters, and handwritten captions before saving in HD.
          </p>
        </div>
      </section>

      <footer className="mt-14 pt-6 border-t border-[#EDE0E4] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8A717B]">
        <div className="flex items-center gap-2">
          <Heart className="w-3.5 h-3.5 text-[#E97897] fill-[#FFC2D1]" />
          <span>TwoFrames · Made for long-distance photo dates &amp; besties</span>
        </div>
        <span>Photos stay private inside your live booth room</span>
      </footer>
    </main>
  );
};
