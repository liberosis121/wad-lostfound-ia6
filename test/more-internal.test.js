// Added after the tag "tests" (the files of the tag do not change): R13's 500 INTERNAL, which no test of the tag reaches.
// R1: UPLOAD_DIR is created when the server starts. If the folder is then removed under the running server, storing a
// photo fails inside the server: R13 says that answers 500 INTERNAL, in the shape of R2 — never Express's HTML page,
// never a stack trace — and R12's "the item's photo as it was" still holds.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';
import { startApi } from './helpers.js';
import { addItem, assertError, getItem, keyTag, photoUrlOf, putPhoto, same } from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

test('R13 an error inside the server answers 500 INTERNAL in the shape of R2: a photo when UPLOAD_DIR was removed after the start', async () => {
  const item = await addItem(api, { title: 'Gets a photo, then the folder goes' });
  const withPhoto = await putPhoto(api, item.id, keyTag(), 'an upload while UPLOAD_DIR exists');
  rmSync(api.uploadDir, { recursive: true, force: true });
  try {
    const res = await api.upload(photoUrlOf(item.id), keyTag());
    assertError(res, 500, 'INTERNAL', null, 'an upload after UPLOAD_DIR was removed');
    assert.ok(!/<html|<!doctype|\bat .+:\d+:\d+/i.test(res.text), 'no HTML page and no stack trace in the answer');
    same(await getItem(api, item.id), withPhoto, 'the item after the failed upload');
  } finally {
    mkdirSync(api.uploadDir, { recursive: true });
  }
  const after = await api.get('/api/items');
  assert.equal(after.status, 200, 'the server still answers after the error');
});
