// R8 — Ids: different from every id that exists or has existed since the server started.
// This file removes items (and one seed item, last): it has its server to itself.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi } from './helpers.js';
import { GOOD, addItem, assertError, assertItem, assertOk, listAll, same, urlOf } from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

const SEED_IDS = ['i1', 'i2', 'i3'];

async function remove(id) {
  const res = await api.del(urlOf(id));
  assert.equal(res.status, 204, `DELETE ${urlOf(id)}: expected 204, got ${res.status}`);
}

test('R8 items added one after the other have ids that are strings, different from each other and from the seed ids', async () => {
  const items = [];
  for (let n = 0; n < 8; n += 1) items.push(await addItem(api, { title: `Item number ${n + 1}` }));
  const ids = items.map((i) => i.id);
  assert.ok(ids.every((id) => typeof id === 'string'));
  assert.equal(new Set(ids).size, ids.length, `ids should all be different: ${JSON.stringify(ids)}`);
  for (const id of ids) assert.ok(!SEED_IDS.includes(id), `a new item must not take the seed id ${id}`);
  const listed = (await listAll(api)).map((i) => i.id);
  assert.equal(new Set(listed).size, listed.length, 'no id twice in the list');
});

test('R8 twenty items added at the same time all get different ids', async () => {
  const before = (await listAll(api)).length;
  const answers = await Promise.all(Array.from({ length: 20 }, (_, n) => api.post('/api/items', { ...GOOD, title: `Parallel item ${n + 1}` })));
  const items = answers.map((res) => {
    const item = assertOk(res, 201, 'POST /api/items');
    assertItem(item);
    return item;
  });
  const ids = items.map((i) => i.id);
  assert.equal(new Set(ids).size, 20, `ids should all be different: ${JSON.stringify(ids)}`);
  const listed = await listAll(api);
  assert.equal(listed.length, before + 20, 'twenty items more in the list');
  assert.equal(new Set(listed.map((i) => i.id)).size, listed.length, 'no id twice in the list');
  // Each id still leads to its own item.
  for (const item of items) {
    const res = await api.get(urlOf(item.id));
    same(assertOk(res, 200, `GET ${urlOf(item.id)}`), item, `GET ${urlOf(item.id)}`);
  }
});

test('R8 the id of a removed item is not given again to the next item added', async () => {
  const a = await addItem(api, { title: 'Added then removed' });
  await remove(a.id);
  const b = await addItem(api, { title: 'Added after the removal' });
  assert.notEqual(b.id, a.id, 'the id of a removed item must not come back');
  const c = await addItem(api, { title: 'Added once more' });
  assert.notEqual(c.id, a.id);
  assert.notEqual(c.id, b.id);
  assertError(await api.get(urlOf(a.id)), 404, 'NOT_FOUND', null, `the removed id ${a.id}`);
  same((await api.get(urlOf(b.id))).body, b, 'the new item keeps its own id');
});

test('R8 removing an older item does not make the next id equal to the id of a newer item', async () => {
  const a = await addItem(api, { title: 'Older' });
  const b = await addItem(api, { title: 'Newer' });
  await remove(a.id);
  const c = await addItem(api, { title: 'After the removal of the older one' });
  assert.notEqual(c.id, b.id, 'a new item must not take the id of an existing item');
  assert.notEqual(c.id, a.id, 'a new item must not take the id of a removed item');
  const listed = (await listAll(api)).map((i) => i.id);
  assert.equal(new Set(listed).size, listed.length, 'no id twice in the list');
  same((await api.get(urlOf(b.id))).body, b, 'the newer item is still itself');
});

test('R8 after a seed item is removed, a new item takes no seed id, removed or not', async () => {
  const fine = await addItem(api, { title: 'Added before the seed removal' });
  await remove('i3');
  const created = [];
  for (let n = 0; n < 3; n += 1) created.push(await addItem(api, { title: `Added after seed removal ${n + 1}` }));
  const ids = [fine.id, ...created.map((i) => i.id)];
  for (const id of ids) assert.ok(!SEED_IDS.includes(id), `a new item took the seed id ${id}`);
  assert.equal(new Set(ids).size, ids.length, 'all different');
  const listed = (await listAll(api)).map((i) => i.id);
  assert.equal(new Set(listed).size, listed.length, 'no id twice in the list');
  assertError(await api.get(urlOf('i3')), 404, 'NOT_FOUND', null, 'the removed seed item i3');
});
