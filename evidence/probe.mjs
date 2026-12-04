// A probe of what the tests of `test/` do not send — run by hand, not by `npm test`.
//   node evidence/probe.mjs
// Each case prints PASS or FAIL and what was answered. It checks R1–R13 only, plus
// the error shape of R2 on cases the brief leaves open (they must at least be JSON
// errors, never Express's HTML page or a 500).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startApi, fixture, TEST_KEY } from '../test/helpers.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let pass = 0;
let fail = 0;
function check(name, ok, got) {
  if (ok) pass += 1; else fail += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  — got ${got}`}`);
}
const shape = (res, status, code) => res.status === status && /^application\/json/.test(res.type)
  && res.body && Object.keys(res.body).join() === 'error' && res.body.error.code === code
  && typeof res.body.error.message === 'string' && res.body.error.message.length > 0
  && (code === 'VALIDATION' ? typeof res.body.error.fields === 'object' : !('fields' in res.body.error));
const show = (res) => `${res.status} ${res.type} ${res.text.slice(0, 120)}`;

function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer().once('error', () => resolve(false)).listen(port, '127.0.0.1', () => s.close(() => resolve(true)));
  });
}

// ---------------------------------------------------------------- R1 defaults
{
  const cwd = mkdtempSync(path.join(tmpdir(), 'ia6-probe-cwd-'));
  if (await portFree(3001)) {
    const env = { ...process.env, DESK_KEY: TEST_KEY };
    delete env.PORT;
    delete env.UPLOAD_DIR;
    const child = spawn(process.execPath, [path.join(ROOT, 'src/server.js')], { cwd, env, stdio: 'ignore' });
    let up = false;
    for (let i = 0; i < 50 && !up; i += 1) {
      try { up = (await fetch('http://127.0.0.1:3001/api/health')).ok; } catch { await new Promise((r) => setTimeout(r, 100)); }
    }
    check('R1 no PORT: the server answers on 3001', up, 'no answer on 3001');
    if (up) {
      const add = await fetch('http://127.0.0.1:3001/api/items', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Desk-Key': TEST_KEY }, body: JSON.stringify({ title: 'Default dir', place: 'Hall E', category: 'other' }) });
      const item = await add.json();
      const form = new FormData();
      form.append('photo', new Blob([fixture('key-tag.png')], { type: 'image/png' }), 'tag.png');
      const up2 = await fetch(`http://127.0.0.1:3001/api/items/${encodeURIComponent(item.id)}/photo`, { method: 'POST', headers: { 'X-Desk-Key': TEST_KEY }, body: form });
      const dir = path.join(cwd, 'uploads');
      check('R1 no UPLOAD_DIR: the folder "uploads" is created and holds the photo', up2.status === 200 && existsSync(dir) && readdirSync(dir).length === 1, `${up2.status}, uploads exists: ${existsSync(dir)}`);
    }
    child.kill();
    await new Promise((r) => child.once('exit', r));
  } else {
    console.log('SKIP  R1 defaults: port 3001 is taken on this machine');
  }
  rmSync(cwd, { recursive: true, force: true });
}

// ---------------------------------------------------------------- R1 seed items are copies
{
  const a = await startApi();
  await a.patch('/api/items/i1', { title: 'Changed in the first server' });
  await a.stop();
  const b = await startApi();
  const i1 = (await b.get('/api/items/i1')).body;
  check('R1 a change to a seed item does not reach the next start', i1 && i1.title === 'Black phone, cracked screen', JSON.stringify(i1));
  await b.stop();
}

const api = await startApi();
const add = async (title = 'Probe item') => (await api.post('/api/items', { title, place: 'Hall E', category: 'other' })).body;

// ---------------------------------------------------------------- R2 / R13 on cases the brief leaves open
{
  let r = await api.post('/api/items', [1, 2]);
  check('R7 a JSON array as body: 400 VALIDATION (the three fields are missing)', shape(r, 400, 'VALIDATION'), show(r));
  r = await api.post('/api/items', 'null');
  check('R7 the JSON value null as body: a JSON error, not 500', r.status === 400 && /^application\/json/.test(r.type) && r.body?.error, show(r));
  r = await api.send('POST', '/api/items', { headers: { 'Content-Type': 'text/plain' }, form: 'title=x' });
  check('R7 a text/plain body: 400 VALIDATION, nothing added', shape(r, 400, 'VALIDATION'), show(r));
  const big = JSON.stringify({ title: 'Big body', place: 'Hall E', category: 'other', pad: 'x'.repeat(200_000) });
  r = await api.post('/api/items', big);
  check('R2 a JSON body over the parser limit: a JSON error, not HTML', r.status >= 400 && r.status < 500 && /^application\/json/.test(r.type) && r.body?.error, show(r));
  r = await api.send('PUT', '/api/items/i1', { json: { title: 'Put' } });
  check('R13 PUT /api/items/i1 (no such route): a JSON error, not HTML', r.status === 404 && shape(r, 404, 'NOT_FOUND'), show(r));
  r = await api.del('/api/items');
  check('R13 DELETE /api/items (no such route): a JSON error, not HTML', shape(r, 404, 'NOT_FOUND'), show(r));
  r = await api.get('/api');
  check('R13 GET /api: 404 NOT_FOUND JSON', shape(r, 404, 'NOT_FOUND'), show(r));
  r = await api.send('POST', '/api/items', { json: '{"title": "x"', key: null });
  check('R13 malformed JSON without a key: INVALID_JSON before UNAUTHORIZED', shape(r, 400, 'INVALID_JSON'), show(r));
}

// ---------------------------------------------------------------- R9 values the tests do not send
{
  const it = await add('Patch probe');
  let r = await api.patch(`/api/items/${it.id}`, { title: null });
  const after = (await api.get(`/api/items/${it.id}`)).body;
  check('R9 title null: 400 VALIDATION fields.title, nothing changed', shape(r, 400, 'VALIDATION') && 'title' in r.body.error.fields && after.title === 'Patch probe', show(r));
  r = await api.patch(`/api/items/${it.id}`, [1]);
  check('R9 a JSON array as body: not a 500, item unchanged', r.status < 500 && (await api.get(`/api/items/${it.id}`)).body.title === 'Patch probe', show(r));
  r = await api.patch(`/api/items/${it.id}`, { status: 'returned', title: '\tTabbed title\n' });
  check('R9 a valid change answers the whole item', r.status === 200 && Object.keys(r.body).length === 7 && r.body.status === 'returned', show(r));
}

// ---------------------------------------------------------------- R11 / R12 what the tests do not send
{
  const it = await add('Upload probe');
  const before = api.stored();
  let r = await api.send('POST', `/api/items/${it.id}/photo`, { json: { photo: 'x' } });
  check('R12 a JSON body instead of a form: 400 VALIDATION fields.photo, nothing stored', shape(r, 400, 'VALIDATION') && 'photo' in r.body.error.fields && api.stored().join() === before.join(), show(r));
  r = await api.send('POST', `/api/items/${it.id}/photo`, { headers: { 'Content-Type': 'multipart/form-data; boundary=zzz' }, form: '--zzz\r\nbroken' });
  check('R12 a broken multipart body: a 400 JSON error, not 500', r.status === 400 && /^application\/json/.test(r.type), show(r));
  r = await api.upload(`/api/items/${it.id}/photo`, [{ bytes: fixture('key-tag.png') }, { bytes: fixture('bottle.jpg'), field: 'other' }]);
  check('R12 a photo and a file in another field: 400 VALIDATION, nothing stored', shape(r, 400, 'VALIDATION') && api.stored().join() === before.join(), show(r));
  const html = Buffer.concat([fixture('not-a-photo.html'), Buffer.alloc(262_200, 0x20)]);
  r = await api.upload(`/api/items/${it.id}/photo`, { bytes: html, filename: 'x.png', type: 'image/png' });
  check('R12 a web page over the limit: refused (413 or 400), nothing stored', (r.status === 413 || r.status === 400) && api.stored().join() === before.join(), show(r));
  const ok = await api.upload(`/api/items/${it.id}/photo`, { bytes: fixture('key-tag.png'), filename: '../../../escape.png', type: 'image/png' });
  check('R11 a file name with ../ : stored inside UPLOAD_DIR under a server name', ok.status === 200 && api.stored().length === before.length + 1 && !ok.body.photo.includes('escape'), show(ok));
  r = await api.get('/uploads/..%2Fpackage.json');
  check('R11 /uploads/..%2Fpackage.json does not serve a file outside UPLOAD_DIR', r.status === 404 || r.status === 400, show(r));
  r = await api.get('/uploads/no-such-file.png');
  check('R11 a name that was never stored: 404', r.status === 404, show(r));
  r = await api.get(ok.body.photo, { headers: { Range: 'bytes=0-3' } });
  check('R11 the served photo keeps nosniff and its type on a range request', (r.headers.get('x-content-type-options') ?? '') === 'nosniff' && /^image\/png/.test(r.type), show(r));
}

// ---------------------------------------------------------------- R4 the list after many changes
{
  const ids = [];
  for (let n = 0; n < 5; n += 1) { ids.push((await add(`Order ${n}`)).id); await new Promise((r) => setTimeout(r, 3)); }
  await api.del(`/api/items/${ids[2]}`);
  await api.patch(`/api/items/${ids[0]}`, { status: 'returned' });
  const list = (await api.get('/api/items')).body.items.map((i) => i.id);
  const expected = [ids[4], ids[3], ids[1], ids[0]];
  check('R4 newest first after a delete and a change', JSON.stringify(list.slice(0, 4)) === JSON.stringify(expected), JSON.stringify(list.slice(0, 5)));
  const r = await api.get('/api/items?status=waiting&status=returned');
  check('R4 status given twice: 400 VALIDATION fields.status', shape(r, 400, 'VALIDATION'), show(r));
}

await api.stop();
console.log(`${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
