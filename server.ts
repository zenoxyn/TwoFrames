import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  BoothSession,
  ClientMessage,
  Participant,
  ParticipantRole,
  ServerMessage,
} from './src/shared/types';
import {
  advanceFromCompletedFrame,
  applyHalfShotCapture,
  areAllFramesCompleted,
  buildLeadSequence,
  canStartSession,
  createDefaultStripSettings,
  createEmptyFrames,
  generateSessionCode,
  normalizeAvatarIcon,
  normalizeEmoteStyle,
  normalizeReactionKind,
  normalizeSessionCode,
  updateSessionConfig,
  validateParticipantName,
} from './src/utils/sessionLogic';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

interface SocketMeta {
  code: string;
  role: ParticipantRole;
  participantId: string;
}

const sessions = new Map<string, BoothSession>();
const roomSockets = new Map<string, Set<WebSocket>>();
const socketMeta = new Map<WebSocket, SocketMeta>();

function sendToSocket(ws: WebSocket, payload: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function sendError(ws: WebSocket, code: string, message: string) {
  sendToSocket(ws, { type: 'error', code, message });
}

function broadcastSession(session: BoothSession) {
  const sockets = roomSockets.get(session.code);
  if (!sockets) return;
  for (const client of sockets) {
    const meta = socketMeta.get(client);
    if (!meta) continue;
    sendToSocket(client, {
      type: 'session:state',
      session,
      yourRole: meta.role,
    });
  }
}

function broadcastToRoom(code: string, payload: ServerMessage) {
  const sockets = roomSockets.get(code);
  if (!sockets) return;
  for (const client of sockets) {
    sendToSocket(client, payload);
  }
}

function detachSocket(ws: WebSocket) {
  const meta = socketMeta.get(ws);
  if (!meta) return;
  socketMeta.delete(ws);

  const sockets = roomSockets.get(meta.code);
  if (sockets) {
    sockets.delete(ws);
    if (sockets.size === 0) {
      roomSockets.delete(meta.code);
    }
  }

  const session = sessions.get(meta.code);
  if (!session) return;

  const participant = session.participants[meta.role];
  if (participant && participant.participantId === meta.participantId) {
    const stillConnectedElsewhere =
      sockets &&
      Array.from(sockets).some((s) => {
        const m = socketMeta.get(s);
        return m?.participantId === meta.participantId;
      });

    if (!stillConnectedElsewhere) {
      session.participants[meta.role] = {
        ...participant,
        connected: false,
        activity: 'idle',
      };
      session.updatedAt = Date.now();
      broadcastSession(session);
    }
  }
}

function attachSocket(ws: WebSocket, code: string, role: ParticipantRole, participantId: string) {
  const existingMeta = socketMeta.get(ws);
  if (existingMeta && existingMeta.code !== code) {
    detachSocket(ws);
  }
  socketMeta.set(ws, { code, role, participantId });
  let sockets = roomSockets.get(code);
  if (!sockets) {
    sockets = new Set();
    roomSockets.set(code, sockets);
  }
  sockets.add(ws);
}

// Periodically prune expired sessions older than 24h
setInterval(() => {
  const now = Date.now();
  for (const [code, session] of sessions.entries()) {
    if (now - session.updatedAt > SESSION_TTL_MS) {
      sessions.delete(code);
      roomSockets.delete(code);
    }
  }
}, 60 * 60 * 1000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeSessions: sessions.size });
  });

  app.get('/api/sessions/:code', (req, res) => {
    const code = normalizeSessionCode(req.params.code || '');
    const session = sessions.get(code);
    if (!session) {
      res.status(404).json({ exists: false, message: 'Session not found. Check your code and try again.' });
      return;
    }
    const isFull = Boolean(
      session.participants.A?.connected && session.participants.B?.connected
    );
    res.json({
      exists: true,
      code: session.code,
      phase: session.phase,
      isFull,
      hostName: session.participants.A?.name ?? 'Partner A',
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 12 * 1024 * 1024,
  });

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        sendError(ws, 'BAD_JSON', 'Invalid message format.');
        return;
      }

      if (msg.type === 'session:create') {
        const nameErr = validateParticipantName(msg.name);
        if (nameErr) {
          sendError(ws, 'INVALID_NAME', nameErr);
          return;
        }
        const existingCodes = new Set(sessions.keys());
        const code = generateSessionCode(existingCodes);
        const now = Date.now();
        const participantA: Participant = {
          role: 'A',
          participantId: msg.participantId,
          name: msg.name.trim(),
          avatar: msg.avatar,
          avatarIcon: normalizeAvatarIcon(msg.avatarIcon),
          emoteStyle: normalizeEmoteStyle(msg.emoteStyle),
          connected: true,
          activity: 'ready',
          joinedAt: now,
        };
        const leadSequence = buildLeadSequence(4, 'a-first');
        const session: BoothSession = {
          code,
          phase: 'waiting',
          frameCount: 4,
          turnOrderPreset: 'a-first',
          leadSequence,
          activeFrameIndex: 0,
          retakeTarget: null,
          participants: {
            A: participantA,
            B: null,
          },
          frames: createEmptyFrames(leadSequence),
          stripSettings: createDefaultStripSettings(4),
          createdAt: now,
          updatedAt: now,
        };
        sessions.set(code, session);
        attachSocket(ws, code, 'A', msg.participantId);
        broadcastSession(session);
        return;
      }

      if (msg.type === 'session:join') {
        const code = normalizeSessionCode(msg.code);
        const session = sessions.get(code);
        if (!session) {
          sendError(ws, 'NOT_FOUND', 'We could not find a photobooth with that code.');
          return;
        }
        const nameErr = validateParticipantName(msg.name);
        if (nameErr) {
          sendError(ws, 'INVALID_NAME', nameErr);
          return;
        }
        const now = Date.now();

        // Check if this participantId already belongs to A or B
        if (session.participants.A?.participantId === msg.participantId) {
          session.participants.A = {
            ...session.participants.A,
            name: msg.name.trim(),
            avatar: msg.avatar,
            avatarIcon: normalizeAvatarIcon(msg.avatarIcon),
            emoteStyle: normalizeEmoteStyle(msg.emoteStyle),
            connected: true,
            activity: 'ready',
          };
          session.updatedAt = now;
          attachSocket(ws, code, 'A', msg.participantId);
          broadcastSession(session);
          return;
        }

        if (session.participants.B?.participantId === msg.participantId) {
          session.participants.B = {
            ...session.participants.B,
            name: msg.name.trim(),
            avatar: msg.avatar,
            avatarIcon: normalizeAvatarIcon(msg.avatarIcon),
            emoteStyle: normalizeEmoteStyle(msg.emoteStyle),
            connected: true,
            activity: 'ready',
          };
          session.updatedAt = now;
          attachSocket(ws, code, 'B', msg.participantId);
          broadcastSession(session);
          return;
        }

        // Fill empty slot B, or empty/disconnected slot if someone left before starting
        if (!session.participants.B || !session.participants.B.connected) {
          session.participants.B = {
            role: 'B',
            participantId: msg.participantId,
            name: msg.name.trim(),
            avatar: msg.avatar,
            avatarIcon: normalizeAvatarIcon(msg.avatarIcon),
            emoteStyle: normalizeEmoteStyle(msg.emoteStyle),
            connected: true,
            activity: 'ready',
            joinedAt: now,
          };
          session.updatedAt = now;
          attachSocket(ws, code, 'B', msg.participantId);
          broadcastSession(session);
          return;
        }

        if (!session.participants.A || !session.participants.A.connected) {
          session.participants.A = {
            role: 'A',
            participantId: msg.participantId,
            name: msg.name.trim(),
            avatar: msg.avatar,
            avatarIcon: normalizeAvatarIcon(msg.avatarIcon),
            emoteStyle: normalizeEmoteStyle(msg.emoteStyle),
            connected: true,
            activity: 'ready',
            joinedAt: now,
          };
          session.updatedAt = now;
          attachSocket(ws, code, 'A', msg.participantId);
          broadcastSession(session);
          return;
        }

        sendError(ws, 'SESSION_FULL', 'This photobooth session already has two connected people.');
        return;
      }

      if (msg.type === 'session:reconnect') {
        const code = normalizeSessionCode(msg.code);
        const session = sessions.get(code);
        if (!session) {
          sendError(ws, 'NOT_FOUND', 'Session expired or not found.');
          return;
        }
        let role: ParticipantRole | null = null;
        if (session.participants.A?.participantId === msg.participantId) role = 'A';
        else if (session.participants.B?.participantId === msg.participantId) role = 'B';

        if (!role) {
          sendError(ws, 'NOT_IN_SESSION', 'Please enter your name to join this session.');
          return;
        }

        const existing = session.participants[role]!;
        session.participants[role] = {
          ...existing,
          connected: true,
          activity: 'ready',
        };
        session.updatedAt = Date.now();
        attachSocket(ws, code, role, msg.participantId);
        broadcastSession(session);
        return;
      }

      // All remaining messages require valid room membership
      const code = normalizeSessionCode(msg.code);
      const session = sessions.get(code);
      if (!session) {
        sendError(ws, 'NOT_FOUND', 'Session not found.');
        return;
      }

      const senderRole: ParticipantRole | null =
        session.participants.A?.participantId === msg.participantId
          ? 'A'
          : session.participants.B?.participantId === msg.participantId
            ? 'B'
            : null;

      if (!senderRole) {
        sendError(ws, 'UNAUTHORIZED', 'You are not a participant in this session.');
        return;
      }

      if (msg.type === 'session:update_config') {
        if (session.phase !== 'waiting') {
          sendError(ws, 'INVALID_PHASE', 'Configuration can only be changed in the waiting room.');
          return;
        }
        const nextSession = updateSessionConfig(
          session,
          msg.frameCount,
          msg.turnOrderPreset,
          msg.leadSequence,
          Date.now()
        );
        sessions.set(code, nextSession);
        broadcastSession(nextSession);
        return;
      }

      if (msg.type === 'session:start') {
        if (!canStartSession(session)) {
          sendError(ws, 'WAITING_FOR_PARTNER', 'Wait until both partners are connected before starting.');
          return;
        }
        session.phase = 'capturing';
        session.updatedAt = Date.now();
        broadcastSession(session);
        return;
      }

      if (msg.type === 'participant:activity') {
        const participant = session.participants[senderRole];
        if (participant) {
          session.participants[senderRole] = {
            ...participant,
            activity: msg.activity,
          };
          session.updatedAt = Date.now();
          broadcastSession(session);
        }
        return;
      }

      if (msg.type === 'reaction:send') {
        const sender = session.participants[senderRole];
        if (!sender) return;
        const now = Date.now();
        broadcastToRoom(code, {
          type: 'reaction:burst',
          reaction: {
            id: `rx-${now}-${Math.random().toString(36).slice(2, 7)}`,
            senderRole,
            senderName: sender.name,
            senderAvatar: sender.avatar,
            senderIcon: normalizeAvatarIcon(sender.avatarIcon),
            senderEmoteStyle: normalizeEmoteStyle(sender.emoteStyle),
            kind: normalizeReactionKind(msg.kind),
            createdAt: now,
          },
        });
        return;
      }

      if (msg.type === 'frame:submit_half') {
        if (
          typeof msg.frameIndex !== 'number' ||
          !Number.isInteger(msg.frameIndex) ||
          typeof msg.imageDataUrl !== 'string' ||
          !msg.imageDataUrl.startsWith('data:image/') ||
          msg.imageDataUrl.length > 8 * 1024 * 1024
        ) {
          sendError(ws, 'CAPTURE_REJECTED', 'Invalid or oversized captured photo.');
          return;
        }
        try {
          const updated = applyHalfShotCapture(
            session,
            msg.frameIndex,
            senderRole,
            msg.imageDataUrl,
            Date.now()
          );
          if (updated.participants[senderRole]) {
            updated.participants[senderRole] = {
              ...updated.participants[senderRole]!,
              activity: 'ready',
            };
          }
          sessions.set(code, updated);
          broadcastSession(updated);
        } catch (err) {
          sendError(
            ws,
            'CAPTURE_REJECTED',
            err instanceof Error ? err.message : 'Unable to save captured photo.'
          );
        }
        return;
      }

      if (msg.type === 'frame:advance') {
        try {
          const updated = advanceFromCompletedFrame(session, Date.now());
          sessions.set(code, updated);
          broadcastSession(updated);
        } catch (err) {
          sendError(
            ws,
            'ADVANCE_REJECTED',
            err instanceof Error ? err.message : 'Complete both sides before continuing.'
          );
        }
        return;
      }

      if (msg.type === 'frame:request_retake') {
        if (
          typeof msg.frameIndex !== 'number' ||
          !Number.isInteger(msg.frameIndex) ||
          msg.frameIndex < 0 ||
          msg.frameIndex >= session.frameCount
        ) {
          sendError(ws, 'INVALID_SLOT', 'Invalid photo frame index.');
          return;
        }
        const target = session.frames[msg.frameIndex];
        const hasOwnHalf = senderRole === 'A' ? Boolean(target?.left) : Boolean(target?.right);
        if (!hasOwnHalf) {
          sendError(ws, 'NO_SHOT', 'You have not captured your side of this frame yet.');
          return;
        }
        session.phase = 'capturing';
        session.activeFrameIndex = msg.frameIndex;
        session.retakeTarget = { frameIndex: msg.frameIndex, role: senderRole };
        session.updatedAt = Date.now();
        broadcastSession(session);
        return;
      }

      if (msg.type === 'strip:update_settings') {
        const incoming = msg.stripSettings;
        if (!incoming || typeof incoming !== 'object') return;
        const allowedLayouts = new Set(['classic-4', 'vertical-6', 'collage-2x2', 'timeline']);
        const allowedFilters = new Set(['original', 'bw', 'vintage', 'soft-pink', 'warm-retro']);
        const allowedThemes = new Set(['cream', 'blush', 'lavender', 'peach', 'charcoal', 'polaroid']);
        const allowedPatterns = new Set(['solid', 'gingham', 'polkadot', 'hearts', 'ribbon']);
        const allowedStickerKinds = new Set(['heart', 'sparkles', 'star', 'bow', 'clover', 'moon', 'kiss', 'film']);

        const cleanStickers = Array.isArray(incoming.stickers)
          ? incoming.stickers
              .slice(0, 30)
              .filter(
                (s) =>
                  s &&
                  typeof s.id === 'string' &&
                  allowedStickerKinds.has(s.kind) &&
                  typeof s.x === 'number' &&
                  typeof s.y === 'number'
              )
              .map((s) => ({
                id: s.id.slice(0, 64),
                kind: s.kind,
                x: Math.min(0.98, Math.max(0.02, Number(s.x))),
                y: Math.min(0.98, Math.max(0.02, Number(s.y))),
                scale: Math.min(1.8, Math.max(0.5, Number(s.scale) || 1)),
                rotation: Math.min(45, Math.max(-45, Number(s.rotation) || 0)),
              }))
          : session.stripSettings.stickers;

        session.stripSettings = {
          layout: allowedLayouts.has(incoming.layout) ? incoming.layout : session.stripSettings.layout,
          filter: allowedFilters.has(incoming.filter) ? incoming.filter : session.stripSettings.filter,
          theme: allowedThemes.has(incoming.theme) ? incoming.theme : session.stripSettings.theme,
          pattern: incoming.pattern && allowedPatterns.has(incoming.pattern) ? incoming.pattern : 'solid',
          headerTitle: typeof incoming.headerTitle === 'string' ? incoming.headerTitle.slice(0, 32) : '',
          caption: typeof incoming.caption === 'string' ? incoming.caption.slice(0, 48) : '',
          showDateStamp: Boolean(incoming.showDateStamp),
          showFrameLabels: Boolean(incoming.showFrameLabels),
          stickers: cleanStickers,
        };
        session.updatedAt = Date.now();
        broadcastSession(session);
        return;
      }

      if (msg.type === 'session:back_to_studio') {
        if (areAllFramesCompleted(session)) {
          session.phase = 'studio';
          session.retakeTarget = null;
          session.updatedAt = Date.now();
          broadcastSession(session);
        } else {
          sendError(ws, 'INCOMPLETE_FRAMES', 'Both sides of every frame must be captured first.');
        }
        return;
      }

      if (msg.type === 'session:leave') {
        detachSocket(ws);
        return;
      }
    });

    ws.on('close', () => {
      detachSocket(ws);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TwoFrames photobooth server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
