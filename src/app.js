// The Express app of the lost-and-found desk. What it must do: brief-ia6.md, rules R1-R13.
import path from 'node:path';
import express from 'express';
import { keyMatches, requireKey } from './auth.js';
import { errorHandler, unknownPath } from './errors.js';
import { createItemsRouter } from './items.js';
import { createPhotos } from './photos.js';
import { createStore } from './store.js';

export function createApp({ deskKey, uploadDir }) {
  if (typeof deskKey !== 'string' || deskKey === '') throw new Error('createApp needs a non-empty deskKey (R1).');
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false); // an API answer is never "304 Not Modified"

  const store = createStore();
  const photos = createPhotos({ uploadDir: path.resolve(uploadDir), store });

  // R13: a JSON body is read before anything else, so malformed JSON is 400 INVALID_JSON on every path, key or no key.
  // strict: false, because a lone `123` or `"text"` is valid JSON (it is then a body without the fields).
  app.use(express.json({ strict: false }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/items', createItemsRouter({ store, photos, requireKey: requireKey(deskKey) }));
  app.get('/uploads/:name', photos.serve);

  // R13: any other path, then any error, in the shape of R2.
  app.use(unknownPath);
  app.use(errorHandler((req) => keyMatches(req, deskKey)));

  return app;
}
