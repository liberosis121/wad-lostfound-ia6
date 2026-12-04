// Shared checks for the IA#6 tests. This file is not a test file (its name does not
// end in .test.js): it holds the assertions every test file uses, so that the shape of
// an error (R2) and the shape of an item (R3) are checked the same way everywhere.
//
// Nothing here relies on more than R1-R13: not the wording of a message, not the order
// of the fields, not the shape of an id or of a file name beyond R8 and R11.
import assert from 'node:assert/strict';
import { fixture } from './helpers.js';

export const CATEGORIES = ['phone', 'wallet', 'card', 'bottle', 'bag', 'other'];
export const STATUSES = ['waiting', 'returned'];
export const GOOD = { title: 'Grey umbrella', place: 'Hall E', category: 'other' };
export const MAX_BYTES = 262144;

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// An id is "a string" (R3): never assume it is safe to put in a URL as it is.
export const urlOf = (id) => `/api/items/${encodeURIComponent(id)}`;
export const photoUrlOf = (id) => `${urlOf(id)}/photo`;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const short = (v) => {
  let s;
  try { s = JSON.stringify(v); } catch { s = String(v); }
  if (s === undefined) s = String(v);
  return s.length > 200 ? `${s.slice(0, 200)}...` : s;
};
const prefix = (what) => (what ? `${what}: ` : '');

// ---------------------------------------------------------------- generic checks

export function same(actual, expected, what = '') {
  assert.deepEqual(actual, expected, `${prefix(what)}expected ${short(expected)}, got ${short(actual)}`);
}

export function assertStatus(res, status, what = '') {
  assert.equal(
    res.status,
    status,
    `${prefix(what)}expected status ${status}, got ${res.status}${res.type ? ` (${res.type})` : ''}`,
  );
}

export function assertJson(res, what = '') {
  assert.match(
    res.type,
    /^application\/json\s*(;|$)/i,
    `${prefix(what)}Content-Type should be application/json, got "${res.type}"`,
  );
}

// A success answer: the status, a JSON Content-Type (R2), a JSON object as the body.
export function assertOk(res, status, what = '') {
  assertStatus(res, status, what);
  assertJson(res, what);
  assert.ok(isObject(res.body), `${prefix(what)}the body should be a JSON object, got: ${res.text.slice(0, 80)}`);
  return res.body;
}

// ---------------------------------------------------------------- R2: an error answer

// fieldKeys: for VALIDATION, the exact set of keys of `fields` (one entry per invalid
// field of the request, none for a valid one). Not used for the other codes.
export function assertError(res, status, code, fieldKeys = null, what = '') {
  assertStatus(res, status, what);
  assertJson(res, what);
  const w = prefix(what);
  assert.ok(isObject(res.body), `${w}the body should be a JSON object, got: ${res.text.slice(0, 80)}`);
  same(Object.keys(res.body), ['error'], `${w}the body has only the key "error"`);
  const err = res.body.error;
  assert.ok(isObject(err), `${w}"error" should be an object`);
  assert.equal(err.code, code, `${w}expected code ${code}, got ${short(err.code)}`);
  assert.equal(typeof err.message, 'string', `${w}"message" should be a string`);
  assert.ok(err.message.length > 0, `${w}"message" should not be empty`);
  if (code === 'VALIDATION') {
    assert.ok(Array.isArray(fieldKeys), 'test bug: a VALIDATION check needs the expected keys of fields');
    assert.ok(isObject(err.fields), `${w}"fields" should be an object with VALIDATION, got ${short(err.fields)}`);
    for (const [k, v] of Object.entries(err.fields)) {
      assert.ok(typeof v === 'string' && v.length > 0, `${w}fields.${k} should be a non-empty string, got ${short(v)}`);
    }
    same(Object.keys(err.fields).sort(), [...fieldKeys].sort(), `${w}the invalid fields`);
  } else {
    assert.ok(!('fields' in err), `${w}"fields" appears only with VALIDATION, not with ${code}`);
  }
}

// ---------------------------------------------------------------- R3: an item

const ITEM_KEYS = ['category', 'createdAt', 'id', 'photo', 'place', 'status', 'title'];
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
// createdAt is the time the item was added: allow a second each side for a server that
// writes whole seconds, and for the two clocks reading the same machine time.
const SLACK_MS = 1000;

// between: [timeBeforeTheRequest, timeAfterTheRequest] in ms, when the item was just added.
export function assertItem(item, { between = null, what = '' } = {}) {
  const w = prefix(what);
  assert.ok(isObject(item), `${w}an item should be a JSON object, got ${short(item)}`);
  same(Object.keys(item).sort(), ITEM_KEYS, `${w}an item has exactly seven fields`);
  assert.equal(typeof item.id, 'string', `${w}id should be a string`);
  assert.ok(item.id.length > 0, `${w}id should not be empty`);
  assert.equal(typeof item.title, 'string', `${w}title should be a string`);
  assert.equal(typeof item.place, 'string', `${w}place should be a string`);
  assert.ok(CATEGORIES.includes(item.category), `${w}category should be one of the six values, got ${short(item.category)}`);
  assert.ok(STATUSES.includes(item.status), `${w}status should be waiting or returned, got ${short(item.status)}`);
  if (item.photo !== null) {
    assert.equal(typeof item.photo, 'string', `${w}photo should be null or a string, got ${short(item.photo)}`);
    assert.match(item.photo, /^\/uploads\/[^/?#\s]+$/, `${w}photo should be /uploads/<name>, got ${short(item.photo)}`);
  }
  assert.equal(typeof item.createdAt, 'string', `${w}createdAt should be a string, got ${short(item.createdAt)}`);
  assert.match(item.createdAt, ISO_UTC, `${w}createdAt should be an ISO 8601 UTC string, got ${short(item.createdAt)}`);
  const time = Date.parse(item.createdAt);
  assert.ok(!Number.isNaN(time), `${w}createdAt should be a real date, got ${short(item.createdAt)}`);
  if (between) {
    assert.ok(
      time >= between[0] - SLACK_MS && time <= between[1] + SLACK_MS,
      `${w}createdAt ${item.createdAt} should be the time of the request (${new Date(between[0]).toISOString()} .. ${new Date(between[1]).toISOString()})`,
    );
  }
}

// ---------------------------------------------------------------- requests that must succeed

export async function listAll(api, query = '') {
  const res = await api.get(`/api/items${query}`);
  const body = assertOk(res, 200, `GET /api/items${query}`);
  assert.ok(Array.isArray(body.items), 'GET /api/items: "items" should be an array');
  for (const item of body.items) assertItem(item, { what: 'an item of the list' });
  return body.items;
}

export async function getItem(api, id) {
  const res = await api.get(urlOf(id));
  const item = assertOk(res, 200, `GET ${urlOf(id)}`);
  assertItem(item, { what: `GET ${urlOf(id)}` });
  return item;
}

// POST /api/items with a valid body: asserts the 201 and the item, returns the item.
export async function addItem(api, fields = {}) {
  const before = Date.now();
  const res = await api.post('/api/items', { ...GOOD, ...fields });
  const after = Date.now();
  const item = assertOk(res, 201, 'POST /api/items with a valid body');
  assertItem(item, { between: [before, after], what: 'the new item' });
  return item;
}

// ---------------------------------------------------------------- photos

export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);

// A "PNG" for R11: the signature, then the text given (the first bytes decide).
export const pngBytes = (tail = 'x') => Buffer.concat([PNG_SIGNATURE, Buffer.from(String(tail))]);
export const jpgBytes = (tail = 'x') => Buffer.concat([JPEG_START, Buffer.from([0xdb]), Buffer.from(String(tail))]);
// Exactly n bytes: the start, then padding.
export function padded(start, n) {
  assert.ok(n >= start.length);
  return Buffer.concat([start, Buffer.alloc(n - start.length, 0x41)]);
}

export const file = (bytes, filename = 'photo.png', type = 'image/png', field = undefined) => ({
  bytes,
  filename,
  type,
  ...(field ? { field } : {}),
});
export const keyTag = () => file(fixture('key-tag.png'), 'key-tag.png', 'image/png');
export const bottle = () => file(fixture('bottle.jpg'), 'bottle.jpg', 'image/jpeg');

const PHOTO_PATH = /^\/uploads\/[^/?#\s]+\.(png|jpg)$/;

// Files of `after` that are not in `before` (UPLOAD_DIR listings).
export const added = (before, after) => after.filter((n) => !before.includes(n));

// An accepted upload: asserts 200, the whole item, the path. Returns the item.
export async function putPhoto(api, id, f = keyTag(), what = 'a valid upload') {
  const res = await api.upload(photoUrlOf(id), f);
  const item = assertOk(res, 200, what);
  assertItem(item, { what });
  assert.equal(item.id, id, `${what}: the answer should be the item ${id}`);
  assert.match(item.photo ?? '', PHOTO_PATH, `${what}: photo should be /uploads/<name>.png or .jpg, got ${short(item.photo)}`);
  return item;
}

export async function assertServed(api, photoPath, bytes, mime, what = '') {
  const w = prefix(what);
  const res = await api.get(photoPath, { key: null });
  assertStatus(res, 200, `${w}GET ${photoPath}`);
  assert.ok(res.bytes.equals(bytes), `${w}GET ${photoPath} should send the uploaded bytes (${bytes.length} bytes), got ${res.bytes.length} bytes`);
  assert.match(res.type, new RegExp(`^${mime.replace('/', '\\/')}\\s*(;|$)`, 'i'), `${w}Content-Type should be ${mime}, got "${res.type}"`);
  assert.equal(
    (res.headers.get('x-content-type-options') ?? '').trim().toLowerCase(),
    'nosniff',
    `${w}X-Content-Type-Options should be nosniff`,
  );
}

export async function assertGone(api, photoPath, what = '') {
  const res = await api.get(photoPath, { key: null });
  assertStatus(res, 404, `${prefix(what)}GET ${photoPath}`);
}

// An item that has a photo, with what is needed to check later that nothing changed.
export async function itemWithPhoto(api, { withPhoto = true } = {}) {
  const item = await addItem(api, { title: 'Upload target' });
  if (!withPhoto) return { id: item.id, item, photo: null, bytes: null, stored: api.stored() };
  const bytes = pngBytes(`first-photo-of-${item.id}`);
  const done = await putPhoto(api, item.id, file(bytes, 'first.png', 'image/png'), 'the first upload');
  return { id: item.id, item: done, photo: done.photo, bytes, stored: api.stored() };
}

// After a refusal: the same files in UPLOAD_DIR, the same item, the same photo served.
export async function assertUntouched(api, st, what = '') {
  const w = prefix(what);
  same(api.stored(), st.stored, `${w}the files in UPLOAD_DIR`);
  const now = await getItem(api, st.id);
  same(now, st.item, `${w}the item`);
  if (st.photo) await assertServed(api, st.photo, st.bytes, 'image/png', `${w}the old photo`);
}

// An upload that must be refused: the error, then "nothing changed".
export async function assertRefusedUpload(api, st, files, { status, code, fields = null, id = st.id, opts = {}, what }) {
  const res = await api.upload(photoUrlOf(id), files, opts);
  assertError(res, status, code, fields, what);
  await assertUntouched(api, st, what);
}
