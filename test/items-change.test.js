// R9 — Changing with PATCH. Every test adds the items it changes; no seed item is touched.
// A `null` value for title, place, category or status is left open by the brief: it is never sent here.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi } from './helpers.js';
import {
  addItem, assertError, assertItem, assertOk, assertServed, assertGone, getItem, keyTag, listAll, putPhoto, same, sleep, urlOf,
} from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

const fresh = (extra = {}) => addItem(api, { title: 'Original title', place: 'Original place', category: 'bag', ...extra });

// A PATCH that must succeed: 200, the whole item; GET shows the same item.
async function patchOk(id, sent, what) {
  const res = await api.patch(urlOf(id), sent);
  const item = assertOk(res, 200, what ?? `PATCH ${JSON.stringify(sent).slice(0, 60)}`);
  assertItem(item, { what: 'the answer of PATCH' });
  same(await getItem(api, id), item, 'GET after PATCH');
  return item;
}

// Each sent body is refused with 400 VALIDATION and exactly `fields`; the item is as it was.
async function assertRefusedPatches(cases, fields) {
  const item = await fresh();
  const changed = await patchOk(item.id, { title: 'Accepted before the refusals' }, 'a valid PATCH first');
  assert.equal(changed.title, 'Accepted before the refusals');
  for (const [label, sent] of cases) {
    const res = await api.patch(urlOf(item.id), sent);
    assertError(res, 400, 'VALIDATION', fields, `PATCH ${label}`);
    same(await getItem(api, item.id), changed, `the item after PATCH ${label}`);
  }
}

// ------------------------------------------------------------------ the success

test('R9 one field at a time: 200 with the whole item, that field changed, the others kept', async () => {
  const cases = [['title', 'A new title'], ['place', 'A new place'], ['category', 'wallet'], ['status', 'returned']];
  for (const [field, value] of cases) {
    const item = await fresh();
    const answer = await patchOk(item.id, { [field]: value }, `PATCH ${field}`);
    same(answer, { ...item, [field]: value }, `PATCH ${field}: the item after the change`);
  }
});

test('R9 several fields at once: all of them change; id, photo and createdAt stay', async () => {
  const item = await fresh();
  const answer = await patchOk(item.id, { title: 'Changed title', place: 'Changed place', category: 'phone', status: 'returned' });
  same(answer, { ...item, title: 'Changed title', place: 'Changed place', category: 'phone', status: 'returned' }, 'the item');
});

test('R9 status goes to returned, then back to waiting', async () => {
  const item = await fresh();
  assert.equal((await patchOk(item.id, { status: 'returned' })).status, 'returned');
  assert.equal((await patchOk(item.id, { status: 'returned' })).status, 'returned');
  assert.equal((await patchOk(item.id, { status: 'waiting' })).status, 'waiting');
});

test('R9 every category is accepted', async () => {
  const item = await fresh();
  for (const category of ['phone', 'wallet', 'card', 'bottle', 'bag', 'other']) {
    assert.equal((await patchOk(item.id, { category })).category, category);
  }
});

test('R9 title and place follow the rules of R7: spaces at the ends are removed, the limits are 3 to 80 and 1 to 60 after trimming', async () => {
  const item = await fresh();
  const trimmed = await patchOk(item.id, { title: '  Padded title ', place: '   Padded place  ' });
  assert.equal(trimmed.title, 'Padded title');
  assert.equal(trimmed.place, 'Padded place');
  assert.equal((await patchOk(item.id, { title: 'abc' })).title, 'abc');
  assert.equal((await patchOk(item.id, { title: ` ${'t'.repeat(80)} ` })).title, 't'.repeat(80));
  assert.equal((await patchOk(item.id, { place: 'H' })).place, 'H');
  assert.equal((await patchOk(item.id, { place: ` ${'p'.repeat(60)} ` })).place, 'p'.repeat(60));
});

test('R9 a body with none of the four fields changes nothing and answers 200 with the item', async () => {
  const item = await fresh();
  for (const sent of [{}, { unknown: 'x' }, { id: 'other-id' }, { createdAt: '2001-02-03T04:05:06.000Z', extra: [1, 2] }]) {
    const answer = await patchOk(item.id, sent, `PATCH ${JSON.stringify(sent)}`);
    same(answer, item, `the item after PATCH ${JSON.stringify(sent)}`);
  }
});

test('R9 id, photo, createdAt and any other field of the body are ignored, with or without a valid field next to them', async () => {
  const item = await fresh();
  const answer = await patchOk(item.id, {
    title: 'Renamed item',
    id: 'chosen-by-the-client',
    photo: '/uploads/not-mine.png',
    createdAt: '2001-02-03T04:05:06.000Z',
    extra: 'something else',
  });
  same(answer, { ...item, title: 'Renamed item' }, 'the item after the change');
  assertError(await api.get(urlOf('chosen-by-the-client')), 404, 'NOT_FOUND', null, 'the id chosen by the client');
  assert.ok(!(await listAll(api)).some((i) => i.id === 'chosen-by-the-client'));
});

test('R9 the photo of an item cannot be changed by PATCH', async () => {
  const item = await fresh();
  const withPhoto = await putPhoto(api, item.id, keyTag());
  const answer1 = await patchOk(item.id, { photo: null });
  same(answer1, withPhoto, 'PATCH photo null');
  const answer2 = await patchOk(item.id, { photo: '/uploads/other.png', title: 'Still a photo' });
  same(answer2, { ...withPhoto, title: 'Still a photo' }, 'PATCH photo path');
  await assertServed(api, withPhoto.photo, keyTag().bytes, 'image/png', 'the photo after PATCH');
  await assertGone(api, '/uploads/other.png', 'the path sent by the client');
});

// ------------------------------------------------------------------ the refusals

test('R9 a title of two characters after trimming, of 81, or not a string: 400 with fields.title, the item unchanged', async () => {
  await assertRefusedPatches([
    ['title "ab"', { title: 'ab' }],
    ['title ""', { title: '' }],
    ['title of spaces', { title: '      ' }],
    ['title "  ab  "', { title: '  ab  ' }],
    ['title of 81 characters', { title: 'a'.repeat(81) }],
    ['title of 81 characters between spaces', { title: ` ${'a'.repeat(81)} ` }],
    ['title 12345', { title: 12345 }],
    ['title true', { title: true }],
    ['title ["Grey umbrella"]', { title: ['Grey umbrella'] }],
    ['title {}', { title: {} }],
  ], ['title']);
});

test('R9 an empty place, a place of 61 characters or not a string: 400 with fields.place, the item unchanged', async () => {
  await assertRefusedPatches([
    ['place ""', { place: '' }],
    ['place of spaces', { place: '   ' }],
    ['place of 61 characters', { place: 'p'.repeat(61) }],
    ['place 12345', { place: 12345 }],
    ['place false', { place: false }],
    ['place ["Hall E"]', { place: ['Hall E'] }],
  ], ['place']);
});

test('R9 a category that is not one of the six, written exactly: 400 with fields.category, the item unchanged', async () => {
  await assertRefusedPatches([
    ['category "Phone"', { category: 'Phone' }],
    ['category "laptop"', { category: 'laptop' }],
    ['category ""', { category: '' }],
    ['category " phone"', { category: ' phone' }],
    ['category 5', { category: 5 }],
    ['category ["phone"]', { category: ['phone'] }],
  ], ['category']);
});

test('R9 a status that is not waiting or returned: 400 with fields.status, the item unchanged', async () => {
  await assertRefusedPatches([
    ['status "Returned"', { status: 'Returned' }],
    ['status "done"', { status: 'done' }],
    ['status ""', { status: '' }],
    ['status "returned "', { status: 'returned ' }],
    ['status 1', { status: 1 }],
    ['status true', { status: true }],
    ['status ["returned"]', { status: ['returned'] }],
  ], ['status']);
});

test('R9 every invalid field is reported, and nothing changes, not even the valid fields of the same request', async () => {
  const item = await fresh();
  const cases = [
    [{ title: 'ab', place: '', category: 'nope', status: 'lost' }, ['title', 'place', 'category', 'status']],
    [{ title: 'Valid new title', place: '' }, ['place']],
    [{ title: '', place: 'Valid new place' }, ['title']],
    [{ status: 'returned', category: 'nope' }, ['category']],
    [{ category: 'nope', status: 'returned' }, ['category']],
    [{ title: 'Valid new title', place: 'Valid new place', category: 'phone', status: 'lost' }, ['status']],
    [{ status: 'returned', category: 'phone', place: 'Valid new place', title: 'ab' }, ['title']],
    [{ title: 'ab', category: 'nope' }, ['title', 'category']],
    [{ place: 'p'.repeat(61), status: 'lost', title: 'Valid new title' }, ['place', 'status']],
    [{ title: 'ab', id: 'x', extra: 1, status: 'returned' }, ['title']],
  ];
  for (const [sent, fields] of cases) {
    const res = await api.patch(urlOf(item.id), sent);
    assertError(res, 400, 'VALIDATION', fields, `PATCH ${JSON.stringify(sent)}`);
    same(await getItem(api, item.id), item, `the item after PATCH ${JSON.stringify(sent)}`);
  }
  const ok = await patchOk(item.id, { title: 'Valid new title', status: 'returned' }, 'the same valid fields alone');
  assert.equal(ok.title, 'Valid new title');
});

test('R9 the item must exist: an unknown id answers 404 NOT_FOUND, even with an invalid body; nothing is created', async () => {
  const item = await fresh();
  await patchOk(item.id, { title: 'Accepted before the refusals' });
  const id = 'no-such-item-zz9';
  assertError(await api.patch(urlOf(id), { title: 'A valid title' }), 404, 'NOT_FOUND', null, 'PATCH an unknown id, valid body');
  assertError(await api.patch(urlOf(id), { title: 'ab', status: 'lost' }), 404, 'NOT_FOUND', null, 'PATCH an unknown id, invalid body');
  assertError(await api.patch(urlOf(id), {}), 404, 'NOT_FOUND', null, 'PATCH an unknown id, empty body');
  assertError(await api.get(urlOf(id)), 404, 'NOT_FOUND', null, 'GET the unknown id afterwards');
});

test('R9 the key is checked first: no key or a wrong key is 401, before the 404 of an unknown id and before the 400 of an invalid body; nothing changes', async () => {
  const item = await fresh();
  const changed = await patchOk(item.id, { title: 'Accepted with the key' });
  const sends = [
    [item.id, { title: 'Valid but without the key' }],
    [item.id, { title: 'ab' }],
    ['no-such-item-zz9', { title: 'Valid but unknown' }],
    ['no-such-item-zz9', { title: 'ab' }],
  ];
  for (const [id, sent] of sends) {
    assertError(await api.patch(urlOf(id), sent, { key: null }), 401, 'UNAUTHORIZED', null, `PATCH ${id} ${JSON.stringify(sent)} without key`);
    assertError(await api.patch(urlOf(id), sent, { key: 'wrong' }), 401, 'UNAUTHORIZED', null, `PATCH ${id} ${JSON.stringify(sent)} with a wrong key`);
  }
  same(await getItem(api, item.id), changed, 'the item after the refused requests');
});

// ------------------------------------------------------------------ what a change does not touch

test('R9 changing an item keeps its place in the list and does not change any other item', async () => {
  const a = await fresh({ title: 'The older item' });
  await sleep(15);
  const b = await fresh({ title: 'The newer item' });
  const before = await listAll(api);
  const answer = await patchOk(a.id, { title: 'The older item, changed', place: 'Elsewhere', category: 'card', status: 'returned' });
  const after = await listAll(api);
  same(after.map((i) => i.id), before.map((i) => i.id), 'the order of the list');
  same(after.find((i) => i.id === a.id), answer, 'the changed item in the list');
  same(after.find((i) => i.id === b.id), b, 'the other item');
  same(after.filter((i) => i.id !== a.id), before.filter((i) => i.id !== a.id), 'all the other items');
});

test('R9 the changed status shows in the filtered lists', async () => {
  const item = await fresh();
  const inList = async (query) => (await listAll(api, query)).some((i) => i.id === item.id);
  assert.equal(await inList('?status=waiting'), true);
  assert.equal(await inList('?status=returned'), false);
  await patchOk(item.id, { status: 'returned' });
  assert.equal(await inList('?status=waiting'), false);
  assert.equal(await inList('?status=returned'), true);
  await patchOk(item.id, { status: 'waiting' });
  assert.equal(await inList('?status=waiting'), true);
  assert.equal(await inList('?status=returned'), false);
});
