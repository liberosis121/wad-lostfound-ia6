// R3 (an item), R4 (listing), R5 (one item). These tests only add items; none changes or removes one,
// and none depends on how many items the other tests added.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi } from './helpers.js';
import { SEED_ITEMS } from '../src/data.js';
import {
  addItem, assertError, assertItem, assertOk, getItem, listAll, same, sleep, urlOf,
} from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

const SEEDS_LAST_FIRST = [...SEED_ITEMS].reverse(); // i3, i2, i1

// ------------------------------------------------------------------ R3

test('R3 every item of the list has exactly the seven fields with their types, the seed items included', async () => {
  const mine = await addItem(api, { title: 'Seen in the list' });
  const items = await listAll(api); // assertItem on every item
  assert.ok(items.length >= SEED_ITEMS.length + 1);
  const found = items.find((i) => i.id === mine.id);
  assert.ok(found, 'the added item is in the list');
  same(found, mine, 'the item in the list');
  for (const seed of SEED_ITEMS) {
    same(items.find((i) => i.id === seed.id), seed, `the seed item ${seed.id} in the list`);
  }
});

test('R3 an item answered by GET /api/items/:id has exactly the seven fields: photo null, status waiting, createdAt an ISO 8601 UTC time', async () => {
  const before = Date.now();
  const mine = await addItem(api, { title: 'Seen by id' });
  const after = Date.now();
  const item = await getItem(api, mine.id);
  assertItem(item, { between: [before, after] });
  assert.equal(item.photo, null);
  assert.equal(item.status, 'waiting');
  same(item, mine, 'GET after POST');
});

// ------------------------------------------------------------------ R4

test('R4 GET /api/items answers 200 with {"items": [...]}, the seed items last in the order i3, i2, i1', async () => {
  await addItem(api, { title: 'Before the seed items' });
  const res = await api.get('/api/items');
  const body = assertOk(res, 200, 'GET /api/items');
  assert.ok(Array.isArray(body.items), '"items" is an array');
  assert.ok(body.items.length >= SEED_ITEMS.length + 1);
  same(body.items.slice(-3), SEEDS_LAST_FIRST, 'the last three items');
});

test('R4 the item added last comes first: newest first, then what was there before', async () => {
  const before = await listAll(api);
  const a = await addItem(api, { title: 'Added first' });
  await sleep(15);
  const b = await addItem(api, { title: 'Added second' });
  await sleep(15);
  const c = await addItem(api, { title: 'Added third' });
  const after = await listAll(api);
  same(after.map((i) => i.id), [c.id, b.id, a.id, ...before.map((i) => i.id)], 'ids of the list, newest first');
  same(after, [c, b, a, ...before], 'the whole list');
});

test('R4 ?status=waiting and ?status=returned keep only the items with that status, in the same order', async () => {
  const mine = await addItem(api, { title: 'Waiting in the filter test' });
  const all = await listAll(api);
  const waiting = await listAll(api, '?status=waiting');
  const returned = await listAll(api, '?status=returned');
  same(waiting, all.filter((i) => i.status === 'waiting'), '?status=waiting');
  same(returned, all.filter((i) => i.status === 'returned'), '?status=returned');
  assert.ok(waiting.every((i) => i.status === 'waiting'));
  assert.ok(returned.every((i) => i.status === 'returned'));
  const ids = (list) => list.map((i) => i.id);
  assert.ok(ids(waiting).includes(mine.id) && ids(waiting).includes('i1') && ids(waiting).includes('i3'), 'waiting: the new item, i1, i3');
  assert.ok(!ids(waiting).includes('i2'), 'waiting: not i2');
  assert.ok(ids(returned).includes('i2'), 'returned: i2');
  assert.ok(!ids(returned).includes(mine.id) && !ids(returned).includes('i1') && !ids(returned).includes('i3'), 'returned: not the waiting ones');
  assert.equal(waiting.length + returned.length, all.length, 'every item has one of the two statuses');
});

test('R4 an item changed to returned leaves ?status=waiting and joins ?status=returned, at its place', async () => {
  const x = await addItem(api, { title: 'To be returned' });
  await sleep(15);
  const y = await addItem(api, { title: 'Stays waiting' });
  const res = await api.patch(urlOf(x.id), { status: 'returned' });
  assertOk(res, 200, 'PATCH status returned');
  const returned = await listAll(api, '?status=returned');
  const waiting = await listAll(api, '?status=waiting');
  const all = await listAll(api);
  assert.ok(returned.some((i) => i.id === x.id));
  assert.ok(!waiting.some((i) => i.id === x.id));
  assert.ok(waiting.some((i) => i.id === y.id));
  same(returned, all.filter((i) => i.status === 'returned'), '?status=returned');
  same(waiting, all.filter((i) => i.status === 'waiting'), '?status=waiting');
  assert.ok(all.findIndex((i) => i.id === y.id) < all.findIndex((i) => i.id === x.id), 'y was added after x: it comes first');
});

test('R4 any other value of status, the empty one included: 400 VALIDATION with fields.status', async () => {
  const fine = await api.get('/api/items?status=waiting');
  assertOk(fine, 200, 'GET /api/items?status=waiting');
  for (const value of ['', 'lost', 'Waiting', 'WAITING', 'Returned', 'all', 'waiting%2Creturned', '%20waiting', 'returned%20', '0', 'null']) {
    const res = await api.get(`/api/items?status=${value}`);
    assertError(res, 400, 'VALIDATION', ['status'], `GET /api/items?status=${value}`);
  }
});

test('R4 other query parameters are ignored', async () => {
  await addItem(api, { title: 'For the query test' });
  const all = await listAll(api);
  same(await listAll(api, '?foo=bar'), all, '?foo=bar');
  same(await listAll(api, '?page=2&limit=1&sort=title'), all, '?page=2&limit=1&sort=title');
  same(await listAll(api, '?status=waiting&foo=bar'), all.filter((i) => i.status === 'waiting'), '?status=waiting&foo=bar');
  same(await listAll(api, '?foo=bar&status=returned'), all.filter((i) => i.status === 'returned'), '?foo=bar&status=returned');
});

// ------------------------------------------------------------------ R5

test('R5 GET /api/items/:id answers 200 with the item: a seed item and an added one', async () => {
  const seed = await getItem(api, 'i1');
  same(seed, SEED_ITEMS[0], 'i1');
  same(await getItem(api, 'i2'), SEED_ITEMS[1], 'i2');
  same(await getItem(api, 'i3'), SEED_ITEMS[2], 'i3');
  const mine = await addItem(api, { title: 'Found by id', place: 'Room B1', category: 'wallet' });
  const item = await getItem(api, mine.id);
  same(item, mine, 'GET after POST');
  assert.equal(item.title, 'Found by id');
  assert.equal(item.place, 'Room B1');
  assert.equal(item.category, 'wallet');
});

test('R5 every item of the list is the same as GET /api/items/:id of its id', async () => {
  await addItem(api, { title: 'Listed and fetched' });
  for (const listed of await listAll(api)) {
    same(await getItem(api, listed.id), listed, `GET ${urlOf(listed.id)}`);
  }
});

test('R5 an id that does not exist: 404 NOT_FOUND', async () => {
  const known = await getItem(api, 'i1');
  assert.equal(known.id, 'i1');
  for (const id of ['no-such-item-zz9', 'i1-no-such-suffix', '0', 'no%20such%20item']) {
    const res = await api.get(`/api/items/${id}`);
    assertError(res, 404, 'NOT_FOUND', null, `GET /api/items/${id}`);
  }
});
