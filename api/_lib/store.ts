import { randomBytes } from 'node:crypto';
import { Redis } from '@upstash/redis';
import type { BoothSession, ReactionBurst } from '../../src/shared/types.js';
import { ApiError } from './errors.js';

export interface SessionSecrets {
  A?: string;
  B?: string;
}

export interface SessionMeta {
  createdAt: number;
  lastSeen: { A?: number; B?: number };
  lastReactionAt: { A?: number; B?: number };
}

export interface SessionDoc {
  session: BoothSession;
  secrets: SessionSecrets;
  rev: number;
  reactions: ReactionBurst[];
  meta: SessionMeta;
}

export const SESSION_TTL_SECONDS = 24 * 60 * 60;

export interface SessionStore {
  load(code: string): Promise<SessionDoc | null>;
  save(code: string, doc: SessionDoc): Promise<void>;
  delete(code: string): Promise<void>;
  exists(code: string): Promise<boolean>;
  withLock<T>(code: string, fn: () => Promise<T> | T): Promise<T>;
  incrWindow(key: string, windowSeconds: number): Promise<number>;
}

function sessionKey(code: string): string {
  return `tf:session:${code}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function busyError(): ApiError {
  return new ApiError(409, 'SESSION_BUSY', 'Session is busy. Please try again.');
}

function createRedisStore(redis: Redis): SessionStore {
  return {
    async load(code) {
      const doc = await redis.get<SessionDoc>(sessionKey(code));
      return doc ?? null;
    },
    async save(code, doc) {
      await redis.set(sessionKey(code), doc, { ex: SESSION_TTL_SECONDS });
    },
    async delete(code) {
      await redis.del(sessionKey(code));
    },
    async exists(code) {
      return (await redis.exists(sessionKey(code))) > 0;
    },
    async incrWindow(key, windowSeconds) {
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, windowSeconds);
      }
      return count;
    },
    async withLock(code, fn) {
      const lockKey = `tf:lock:${code}`;
      const lockToken = randomBytes(16).toString('hex');
      let acquired = false;
      for (let attempt = 0; attempt < 25; attempt++) {
        const result = await redis.set(lockKey, lockToken, { nx: true, ex: 10 });
        if (result === 'OK') {
          acquired = true;
          break;
        }
        if (attempt < 24) await sleep(50);
      }
      if (!acquired) throw busyError();
      try {
        return await fn();
      } finally {
        try {
          const current = await redis.get<string>(lockKey);
          if (current === lockToken) {
            await redis.del(lockKey);
          }
        } catch {
          // Lock release is best-effort; the 10s TTL reclaims a stale lock.
        }
      }
    },
  };
}

interface MemoryState {
  docs: Map<string, SessionDoc>;
  locks: Map<string, Promise<void>>;
  windows: Map<string, { count: number; expiresAt: number }>;
}

const globalState = globalThis as unknown as { __twoframesMemoryStore?: MemoryState };
if (!globalState.__twoframesMemoryStore) {
  globalState.__twoframesMemoryStore = {
    docs: new Map(),
    locks: new Map(),
    windows: new Map(),
  };
}
const memoryState = globalState.__twoframesMemoryStore;

function createMemoryStore(): SessionStore {
  return {
    async load(code) {
      const doc = memoryState.docs.get(code);
      return doc ? clone(doc) : null;
    },
    async save(code, doc) {
      memoryState.docs.set(code, clone(doc));
    },
    async delete(code) {
      memoryState.docs.delete(code);
    },
    async exists(code) {
      return memoryState.docs.has(code);
    },
    async incrWindow(key, windowSeconds) {
      const now = Date.now();
      const entry = memoryState.windows.get(key);
      if (!entry || now >= entry.expiresAt) {
        memoryState.windows.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
        return 1;
      }
      entry.count += 1;
      return entry.count;
    },
    async withLock(code, fn) {
      const previous = memoryState.locks.get(code) ?? Promise.resolve();
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const chain = previous.then(
        () => gate,
        () => gate
      );
      memoryState.locks.set(code, chain);
      await previous.catch(() => undefined);
      try {
        return await fn();
      } finally {
        release();
        if (memoryState.locks.get(code) === chain) {
          memoryState.locks.delete(code);
        }
      }
    },
  };
}

let cachedStore: SessionStore | null = null;

export function getStore(): SessionStore {
  if (cachedStore) return cachedStore;
  // Accept both the current Upstash-for-Redis names and the legacy
  // Vercel KV names (same Upstash REST API underneath).
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (url && token) {
    cachedStore = createRedisStore(new Redis({ url, token }));
    return cachedStore;
  }
  if (process.env.NODE_ENV !== 'production') {
    cachedStore = createMemoryStore();
    return cachedStore;
  }
  throw new ApiError(500, 'CONFIG_ERROR', 'Server is not configured.');
}
