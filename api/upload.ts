import { randomUUID } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { normalizeSessionCode } from '../src/utils/sessionLogic.js';
import { roleFromToken } from './_lib/auth.js';
import { ApiError } from './_lib/errors.js';
import { getBearerToken, getJsonBody, handleError, methodNotAllowed } from './_lib/http.js';
import { parsePhotoDataUrl } from './_lib/session.js';
import { getStore } from './_lib/store.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    if (req.method !== 'POST') {
      methodNotAllowed(res);
      return;
    }
    const body = await getJsonBody(req);
    const code = normalizeSessionCode(
      typeof body.code === 'string' ? body.code : ''
    );
    if (!code) {
      throw new ApiError(400, 'BAD_REQUEST', 'Invalid session code.');
    }

    const doc = await getStore().load(code);
    if (!doc) {
      throw new ApiError(404, 'NOT_FOUND', 'Session not found.');
    }
    const role = roleFromToken(doc.secrets, getBearerToken(req));
    if (!role) {
      throw new ApiError(401, 'UNAUTHORIZED', 'You are not a participant in this session.');
    }

    // Locked contract field is imageDataUrl; imageUrl accepted as a fallback alias.
    const imageDataUrl =
      typeof body.imageDataUrl === 'string' ? body.imageDataUrl : body.imageUrl;
    const parsed = parsePhotoDataUrl(imageDataUrl);
    if (!parsed) {
      throw new ApiError(400, 'INVALID_IMAGE', 'Invalid or oversized captured photo.');
    }

    if (process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        const { put } = await import('@vercel/blob');
        const blob = await put(
          `frames/${code}-${role}-${randomUUID()}.jpg`,
          parsed.buffer,
          { access: 'public', contentType: parsed.contentType }
        );
        res.status(200).json({ url: blob.url });
        return;
      } catch (err) {
        // E.g. store created as Private while put() requests Public access.
        // Fall through to the inline data-URL storage below instead of
        // failing the whole photo submission.
        console.error('Blob upload failed; storing photo inline instead.', err);
      }
    } else if (process.env.NODE_ENV === 'production') {
      console.warn(
        'BLOB_READ_WRITE_TOKEN is not set; storing photos inline in Redis. ' +
          'Link a Blob store in Vercel Storage for lightweight photo URLs.'
      );
    }

    // Fallback (no Blob store linked, or put() failed): echo the data URL.
    // The submit_half action accepts data:image/(jpeg|png|webp) up to the
    // same 2MB decoded cap enforced by parsePhotoDataUrl above, and the
    // client captures JPEG q0.9 at 540x720 (typically well under 300KB),
    // so the session document stays a reasonable size in Redis.
    res.status(200).json({ url: imageDataUrl as string });
  } catch (err) {
    handleError(res, err);
  }
}
