import React, { useState } from 'react';
import { Check, Copy, Heart, Link2, Play, RefreshCw, Sparkles, Users } from 'lucide-react';
import type {
  BoothSession,
  EmoteStyle,
  FrameCount,
  Participant,
  ParticipantRole,
  ReactionKind,
  TurnOrderPreset,
} from '../shared/types';
import {
  buildLeadSequence,
  canStartSession,
} from '../utils/sessionLogic';
import { AvatarBadge } from './AvatarBadge';
import { ReactionBar } from './ReactionBar';

interface WaitingRoomProps {
  session: BoothSession;
  yourRole: ParticipantRole;
  emoteStyle?: EmoteStyle;
  onUpdateConfig: (
    frameCount: FrameCount,
    preset: TurnOrderPreset,
    leadSequence?: ParticipantRole[]
  ) => void;
  onStartPhotobooth: () => void;
  onSendReaction: (kind: ReactionKind) => void;
  onShowToast?: (message: string) => void;
  socketReady?: boolean;
}

const ORDER_PRESETS: { id: TurnOrderPreset; label: string; summary: string }[] = [
  { id: 'a-first', label: 'Left First', summary: 'A (Left) → B (Right)' },
  { id: 'b-first', label: 'Right First', summary: 'B (Right) → A (Left)' },
  { id: 'alternating-lead', label: 'Alternate Lead', summary: 'Swap each frame' },
];

export const WaitingRoom: React.FC<WaitingRoomProps> = ({
  session,
  yourRole,
  emoteStyle = 'kawaii',
  onUpdateConfig,
  onStartPhotobooth,
  onSendReaction,
  onShowToast,
  socketReady = true,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const bothConnected = canStartSession(session);
  const inviteUrl = (() => {
    const url = new URL(window.location.href);
    url.searchParams.set('session', session.code);
    return url.toString();
  })();

  const copyText = async (text: string, type: 'code' | 'link') => {
    const markCopied = () => {
      if (type === 'code') {
        setCopiedCode(true);
        onShowToast?.(`Copied booth code ${session.code} ♡`);
        window.setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        onShowToast?.('Invitation link copied! Send it to your partner ♡');
        window.setTimeout(() => setCopiedLink(false), 1800);
      }
    };
    const fallbackCopy = (value: string) => {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      document.body.removeChild(textarea);
      return ok;
    };
    try {
      await navigator.clipboard.writeText(text);
      markCopied();
    } catch {
      if (fallbackCopy(text)) {
        markCopied();
      } else {
        onShowToast?.("Couldn't copy that — please copy it manually ♡");
      }
    }
  };

  const handleToggleFrameLead = (frameIdx: number) => {
    const nextSequence = [...session.leadSequence];
    nextSequence[frameIdx] = nextSequence[frameIdx] === 'A' ? 'B' : 'A';
    onUpdateConfig(session.frameCount, 'custom', nextSequence);
  };

  const renderParticipantCard = (role: ParticipantRole, participant: Participant | null) => {
    const isYou = role === yourRole;
    const isConnected = Boolean(participant?.connected);
    const sideLabel = role === 'A' ? 'Left Side' : 'Right Side';
    const cardBorder =
      role === 'A'
        ? 'border-[#F4CED9] bg-white/95'
        : 'border-[#DFD5FA] bg-white/95';

    return (
      <div
        className={`rounded-2xl sm:rounded-3xl border p-3 sm:p-6 transition-all ${
          participant
            ? `${cardBorder} shadow-[0_12px_32px_-24px_rgba(63,46,54,0.16)]`
            : 'bg-white/60 border-dashed border-[#E2CFD6]'
        }`}
      >
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          {participant ? (
            <div className="relative flex items-center justify-center shrink-0">
              <span className="sm:hidden">
                <AvatarBadge
                  avatar={participant.avatar}
                  avatarIcon={participant.avatarIcon}
                  emoteStyle={participant.emoteStyle ?? emoteStyle}
                  name={participant.name}
                  size="xs"
                />
              </span>
              <span className="hidden sm:block">
                <AvatarBadge
                  avatar={participant.avatar}
                  avatarIcon={participant.avatarIcon}
                  emoteStyle={participant.emoteStyle ?? emoteStyle}
                  name={participant.name}
                  size="lg"
                />
              </span>
            </div>
          ) : (
            <div className="w-10 h-10 sm:w-20 sm:h-20 rounded-full bg-[#FFF2F5] border border-dashed border-[#F494AE] flex items-center justify-center shrink-0 animate-float-gentle">
              <Users className="w-5 h-5 sm:w-7 sm:h-7 text-[#755668]" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="text-[10px] sm:text-xs font-medium text-[#755668]">
              Partner {role} · {sideLabel}
              {isYou ? ' · You' : ''}
            </p>
            <h2 className="font-display text-base sm:text-2xl font-semibold text-[#3F2E36] truncate mt-0.5">
              {participant ? participant.name : 'Waiting for your other half ♡'}
            </h2>
            <div aria-live="polite" className="flex items-center gap-2 mt-1 sm:mt-2 text-[11px] sm:text-sm">
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isConnected
                    ? 'bg-[#489B6E]'
                    : participant
                      ? 'bg-[#E39D4D]'
                      : 'bg-[#F494AE]'
                }`}
              />
              <span
                className={
                  isConnected
                    ? 'text-[#2C6847] font-semibold'
                    : 'text-[#705963] font-medium'
                }
              >
                {isConnected
                  ? 'Connected & ready'
                  : participant
                    ? 'Reconnecting...'
                    : 'Waiting to join...'}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const partnerAName = session.participants.A?.name ?? 'Partner A';
  const partnerBName = session.participants.B?.name ?? 'Partner B';
  const firstLeadRole = session.leadSequence[0] ?? 'A';
  const firstLeadName = firstLeadRole === 'A' ? partnerAName : partnerBName;
  const firstLeadSide = firstLeadRole === 'A' ? 'left' : 'right';

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-2 pb-24 sm:py-10 sm:pb-10 space-y-3 sm:space-y-8 animate-page-in">
      {/* Header + Minimalist Booth Ticket */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#7A4A5E]">
            Waiting Space · Live Couple Sync
          </p>
          <h1 className="font-display text-[19px] sm:text-4xl font-semibold tracking-tight leading-tight text-[#3F2E36]">
            {bothConnected
              ? "Yay! You're both here!"
              : 'Waiting for your other half ♡'}
          </h1>
          <p className="text-sm sm:text-base text-[#6E5661] line-clamp-2 sm:line-clamp-none">
            {bothConnected
              ? 'Ready for a little photo date? Each frame pairs left & right side-by-side.'
              : 'Share your booth code or invite link below so your partner can hop in.'}
          </p>
        </div>

        {/* Sleek Booth Code & Share Ticket */}
        <div className="bg-white/95 border border-[#EDE0E4] rounded-2xl w-full sm:w-auto flex-nowrap items-center gap-2 sm:gap-4 flex px-3 py-2.5 sm:px-5 sm:py-3.5 shrink-0 shadow-[0_10px_28px_-22px_rgba(63,46,54,0.16)]">
          <div className="min-w-0">
            <p className="text-[11px] font-medium tracking-wide text-[#755668]">Booth code</p>
            <p
              data-testid="session-code-display"
              className="font-mono text-base sm:text-2xl font-bold tracking-[0.14em] sm:tracking-[0.2em] text-[#3F2E36] tabular-nums break-all min-w-0"
            >
              {session.code}
            </p>
          </div>
          <div className="h-9 w-px bg-[#EDE0E4] hidden sm:block" />
          <div className="flex flex-1 sm:flex-none items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(session.code, 'code')}
              className="btn-cute flex-1 sm:flex-none min-h-9 sm:min-h-0 px-2.5 sm:px-3.5 py-2 rounded-full bg-[#FCF8F4] border border-[#EDE0E4] hover:border-[#F494AE] text-[11px] sm:text-xs font-semibold text-[#3F2E36] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-[#2C6847]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              onClick={() => copyText(inviteUrl, 'link')}
              className="btn-cute flex-1 sm:flex-none min-h-9 sm:min-h-0 px-2.5 sm:px-4 py-2 rounded-full bg-[#FF8FAB] hover:bg-[#FA7C9C] text-[11px] sm:text-xs font-semibold text-[#3F2E36] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-[#2C6847]" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Link Copied!' : 'Share Link'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Two Partner Cards with Delicate Heart Connector */}
      <section aria-label="Connected participants" className="relative">
        <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
          <div className="md:col-span-5">{renderParticipantCard('A', session.participants.A)}</div>

          {/* Decorative Heart Connector */}
          <div className="md:col-span-1 flex flex-row md:flex-col items-center justify-center gap-2 py-1">
            <div className="hidden md:block w-px h-4 border-l border-dashed border-[#E6CFD7]" />
            <div
              className={`w-8 h-8 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border transition-all ${
                bothConnected
                  ? 'bg-[#FF8FAB] border-[#FF8FAB] shadow-[0_8px_18px_-8px_rgba(255,143,171,0.75)] animate-heart-soft'
                  : 'bg-white border-[#EDE0E4]'
              }`}
              aria-hidden="true"
            >
              <Heart
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                  bothConnected
                    ? 'text-[#3F2E36] fill-[#3F2E36]'
                    : 'text-[#E97897] fill-[#FFD9E3]'
                }`}
              />
            </div>
            <div className="hidden md:block w-px h-4 border-l border-dashed border-[#DDD3F6]" />
            {!bothConnected && (
              <span className="text-[11px] font-medium text-[#755668] md:text-center">
                linking...
              </span>
            )}
          </div>

          <div className="md:col-span-5">{renderParticipantCard('B', session.participants.B)}</div>
        </div>

        {/* Live Reaction Dock */}
        <div className="mt-4 sm:mt-5 flex flex-col items-center gap-3">
          {bothConnected && (
            <div className="flex items-center justify-center gap-2 text-xs font-medium text-[#8A5A6C]">
              <Sparkles className="w-3.5 h-3.5 text-[#E97897]" />
              <span>Both cameras linked — ready to pose side by side!</span>
            </div>
          )}
          <ReactionBar
            onSendReaction={onSendReaction}
            emoteStyle={session.participants[yourRole]?.emoteStyle ?? emoteStyle}
            socketReady={socketReady}
          />
        </div>
      </section>

      {/* Split-Frame Booth Setup & Start CTA */}
      <section className="bg-white/95 border border-[#EDE0E4] rounded-2xl sm:rounded-3xl p-3 sm:p-7 space-y-2.5 sm:space-y-6 shadow-[0_14px_34px_-24px_rgba(63,46,54,0.14)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base sm:text-xl font-semibold text-[#3F2E36]">
              Split-Frame Order &amp; Strip Size
            </h2>
            <p className="text-xs sm:text-sm text-[#6E5661] mt-0.5">
              Every frame pairs {partnerAName} (left) &amp; {partnerBName} (right). Tap any frame to swap who goes first.
            </p>
          </div>

          {/* Frame Count Selector */}
          <div
            role="group"
            aria-label="Frame count"
            className="flex sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 bg-[#F7EFF1] rounded-full self-start"
          >
            {([4, 6] as FrameCount[]).map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={session.frameCount === count}
                onClick={() =>
                  onUpdateConfig(
                    count,
                    session.turnOrderPreset === 'custom' ? 'a-first' : session.turnOrderPreset
                  )
                }
                className={`flex-1 sm:flex-none min-h-9 sm:min-h-11 px-4 py-1.5 inline-flex items-center justify-center text-[11px] sm:text-sm font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
                  session.frameCount === count
                    ? 'bg-white text-[#3F2E36] shadow-xs'
                    : 'text-[#755668] hover:text-[#3F2E36]'
                }`}
              >
                {count} Frames
              </button>
            ))}
          </div>
        </div>

        {session.turnOrderPreset === 'custom' && (
          <p className="text-xs font-medium text-[#755668]">
            Heads up: changing the frame count will reset your custom turn order to Left First.
          </p>
        )}

        {/* Order Presets */}
        <div role="group" aria-label="Turn order preset" className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
          {ORDER_PRESETS.map((preset) => {
            const active = session.turnOrderPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onUpdateConfig(
                    session.frameCount,
                    preset.id,
                    buildLeadSequence(session.frameCount, preset.id)
                  )
                }
                className={`btn-cute min-h-8 sm:min-h-11 w-full sm:w-auto max-w-full px-3 sm:px-4 py-1.5 sm:py-2 inline-flex items-center justify-start sm:justify-center rounded-full text-[11px] sm:text-xs font-semibold leading-tight border transition-colors cursor-pointer whitespace-normal sm:whitespace-nowrap ${
                  active
                    ? 'bg-[#3F2E36] text-[#FCF8F4] border-[#3F2E36]'
                    : 'bg-[#FCF8F4] text-[#5E4752] border-[#EDE0E4] hover:border-[#F494AE]'
                }`}
              >
                {preset.label} · {preset.summary}
              </button>
            );
          })}
        </div>

        {/* Interactive Split-Frame Preview Slots */}
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5">
          {session.leadSequence.map((leadRole, idx) => {
            const firstLabel = leadRole === 'A' ? partnerAName : partnerBName;

            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleToggleFrameLead(idx)}
                aria-label={`Frame ${idx + 1}: ${firstLabel} captures first. Click to swap starter.`}
                className="btn-cute p-2.5 sm:p-3.5 rounded-2xl border border-[#EDE0E4] bg-[#FCF8F4] hover:border-[#F494AE] text-left cursor-pointer space-y-2 sm:space-y-2.5"
              >
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-medium text-[#755668]">
                  <span>Frame {idx + 1} · 50/50</span>
                  <RefreshCw className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                </div>

                {/* Mini 50:50 split preview */}
                <div className="grid grid-cols-2 rounded-xl overflow-hidden border border-[#EAE0E4] text-[10px] sm:text-[11px] font-semibold">
                  <div
                    className={`min-w-0 py-1.5 sm:py-2 px-2 truncate text-center border-r border-[#EAE0E4] ${
                      leadRole === 'A'
                        ? 'bg-[#FFD9E3]/75 text-[#3F2E36]'
                        : 'bg-white text-[#755668]'
                    }`}
                  >
                    {partnerAName}
                  </div>
                  <div
                    className={`min-w-0 py-1.5 sm:py-2 px-2 truncate text-center ${
                      leadRole === 'B'
                        ? 'bg-[#E3D6FF]/75 text-[#3F2E36]'
                        : 'bg-white text-[#755668]'
                    }`}
                  >
                    {partnerBName}
                  </div>
                </div>

                <p className="text-[10px] sm:text-[11px] text-[#705963] truncate">
                  Starts: <span className="font-semibold text-[#3F2E36]">{firstLabel}</span>
                </p>
              </button>
            );
          })}
        </div>

        <div className="fixed inset-x-0 bottom-0 z-30 sm:static bg-white/95 sm:bg-transparent backdrop-blur-sm sm:backdrop-blur-0 border-t border-[#EDE0E4] sm:border-0 sm:border-t px-4 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] sm:p-0 sm:pt-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p id="start-hint" className="text-[11px] sm:text-sm text-center sm:text-left line-clamp-1 sm:line-clamp-none text-[#6E5661]">
            {bothConnected
              ? `${firstLeadName} poses on the ${firstLeadSide} side of Frame 1 first!`
              : 'Waiting for your partner to connect so we can open the camera booth ♡'}
          </p>
          <span id="start-requirement" className="sr-only">
            Both partners must be connected before the photobooth can start.
          </span>
          <button
            type="button"
            disabled={!bothConnected}
            aria-describedby="start-hint start-requirement"
            onClick={onStartPhotobooth}
            className="btn-cute w-full sm:w-auto min-h-12 sm:min-h-11 px-7 py-2.5 sm:py-3.5 rounded-full bg-[#FF8FAB] hover:bg-[#FA7C9C] disabled:bg-[#E7D9DE] disabled:text-[#5E4752] text-[#3F2E36] font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap shadow-[0_10px_22px_-12px_rgba(255,143,171,0.8)] disabled:shadow-none"
          >
            <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
            <span>Start Photobooth ♡</span>
          </button>
        </div>
      </section>
    </main>
  );
};
