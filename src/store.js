// R1, R8: the items, in memory. Starts with a copy of the seed items; src/data.js is never changed.
import { randomUUID } from 'node:crypto';
import { SEED_ITEMS } from './data.js';

export function createStore() {
  // Oldest first; the list answers newest first.
  const items = SEED_ITEMS.map((seed) => ({ ...seed }));
  // R8: every id given since the start, removed items included. An id is never given twice.
  const usedIds = new Set(items.map((item) => item.id));

  const find = (id) => items.find((item) => item.id === id);
  const copy = (item) => ({ ...item });

  function newId() {
    let id;
    do { id = randomUUID(); } while (usedIds.has(id));
    usedIds.add(id);
    return id;
  }

  return {
    // R4: newest first, optionally only one status.
    list(status) {
      return items.filter((item) => status === undefined || item.status === status).reverse().map(copy);
    },
    get(id) {
      const item = find(id);
      return item && copy(item);
    },
    // R7: `fields` is the validated title, place and category.
    add({ title, place, category }) {
      const item = {
        id: newId(), title, place, category, status: 'waiting', photo: null, createdAt: new Date().toISOString(),
      };
      items.push(item);
      return copy(item);
    },
    // R9, R11: `changes` holds only fields that may change (title, place, category, status, photo).
    update(id, changes) {
      const item = find(id);
      if (!item) return undefined;
      Object.assign(item, changes);
      return copy(item);
    },
    remove(id) {
      const index = items.findIndex((item) => item.id === id);
      if (index === -1) return undefined;
      return copy(items.splice(index, 1)[0]);
    },
    hasPhoto(path) {
      return items.some((item) => item.photo === path);
    },
  };
}
