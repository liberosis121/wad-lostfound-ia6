// Starts the API. `DESK_KEY=<a long random value> npm start` → http://localhost:3001
// test/helpers.js starts this file with its own PORT, DESK_KEY and UPLOAD_DIR:
// keep reading all three from the environment.
import { mkdirSync } from 'node:fs';
import http from 'node:http';
import { createApp } from './app.js';

const port = Number(process.env.PORT) || 3001;
const deskKey = process.env.DESK_KEY;
const uploadDir = process.env.UPLOAD_DIR || 'uploads';

// R1: without a desk key the server does not start. Nothing is left running, so the process ends with the exit code set here.
function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

if (!deskKey) {
  fail('DESK_KEY is missing or empty. Start the server with a desk key: DESK_KEY=<a long random value> npm start');
} else {
  try {
    mkdirSync(uploadDir, { recursive: true }); // R1: created if it does not exist
  } catch (err) {
    fail(`Cannot create UPLOAD_DIR "${uploadDir}": ${err.message}`);
  }
  if (process.exitCode !== 1) {
    const server = http.createServer(createApp({ deskKey, uploadDir }));
    server.on('error', (err) => fail(`Cannot listen on port ${port}: ${err.message}`));
    server.listen(port, () => {
      console.log(`Lost and found API on http://localhost:${port}`);
    });
  }
}
