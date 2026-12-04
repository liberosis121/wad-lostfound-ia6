// R12 — A photo, refused: no file stored, the photo as it was. Checked in this order: key, item, file.
// Every test starts with an upload that must succeed (an item that has a photo), so that "the photo as it was"
// is a real photo whose file and path are still there after the refusal.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, startApi } from './helpers.js';
import {
  JPEG_START, MAX_BYTES, PNG_SIGNATURE, assertError, assertRefusedUpload, assertUntouched, assertServed, file, getItem,
  itemWithPhoto, padded, photoUrlOf, pngBytes, putPhoto, same,
} from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

const UNKNOWN = 'no-such-item-zz9';
const refusedValidation = { status: 400, code: 'VALIDATION', fields: ['photo'] };

// ------------------------------------------------------------------ not exactly one file in the field photo

test('R12 no file in the form: 400 VALIDATION with fields.photo, nothing stored, the photo as it was', async () => {
  const st = await itemWithPhoto(api);
  await assertRefusedUpload(api, st, null, { ...refusedValidation, what: 'a form without a file' });
  const bare = await itemWithPhoto(api, { withPhoto: false });
  await assertRefusedUpload(api, bare, null, { ...refusedValidation, what: 'a form without a file, for an item without a photo' });
});

test('R12 two files in the field photo: 400 VALIDATION with fields.photo, nothing stored, the photo as it was', async () => {
  const st = await itemWithPhoto(api);
  await assertRefusedUpload(api, st, [file(pngBytes('one')), file(pngBytes('two'), 'two.png')], { ...refusedValidation, what: 'two PNG files' });
  await assertRefusedUpload(api, st, [file(fixture('key-tag.png')), file(fixture('bottle.jpg'), 'b.jpg', 'image/jpeg')], { ...refusedValidation, what: 'a PNG and a JPEG' });
  const bare = await itemWithPhoto(api, { withPhoto: false });
  await assertRefusedUpload(api, bare, [file(pngBytes('one')), file(pngBytes('two'))], { ...refusedValidation, what: 'two files for an item without a photo' });
});

test('R12 a file in another field than photo: 400 VALIDATION with fields.photo, nothing stored, the photo as it was', async () => {
  const st = await itemWithPhoto(api);
  for (const field of ['image', 'file', 'Photo', 'photos']) {
    await assertRefusedUpload(api, st, file(fixture('key-tag.png'), 'tag.png', 'image/png', field), { ...refusedValidation, what: `a valid PNG in the field ${field}` });
  }
  const bare = await itemWithPhoto(api, { withPhoto: false });
  await assertRefusedUpload(api, bare, file(fixture('bottle.jpg'), 'b.jpg', 'image/jpeg', 'image'), { ...refusedValidation, what: 'a valid JPEG in the field image, for an item without a photo' });
});

// ------------------------------------------------------------------ neither a PNG nor a JPEG by the first bytes

const NOT_PHOTOS = [
  ['the web page of the fixtures, named photo.png and declared image/png', fixture('not-a-photo.html'), 'photo.png', 'image/png'],
  ['the web page of the fixtures, named photo.jpg and declared image/jpeg', fixture('not-a-photo.html'), 'photo.jpg', 'image/jpeg'],
  ['an empty file named photo.png and declared image/png', Buffer.alloc(0), 'photo.png', 'image/png'],
  ['the first 4 bytes of a PNG followed by other bytes', Buffer.concat([PNG_SIGNATURE.subarray(0, 4), Buffer.from('not the rest of the signature')]), 'photo.png', 'image/png'],
  ['the first 4 bytes of a PNG only', Buffer.from(PNG_SIGNATURE.subarray(0, 4)), 'photo.png', 'image/png'],
  ['the first 7 bytes of the PNG signature followed by a wrong byte', Buffer.concat([PNG_SIGNATURE.subarray(0, 7), Buffer.from([0x0b]), Buffer.from('rest')]), 'photo.png', 'image/png'],
  ['a PNG signature with a wrong 5th byte', Buffer.concat([PNG_SIGNATURE.subarray(0, 4), Buffer.from([0x0a]), PNG_SIGNATURE.subarray(5), Buffer.from('rest')]), 'photo.png', 'image/png'],
  ['a PNG signature after one other byte', Buffer.concat([Buffer.from([0x20]), PNG_SIGNATURE, Buffer.from('rest')]), 'photo.png', 'image/png'],
  ['FF D8 followed by 00', Buffer.concat([Buffer.from([0xff, 0xd8, 0x00]), Buffer.from('rest')]), 'photo.jpg', 'image/jpeg'],
  ['FF D8 followed by FE', Buffer.concat([Buffer.from([0xff, 0xd8, 0xfe]), Buffer.from('rest')]), 'photo.jpg', 'image/jpeg'],
  ['FF D8 only (2 bytes)', Buffer.from([0xff, 0xd8]), 'photo.jpg', 'image/jpeg'],
  ['D8 FF FF followed by text', Buffer.concat([Buffer.from([0xd8, 0xff, 0xff]), Buffer.from('rest')]), 'photo.jpg', 'image/jpeg'],
  ['a JPEG start after one other byte', Buffer.concat([Buffer.from([0x20]), JPEG_START, Buffer.from('rest')]), 'photo.jpg', 'image/jpeg'],
  ['a GIF', Buffer.from('GIF89a\u0001\u0000\u0001\u0000', 'latin1'), 'photo.png', 'image/png'],
  ['a PDF', Buffer.from('%PDF-1.4 not an image'), 'photo.jpg', 'image/jpeg'],
  ['a text file', Buffer.from('just some text, named like a photo'), 'photo.png', 'image/png'],
  ['text named photo.png, of exactly 262,144 bytes', padded(Buffer.from('not a photo'), MAX_BYTES), 'photo.png', 'image/png'],
];

test('R12 a file that is neither a PNG nor a JPEG by its first bytes: 400 VALIDATION with fields.photo, nothing stored, the photo as it was', async () => {
  const st = await itemWithPhoto(api);
  for (const [label, bytes, filename, type] of NOT_PHOTOS) {
    await assertRefusedUpload(api, st, file(bytes, filename, type), { ...refusedValidation, what: label });
  }
});

test('R12 a file that is not a photo leaves an item without a photo with photo null', async () => {
  const bare = await itemWithPhoto(api, { withPhoto: false });
  for (const [label, bytes, filename, type] of NOT_PHOTOS.slice(0, 6)) {
    await assertRefusedUpload(api, bare, file(bytes, filename, type), { ...refusedValidation, what: label });
  }
  assert.equal((await getItem(api, bare.id)).photo, null);
});

// ------------------------------------------------------------------ over 262,144 bytes

test('R12 a file over 262,144 bytes: 413 TOO_LARGE (not 500), nothing stored, the photo as it was', async () => {
  const st = await itemWithPhoto(api);
  await assertRefusedUpload(api, st, file(padded(PNG_SIGNATURE, MAX_BYTES + 1)), { status: 413, code: 'TOO_LARGE', what: 'a PNG of 262,145 bytes' });
  await assertRefusedUpload(api, st, file(padded(JPEG_START, MAX_BYTES + 1), 'big.jpg', 'image/jpeg'), { status: 413, code: 'TOO_LARGE', what: 'a JPEG of 262,145 bytes' });
  await assertRefusedUpload(api, st, file(padded(PNG_SIGNATURE, 300000)), { status: 413, code: 'TOO_LARGE', what: 'a PNG of 300,000 bytes' });
  const bare = await itemWithPhoto(api, { withPhoto: false });
  await assertRefusedUpload(api, bare, file(padded(PNG_SIGNATURE, MAX_BYTES + 1)), { status: 413, code: 'TOO_LARGE', what: 'a PNG of 262,145 bytes, for an item without a photo' });
  assert.equal((await getItem(api, bare.id)).photo, null);
});

test('R12 a refused upload does not block the next one: an accepted photo then replaces the old one', async () => {
  const st = await itemWithPhoto(api);
  await assertRefusedUpload(api, st, file(padded(PNG_SIGNATURE, MAX_BYTES + 1)), { status: 413, code: 'TOO_LARGE', what: 'too large' });
  await assertRefusedUpload(api, st, file(fixture('not-a-photo.html'), 'photo.png', 'image/png'), { ...refusedValidation, what: 'a web page' });
  const bytes = padded(PNG_SIGNATURE, MAX_BYTES);
  const done = await putPhoto(api, st.id, file(bytes), 'an accepted photo after the refusals');
  assert.notEqual(done.photo, st.photo);
  await assertServed(api, done.photo, bytes, 'image/png', 'the new photo');
  assert.equal(api.stored().length, st.stored.length, 'the new file replaced the old one');
});

// ------------------------------------------------------------------ the item, the key, the order

test('R12 an unknown item: 404 NOT_FOUND, nothing stored', async () => {
  const st = await itemWithPhoto(api);
  await assertRefusedUpload(api, st, file(fixture('key-tag.png')), { id: UNKNOWN, status: 404, code: 'NOT_FOUND', what: 'a valid PNG for an unknown item' });
  await assertRefusedUpload(api, st, file(fixture('bottle.jpg'), 'b.jpg', 'image/jpeg'), { id: UNKNOWN, status: 404, code: 'NOT_FOUND', what: 'a valid JPEG for an unknown item' });
  assertError(await api.get(`/api/items/${UNKNOWN}`), 404, 'NOT_FOUND', null, 'the unknown item afterwards');
});

test('R12 no key or a wrong key: 401 UNAUTHORIZED, nothing stored, the photo as it was', async () => {
  const st = await itemWithPhoto(api);
  await assertRefusedUpload(api, st, file(fixture('bottle.jpg'), 'b.jpg', 'image/jpeg'), { status: 401, code: 'UNAUTHORIZED', opts: { key: null }, what: 'a valid JPEG without a key' });
  await assertRefusedUpload(api, st, file(fixture('bottle.jpg'), 'b.jpg', 'image/jpeg'), { status: 401, code: 'UNAUTHORIZED', opts: { key: 'wrong' }, what: 'a valid JPEG with a wrong key' });
});

test('R12 the checks come in this order: the key, then the item, then the file', async () => {
  const st = await itemWithPhoto(api);
  const big = file(padded(PNG_SIGNATURE, MAX_BYTES + 1));
  const web = file(fixture('not-a-photo.html'), 'photo.png', 'image/png');
  const steps = [
    ['no key, unknown item, file too large', { id: UNKNOWN, opts: { key: null } }, big, 401, 'UNAUTHORIZED'],
    ['no key, unknown item, a web page', { id: UNKNOWN, opts: { key: null } }, web, 401, 'UNAUTHORIZED'],
    ['no key, unknown item, no file', { id: UNKNOWN, opts: { key: null } }, null, 401, 'UNAUTHORIZED'],
    ['no key, known item, file too large', { opts: { key: null } }, big, 401, 'UNAUTHORIZED'],
    ['no key, known item, a web page', { opts: { key: null } }, web, 401, 'UNAUTHORIZED'],
    ['wrong key, known item, no file', { opts: { key: 'wrong' } }, null, 401, 'UNAUTHORIZED'],
    ['key, unknown item, file too large', { id: UNKNOWN }, big, 404, 'NOT_FOUND'],
    ['key, unknown item, a web page', { id: UNKNOWN }, web, 404, 'NOT_FOUND'],
    ['key, unknown item, no file', { id: UNKNOWN }, null, 404, 'NOT_FOUND'],
    ['key, known item, file too large', {}, big, 413, 'TOO_LARGE'],
    ['key, known item, a web page', {}, web, 400, 'VALIDATION'],
    ['key, known item, no file', {}, null, 400, 'VALIDATION'],
  ];
  for (const [label, extra, sent, status, code] of steps) {
    await assertRefusedUpload(api, st, sent, { status, code, fields: code === 'VALIDATION' ? ['photo'] : null, what: label, ...extra });
  }
});

test('R12 a refusal never changes the item: the answer of GET is the same before and after, whatever was refused', async () => {
  const st = await itemWithPhoto(api);
  const before = await getItem(api, st.id);
  const res = await api.upload(photoUrlOf(st.id), file(fixture('not-a-photo.html'), 'photo.png', 'image/png'));
  assertError(res, 400, 'VALIDATION', ['photo'], 'a web page');
  same(await getItem(api, st.id), before, 'the item');
  await assertUntouched(api, st, 'after the refusal');
});
