// R11 — A photo, accepted. The type is decided by the first bytes only; the name is made up by the server;
// the file is served with its bytes, image/png or image/jpeg, and nosniff; a second photo replaces the first.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, startApi } from './helpers.js';
import {
  JPEG_START, MAX_BYTES, PNG_SIGNATURE, addItem, added, assertGone, assertServed, bottle, file, getItem, jpgBytes, keyTag,
  listAll, padded, pngBytes, putPhoto, same,
} from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

test('R11 a PNG: 200 with the whole item, photo /uploads/<name>.png, one file stored, served with the same bytes, image/png and nosniff', async () => {
  const item = await addItem(api, { title: 'With a PNG photo' });
  const filesBefore = api.stored();
  const done = await putPhoto(api, item.id, keyTag());
  same(done, { ...item, photo: done.photo }, 'the item after the upload: only photo changed');
  assert.match(done.photo, /^\/uploads\/[^/]+\.png$/, 'photo ends in .png');
  assert.equal(added(filesBefore, api.stored()).length, 1, 'one file stored in UPLOAD_DIR');
  await assertServed(api, done.photo, fixture('key-tag.png'), 'image/png');
  same(await getItem(api, item.id), done, 'GET /api/items/:id');
  same((await listAll(api)).find((i) => i.id === item.id), done, 'the item in the list');
});

test('R11 a JPEG: 200 with the whole item, photo /uploads/<name>.jpg, one file stored, served with the same bytes, image/jpeg and nosniff', async () => {
  const item = await addItem(api, { title: 'With a JPEG photo' });
  const filesBefore = api.stored();
  const done = await putPhoto(api, item.id, bottle());
  same(done, { ...item, photo: done.photo }, 'the item after the upload: only photo changed');
  assert.match(done.photo, /^\/uploads\/[^/]+\.jpg$/, 'photo ends in .jpg');
  assert.equal(added(filesBefore, api.stored()).length, 1, 'one file stored in UPLOAD_DIR');
  await assertServed(api, done.photo, fixture('bottle.jpg'), 'image/jpeg');
  same(await getItem(api, item.id), done, 'GET /api/items/:id');
});

test('R11 the type comes from the first bytes, not from the file name or from the type the client declares', async () => {
  const cases = [
    ['a real JPEG named photo.png and declared image/png', fixture('bottle.jpg'), 'photo.png', 'image/png', 'jpg', 'image/jpeg'],
    ['a real PNG named shop.html and declared text/html', fixture('key-tag.png'), 'shop.html', 'text/html', 'png', 'image/png'],
    ['a real PNG named picture.jpg and declared image/jpeg', fixture('key-tag.png'), 'picture.jpg', 'image/jpeg', 'png', 'image/png'],
    ['a real JPEG named picture.jpeg and declared image/png', fixture('bottle.jpg'), 'picture.jpeg', 'image/png', 'jpg', 'image/jpeg'],
    ['a real JPEG with no extension and declared application/octet-stream', fixture('bottle.jpg'), 'photo', 'application/octet-stream', 'jpg', 'image/jpeg'],
    ['a real PNG named archive.zip and declared application/zip', fixture('key-tag.png'), 'archive.zip', 'application/zip', 'png', 'image/png'],
    ['a real PNG named PHOTO.JPG and declared IMAGE/JPEG', fixture('key-tag.png'), 'PHOTO.JPG', 'IMAGE/JPEG', 'png', 'image/png'],
  ];
  for (const [label, bytes, filename, type, ext, mime] of cases) {
    const item = await addItem(api, { title: 'Type by bytes' });
    const done = await putPhoto(api, item.id, file(bytes, filename, type), label);
    assert.ok(done.photo.endsWith(`.${ext}`), `${label}: photo should end in .${ext}, got ${done.photo}`);
    await assertServed(api, done.photo, bytes, mime, label);
  }
});

test('R11 the server makes up the name: nothing of the client file name is in photo or in UPLOAD_DIR', async () => {
  const names = ['ClientChosenName-Quux.png', '../../evil-name-zork.png', 'a b c (copy) quux.png'];
  for (const filename of names) {
    const filesBefore = api.stored();
    const item = await addItem(api, { title: 'Client name ignored' });
    const done = await putPhoto(api, item.id, file(fixture('key-tag.png'), filename, 'image/png'), `file named ${filename}`);
    const stored = added(filesBefore, api.stored());
    assert.equal(stored.length, 1, 'one file stored');
    for (const token of ['quux', 'zork', 'evil', 'clientchosen', 'copy']) {
      assert.ok(!done.photo.toLowerCase().includes(token), `photo ${done.photo} contains "${token}" of the client file name ${filename}`);
      assert.ok(!stored[0].toLowerCase().includes(token), `the stored file ${stored[0]} contains "${token}" of the client file name ${filename}`);
    }
    await assertServed(api, done.photo, fixture('key-tag.png'), 'image/png');
  }
});

test('R11 the first bytes alone decide: a PNG signature or FF D8 FF followed by anything is accepted', async () => {
  const cases = [
    ['the PNG signature and text', Buffer.concat([PNG_SIGNATURE, Buffer.from('this is not a real image')]), 'png', 'image/png'],
    ['the PNG signature alone (8 bytes)', Buffer.from(PNG_SIGNATURE), 'png', 'image/png'],
    ['FF D8 FF and text', Buffer.concat([JPEG_START, Buffer.from('zzz')]), 'jpg', 'image/jpeg'],
    ['FF D8 FF alone (3 bytes)', Buffer.from(JPEG_START), 'jpg', 'image/jpeg'],
    ['FF D8 FF DB and text', jpgBytes('abc'), 'jpg', 'image/jpeg'],
    ['FF D8 FF E1 and text', Buffer.concat([JPEG_START, Buffer.from([0xe1]), Buffer.from('exif')]), 'jpg', 'image/jpeg'],
    ['FF D8 FF EE and text', Buffer.concat([JPEG_START, Buffer.from([0xee]), Buffer.from('adobe')]), 'jpg', 'image/jpeg'],
  ];
  for (const [label, bytes, ext, mime] of cases) {
    const item = await addItem(api, { title: 'First bytes' });
    const done = await putPhoto(api, item.id, file(bytes, 'x.bin', 'application/octet-stream'), label);
    assert.ok(done.photo.endsWith(`.${ext}`), `${label}: photo should end in .${ext}, got ${done.photo}`);
    await assertServed(api, done.photo, bytes, mime, label);
  }
});

test('R11 a file of exactly 262,144 bytes is accepted and served whole: a PNG and a JPEG', async () => {
  for (const [label, bytes, ext, mime] of [
    ['PNG of 262,144 bytes', padded(PNG_SIGNATURE, MAX_BYTES), 'png', 'image/png'],
    ['JPEG of 262,144 bytes', padded(JPEG_START, MAX_BYTES), 'jpg', 'image/jpeg'],
  ]) {
    assert.equal(bytes.length, 262144);
    const item = await addItem(api, { title: 'At the limit' });
    const done = await putPhoto(api, item.id, file(bytes, 'big', mime), label);
    assert.ok(done.photo.endsWith(`.${ext}`), `${label}: photo should end in .${ext}, got ${done.photo}`);
    await assertServed(api, done.photo, bytes, mime, label);
  }
});

test('R11 a second accepted photo replaces the first: new path, the old path answers 404, the old file leaves UPLOAD_DIR', async () => {
  const filesBefore = api.stored();
  const item = await addItem(api, { title: 'Photo replaced' });
  const firstBytes = pngBytes('first-photo');
  const first = await putPhoto(api, item.id, file(firstBytes, 'same-name.png', 'image/png'), 'the first photo');
  const filesWithFirst = api.stored();
  assert.equal(added(filesBefore, filesWithFirst).length, 1);
  await assertServed(api, first.photo, firstBytes, 'image/png', 'the first photo');

  // PNG replaced by another PNG, with the same client file name.
  const secondBytes = pngBytes('second-photo');
  const second = await putPhoto(api, item.id, file(secondBytes, 'same-name.png', 'image/png'), 'the second photo');
  assert.notEqual(second.photo, first.photo, 'the photo is the new path');
  same(second, { ...first, photo: second.photo }, 'only photo changed');
  await assertGone(api, first.photo, 'the first photo after the replacement');
  await assertServed(api, second.photo, secondBytes, 'image/png', 'the second photo');
  assert.equal(api.stored().length, filesBefore.length + 1, 'one file for this item in UPLOAD_DIR');
  same(await getItem(api, item.id), second, 'GET /api/items/:id');

  // PNG replaced by a JPEG.
  const third = await putPhoto(api, item.id, bottle(), 'the third photo, a JPEG');
  assert.ok(third.photo.endsWith('.jpg'));
  await assertGone(api, second.photo, 'the second photo after the replacement');
  await assertServed(api, third.photo, fixture('bottle.jpg'), 'image/jpeg', 'the third photo');
  assert.equal(api.stored().length, filesBefore.length + 1, 'still one file for this item in UPLOAD_DIR');
  assert.equal(added(filesBefore, api.stored()).length, 1);
  assert.ok(!api.stored().includes(added(filesBefore, filesWithFirst)[0]), 'the file of the first photo is gone');
});

test('R11 two items uploaded with the same client file name get different paths, each served with its own bytes', async () => {
  const filesBefore = api.stored();
  const a = await addItem(api, { title: 'Same name, first' });
  const b = await addItem(api, { title: 'Same name, second' });
  const bytesA = pngBytes('bytes-of-a');
  const bytesB = pngBytes('bytes-of-b');
  const doneA = await putPhoto(api, a.id, file(bytesA, 'photo.png', 'image/png'));
  const doneB = await putPhoto(api, b.id, file(bytesB, 'photo.png', 'image/png'));
  assert.notEqual(doneA.photo, doneB.photo, 'two photos, two paths');
  assert.equal(added(filesBefore, api.stored()).length, 2, 'two files in UPLOAD_DIR');
  await assertServed(api, doneA.photo, bytesA, 'image/png', 'photo of the first item');
  await assertServed(api, doneB.photo, bytesB, 'image/png', 'photo of the second item');
});

test('R11 a photo is given to the item named only: the other items keep photo null', async () => {
  const a = await addItem(api, { title: 'Gets the photo' });
  const b = await addItem(api, { title: 'Does not' });
  const done = await putPhoto(api, a.id, keyTag());
  same(await getItem(api, b.id), b, 'the other item');
  same((await getItem(api, 'i1')).photo, null, 'a seed item');
  same(done.id, a.id, 'the answer is the item with the photo');
  const withPhoto = (await listAll(api)).filter((i) => i.photo === done.photo);
  same(withPhoto.map((i) => i.id), [a.id], 'only one item has this photo');
});
