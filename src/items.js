// R4, R5, R7, R9, R10, R11: the routes of /api/items. The routes that need the desk key (R6) name requireKey first.
import express from 'express';
import { ApiError, notFound, validation } from './errors.js';
import { checkChanges, checkNewItem } from './validate.js';

export function createItemsRouter({ store, photos, requireKey }) {
  const router = express.Router();

  // R5, R9, R10, R12: the item must exist. Always after requireKey on the routes that have it.
  const itemMustExist = (req, res, next) => (
    store.get(req.params.id) ? next() : next(notFound('No such item.'))
  );

  // A JSON body over the parser's limit (see app.js): 413, but only once the key has been checked (R6).
  const bodyMustFit = (req, res, next) => (
    req.jsonBodyTooLarge ? next(new ApiError('TOO_LARGE', 'The request body is too large.')) : next()
  );

  // R4
  router.get('/', (req, res) => {
    const { status } = req.query;
    if (status !== undefined && status !== 'waiting' && status !== 'returned') {
      throw validation({ status: 'Must be waiting or returned.' });
    }
    res.json({ items: store.list(status) });
  });

  // R5
  router.get('/:id', itemMustExist, (req, res) => {
    res.json(store.get(req.params.id));
  });

  // R7
  router.post('/', requireKey, bodyMustFit, (req, res) => {
    const { values, fields } = checkNewItem(req.body);
    if (Object.keys(fields).length) throw validation(fields);
    res.status(201).json(store.add(values));
  });

  // R9: the key, then the item, then the fields.
  router.patch('/:id', requireKey, itemMustExist, bodyMustFit, (req, res) => {
    const { values, fields } = checkChanges(req.body);
    if (Object.keys(fields).length) throw validation(fields);
    res.json(store.update(req.params.id, values));
  });

  // R10
  router.delete('/:id', requireKey, itemMustExist, async (req, res) => {
    const removed = store.remove(req.params.id);
    if (removed.photo) await photos.discard(removed.photo);
    res.status(204).end();
  });

  // R11, R12: the key, then the item, then the file (its size, then its number and its first bytes).
  router.post('/:id/photo', requireKey, itemMustExist, bodyMustFit, photos.receive, photos.requireImage, async (req, res) => {
    res.json(await photos.attach(req.params.id, req.photo));
  });

  return router;
}
