// The Express app. Your assistant builds the lost-and-found API here (or in
// files it imports from here), until the tests you wrote first in test/ pass.
// What the API must do: brief-ia6.md, rules R1–R13.
import express from 'express';

export function createApp({ deskKey, uploadDir }) { // eslint-disable-line no-unused-vars
  const app = express();

  // The one route the starter has: test/helpers.js uses it to know the server is up.
  app.get('/api/health', (req, res) => {
    res.json({ ok: true });
  });

  return app;
}
