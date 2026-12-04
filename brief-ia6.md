# Brief — IA#6: the lost-and-found desk

*The rules of a small API, numbered R1–R13. You write tests from these rules
**first**, in `test/`, watch them fail on the starter, commit them and tag that
commit `tests`. Then you hand the tests to your assistant: it changes `src/`
until they pass, and it does not change `test/`. `README.md` gives the order
of work and the commands.*

---

The faculty's lost-and-found desk keeps a list of the things people find in
the building: a phone left in a lab, a student card in a hall. Anyone can see
what is waiting at the desk. Only the desk staff, who hold the desk key, can
add an item, change it, remove it, or give it a photo.

Every rule below is meant to be tested. Nothing is left for you to decide: if
you are unsure what a rule asks, it says it — read it again, word by word,
before you write the test.

## Endpoints

| Method | Path | Desk key | What it does |
|---|---|---|---|
| `GET` | `/api/health` | no | `{"ok": true}` — already in the starter |
| `GET` | `/api/items` | no | every item, newest first; `?status=` keeps one status |
| `GET` | `/api/items/:id` | no | one item |
| `POST` | `/api/items` | **yes** | adds an item |
| `PATCH` | `/api/items/:id` | **yes** | changes some fields of an item |
| `DELETE` | `/api/items/:id` | **yes** | removes an item |
| `POST` | `/api/items/:id/photo` | **yes** | gives an item a photo, or replaces it |
| `GET` | `/uploads/:name` | no | a stored photo |

## Rules

**R1 — Starting.** `npm start` runs `src/server.js`, which reads three values
from the environment: `PORT` (default `3001`), `DESK_KEY`, and `UPLOAD_DIR` —
the folder where photos are stored (default `uploads`, created if it does not
exist). If `DESK_KEY` is missing or empty, the server does not start: it
prints a message on stderr and exits with a code other than `0`, without
answering any request. Items live in memory: every start begins with the three
items of `SEED_ITEMS` in `src/data.js` (`i1`, `i2`, `i3`), none with a photo.

**R2 — One error shape.** Every answer under `/api` is JSON (`Content-Type:
application/json`), except the `204` of R10. Every error answer has this
shape and nothing next to `error`:

```json
{"error": {"code": "VALIDATION", "message": "Some fields are not valid.", "fields": {"title": "3 to 80 characters."}}}
```

- `code` is one of these, always with this status:

  | `code` | Status |
  |---|---|
  | `VALIDATION` | `400` |
  | `INVALID_JSON` | `400` |
  | `UNAUTHORIZED` | `401` |
  | `NOT_FOUND` | `404` |
  | `TOO_LARGE` | `413` |
  | `INTERNAL` | `500` |

- `message` is a non-empty string, worded as you like;
- `fields` appears **only** with `VALIDATION`: an object with one non-empty
  string for each invalid field of the request, and no entry for a valid one.

**R3 — An item.** An item is a JSON object with exactly these seven fields:

| Field | Type | Set by |
|---|---|---|
| `id` | a string | the server (R8) |
| `title` | a string | the desk |
| `place` | a string — where it was found | the desk |
| `category` | one of `"phone"`, `"wallet"`, `"card"`, `"bottle"`, `"bag"`, `"other"` | the desk |
| `status` | `"waiting"` or `"returned"` | the server (`"waiting"`) when added; then the desk, with `PATCH` |
| `photo` | `null`, or the path `"/uploads/<name>"` of its photo | the server (R11) |
| `createdAt` | the time it was added, an ISO 8601 UTC string such as `"2026-12-01T06:30:00.000Z"` | the server |

**R4 — Listing.** `GET /api/items` answers `200` with `{"items": [ … ]}`:
every item, the item added last first. The seed items come last, in the order
`i3`, `i2`, `i1`. With `?status=waiting` or `?status=returned`, only the items
with that status, in the same order. Any other value of `status` — the empty
one (`?status=`) included — answers `400` `VALIDATION` with `fields.status`.
Other query parameters are ignored.

**R5 — One item.** `GET /api/items/:id` answers `200` with the item. An id
that does not exist, or no longer exists, answers `404` `NOT_FOUND`.

**R6 — The desk key.** The four requests marked **yes** above need the header
`X-Desk-Key` with exactly the value of `DESK_KEY`. Without the header, or
with any other value, they answer `401` `UNAUTHORIZED` and change nothing: no
item added, changed or removed, no file stored. The key is checked **first**:
a request without the right key gets `401` even when its id is unknown, or its
body or its file is invalid. (One exception, R13: a body that is not valid
JSON.) The `GET` requests need no key.

**R7 — Adding.** `POST /api/items` takes a JSON body with three fields:

- `title` — a string; spaces at the start and the end are removed, then it
  must be 3 to 80 characters long;
- `place` — a string; spaces at the start and the end are removed, then it
  must be 1 to 60 characters long;
- `category` — one of the six values of R3, written exactly so (lower case).

`title` and `place` are stored without those spaces. If any field breaks its
rule — missing, not a string, too short, too long, not one of the six — the
answer is `400` `VALIDATION`, with a message in `fields` for **every** field
that breaks one, not only the first, and nothing is added. A valid body
answers `201` with the new item (R3) as the whole body: a new `id` (R8),
`status` `"waiting"`, `photo` `null`, and `createdAt` the time it was added.
Any other field in the body — an `id`, a `status`, a `photo`, a `createdAt`,
anything — is ignored: not stored, not in the answer. From then on, `GET
/api/items/:id` and the list show the new item.

**R8 — Ids.** The server makes up the id of each new item: a string different
from the id of every item that exists, or has existed since the server
started. An id is never given twice — not even after its item is removed.

**R9 — Changing.** `PATCH /api/items/:id` takes a JSON body with any of four
fields: `title`, `place` and `category`, with the rules of R7, and `status`,
which must be `"waiting"` or `"returned"`. The key is checked first (R6), then
the item must exist (`404` `NOT_FOUND`), then the fields. If any field sent
breaks its rule, the answer is `400` `VALIDATION` with every invalid field in
`fields`, and **nothing changes** — not even the valid fields of the same
request. Otherwise the answer is `200` with the whole item after the change.
Fields not sent keep their value. `id`, `photo`, `createdAt` and any other
field in the body are ignored. A body with none of the four fields changes
nothing and answers `200` with the item.

**R10 — Removing.** `DELETE /api/items/:id` answers `204` with no body. After
that, `GET /api/items/:id` answers `404`, the list no longer has the item, a
second `DELETE` answers `404` `NOT_FOUND`, and its photo, if it had one, is
gone: `GET` of its `/uploads/…` path answers `404`, and its file is no longer
in `UPLOAD_DIR`. An unknown id answers `404` `NOT_FOUND`.

**R11 — A photo, accepted.** `POST /api/items/:id/photo` takes a
`multipart/form-data` body with exactly one file, in the field `photo`.

- The file is accepted when its bytes are a PNG or a JPEG, and this is decided
  **by its first bytes only**: a PNG starts with `89 50 4E 47 0D 0A 1A 0A`, a
  JPEG with `FF D8 FF`. The file name and the type the client declares are
  ignored.
- It may be at most **256 KB = 262,144 bytes**; a file of exactly 262,144
  bytes is accepted.
- An accepted photo answers `200` with the whole item, whose `photo` is now
  `"/uploads/<name>"`. The server makes up `<name>` — no part of it comes from
  the client's file name — and it ends in `.png` or `.jpg`, after what the
  bytes are.
- `GET /uploads/<name>` then answers `200` with the same bytes, `Content-Type:
  image/png` or `image/jpeg`, and the header `X-Content-Type-Options:
  nosniff`, and the file is in `UPLOAD_DIR`.
- A second accepted photo replaces the first: the item's `photo` is the new
  path, the old path answers `404`, and the old file is no longer in
  `UPLOAD_DIR`.

**R12 — A photo, refused.** Each of these is refused, stores no file in
`UPLOAD_DIR`, and leaves the item's `photo` as it was. They are checked in
this order — the key, then the item, then the file:

- no key or a wrong key → `401` `UNAUTHORIZED` (R6);
- an unknown item → `404` `NOT_FOUND`;
- a file over 262,144 bytes → `413` `TOO_LARGE`;
- not exactly one file in the field `photo` (no file, two files, or a file in
  another field), or a file that is neither a PNG nor a JPEG by its first
  bytes → `400` `VALIDATION` with `fields.photo`.

**R13 — Malformed JSON, unknown paths, errors.** A body sent as
`application/json` that is not valid JSON answers `400` `INVALID_JSON`, on
every path, with or without the key. Any other path under `/api` (`GET
/api/nope`) answers `404` `NOT_FOUND`. An error inside the server answers
`500` `INTERNAL`. All three in the shape of R2 — never Express's HTML page.

## Constraints

- Express 5, Multer 2 (both already in `package.json`) and Node's built-in
  modules only: no new dependency.
- `src/server.js` keeps reading `PORT`, `DESK_KEY` and `UPLOAD_DIR` from the
  environment: `test/helpers.js` starts it with its own.
- Do not edit `test/helpers.js`, `test/fixtures/`, `tools/`, `src/data.js`, or
  the `test` script and the dependencies of `package.json`.

## What your tests may rely on

- **Only what R1–R13 say.** Not the wording of a `message`, not the order of
  the fields in a JSON object, not the shape of a made-up `id` or file name
  beyond what R8 and R11 say, not how long something takes. A test that relies
  on more fails on a server that follows every rule — and that counts against
  you (rubric, criterion 1).
- Each test file starts its own server (`startApi()` in `test/helpers.js`):
  fresh, with the three seed items and an empty `UPLOAD_DIR`. Tests in the same
  file share that server, so an item one test adds or removes is still added or
  removed in the next. Tests that add their own items do not depend on each
  other.
