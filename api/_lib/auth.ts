import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { ParticipantRole } from '../../src/shared/types.js';
import type { SessionSecrets } from './store.js';

export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function tokenMatchesHash(token: string, storedHash: string | undefined): boolean {
  if (!token || !storedHash) return false;
  const actual = Buffer.from(hashToken(token), 'utf8');
  const expected = Buffer.from(storedHash, 'utf8');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Role is derived ONLY from a Bearer token hash match against stored secrets. */
export function roleFromToken(
  secrets: SessionSecrets,
  token: string | null | undefined
): ParticipantRole | null {
  if (!token) return null;
  if (tokenMatchesHash(token, secrets.A)) return 'A';
  if (tokenMatchesHash(token, secrets.B)) return 'B';
  return null;
}
