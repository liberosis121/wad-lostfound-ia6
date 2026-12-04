// R1 — Starting: DESK_KEY is required, the seed items, items in memory, UPLOAD_DIR created.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startApi } from './helpers.js';
import { SEED_ITEMS } from '../src/data.js';
import {
  addItem, assertError, assertItem, assertServed, getItem, keyTag, listAll, putPhoto, same, urlOf,
} from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

// Starts the server with `env`; it must refuse to start: a non-zero exit code and a message on stderr.
async function assertRefusesToStart(env, what) {
  let other = null;
  let failure = null;
  try {
    other = await startApi({ env });
  } catch (err) {
    failure = err;
  }
  if (other) {
    await other.stop();
    assert.fail(`${what}: the server started and answered GET /api/health; it must exit instead`);
  }
  assert.equal(typeof failure.exitCode, 'number', `${what}: the server should exit by itself (${failure.message.split('\n')[0]})`);
  assert.notEqual(failure.exitCode, 0, `${what}: the exit code should not be 0`);
  assert.ok(failure.stderr.trim().length > 0, `${what}: the server should print a message on stderr`);
}

test('R1 DESK_KEY set to an empty string: the server does not start, exit code other than 0, a message on stderr', async () => {
  await assertRefusesToStart({ DESK_KEY: '' }, 'DESK_KEY=""');
});

test('R1 DESK_KEY missing from the environment: the server does not start, exit code other than 0, a message on stderr', async () => {
  // An undefined value removes the variable from the environment of the child process.
  await assertRefusesToStart({ DESK_KEY: undefined }, 'DESK_KEY not set');
});

test('R1 a fresh start has exactly the three seed items i1, i2, i3 of src/data.js, none with a photo', async () => {
  const items = await listAll(api);
  same(items, [...SEED_ITEMS].reverse(), 'the list of a fresh server');
  for (const seed of SEED_ITEMS) {
    assert.equal(seed.photo, null, 'src/data.js: a seed item has no photo');
    const item = await getItem(api, seed.id);
    assertItem(item, { what: seed.id });
    same(item, seed, `GET ${urlOf(seed.id)}`);
  }
  same(api.stored(), [], 'a fresh UPLOAD_DIR has no file');
});

test('R1 items live in memory: a second start has the three seed items again, without what the first one received', async () => {
  const first = await startApi();
  let mine;
  try {
    mine = await addItem(first, { title: 'Only in the first server' });
    const items = await listAll(first);
    assert.equal(items.length, SEED_ITEMS.length + 1, 'the first server lists the added item');
  } finally {
    await first.stop();
  }
  const second = await startApi();
  try {
    same(await listAll(second), [...SEED_ITEMS].reverse(), 'the list of the second server');
    assertError(await second.get(urlOf(mine.id)), 404, 'NOT_FOUND', null, `the item ${mine.id} of the first server`);
  } finally {
    await second.stop();
  }
});

test('R1 UPLOAD_DIR that does not exist is created: a photo is stored in it', async () => {
  const parent = mkdtempSync(path.join(tmpdir(), 'ia6-r1-'));
  const dir = path.join(parent, 'photos-not-created-yet');
  let other;
  try {
    other = await startApi({ env: { UPLOAD_DIR: dir } });
    const item = await addItem(other);
    const done = await putPhoto(other, item.id, keyTag(), 'an upload to a server whose UPLOAD_DIR did not exist');
    const files = readdirSync(dir);
    assert.equal(files.length, 1, `UPLOAD_DIR ${dir} should hold the one photo, has ${JSON.stringify(files)}`);
    await assertServed(other, done.photo, keyTag().bytes, 'image/png', 'the photo of the created UPLOAD_DIR');
  } finally {
    await other?.stop();
    rmSync(parent, { recursive: true, force: true });
  }
});
