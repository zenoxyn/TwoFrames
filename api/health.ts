import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleError, methodNotAllowed } from './_lib/http.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    if (req.method !== 'GET') {
      methodNotAllowed(res);
      return;
    }
    res.status(200).json({ ok: true });
  } catch (err) {
    handleError(res, err);
  }
}
