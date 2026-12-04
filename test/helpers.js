// Do not edit. Starts the real API (src/server.js) on a free port, with its own
// DESK_KEY and an empty UPLOAD_DIR, and sends it real HTTP requests.
//
//   import { startApi, fixture, TEST_KEY } from './helpers.js';
//   const api = await startApi();                 // a freshly started server: the three seed items, no photos
//   const res = await api.post('/api/items', { title: 'Grey umbrella', place: 'Hall E', category: 'other' });
//   res.status, res.body, res.text, res.type, res.headers, res.bytes
//   await api.stop();
//
// Every request sends X-Desk-Key: TEST_KEY unless you say otherwise:
//   { key: null } sends no key, { key: 'wrong' } sends another one.
// api.post / api.patch take a value to send as JSON; a string is sent as it is,
// with Content-Type: application/json (to send a body that is not valid JSON).
// api.upload sends multipart/form-data: one file, several, or none:
//   api.upload('/api/items/i1/photo', { bytes: fixture('key-tag.png'), filename: 'tag.png', type: 'image/png' })
//   api.upload(path, [fileA, fileB])     two files     api.upload(path, null)    no file at all
//   a file goes in the field "photo" unless it says { field: 'image', … }
// api.stored() lists the files in this server's UPLOAD_DIR.
// startApi({ env: { DESK_KEY: '' } }) starts it with other environment values; if the
// server stops before it answers, startApi rejects with an Error that has
// .exitCode and .stderr.
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const TEST_KEY = 'test-desk-key-5f2c';

export const fixture = (name) => readFileSync(new URL(`fixtures/${name}`, import.meta.url));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

export async function startApi({ env = {} } = {}) {
  const port = await freePort();
  const uploadDir = mkdtempSync(path.join(tmpdir(), 'ia6-uploads-'));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), DESK_KEY: TEST_KEY, UPLOAD_DIR: uploadDir, NODE_ENV: 'test', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  let exitCode = null;
  const exited = new Promise((resolve) => child.on('exit', (code, signal) => {
    exitCode = code ?? signal;
    resolve();
  }));

  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 8000;
  for (;;) {
    if (exitCode !== null) {
      rmSync(uploadDir, { recursive: true, force: true });
      const err = new Error(`src/server.js stopped (exit code ${exitCode}) before it answered GET /api/health:\n${stderr || stdout}`);
      err.exitCode = exitCode;
      err.stderr = stderr;
      throw err;
    }
    try {
      const r = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(1000) });
      if (r.ok) break;
    } catch { /* not listening yet */ }
    if (Date.now() > deadline) {
      child.kill('SIGKILL');
      throw new Error(`no answer from GET /api/health on port ${port} within 8 s (does src/server.js read PORT?)\n${stderr || stdout}`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  async function send(method, url, { json, form, headers = {}, key = TEST_KEY } = {}) {
    const init = { method, headers: { ...headers }, signal: AbortSignal.timeout(10000) };
    if (key !== null) init.headers['X-Desk-Key'] = key;
    if (json !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = typeof json === 'string' ? json : JSON.stringify(json);
    }
    if (form !== undefined) init.body = form;
    const res = await fetch(base + url, init);
    const bytes = Buffer.from(await res.arrayBuffer());
    const text = bytes.toString('utf8');
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { /* not JSON: keep text */ }
    return { status: res.status, type: res.headers.get('content-type') ?? '', headers: res.headers, bytes, text, body };
  }

  function upload(url, files, opts = {}) {
    const form = new FormData();
    const list = files === null ? [] : Array.isArray(files) ? files : [files];
    for (const f of list) {
      form.append(f.field ?? 'photo', new Blob([f.bytes], { type: f.type ?? 'application/octet-stream' }), f.filename ?? 'file');
    }
    if (list.length === 0) form.append('note', 'no file in this form');
    return send('POST', url, { ...opts, form });
  }

  return {
    base,
    uploadDir,
    stdout: () => stdout,
    stderr: () => stderr,
    stored: () => readdirSync(uploadDir).sort(),
    send,
    upload,
    get: (url, o) => send('GET', url, o),
    post: (url, json, o = {}) => send('POST', url, { ...o, json }),
    patch: (url, json, o = {}) => send('PATCH', url, { ...o, json }),
    del: (url, o) => send('DELETE', url, o),
    async stop() {
      if (exitCode === null) {
        child.kill('SIGTERM');
        const t = setTimeout(() => child.kill('SIGKILL'), 2000);
        await exited;
        clearTimeout(t);
      }
      rmSync(uploadDir, { recursive: true, force: true });
    },
  };
}
