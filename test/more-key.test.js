// Added after the tag "tests" (the files of the tag do not change): R6 for a body too big for the JSON parser.
// R6: the key is checked first — a request without the right key gets 401 even when its body is invalid; the one
// exception is a body that is not valid JSON (R13). A JSON body over the parser's limit is valid JSON, so it is 401.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApi } from './helpers.js';
import { GOOD, addItem, assertError, getItem, listAll, urlOf } from './expect.js';

let api;
before(async () => { api = await startApi(); });
after(async () => { await api?.stop(); });

// Valid JSON of about 300 kB: a title far over 80 characters, so the body is invalid for R7 and R9 as well.
const HUGE = { ...GOOD, title: 'x'.repeat(300_000) };

test('R6 a JSON body of 300 kB without the right key: 401 UNAUTHORIZED on POST and PATCH, nothing added or changed', async () => {
  const item = await addItem(api, { title: 'Added with the key' });
  const snapshot = await listAll(api);
  assert.ok(snapshot.some((i) => i.id === item.id));
  for (const [label, key] of [['no key', null], ['a wrong key', 'wrong']]) {
    assertError(await api.post('/api/items', HUGE, { key }), 401, 'UNAUTHORIZED', null, `POST a 300 kB body, ${label}`);
    assertError(await api.patch(urlOf(item.id), HUGE, { key }), 401, 'UNAUTHORIZED', null, `PATCH a 300 kB body, ${label}`);
    assertError(await api.patch(urlOf('no-such-item-zz9'), HUGE, { key }), 401, 'UNAUTHORIZED', null, `PATCH an unknown id, 300 kB, ${label}`);
  }
  assert.deepEqual(await listAll(api), snapshot, 'the list after the refused requests');
  assert.deepEqual(await getItem(api, item.id), item, 'the item after the refused requests');
});
