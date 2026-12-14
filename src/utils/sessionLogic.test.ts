import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceFromCompletedFrame,
  applyHalfShotCapture,
  areAllFramesCompleted,
  buildLeadSequence,
  canStartSession,
  createDefaultStripSettings,
  createEmptyFrames,
  formatStripHeaderTitle,
  generateSessionCode,
  getActiveCaptureState,
  normalizeAvatarIcon,
  normalizeEmoteStyle,
  normalizeReactionKind,
  normalizeSessionCode,
  updateSessionConfig,
  validateParticipantName,
} from './sessionLogic';
import type { BoothSession } from '../shared/types';

function makeMockSession(overrides?: Partial<BoothSession>): BoothSession {
  const leadSequence = buildLeadSequence(4, 'a-first');
  return {
    code: 'LUV428',
    phase: 'waiting',
    frameCount: 4,
    turnOrderPreset: 'a-first',
    leadSequence,
    activeFrameIndex: 0,
    retakeTarget: null,
    participants: {
      A: {
        role: 'A',
        participantId: 'p-a',
        name: 'Jisoo',
        avatar: 'rose',
        connected: true,
        activity: 'ready',
        joinedAt: 1000,
      },
      B: {
        role: 'B',
        participantId: 'p-b',
        name: 'Minho',
        avatar: 'peach',
        connected: true,
        activity: 'ready',
        joinedAt: 2000,
      },
    },
    frames: createEmptyFrames(leadSequence),
    stripSettings: createDefaultStripSettings(4),
    createdAt: 1000,
    updatedAt: 2000,
    ...overrides,
  };
}

test('generateSessionCode and normalizeSessionCode work deterministically', () => {
  const seen = new Set<string>();
  const code = generateSessionCode(seen);
  assert.equal(code.length, 6);
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(normalizeSessionCode(' luv-42a '), 'LUV42A');
});

test('validateParticipantName rejects invalid names', () => {
  assert.ok(validateParticipantName('   '));
  assert.ok(validateParticipantName('A'));
  assert.ok(validateParticipantName('A'.repeat(25)));
  assert.equal(validateParticipantName('Hannah'), null);
});

test('buildLeadSequence supports a-first, b-first, alternating-lead, and custom', () => {
  assert.deepEqual(buildLeadSequence(4, 'a-first'), ['A', 'A', 'A', 'A']);
  assert.deepEqual(buildLeadSequence(4, 'b-first'), ['B', 'B', 'B', 'B']);
  assert.deepEqual(buildLeadSequence(4, 'alternating-lead'), ['A', 'B', 'A', 'B']);
  assert.deepEqual(buildLeadSequence(4, 'custom', ['B', 'A', 'A', 'B']), ['B', 'A', 'A', 'B']);
});

test('canStartSession requires both participants connected', () => {
  const ready = makeMockSession();
  assert.equal(canStartSession(ready), true);
  assert.equal(
    canStartSession(makeMockSession({ participants: { A: ready.participants.A, B: null } })),
    false
  );
});

test('split-frame capture fills LEFT (A) then RIGHT (B) inside the same frame before advancing', () => {
  let session = makeMockSession({ phase: 'capturing' });

  // Frame 1 starts with A (LEFT)
  let state = getActiveCaptureState(session);
  assert.deepEqual(state, {
    frameIndex: 0,
    role: 'A',
    side: 'left',
    isRetake: false,
    frameCompleted: false,
  });

  // B cannot capture out of turn
  assert.throws(() => {
    applyHalfShotCapture(session, 0, 'B', 'b-img', 3000);
  });

  // A captures LEFT of Frame 1
  session = applyHalfShotCapture(session, 0, 'A', 'a-frame0', 3000);
  assert.equal(session.frames[0].left?.imageDataUrl, 'a-frame0');
  assert.equal(session.frames[0].right, null);
  assert.equal(session.frames[0].completed, false);

  // Cannot advance until B fills RIGHT
  assert.throws(() => {
    advanceFromCompletedFrame(session, 3100);
  });

  // Now B's turn for RIGHT of Frame 1
  state = getActiveCaptureState(session);
  assert.deepEqual(state, {
    frameIndex: 0,
    role: 'B',
    side: 'right',
    isRetake: false,
    frameCompleted: false,
  });

  session = applyHalfShotCapture(session, 0, 'B', 'b-frame0', 3500);
  assert.equal(session.frames[0].completed, true);
  assert.equal(session.frames[0].left?.role, 'A');
  assert.equal(session.frames[0].right?.role, 'B');

  // Frame 1 is completed and pauses for review/continue
  state = getActiveCaptureState(session);
  assert.equal(state?.frameCompleted, true);
  assert.equal(session.phase, 'capturing');

  // Advance moves to Frame 2
  session = advanceFromCompletedFrame(session, 4000);
  assert.equal(session.activeFrameIndex, 1);
  assert.equal(session.phase, 'capturing');
});

test('b-first lead order still places B on RIGHT and A on LEFT', () => {
  const leadSequence = buildLeadSequence(4, 'b-first');
  let session = makeMockSession({
    phase: 'capturing',
    turnOrderPreset: 'b-first',
    leadSequence,
    frames: createEmptyFrames(leadSequence),
  });

  const firstState = getActiveCaptureState(session);
  assert.equal(firstState?.role, 'B');
  assert.equal(firstState?.side, 'right');

  session = applyHalfShotCapture(session, 0, 'B', 'b-shot', 100);
  assert.equal(session.frames[0].right?.imageDataUrl, 'b-shot');
  assert.equal(session.frames[0].left, null);

  const secondState = getActiveCaptureState(session);
  assert.equal(secondState?.role, 'A');
  assert.equal(secondState?.side, 'left');
});

test('advancing after all frames are completed transitions to studio', () => {
  let session = makeMockSession({ phase: 'capturing' });
  for (let i = 0; i < 4; i++) {
    session = applyHalfShotCapture(session, i, 'A', `a-${i}`, 1000 + i * 10);
    session = applyHalfShotCapture(session, i, 'B', `b-${i}`, 1005 + i * 10);
    assert.equal(areAllFramesCompleted(session), i === 3);
    session = advanceFromCompletedFrame(session, 2000 + i * 10);
  }
  assert.equal(session.phase, 'studio');
});

test('retakeTarget targets specific user side inside a completed frame', () => {
  let session = makeMockSession({ phase: 'capturing' });
  session = applyHalfShotCapture(session, 0, 'A', 'a-orig', 100);
  session = applyHalfShotCapture(session, 0, 'B', 'b-orig', 200);
  session.retakeTarget = { frameIndex: 0, role: 'A' };

  const state = getActiveCaptureState(session);
  assert.deepEqual(state, {
    frameIndex: 0,
    role: 'A',
    side: 'left',
    isRetake: true,
    frameCompleted: false,
  });

  session = applyHalfShotCapture(session, 0, 'A', 'a-retake', 300);
  assert.equal(session.frames[0].left?.imageDataUrl, 'a-retake');
  assert.equal(session.frames[0].right?.imageDataUrl, 'b-orig');
  assert.equal(session.frames[0].completed, true);
  assert.equal(session.retakeTarget, null);
});

test('updateSessionConfig resets frames cleanly when frame count changes', () => {
  const session = makeMockSession();
  const sixFrame = updateSessionConfig(session, 6, 'alternating-lead', undefined, 9000);
  assert.equal(sixFrame.frameCount, 6);
  assert.equal(sixFrame.frames.length, 6);
  assert.deepEqual(sixFrame.leadSequence, ['A', 'B', 'A', 'B', 'A', 'B']);
  assert.equal(sixFrame.stripSettings.layout, 'vertical-6');
});

test('avatar icon, emote style, reaction kind, and custom strip header helpers normalize cleanly', () => {
  assert.equal(normalizeAvatarIcon('bunny'), 'bunny');
  assert.equal(normalizeAvatarIcon('unknown-icon'), 'initial');
  assert.equal(normalizeEmoteStyle('pixel'), 'pixel');
  assert.equal(normalizeEmoteStyle('kawaii'), 'kawaii');
  assert.equal(normalizeEmoteStyle(undefined), 'kawaii');
  assert.equal(normalizeEmoteStyle('retro-3d'), 'kawaii');
  assert.equal(normalizeReactionKind('sparkle'), 'sparkle');
  assert.equal(normalizeReactionKind('invalid'), 'heart');

  assert.equal(formatStripHeaderTitle('', 'Jisoo', 'Minho'), 'Jisoo ♡ Minho');
  assert.equal(formatStripHeaderTitle('   ', 'Jisoo', 'Minho'), 'Jisoo ♡ Minho');
  assert.equal(formatStripHeaderTitle('Day 300 ♡', 'Jisoo', 'Minho'), 'Day 300 ♡');
  assert.equal(formatStripHeaderTitle('A'.repeat(40), 'Jisoo', 'Minho').length, 32);

  const defaults = createDefaultStripSettings(4);
  assert.equal(defaults.pattern, 'solid');
  assert.equal(defaults.headerTitle, '');
});
