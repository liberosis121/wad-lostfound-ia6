// R10-R12: the photos. Files live in UPLOAD_DIR under names the server makes up; the store knows which one belongs to which item.
import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { ApiError, notFound, validation } from './errors.js';

export const MAX_PHOTO_BYTES = 262144; // 256 KB; a file of exactly this size is accepted.

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);
const MIME = { png: 'image/png', jpg: 'image/jpeg' };
const URL_PREFIX = '/uploads/';
// The names this server makes up: a UUID and the extension. Nothing else is ever served.
const SERVED_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:png|jpg)$/;

// R11: the first bytes decide, not the name or the declared type. Returns 'png', 'jpg' or undefined.
export function imageKind(bytes) {
  if (bytes.subarray(0, PNG_START.length).equals(PNG_START)) return 'png';
  if (bytes.subarray(0, JPEG_START.length).equals(JPEG_START)) return 'jpg';
  return undefined;
}

const ONE_PHOTO = 'Send exactly one PNG or JPEG file in the field "photo".';

export function createPhotos({ uploadDir, store }) {
  // memoryStorage: nothing touches UPLOAD_DIR while the request is read, so a refused upload cannot leave a file behind.
  // fileSize makes multer stop reading and fail with LIMIT_FILE_SIZE as soon as a file is over 262,144 bytes.
  const parse = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PHOTO_BYTES, files: 2, fields: 20, fieldSize: 16 * 1024, parts: 22 },
  }).any();

  async function discard(photoPath) {
    try {
      await unlink(path.join(uploadDir, photoPath.slice(URL_PREFIX.length)));
    } catch (err) {
      if (err.code !== 'ENOENT') console.error(`could not remove ${photoPath}:`, err);
    }
  }

  return {
    // Reads the multipart body into memory. Too large: 413 TOO_LARGE. Any other trouble reading it: 400 VALIDATION.
    receive(req, res, next) {
      parse(req, res, (err) => {
        if (!err) return next();
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return next(new ApiError('TOO_LARGE', 'The photo is larger than 262144 bytes.'));
        }
        return next(validation({ photo: ONE_PHOTO }));
      });
    },

    // R12: exactly one file, in the field "photo", and a PNG or a JPEG by its first bytes. Sets req.photo.
    requireImage(req, res, next) {
      const files = req.files ?? [];
      if (files.length !== 1 || files[0].fieldname !== 'photo') return next(validation({ photo: ONE_PHOTO }));
      const ext = imageKind(files[0].buffer);
      if (!ext) return next(validation({ photo: 'The file must be a PNG or a JPEG.' }));
      req.photo = { bytes: files[0].buffer, ext };
      return next();
    },

    // R11: stores the file, gives it to the item, and removes the file it had. Returns the item.
    async attach(id, { bytes, ext }) {
      const name = `${randomUUID()}.${ext}`;
      // UPLOAD_DIR is created at the start (R1), not here: if it is gone, the write fails and that is a 500 INTERNAL (R13).
      try {
        await writeFile(path.join(uploadDir, name), bytes, { flag: 'wx' });
      } catch (err) {
        await discard(URL_PREFIX + name); // a half-written file
        throw err;
      }
      const photo = URL_PREFIX + name;
      // From here to the end of the block there is no await: the item cannot change between the read and the update.
      const before = store.get(id);
      if (!before) {
        await discard(photo); // removed while the file was being written
        throw notFound('No such item.');
      }
      const item = store.update(id, { photo });
      if (before.photo) await discard(before.photo);
      return item;
    },

    discard,

    // GET /uploads/:name (R11): only the files the store gives to an item.
    async serve(req, res, next) {
      const { name } = req.params;
      const photoPath = URL_PREFIX + name;
      if (!SERVED_NAME.test(name) || !store.hasPhoto(photoPath)) return next(notFound('No such photo.'));
      let bytes;
      try {
        bytes = await readFile(path.join(uploadDir, name));
      } catch (err) {
        if (err.code === 'ENOENT') return next(notFound('No such photo.'));
        throw err;
      }
      res.set({ 'Content-Type': MIME[path.extname(name).slice(1)], 'X-Content-Type-Options': 'nosniff' });
      return res.send(bytes);
    },
  };
}
