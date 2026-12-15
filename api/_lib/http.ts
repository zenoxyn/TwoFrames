import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ApiError } from './errors.js';

export function sendErrorBody(
  res: VercelResponse,
  status: number,
  code: string,
  message: string,
  extra?: Record<string, unknown>
): void {
  res.status(status).json({ ...(extra ?? {}), error: { code, message } });
}

export function handleError(res: VercelResponse, err: unknown): void {
  if (err instanceof ApiError) {
    sendErrorBody(res, err.status, err.code, err.message);
    return;
  }
  console.error(err);
  sendErrorBody(res, 500, 'INTERNAL', 'Internal server error.');
}

export function getBearerToken(req: VercelRequest): string | null {
  const header = req.headers?.authorization;
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers?.['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0];
  if (first?.trim()) return first.trim();
  const remote = (req as { socket?: { remoteAddress?: string } }).socket?.remoteAddress;
  return remote ?? 'unknown';
}

export function getQueryValue(req: VercelRequest, name: string): string | undefined {
  const value = req.query?.[name];
  if (Array.isArray(value)) return value[0];
  if (typeof value === 'string') return value;
  try {
    return new URL(req.url ?? '', 'http://localhost').searchParams.get(name) ?? undefined;
  } catch {
    return undefined;
  }
}

function parseJsonObject(text: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new ApiError(400, 'BAD_JSON', 'Invalid message format.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiError(400, 'BAD_JSON', 'Invalid message format.');
  }
  return parsed as Record<string, unknown>;
}

export async function getJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  const body = (req as { body?: unknown }).body;
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  if (typeof body === 'string') {
    return body.trim() ? parseJsonObject(body) : {};
  }
  if (body !== undefined && body !== null) {
    throw new ApiError(400, 'BAD_JSON', 'Invalid message format.');
  }
  // Fallback for unparsed streams (mocked/local invocations without a parsed body).
  const contentLength = Number(req.headers?.['content-length'] ?? 0);
  if (!(contentLength > 0)) return {};
  const chunks: Buffer[] = [];
  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text.trim() ? parseJsonObject(text) : {};
}

export function methodNotAllowed(res: VercelResponse): void {
  sendErrorBody(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed.');
}
