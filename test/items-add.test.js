// R3 (an item) and R7 (adding). Every refusal test first adds an item that must be accepted,
// and then checks that the refused request added nothing (the list is compared, not assumed).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi } from './helpers.js';
import {
  CATEGORIES, GOOD, addItem, assertError, assertItem, assertOk, getItem, listAll, same, sleep, urlOf,
} from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

// A body that is valid except for what `change` says; `change` may set a field to anything.
const body = (change = {}) => ({ ...GOOD, ...change });

// Sends each body, expects 400 VALIDATION with exactly `fields`, then checks the list did not change.
async function assertRefusedBodies(cases, fields) {
  await addItem(api, { title: 'Accepted before the refusals' });
  const snapshot = await listAll(api);
  for (const [label, sent] of cases) {
    const res = await api.post('/api/items', sent);
    assertError(res, 400, 'VALIDATION', fields, `POST /api/items with ${label}`);
  }
  same(await listAll(api), snapshot, 'the list after the refused requests');
}

// ------------------------------------------------------------------ the success

test('R7 a valid body: 201 with the new item alone as the body, status waiting, photo null, createdAt now', async () => {
  const before = Date.now();
  const res = await api.post('/api/items', { title: 'Black umbrella', place: 'Hall E', category: 'bag' });
  const after = Date.now();
  const item = assertOk(res, 201, 'POST /api/items');
  assertItem(item, { between: [before, after], what: 'the answer' });
  assert.equal(item.title, 'Black umbrella');
  assert.equal(item.place, 'Hall E');
  assert.equal(item.category, 'bag');
  assert.equal(item.status, 'waiting');
  assert.equal(item.photo, null);
});

test('R7 an added item is then in GET /api/items/:id and in the list, with the same content', async () => {
  const sizeBefore = (await listAll(api)).length;
  const item = await addItem(api, { title: 'Seen afterwards', place: 'Room C2', category: 'card' });
  same(await getItem(api, item.id), item, 'GET /api/items/:id');
  const items = await listAll(api);
  assert.equal(items.length, sizeBefore + 1, 'the list has one item more');
  same(items.find((i) => i.id === item.id), item, 'the item in the list');
});

test('R7 each of the six categories is accepted and stored as sent', async () => {
  for (const category of CATEGORIES) {
    const item = await addItem(api, { category });
    assert.equal(item.category, category);
    assert.equal((await getItem(api, item.id)).category, category);
  }
});

test('R3 the answer of POST /api/items has exactly seven fields; createdAt is the time of the request, not of the server start or of another item', async () => {
  await sleep(1100);
  const a = await addItem(api, { title: 'Added after a pause' }); // assertItem with the window
  await sleep(1100);
  const b = await addItem(api, { title: 'Added after another pause' });
  assert.ok(Date.parse(b.createdAt) > Date.parse(a.createdAt), `${b.createdAt} should be later than ${a.createdAt}`);
  same((await getItem(api, a.id)).createdAt, a.createdAt, 'createdAt does not change between two reads');
});

// ------------------------------------------------------------------ trimming

test('R7 spaces at the start and the end of title and place are removed before storing, in the answer, in GET and in the list', async () => {
  const item = await addItem(api, { title: '   Grey umbrella  ', place: '  Hall E   ' });
  assert.equal(item.title, 'Grey umbrella');
  assert.equal(item.place, 'Hall E');
  assert.equal((await getItem(api, item.id)).title, 'Grey umbrella');
  assert.equal((await getItem(api, item.id)).place, 'Hall E');
  const listed = (await listAll(api)).find((i) => i.id === item.id);
  assert.equal(listed.title, 'Grey umbrella');
  assert.equal(listed.place, 'Hall E');
});

test('R7 only the ends are trimmed: spaces inside title and place stay', async () => {
  const item = await addItem(api, { title: ' Two  words here ', place: ' Room   F.102 ' });
  assert.equal(item.title, 'Two  words here');
  assert.equal(item.place, 'Room   F.102');
});

// ------------------------------------------------------------------ the limits

test('R7 the limits are accepted: a title of 3 and of 80 characters, a place of 1 and of 60, counted after trimming', async () => {
  const cases = [
    [{ title: 'abc' }, 'abc', GOOD.place],
    [{ title: ' abc ' }, 'abc', GOOD.place],
    [{ title: 'a'.repeat(80) }, 'a'.repeat(80), GOOD.place],
    [{ title: `  ${'b'.repeat(80)}  ` }, 'b'.repeat(80), GOOD.place],
    [{ place: 'H' }, GOOD.title, 'H'],
    [{ place: ' H ' }, GOOD.title, 'H'],
    [{ place: 'p'.repeat(60) }, GOOD.title, 'p'.repeat(60)],
    [{ place: `   ${'q'.repeat(60)} ` }, GOOD.title, 'q'.repeat(60)],
  ];
  for (const [change, title, place] of cases) {
    const item = await addItem(api, change);
    assert.equal(item.title, title, `title of ${JSON.stringify(change).slice(0, 40)}`);
    assert.equal(item.place, place, `place of ${JSON.stringify(change).slice(0, 40)}`);
    same(await getItem(api, item.id), item, 'GET after POST');
  }
});

test('R7 a title of two characters after trimming: 400 with fields.title, nothing added', async () => {
  await assertRefusedBodies([
    ['title "ab"', body({ title: 'ab' })],
    ['title "a"', body({ title: 'a' })],
    ['title ""', body({ title: '' })],
    ['title of spaces only', body({ title: '     ' })],
    ['title "  ab  " (6 characters, 2 after trimming)', body({ title: '  ab  ' })],
  ], ['title']);
});

test('R7 a title of 81 characters after trimming: 400 with fields.title, nothing added', async () => {
  await assertRefusedBodies([
    ['title of 81 characters', body({ title: 'a'.repeat(81) })],
    ['title of 81 characters between spaces', body({ title: `  ${'a'.repeat(81)}  ` })],
    ['title of 200 characters', body({ title: 'a'.repeat(200) })],
  ], ['title']);
});

test('R7 a place that is empty after trimming or longer than 60 characters: 400 with fields.place, nothing added', async () => {
  await assertRefusedBodies([
    ['place ""', body({ place: '' })],
    ['place of spaces only', body({ place: '    ' })],
    ['place of 61 characters', body({ place: 'p'.repeat(61) })],
    ['place of 61 characters between spaces', body({ place: ` ${'p'.repeat(61)} ` })],
  ], ['place']);
});

test('R7 a category that is not one of the six, written exactly: 400 with fields.category, nothing added', async () => {
  await assertRefusedBodies([
    ['category "Phone"', body({ category: 'Phone' })],
    ['category "PHONE"', body({ category: 'PHONE' })],
    ['category "phones"', body({ category: 'phones' })],
    ['category "laptop"', body({ category: 'laptop' })],
    ['category ""', body({ category: '' })],
    ['category " phone"', body({ category: ' phone' })],
    ['category "phone "', body({ category: 'phone ' })],
    ['category "other "', body({ category: 'other ' })],
    ['category "ph"', body({ category: 'ph' })],
  ], ['category']);
});

// ------------------------------------------------------------------ not a string, missing

test('R7 a title that is not a string: 400 with fields.title, nothing added', async () => {
  await assertRefusedBodies([
    ['title 12345', body({ title: 12345 })],
    ['title 123.456', body({ title: 123.456 })],
    ['title true', body({ title: true })],
    ['title null', body({ title: null })],
    ['title []', body({ title: [] })],
    ['title ["Grey umbrella"]', body({ title: ['Grey umbrella'] })],
    ['title {}', body({ title: {} })],
    ['title {"a":"Grey umbrella"}', body({ title: { a: 'Grey umbrella' } })],
  ], ['title']);
});

test('R7 a place that is not a string: 400 with fields.place, nothing added', async () => {
  await assertRefusedBodies([
    ['place 12345', body({ place: 12345 })],
    ['place true', body({ place: true })],
    ['place null', body({ place: null })],
    ['place ["Hall E"]', body({ place: ['Hall E'] })],
    ['place {}', body({ place: {} })],
  ], ['place']);
});

test('R7 a category that is not a string: 400 with fields.category, nothing added', async () => {
  await assertRefusedBodies([
    ['category 1', body({ category: 1 })],
    ['category true', body({ category: true })],
    ['category null', body({ category: null })],
    ['category ["phone"]', body({ category: ['phone'] })],
    ['category {}', body({ category: {} })],
  ], ['category']);
});

test('R7 a missing field: 400 with that field only; an empty body: 400 with the three fields; nothing added', async () => {
  const noTitle = { place: GOOD.place, category: GOOD.category };
  const noPlace = { title: GOOD.title, category: GOOD.category };
  const noCategory = { title: GOOD.title, place: GOOD.place };
  await addItem(api, { title: 'Accepted before the refusals' });
  const snapshot = await listAll(api);
  assertError(await api.post('/api/items', noTitle), 400, 'VALIDATION', ['title'], 'no title');
  assertError(await api.post('/api/items', noPlace), 400, 'VALIDATION', ['place'], 'no place');
  assertError(await api.post('/api/items', noCategory), 400, 'VALIDATION', ['category'], 'no category');
  assertError(await api.post('/api/items', {}), 400, 'VALIDATION', ['title', 'place', 'category'], 'an empty object');
  assertError(await api.post('/api/items', { status: 'waiting', id: 'x' }), 400, 'VALIDATION', ['title', 'place', 'category'], 'only other fields');
  same(await listAll(api), snapshot, 'the list after the refused requests');
});

// ------------------------------------------------------------------ every invalid field

test('R7 every invalid field has an entry in fields, not only the first; a valid field has none', async () => {
  await addItem(api, { title: 'Accepted before the refusals' });
  const snapshot = await listAll(api);
  const cases = [
    [{ title: 'ab', place: '', category: 'nope' }, ['title', 'place', 'category']],
    [{ title: 'ab', place: 'Hall E', category: 'nope' }, ['title', 'category']],
    [{ title: 'abc', place: 'p'.repeat(61), category: 'nope' }, ['place', 'category']],
    [{ title: 'ab', place: '  ', category: 'bag' }, ['title', 'place']],
    [{ title: 5, place: 6, category: 7 }, ['title', 'place', 'category']],
    [{ title: 'ab', place: 'Hall E', category: 'bag' }, ['title']],
    [{ title: 'abc', place: '', category: 'bag' }, ['place']],
    [{ title: 'abc', place: 'Hall E', category: 'Bag' }, ['category']],
    [{ place: 'Hall E' }, ['title', 'category']],
    [{ category: 'bag' }, ['title', 'place']],
  ];
  for (const [sent, fields] of cases) {
    const res = await api.post('/api/items', sent);
    assertError(res, 400, 'VALIDATION', fields, `POST ${JSON.stringify(sent)}`);
  }
  same(await listAll(api), snapshot, 'the list after the refused requests');
});

// ------------------------------------------------------------------ other fields

test('R7 other fields of the body (id, status, photo, createdAt, anything) are ignored: not stored, not in the answer', async () => {
  const before = Date.now();
  const res = await api.post('/api/items', {
    ...GOOD,
    id: 'chosen-by-the-client',
    status: 'returned',
    photo: '/uploads/not-mine.png',
    createdAt: '2001-02-03T04:05:06.000Z',
    extra: 'something else',
    isAdmin: true,
  });
  const after = Date.now();
  const item = assertOk(res, 201, 'POST /api/items with extra fields');
  assertItem(item, { between: [before, after], what: 'the answer' });
  assert.notEqual(item.id, 'chosen-by-the-client');
  assert.equal(item.status, 'waiting');
  assert.equal(item.photo, null);
  assert.ok(!('extra' in item) && !('isAdmin' in item));
  same(await getItem(api, item.id), item, 'GET after POST');
  assertError(await api.get(urlOf('chosen-by-the-client')), 404, 'NOT_FOUND', null, 'the id chosen by the client');
  const listed = (await listAll(api)).find((i) => i.id === item.id);
  same(listed, item, 'the item in the list');
});

test('R7 extra fields in a refused body change nothing and are not reported as invalid', async () => {
  await addItem(api, { title: 'Accepted before the refusals' });
  const snapshot = await listAll(api);
  const res = await api.post('/api/items', { title: 'ab', place: 'Hall E', category: 'bag', id: 'x', status: 'returned', extra: 1 });
  assertError(res, 400, 'VALIDATION', ['title'], 'a refused body with extra fields');
  same(await listAll(api), snapshot, 'the list after the refused request');
});
