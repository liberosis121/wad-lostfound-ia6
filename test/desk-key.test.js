// R6 — The desk key: the four requests marked "yes" need X-Desk-Key with exactly the value of DESK_KEY.
// For each of them: a request that must succeed first, then every wrong key, then the order of the checks
// (the key before the id, the body or the file), and "nothing changed" is read back from the server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, startApi, TEST_KEY } from './helpers.js';
import {
  GOOD, MAX_BYTES, addItem, assertError, assertItem, assertOk, assertServed, file, getItem, itemWithPhoto, jpgBytes, keyTag,
  listAll, padded, photoUrlOf, PNG_SIGNATURE, pngBytes, putPhoto, same, urlOf,
} from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

// What a client could send instead of the key: no header, and values that are not exactly the key.
const WRONG_KEYS = [
  ['no header', null],
  ['an empty value', ''],
  ['another value', 'wrong-key'],
  ['the key followed by one more character', `${TEST_KEY}x`],
  ['the key without its last character', TEST_KEY.slice(0, -1)],
  ['the key without its first character', TEST_KEY.slice(1)],
  ['the key in upper case', TEST_KEY.toUpperCase()],
];

const uploadsOf = (id) => photoUrlOf(id);

// ------------------------------------------------------------------ each request, each wrong key

test('R6 POST /api/items: 401 UNAUTHORIZED without the key or with another value, nothing added', async () => {
  const ok = await addItem(api, { title: 'Added with the key' });
  const snapshot = await listAll(api);
  assert.ok(snapshot.some((i) => i.id === ok.id));
  for (const [label, key] of WRONG_KEYS) {
    const res = await api.post('/api/items', { ...GOOD, title: `Refused: ${label}` }, { key });
    assertError(res, 401, 'UNAUTHORIZED', null, `POST /api/items with ${label}`);
  }
  same(await listAll(api), snapshot, 'the list after the refused requests');
});

test('R6 PATCH /api/items/:id: 401 UNAUTHORIZED without the key or with another value, nothing changed', async () => {
  const item = await addItem(api, { title: 'To be changed' });
  const res0 = await api.patch(urlOf(item.id), { status: 'returned', title: 'Changed with the key' });
  const changed = assertOk(res0, 200, 'PATCH with the key');
  assert.equal(changed.title, 'Changed with the key');
  for (const [label, key] of WRONG_KEYS) {
    const res = await api.patch(urlOf(item.id), { title: `Refused: ${label}`, status: 'waiting' }, { key });
    assertError(res, 401, 'UNAUTHORIZED', null, `PATCH with ${label}`);
    same(await getItem(api, item.id), changed, `the item after PATCH with ${label}`);
  }
});

test('R6 DELETE /api/items/:id: 401 UNAUTHORIZED without the key or with another value, nothing removed', async () => {
  const gone = await addItem(api, { title: 'Removed with the key' });
  const kept = await addItem(api, { title: 'Not removed without the key' });
  const res0 = await api.del(urlOf(gone.id));
  assert.equal(res0.status, 204, `DELETE with the key: expected 204, got ${res0.status}`);
  const snapshot = await listAll(api);
  for (const [label, key] of WRONG_KEYS) {
    const res = await api.del(urlOf(kept.id), { key });
    assertError(res, 401, 'UNAUTHORIZED', null, `DELETE with ${label}`);
  }
  same(await getItem(api, kept.id), kept, 'the item after the refused requests');
  same(await listAll(api), snapshot, 'the list after the refused requests');
});

test('R6 POST /api/items/:id/photo: 401 UNAUTHORIZED without the key or with another value, no file stored, photo unchanged', async () => {
  const st = await itemWithPhoto(api); // a valid upload with the key, asserted
  for (const [label, key] of WRONG_KEYS) {
    const res = await api.upload(uploadsOf(st.id), file(pngBytes(`refused-${label}`), 'refused.png', 'image/png'), { key });
    assertError(res, 401, 'UNAUTHORIZED', null, `POST photo with ${label}`);
    same(api.stored(), st.stored, `the files in UPLOAD_DIR after POST photo with ${label}`);
    same(await getItem(api, st.id), st.item, `the item after POST photo with ${label}`);
  }
  await assertServed(api, st.photo, st.bytes, 'image/png', 'the photo after the refused uploads');
});

test('R6 an item without a photo stays without one when the key is wrong, and no file is stored', async () => {
  const filesBefore = api.stored();
  const first = await addItem(api, { title: 'Gets a photo with the key' });
  await putPhoto(api, first.id, keyTag());
  const filesWithOne = api.stored();
  const item = await addItem(api, { title: 'Never gets a photo without the key' });
  for (const [label, key] of WRONG_KEYS) {
    const res = await api.upload(uploadsOf(item.id), file(jpgBytes(`refused-${label}`), 'refused.jpg', 'image/jpeg'), { key });
    assertError(res, 401, 'UNAUTHORIZED', null, `POST photo with ${label}`);
  }
  assert.equal((await getItem(api, item.id)).photo, null);
  same(api.stored(), filesWithOne, 'the files in UPLOAD_DIR');
  assert.equal(filesWithOne.length, filesBefore.length + 1);
});

// ------------------------------------------------------------------ the key is checked first

test('R6 POST /api/items: an invalid body without the right key is 401, not 400', async () => {
  await addItem(api, { title: 'Accepted before the refusals' });
  const snapshot = await listAll(api);
  for (const [label, key] of WRONG_KEYS) {
    assertError(await api.post('/api/items', { title: 'ab', place: '', category: 'nope' }, { key }), 401, 'UNAUTHORIZED', null, `invalid body, ${label}`);
    assertError(await api.post('/api/items', {}, { key }), 401, 'UNAUTHORIZED', null, `empty body, ${label}`);
  }
  same(await listAll(api), snapshot, 'the list after the refused requests');
});

test('R6 PATCH /api/items/:id: an unknown id or an invalid body without the right key is 401, not 404 or 400', async () => {
  const item = await addItem(api, { title: 'Changed with the key' });
  const changed = assertOk(await api.patch(urlOf(item.id), { place: 'Changed place' }), 200, 'PATCH with the key');
  for (const [label, key] of WRONG_KEYS) {
    assertError(await api.patch(urlOf('no-such-item-zz9'), { title: 'A valid title' }, { key }), 401, 'UNAUTHORIZED', null, `unknown id, ${label}`);
    assertError(await api.patch(urlOf('no-such-item-zz9'), { title: 'ab' }, { key }), 401, 'UNAUTHORIZED', null, `unknown id and invalid body, ${label}`);
    assertError(await api.patch(urlOf(item.id), { title: 'ab', status: 'lost' }, { key }), 401, 'UNAUTHORIZED', null, `invalid body, ${label}`);
  }
  same(await getItem(api, item.id), changed, 'the item after the refused requests');
});

test('R6 DELETE /api/items/:id: an unknown id without the right key is 401, not 404', async () => {
  const gone = await addItem(api, { title: 'Removed with the key' });
  assert.equal((await api.del(urlOf(gone.id))).status, 204);
  for (const [label, key] of WRONG_KEYS) {
    assertError(await api.del(urlOf('no-such-item-zz9'), { key }), 401, 'UNAUTHORIZED', null, `unknown id, ${label}`);
    assertError(await api.del(urlOf(gone.id), { key }), 401, 'UNAUTHORIZED', null, `an id removed before, ${label}`);
  }
});

test('R6 POST /api/items/:id/photo: an unknown item, a file that is not a photo, a file over the limit, no file: 401 without the right key', async () => {
  const st = await itemWithPhoto(api);
  const files = [
    ['a valid photo for an unknown item', 'no-such-item-zz9', file(pngBytes('x'))],
    ['a web page for an unknown item', 'no-such-item-zz9', file(fixture('not-a-photo.html'), 'photo.png', 'image/png')],
    ['a web page for the item', st.id, file(fixture('not-a-photo.html'), 'photo.png', 'image/png')],
    ['a file over the limit for the item', st.id, file(padded(PNG_SIGNATURE, MAX_BYTES + 1))],
    ['a file over the limit for an unknown item', 'no-such-item-zz9', file(padded(PNG_SIGNATURE, MAX_BYTES + 1))],
    ['no file for the item', st.id, null],
    ['two files for the item', st.id, [file(pngBytes('one')), file(pngBytes('two'))]],
    ['a file in another field for the item', st.id, file(pngBytes('x'), 'photo.png', 'image/png', 'image')],
  ];
  for (const [label, id, sent] of files) {
    for (const [keyLabel, key] of WRONG_KEYS.slice(0, 3)) {
      const res = await api.upload(uploadsOf(id), sent, { key });
      assertError(res, 401, 'UNAUTHORIZED', null, `${label}, ${keyLabel}`);
      same(api.stored(), st.stored, `the files in UPLOAD_DIR after ${label}, ${keyLabel}`);
    }
  }
  same(await getItem(api, st.id), st.item, 'the item after the refused requests');
  await assertServed(api, st.photo, st.bytes, 'image/png', 'the photo after the refused requests');
});

// ------------------------------------------------------------------ the GET requests need no key

test('R6 the GET requests need no key: the list, one item, a stored photo', async () => {
  const item = await addItem(api, { title: 'Public' });
  const withPhoto = await putPhoto(api, item.id, keyTag());
  const list = await api.get('/api/items', { key: null });
  const items = assertOk(list, 200, 'GET /api/items without a key').items;
  same(items.find((i) => i.id === item.id), withPhoto, 'the item in the list');
  const one = await api.get(urlOf(item.id), { key: null });
  const got = assertOk(one, 200, 'GET /api/items/:id without a key');
  assertItem(got);
  same(got, withPhoto, 'the item');
  assertOk(await api.get('/api/items?status=waiting', { key: null }), 200, 'GET /api/items?status=waiting without a key');
  await assertServed(api, withPhoto.photo, keyTag().bytes, 'image/png', 'GET of the photo without a key');
  assertError(await api.get(urlOf('no-such-item-zz9'), { key: null }), 404, 'NOT_FOUND', null, 'GET an unknown id without a key');
});

// ------------------------------------------------------------------ the key is the header, nothing else

test('R6 the key counts only in the header X-Desk-Key: not in the query, not in the body, not in another header', async () => {
  const ok = await addItem(api, { title: 'Added with the header' });
  const snapshot = await listAll(api);
  assert.ok(snapshot.some((i) => i.id === ok.id));
  const bodyWithKey = { ...GOOD, key: TEST_KEY, deskKey: TEST_KEY, 'X-Desk-Key': TEST_KEY };
  assertError(await api.post(`/api/items?key=${TEST_KEY}&deskKey=${TEST_KEY}`, bodyWithKey, { key: null }), 401, 'UNAUTHORIZED', null, 'the key in query and body');
  assertError(
    await api.post('/api/items', GOOD, { key: null, headers: { Authorization: `Bearer ${TEST_KEY}`, 'X-Api-Key': TEST_KEY, 'X-Desk-Key-2': TEST_KEY } }),
    401,
    'UNAUTHORIZED',
    null,
    'the key in other headers',
  );
  same(await listAll(api), snapshot, 'the list after the refused requests');
});

test('R6 with the right key every guarded request succeeds: add, change, photo, remove', async () => {
  const item = await addItem(api, { title: 'Full life with the key' });
  const changed = assertOk(await api.patch(urlOf(item.id), { status: 'returned' }), 200, 'PATCH');
  assert.equal(changed.status, 'returned');
  const withPhoto = await putPhoto(api, item.id, file(pngBytes('life'), 'life.png', 'image/png'));
  assert.equal(withPhoto.status, 'returned');
  const res = await api.del(urlOf(item.id));
  assert.equal(res.status, 204);
});
