// R10 — Removing with DELETE. Every test adds the items it removes; no seed item is touched.
// (`DELETE /api/items` without an id is left open by the brief: it is not sent here.)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi } from './helpers.js';
import {
  addItem, added, assertError, assertGone, assertServed, file, getItem, jpgBytes, listAll, photoUrlOf, pngBytes, putPhoto, same, urlOf,
} from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

// A DELETE that must succeed: 204 and no body.
async function removeOk(id, what = `DELETE ${urlOf(id)}`) {
  const res = await api.del(urlOf(id));
  assert.equal(res.status, 204, `${what}: expected 204, got ${res.status} (${res.text.slice(0, 80)})`);
  assert.equal(res.bytes.length, 0, `${what}: a 204 has no body, got ${res.bytes.length} bytes`);
}

test('R10 DELETE answers 204 with no body; then GET is 404, the list no longer has the item, a second DELETE is 404', async () => {
  const keep = await addItem(api, { title: 'Stays in the list' });
  const gone = await addItem(api, { title: 'Removed from the list' });
  const before = await listAll(api);
  assert.ok(before.some((i) => i.id === gone.id));
  await removeOk(gone.id);
  assertError(await api.get(urlOf(gone.id)), 404, 'NOT_FOUND', null, 'GET the removed item');
  const after = await listAll(api);
  same(after, before.filter((i) => i.id !== gone.id), 'the list after the removal');
  assertError(await api.del(urlOf(gone.id)), 404, 'NOT_FOUND', null, 'a second DELETE');
  same(await getItem(api, keep.id), keep, 'the other item');
  assert.ok(!(await listAll(api, '?status=waiting')).some((i) => i.id === gone.id), 'not in ?status=waiting either');
});

test('R10 an unknown id answers 404 NOT_FOUND and removes nothing', async () => {
  const mine = await addItem(api, { title: 'Removed first' });
  await removeOk(mine.id);
  const before = await listAll(api);
  assertError(await api.del(urlOf('no-such-item-zz9')), 404, 'NOT_FOUND', null, 'DELETE an unknown id');
  assertError(await api.del(urlOf('i1-no-such-suffix')), 404, 'NOT_FOUND', null, 'DELETE an id that only starts like a seed id');
  same(await listAll(api), before, 'the list after the refused requests');
});

test('R10 without the right key nothing is removed: 401, the item is still there', async () => {
  const mine = await addItem(api, { title: 'Removed with the key' });
  const other = await addItem(api, { title: 'Not removed without the key' });
  await removeOk(mine.id);
  assertError(await api.del(urlOf(other.id), { key: null }), 401, 'UNAUTHORIZED', null, 'DELETE without a key');
  assertError(await api.del(urlOf(other.id), { key: 'wrong' }), 401, 'UNAUTHORIZED', null, 'DELETE with a wrong key');
  assertError(await api.del(urlOf('no-such-item-zz9'), { key: null }), 401, 'UNAUTHORIZED', null, 'DELETE an unknown id without a key');
  same(await getItem(api, other.id), other, 'the item after the refused requests');
});

test('R10 a removed item can no longer be changed or given a photo: 404 for both', async () => {
  const mine = await addItem(api, { title: 'Removed, then touched' });
  await removeOk(mine.id);
  const stored = api.stored();
  assertError(await api.patch(urlOf(mine.id), { title: 'Changed after removal' }), 404, 'NOT_FOUND', null, 'PATCH the removed item');
  const res = await api.upload(photoUrlOf(mine.id), file(pngBytes('after-removal')));
  assertError(res, 404, 'NOT_FOUND', null, 'a photo for the removed item');
  same(api.stored(), stored, 'the files in UPLOAD_DIR');
  assertError(await api.get(urlOf(mine.id)), 404, 'NOT_FOUND', null, 'GET after all that');
});

test('R10 the photo of a removed item is gone: its path answers 404 and its file leaves UPLOAD_DIR', async () => {
  const filesBefore = api.stored();
  const mine = await addItem(api, { title: 'Removed with its photo' });
  const withPhoto = await putPhoto(api, mine.id, file(pngBytes('to-be-removed'), 'gone.png', 'image/png'));
  const bytes = pngBytes('to-be-removed');
  await assertServed(api, withPhoto.photo, bytes, 'image/png', 'before the removal');
  assert.equal(added(filesBefore, api.stored()).length, 1, 'one file stored for the photo');
  await removeOk(mine.id);
  await assertGone(api, withPhoto.photo, 'after the removal');
  same(api.stored(), filesBefore, 'the files in UPLOAD_DIR after the removal');
});

test('R10 removing an item keeps the photos of the other items', async () => {
  const filesBefore = api.stored();
  const a = await addItem(api, { title: 'Removed, with a photo' });
  const b = await addItem(api, { title: 'Kept, with a photo' });
  const c = await addItem(api, { title: 'Kept, without a photo' });
  const photoA = await putPhoto(api, a.id, file(pngBytes('photo-of-a'), 'a.png', 'image/png'));
  const photoB = await putPhoto(api, b.id, file(jpgBytes('photo-of-b'), 'b.jpg', 'image/jpeg'));
  const filesWithBoth = api.stored();
  assert.equal(added(filesBefore, filesWithBoth).length, 2);
  await removeOk(a.id);
  await assertGone(api, photoA.photo, 'the photo of the removed item');
  await assertServed(api, photoB.photo, jpgBytes('photo-of-b'), 'image/jpeg', 'the photo of the other item');
  same(await getItem(api, b.id), photoB, 'the other item keeps its photo');
  same(await getItem(api, c.id), c, 'the item without a photo');
  assert.equal(api.stored().length, filesBefore.length + 1, 'one photo file left');
});

test('R10 removing an item without a photo leaves the files of UPLOAD_DIR as they are', async () => {
  const withPhoto = await addItem(api, { title: 'Has a photo' });
  const put = await putPhoto(api, withPhoto.id, file(pngBytes('stays'), 's.png', 'image/png'));
  const without = await addItem(api, { title: 'Has no photo' });
  const filesBefore = api.stored();
  await removeOk(without.id);
  same(api.stored(), filesBefore, 'the files in UPLOAD_DIR');
  await assertServed(api, put.photo, pngBytes('stays'), 'image/png', 'the photo of the other item');
});

test('R10 an item whose photo was replaced leaves no file at all when it is removed', async () => {
  const filesBefore = api.stored();
  const mine = await addItem(api, { title: 'Photo replaced, then removed' });
  const first = await putPhoto(api, mine.id, file(pngBytes('first'), 'one.png', 'image/png'));
  const second = await putPhoto(api, mine.id, file(jpgBytes('second'), 'two.jpg', 'image/jpeg'));
  assert.notEqual(first.photo, second.photo);
  await removeOk(mine.id);
  await assertGone(api, first.photo, 'the first photo');
  await assertGone(api, second.photo, 'the second photo');
  same(api.stored(), filesBefore, 'the files in UPLOAD_DIR after the removal');
});
