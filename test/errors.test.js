// R2 (one error shape) and R13 (malformed JSON, unknown paths). R2's 500 INTERNAL cannot be caused from
// outside on a correct server, so it is not tested. Every refusal test first sends a request that must succeed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, startApi } from './helpers.js';
import {
  GOOD, MAX_BYTES, PNG_SIGNATURE, addItem, assertError, assertJson, assertOk, assertStatus, file, getItem, keyTag, listAll,
  padded, photoUrlOf, putPhoto, same, urlOf,
} from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

// Bodies that are not valid JSON, sent as application/json by the helper.
const MALFORMED = ['{', '{"title": "Grey umbrella",}', 'this is not json', '{"title": }', '[1, 2', "{'title': 'Grey umbrella'}", '{"a":1}}'];

// ------------------------------------------------------------------ R2

test('R2 the answers under /api are JSON: the list, an item, an added item, a changed item, an uploaded photo', async () => {
  const list = await api.get('/api/items');
  assertOk(list, 200, 'GET /api/items');
  const item = await addItem(api); // 201, JSON
  assertOk(await api.get(urlOf(item.id)), 200, 'GET /api/items/:id');
  assertOk(await api.patch(urlOf(item.id), { status: 'returned' }), 200, 'PATCH');
  await putPhoto(api, item.id, keyTag()); // 200, JSON
  const del = await api.del(urlOf(item.id));
  assert.equal(del.status, 204);
  assert.equal(del.bytes.length, 0, 'the 204 has no body');
});

test('R2 VALIDATION: 400, the shape {"error": {code, message, fields}}, fields with one non-empty string per invalid field', async () => {
  await addItem(api);
  const res = await api.post('/api/items', { title: 'ab', place: '', category: 'nope' });
  assertError(res, 400, 'VALIDATION', ['title', 'place', 'category'], 'POST with three invalid fields');
  const res2 = await api.patch(urlOf((await addItem(api)).id), { status: 'lost' });
  assertError(res2, 400, 'VALIDATION', ['status'], 'PATCH with an invalid status');
  assertError(await api.get('/api/items?status=lost'), 400, 'VALIDATION', ['status'], 'GET with an invalid status');
  const up = await api.upload(photoUrlOf((await addItem(api)).id), file(fixture('not-a-photo.html'), 'photo.png', 'image/png'));
  assertError(up, 400, 'VALIDATION', ['photo'], 'a web page as a photo');
});

test('R2 INVALID_JSON: 400, the error shape, without fields', async () => {
  await addItem(api);
  assertError(await api.post('/api/items', '{"title":'), 400, 'INVALID_JSON', null, 'POST with malformed JSON');
});

test('R2 UNAUTHORIZED: 401, the error shape, without fields', async () => {
  await addItem(api);
  assertError(await api.post('/api/items', GOOD, { key: null }), 401, 'UNAUTHORIZED', null, 'POST without a key');
  assertError(await api.patch(urlOf('i1'), { title: 'A valid title' }, { key: 'wrong' }), 401, 'UNAUTHORIZED', null, 'PATCH with a wrong key');
  assertError(await api.del(urlOf('i1'), { key: null }), 401, 'UNAUTHORIZED', null, 'DELETE without a key');
  same((await getItem(api, 'i1')).title, 'Black phone, cracked screen', 'a seed item is still itself');
});

test('R2 NOT_FOUND: 404, the error shape, without fields: an unknown item for GET, PATCH, DELETE and photo; an unknown path', async () => {
  await getItem(api, 'i1');
  const id = 'no-such-item-zz9';
  assertError(await api.get(urlOf(id)), 404, 'NOT_FOUND', null, 'GET an unknown item');
  assertError(await api.patch(urlOf(id), { title: 'A valid title' }), 404, 'NOT_FOUND', null, 'PATCH an unknown item');
  assertError(await api.del(urlOf(id)), 404, 'NOT_FOUND', null, 'DELETE an unknown item');
  assertError(await api.upload(photoUrlOf(id), keyTag()), 404, 'NOT_FOUND', null, 'a photo for an unknown item');
  assertError(await api.get('/api/nope'), 404, 'NOT_FOUND', null, 'GET /api/nope');
});

test('R2 TOO_LARGE: 413, the error shape, without fields', async () => {
  const item = await addItem(api);
  await putPhoto(api, item.id, keyTag());
  const res = await api.upload(photoUrlOf(item.id), file(padded(PNG_SIGNATURE, MAX_BYTES + 1)));
  assertError(res, 413, 'TOO_LARGE', null, 'a photo over the limit');
});

test('R2 fields appears only with VALIDATION: no other code has it', async () => {
  const item = await addItem(api);
  const refusals = [
    [await api.post('/api/items', '{bad'), 400, 'INVALID_JSON'],
    [await api.post('/api/items', GOOD, { key: null }), 401, 'UNAUTHORIZED'],
    [await api.get('/api/items/no-such-item-zz9'), 404, 'NOT_FOUND'],
    [await api.get('/api/nope'), 404, 'NOT_FOUND'],
    [await api.upload(photoUrlOf(item.id), file(padded(PNG_SIGNATURE, MAX_BYTES + 1))), 413, 'TOO_LARGE'],
  ];
  for (const [res, status, code] of refusals) {
    assertError(res, status, code, null, code);
    assert.ok(!('fields' in res.body.error), `${code}: no "fields"`);
    assert.deepEqual(Object.keys(res.body), ['error'], `${code}: nothing next to "error"`);
  }
});

// ------------------------------------------------------------------ R13: malformed JSON

test('R13 a body that is not valid JSON on POST /api/items: 400 INVALID_JSON, with the key or without it, nothing added', async () => {
  await addItem(api, { title: 'Accepted before the refusals' });
  const snapshot = await listAll(api);
  for (const text of MALFORMED) {
    assertError(await api.post('/api/items', text), 400, 'INVALID_JSON', null, `POST ${text} with the key`);
    assertError(await api.post('/api/items', text, { key: null }), 400, 'INVALID_JSON', null, `POST ${text} without a key`);
    assertError(await api.post('/api/items', text, { key: 'wrong' }), 400, 'INVALID_JSON', null, `POST ${text} with a wrong key`);
  }
  same(await listAll(api), snapshot, 'the list after the refused requests');
});

test('R13 a body that is not valid JSON on PATCH: 400 INVALID_JSON, with or without the key, for a known and an unknown id, nothing changed', async () => {
  const item = await addItem(api);
  const changed = assertOk(await api.patch(urlOf(item.id), { title: 'Changed with the key' }), 200, 'PATCH with the key');
  for (const text of MALFORMED) {
    assertError(await api.patch(urlOf(item.id), text), 400, 'INVALID_JSON', null, `PATCH ${text} with the key`);
    assertError(await api.patch(urlOf(item.id), text, { key: null }), 400, 'INVALID_JSON', null, `PATCH ${text} without a key`);
    assertError(await api.patch(urlOf('no-such-item-zz9'), text), 400, 'INVALID_JSON', null, `PATCH ${text} for an unknown id`);
    assertError(await api.patch(urlOf('no-such-item-zz9'), text, { key: null }), 400, 'INVALID_JSON', null, `PATCH ${text} for an unknown id, without a key`);
  }
  same(await getItem(api, item.id), changed, 'the item after the refused requests');
});

test('R13 a body that is not valid JSON on every other path: DELETE, the photo path, an unknown path', async () => {
  const item = await addItem(api);
  const before = await listAll(api);
  const files = api.stored();
  const bad = '{"broken": ';
  assertError(await api.send('DELETE', urlOf(item.id), { json: bad }), 400, 'INVALID_JSON', null, 'DELETE with a malformed body');
  assertError(await api.send('DELETE', urlOf(item.id), { json: bad, key: null }), 400, 'INVALID_JSON', null, 'DELETE with a malformed body, without a key');
  assertError(await api.send('POST', photoUrlOf(item.id), { json: bad }), 400, 'INVALID_JSON', null, 'the photo path with a malformed JSON body');
  assertError(await api.send('POST', photoUrlOf(item.id), { json: bad, key: null }), 400, 'INVALID_JSON', null, 'the photo path with a malformed JSON body, without a key');
  assertError(await api.send('POST', '/api/nope', { json: bad }), 400, 'INVALID_JSON', null, 'POST /api/nope with a malformed body');
  assertError(await api.send('POST', '/api/nope', { json: bad, key: null }), 400, 'INVALID_JSON', null, 'POST /api/nope with a malformed body, without a key');
  same(await listAll(api), before, 'nothing was removed or changed');
  same(api.stored(), files, 'nothing was stored');
});

// ------------------------------------------------------------------ R13: unknown paths

test('R13 a path under /api that does not exist: 404 NOT_FOUND in the error shape, never an HTML page', async () => {
  await listAll(api);
  const paths = ['/api/nope', '/api/nope/deeper/path', '/api/items/i1/nope', '/api/item', '/api/items-all', '/api/health/nope'];
  for (const p of paths) {
    const res = await api.get(p);
    assertError(res, 404, 'NOT_FOUND', null, `GET ${p}`);
    assert.ok(!res.text.trimStart().startsWith('<'), `GET ${p}: not an HTML page`);
    assertError(await api.get(p, { key: null }), 404, 'NOT_FOUND', null, `GET ${p} without a key`);
  }
});

test('R13 an unknown path under /api answers 404 NOT_FOUND to POST, PATCH and DELETE too, with the key', async () => {
  await listAll(api);
  assertError(await api.post('/api/nope', GOOD), 404, 'NOT_FOUND', null, 'POST /api/nope');
  assertError(await api.post('/api/nope/deeper', {}), 404, 'NOT_FOUND', null, 'POST /api/nope/deeper');
  assertError(await api.patch('/api/nope', { title: 'A valid title' }), 404, 'NOT_FOUND', null, 'PATCH /api/nope');
  assertError(await api.del('/api/nope'), 404, 'NOT_FOUND', null, 'DELETE /api/nope');
  assertError(await api.post('/api/items/i1/nope', {}), 404, 'NOT_FOUND', null, 'POST /api/items/i1/nope');
});

test('R13 the error answers are JSON for every status of R2 (400, 401, 404, 413), never the HTML page of Express', async () => {
  const item = await addItem(api);
  const answers = [
    await api.post('/api/items', { title: 'ab' }),
    await api.post('/api/items', '{'),
    await api.post('/api/items', GOOD, { key: null }),
    await api.get('/api/items/no-such-item-zz9'),
    await api.get('/api/nope'),
    await api.upload(photoUrlOf(item.id), file(padded(PNG_SIGNATURE, MAX_BYTES + 1))),
  ];
  assert.deepEqual(answers.map((r) => r.status), [400, 400, 401, 404, 404, 413]);
  for (const res of answers) {
    assertStatus(res, res.status);
    assertJson(res, `status ${res.status}`);
    assert.ok(res.body && res.body.error, `status ${res.status}: a JSON body with "error", got ${res.text.slice(0, 60)}`);
    assert.ok(!/<(!doctype|html|pre)/i.test(res.text), `status ${res.status}: no HTML`);
  }
});
