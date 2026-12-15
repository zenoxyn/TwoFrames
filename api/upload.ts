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
      const { put } = await import('@vercel/blob');
      const blob = await put(
        `frames/${code}-${role}-${randomUUID()}.jpg`,
        parsed.buffer,
        { access: 'public', contentType: parsed.contentType }
      );
      res.status(200).json({ url: blob.url });
      return;
    }

    if (process.env.NODE_ENV !== 'production') {
      // Dev fallback (vercel dev / local without a Blob store): echo the data URL.
      res.status(200).json({ url: imageDataUrl as string });
      return;
    }

    throw new ApiError(500, 'BLOB_NOT_CONFIGURED', 'Image storage is not configured.');
  } catch (err) {
    handleError(res, err);
  }
}
