// R6: the desk key, from the header X-Desk-Key only, compared with exactly DESK_KEY.
import { createHash, timingSafeEqual } from 'node:crypto';
import { ApiError } from './errors.js';

const digest = (text) => createHash('sha256').update(text).digest();

export function keyMatches(req, deskKey) {
  const sent = req.get('x-desk-key');
  if (typeof sent !== 'string') return false;
  // Hashing gives two buffers of the same length, so the comparison takes the same time for any value.
  return timingSafeEqual(digest(sent), digest(deskKey));
}

// Put first on every route that needs the key: nothing after it (the id, the body, the file) is looked at without it.
export function requireKey(deskKey) {
  return (req, res, next) => {
    if (!keyMatches(req, deskKey)) return next(new ApiError('UNAUTHORIZED', 'A valid desk key is required.'));
    return next();
  };
}
