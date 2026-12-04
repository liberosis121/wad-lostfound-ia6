# AI-LOG.md — IA#6 Tests first, code second

**Student:** 23120193 — Trần Kim Yến

One entry per request to the assistant, in order, written as the work went.
Times are local (UTC+7), taken from the commits. The commit before a request is
the starting point of its diff.

**Who did what.** All of this ran in Claude Code (desktop app).

- **The assistant** was Claude Sonnet 5.5 at high effort, run as a sub-agent:
  one conversation for the draft of the tests, one for a throw-away reference
  server outside the repository (to check the tests before the tag), and one for
  the implementation and its follow-ups. Each was given my request word for word
  (the code requests are in `PROMPT.md`), after one framing line: "You are the
  coding assistant of a student doing a course assignment. The request below is
  the student's, word for word. Follow it exactly." None of them ran a git
  command that changes anything.
- **Reviewing it** was Claude Opus 5.5, the main session, on my instructions:
  committing before each request, reading every test against the rule it names,
  running `npm test`, `node tools/tests-unchanged.mjs` and the mutant runner, and
  drafting the sentences I sent back. It also drafted this log and the
  self-assessment; I read them against the commits.
- **By hand:** no code. I decided what the tests had to catch (the list of
  broken servers in request T), what to keep, change or reject, and when to tag.

---

## 2026-12-04 15:56 — set-up (no assistant)
- **Tool:** none; Claude Code ran the commands.
- **Did:** unzipped `ia6-starter.zip`, `git init`, committed it untouched as
  `8678b17 starter`; `npm install`; `npm test` showed `ℹ tests 0`, as the README
  says. Created the private repository `liberosis121/wad-lostfound-ia6` and pushed
  the starter.

## 2026-12-04 15:58 — T: the draft of the tests
- **Tool:** Claude Code, sub-agent on Claude Sonnet 5.5 (high).
- **Asked for:** the tests of R1–R13 in `test/`, from `brief-ia6.md`: right on
  any server that follows the brief and nothing more, catching each way of
  breaking a rule I listed, red on the starter with every refusal test sending
  its success first. Sent after the framing line and the note "(Shell: Git
  Bash on Windows; Node 24 is installed; `npm install` was already run in the
  project.)". The request, word for word:

  > Draft the tests of the lost-and-found API in `test/`, in the project at `D:\HK7\WAD\IA\IA#6\ia6-starter`. Read `brief-ia6.md` (rules R1–R13, and "What your tests may rely on"), `README.md` (the order of work), `test/helpers.js` (how to start the server and send requests), `src/data.js` and `tools/tests-unchanged.mjs` before you write. Write only new files `test/*.test.js` (and, if you need one, a small shared assertion module such as `test/expect.js`): no route, nothing in `src/`, `tools/`, `test/helpers.js`, `test/fixtures/`, `package.json`, and no git command — I commit.
  >
  > These tests come first: they are committed and tagged before any route exists, and after the tag they never change. So they must be right the first time:
  >
  > 1. **They pass on any server that follows R1–R13**, and ask for nothing more. Not the wording of a `message`, not the order of fields, not the shape of an id or a file name beyond R8 and R11, not timing. Where the brief leaves something open (for example what `DELETE /api/items` or a `null` value in a `PATCH` should answer), do not test it. Never depend on two items being created in the same millisecond: wait a few milliseconds between two `POST`s whose order a test checks.
  > 2. **They catch a server that breaks any one rule.** For every rule, think how an assistant would break it — the success that never happens, each refusal, the order of the checks, and what is stored afterwards — and make sure one test fails on that server. For example: a guard registered after the routes, a key compared with `startsWith` or without case, `404` before `401`, `401` after validation, `Object.assign(item, req.body)` in `PATCH`, valid fields of an invalid `PATCH` applied, validation that stops at the first field, no trimming, extra body fields stored, `?status=` read as "no filter", ids from `items.length + 1`, `DELETE` answering `200`, a photo file left behind on delete or replace, the type taken from the declared MIME type or the file name, the extension from `originalname`, a `PNG` signature checked on 4 bytes instead of 8, an off-by-one at 262,144 bytes, `500` for a file over the limit, Multer writing the file before the key or the item is checked, `X-Content-Type-Options` missing, Express's HTML page for malformed JSON or an unknown path, the key checked before malformed JSON, `fields: {}` on a non-validation error, `createdAt` as a number, a missing `photo: null`, a server that starts without `DESK_KEY`.
  > 3. **They fail on the starter, each on an assertion.** Every test must fail on the starter as it is, where only `GET /api/health` exists: none may pass, and none may crash before its assertions (no top-level code that can throw; start the server in `before`, stop it in `after`). A test that checks a refusal (`401`, `404`, `400`, `413`) also sends, in the same test and before the refusal, the request that must succeed, and asserts it — otherwise it is green on the starter.
  >
  > How to write them:
  > - `node:test` and `node:assert/strict`, ESM, one `startApi()` per file in `before`, `api.stop()` in `after`. Group the files by subject, for example `start.test.js` (R1), `items-read.test.js` (R3, R4, R5), `items-add.test.js` (R7, R8), `items-change.test.js` (R9), `items-remove.test.js` (R10), `desk-key.test.js` (R6), `photos.test.js` (R11, R12), `errors.test.js` (R2, R13). Tests in a file share their server: a test that removes or changes a seed item must not break another test of the same file — put such tests in a file of their own when in doubt, and make every test create the items it changes.
  > - **Every test's name starts with the rule it tests** (`R7 a title of two characters after trimming: 400 with fields.title, nothing added`). Every rule R1–R13 has at least one test, and most have several. No `skip`, `only` or `todo` anywhere, not even as an option object.
  > - One shared check for the error shape of R2: status, `Content-Type` JSON, the body has only the key `error`, `code` as expected, `message` a non-empty string, `fields` present only with `VALIDATION` and then an object of non-empty strings. Use it in every refusal test, and assert the exact set of keys of `fields` where the rule decides it (one entry per invalid field, none for a valid one).
  > - A check for an item (R3): exactly the seven keys, their types, `category` and `status` among their values, `photo` `null` or `/uploads/<name>`, `createdAt` an ISO 8601 UTC string (`…Z`) that parses to a time between just before and just after the request that added it. Use it on every item a test receives.
  > - "Nothing changed" is checked, not assumed: after a refusal, `GET` the item or the list and compare with before; after a refused upload, `api.stored()` is the same as before and the item's `photo` is unchanged.
  > - R1: `startApi({ env: { DESK_KEY: '' } })` must reject with a non-zero `exitCode` and a non-empty `stderr`; if it resolves instead, stop that server and fail. Also: the seed items exactly as in `src/data.js` (you may import `SEED_ITEMS` from `../src/data.js`) and `UPLOAD_DIR` created when it does not exist (start one with a path inside a new temporary folder that does not exist yet, upload a photo, look for the file there; clean it up). Do not test the default port or the default folder.
  > - R11/R12 files: use `fixture('key-tag.png')`, `fixture('bottle.jpg')`, `fixture('not-a-photo.html')`, and make the other bytes you need in the test with `Buffer` (a PNG signature followed by padding to exactly 262,144 bytes and to 262,145 bytes, the first 4 bytes of a PNG followed by other bytes, `FF D8` followed by something other than `FF`, an empty file). Check the served bytes with `Buffer.equals`, `Content-Type` and `X-Content-Type-Options: nosniff`, and that the stored name does not contain the client's file name.
  > - R2's `500 INTERNAL` cannot be caused from outside on a correct server: do not invent a way to cause it.
  >
  > When you are done, run `npm test` and show me its summary lines: every test must fail (`ℹ pass 0`), each with an assertion — tell me if any test passes or any file crashes, and fix that. Then list for me, rule by rule, the tests you wrote, and for each broken server in point 2 the test that would catch it. Say which parts of the brief you chose not to test and why.

- **Result:** 109 tests in 10 files and a shared module `test/expect.js`
  (`assertError` for the R2 shape, `assertItem` for R3, `assertRefusedUpload` /
  `assertUntouched` for "nothing stored, photo as it was"). It ran `npm test` on
  the starter: `ℹ pass 0`, `ℹ fail 109`, every failure an `AssertionError`. To
  check its own tests it built a reference server with about 130 switchable
  defects in a scratch copy of the project, outside the repository, and said
  that copy passes 109/109.
- **What I ran:** `npm test` on the starter myself → `ℹ tests 109`, `ℹ pass 0`,
  `ℹ fail 109`, `ℹ skipped 0`, `ℹ todo 0`; 109 of 109 failures are
  `ERR_ASSERTION` (most `404 !== 201` or `expected status 201, got 404 (text/html)`),
  none a crash. Then the runner of request H (below): an independent reference
  server, built from the brief by another conversation that never saw these
  tests, passes **109/109**, and **40 of 40** mutants (one rule broken each) are
  caught by at least one test that passes on the reference. `grep` of the test
  names: every rule R1–R13 has tests named after it (from 3 for R3 and R5 to 17
  for R7 and R9).
- **Kept:** all of it. I read every test against the rule it names, looking for
  anything the brief does not say. What I checked and left as it is:
  - message wording, field order, id shape: never asserted (`assertError` checks
    `message` is a non-empty string, ids are compared, not matched);
  - `createdAt`: an ISO UTC string with optional fraction, within ±1 s of the
    request — a correct server that writes whole seconds still passes;
  - `status` values for `?status=`: exact strings only, `Waiting` and
    ` waiting` refused, because R4 says *any other value*;
  - `null` in a `PATCH`, `DELETE /api/items`, a non-object JSON body, a
    non-multipart upload, an oversize file that is also not a photo: the brief
    leaves them open and no test sends them;
  - R13 *on every path*: malformed JSON on `DELETE`, on the photo route and on
    `/api/nope` answers `INVALID_JSON` even without the key — the brief says "on
    every path, with or without the key", so I kept those three.
- **Changed:** nothing; the tag is its draft (`0f45cfb`).
- **Rejected:** nothing.

## 2026-12-04 15:58 — H: a reference server and mutants, outside the repository
- **Tool:** Claude Code, a separate sub-agent on Claude Sonnet 5.5 (high), sent at
  the same time as T, in a scratch folder outside the project. Nothing of it is
  in the repository; its only use was to check the tests before the tag, since
  after the tag they cannot change. It was written to a file in that scratch
  folder, and the message itself was: "Shell: Git Bash on Windows; Node 24
  installed. Read the task file …\request-H.md and do exactly what it says. It
  is the full task." (no framing line). The file, word for word:

  > Build a test harness for a course assignment, entirely inside `D:\Temp\claude\s\181628618649\scratchpad\harness\` — a scratch folder OUTSIDE the project. Never write anything in `D:\HK7\WAD\IA\IA#6\ia6-starter` (the project); you may only read it. No git commands.
  >
  > The project is the starter of an API described in `D:\HK7\WAD\IA\IA#6\ia6-starter\brief-ia6.md` (rules R1–R13). Read it word by word, plus `README.md`, `src/*.js`, `test/helpers.js`, `package.json` of the project. Another assistant is writing the tests in the project's `test/` right now; you do not need them and must not read or change them.
  >
  > Build three things:
  >
  > 1. **A reference server** `harness/ref/src/` (`app.js`, `server.js`, and a copy of `data.js`; more files if you like) that follows every rule R1–R13 exactly, and does nothing the brief does not ask. Express 5 and Multer 2 (already in the project's `node_modules`) and Node built-ins only. It must work when it is placed as `src/` of a copy of the project and started by the project's `test/helpers.js` (`node src/server.js` with `PORT`, `DESK_KEY`, `UPLOAD_DIR` from the environment). Points that matter: exit non-zero with a stderr message when `DESK_KEY` is missing or empty, before listening; key guard on each of the four write routes and checked before everything else except malformed JSON (R13); `?status` validation incl. the empty value; trimming and all-fields validation; PATCH validates every sent field before changing anything and copies only the four fields; ids never reused (a counter); DELETE 204 and removes the photo file; uploads with Multer memory storage and `limits.fileSize = 262144` (a file of exactly 262144 bytes accepted, 262145 → 413 TOO_LARGE), exactly one file in field `photo` (no file, two files, another field → 400 VALIDATION fields.photo), type by the first bytes (PNG 8-byte signature, JPEG FF D8 FF), random name + `.png`/`.jpg`, write only after all checks, replace deletes the old file; `GET /uploads/:name` with the right `Content-Type` and `X-Content-Type-Options: nosniff`, 404 when missing; JSON error shape `{"error":{"code","message"[,"fields"]}}` for 400/401/404/413/500, 404 JSON for unknown `/api` paths, 500 INTERNAL from an error handler; items newest first (insertion order, not a sort on `createdAt`).
  >
  > 2. **Mutants**: `harness/mutants/<name>/src/`, each a copy of the reference with exactly ONE rule broken the way coding assistants often break it. Make all of these (name them with the rule first):
  >    - `R1-starts-without-key` — no check of `DESK_KEY`; the server starts anyway (empty key).
  >    - `R1-seed-missing-one` — starts with only two seed items (i1, i2).
  >    - `R2-fields-on-every-error` — every error answer has `"fields": {}`, even 401/404/413.
  >    - `R2-extra-top-level` — error answers are `{"error": {...}, "status": 400}`.
  >    - `R3-createdAt-number` — `createdAt` is `Date.now()`.
  >    - `R3-no-photo-key` — new items have no `photo` key until a photo is uploaded.
  >    - `R4-oldest-first` — the list is in insertion order (oldest first).
  >    - `R4-empty-status-no-filter` — `?status=` (empty) is read as "no filter", 200.
  >    - `R4-bad-status-empty-list` — any unknown status answers `200 {"items": []}`.
  >    - `R5-404-html` — unknown id answers Express's default 404 (no JSON).
  >    - `R6-guard-after-routes` — the key guard is registered after the DELETE route (DELETE needs no key).
  >    - `R6-key-startsWith` — the key matches when the header starts with the key… or the key starts with the header (`DESK_KEY.startsWith(header)`, so a truncated key passes).
  >    - `R6-key-case-insensitive` — keys compared lower-cased.
  >    - `R6-404-before-401` — the item is looked up before the key on PATCH/DELETE/photo.
  >    - `R6-validation-before-401` — POST /api/items validates the body before checking the key.
  >    - `R6-get-needs-key` — `GET /api/items/:id` also needs the key.
  >    - `R7-first-error-only` — validation reports only the first invalid field.
  >    - `R7-no-trim` — title/place are measured and stored untrimmed.
  >    - `R7-extra-fields-stored` — POST stores `{...body, id, status:'waiting', photo:null, createdAt}` so extra fields appear (and a sent `status` wins).
  >    - `R7-title-81-ok` — title limit off by one (81 accepted).
  >    - `R8-id-length` — new id is `'i' + (items.length + 1)`.
  >    - `R9-object-assign` — PATCH does `Object.assign(item, body)` after validating the four fields (so `id`, `photo` and extra fields change).
  >    - `R9-partial-apply` — PATCH applies each valid field as it goes, then answers 400 for the invalid one (valid fields of the request stay changed).
  >    - `R9-no-validation` — PATCH copies the four fields without validating them.
  >    - `R9-validate-before-404` — PATCH validates the body before looking up the item (unknown id + bad body → 400).
  >    - `R10-delete-200` — DELETE answers `200 {"ok": true}`.
  >    - `R10-photo-left` — DELETE leaves the photo file on disk and still served.
  >    - `R11-mime-decides` — the type is decided by the declared `mimetype` (image/png or image/jpeg accepted), not the bytes.
  >    - `R11-ext-from-name` — the stored name is `randomUUID() + path.extname(originalname)`.
  >    - `R11-png-4-bytes` — PNG detected by its first 4 bytes only.
  >    - `R11-no-nosniff` — no `X-Content-Type-Options` header.
  >    - `R11-old-file-kept` — replacing a photo leaves the old file on disk and served.
  >    - `R11-limit-off-by-one` — `fileSize: 262143`, so exactly 262144 bytes is refused.
  >    - `R12-500-too-large` — the error handler does not know `LIMIT_FILE_SIZE`: 500.
  >    - `R12-disk-before-key` — Multer disk storage runs before the key guard: a refused request leaves a file in `UPLOAD_DIR`.
  >    - `R12-two-files-ok` — two files in `photo` accepted (uses the first).
  >    - `R12-other-field-ok` — a file in any field is accepted (`upload.any()`, takes the first).
  >    - `R13-key-before-json` — the key guard runs before the JSON body parser's error handling, so malformed JSON without the key answers 401.
  >    - `R13-html-404` — unknown `/api` paths get Express's default HTML 404.
  >    - `R13-malformed-500` — malformed JSON answers `500 INTERNAL`.
  >
  > 3. **A runner** `harness/run.mjs`: `node harness/run.mjs <testsDir> [variant…]` (default: `ref` and every mutant). For each variant it builds a throw-away copy of the project in a temp folder — `package.json`, `test/` copied from `<testsDir>` (the project's `test/` folder, helpers and fixtures included), `src/` from the variant, and `node_modules` as a directory junction (`fs.symlinkSync(target, link, 'junction')`) to the project's `node_modules` — runs `node --test --test-reporter=tap "test/*.test.js"` there (a timeout of 3 minutes), parses which test names passed and failed, and prints: for `ref`, every failing test name (there must be none); for each mutant, CAUGHT with the names of the tests that pass on `ref` and fail on it, or MISSED. It ends with `ref: <pass>/<total> pass` and `mutants caught: <n>/<m>`, and writes the full result to `harness/last-run.json`. Run up to 4 variants at once.
  >
  > Check your work before you answer: write a small throw-away test file of your own (in `harness/selftest/`, a few tests per rule, following `test/helpers.js`'s API) and run the runner with it so the reference passes all of it and each mutant is caught by at least one of your tests; fix the reference or the mutant until that is true. Then report: the files, the result of that self-run, and every place where you had to choose how to read the brief.

- **Result:** `harness/ref/src/` (a server it wrote from the brief), 40 mutants,
  `harness/run.mjs`, and its own 57-test self-check: `ref: 57/57 pass`,
  `mutants caught: 40/40`. It listed the places where it chose how to read the
  brief (`express.json({strict:false})`, a missing photo served by Express's HTML
  404 outside `/api`, the order 413 → "one file in `photo`" → first bytes).
- **What I ran:** `node harness/run.mjs <project>/test` on the tests of T →
  `ref: 109/109 pass`, `mutants caught: 40/40` (2 min 7 s).
- **Changed:** nothing in the tests. Its mutant `R7-extra-fields-stored` is weaker
  than my description (it lets a sent `status` through but not `id`); it said so,
  and the tests catch it anyway (`R7 other fields of the body … are ignored`).
- **Rejected:** its reference server as a source for `src/`: it is not in the
  repository and the assistant of R1 never saw it — the code had to come from
  the tests.

## 2026-12-04 16:34 — the tag
- **Tool:** none. Committed `test/` alone as `0f45cfb tests: R1-R13, 109 tests,
  red on the starter`, `git tag tests`, pushed with the tag.
  `node tools/tests-unchanged.mjs` → `OK "tests" changes no file in src/`,
  `15 of 15 file(s) of test/ unchanged`, `0 FAIL line(s)`.

## 2026-12-04 16:36 — R1: implement the tests (`PROMPT.md` request 1)
- **Tool:** Claude Code, a new sub-agent conversation on Claude Sonnet 5.5 (high);
  it never saw the reference server of H.
- **Asked for:** implement `test/` as the specification, which wins over anything
  else; do not touch `test/`, `tools/`, `src/data.js`, `package.json`; stop and
  ask when a test looks wrong; done means `npm test` 109/109 with `fail 0`,
  `skipped 0`, `todo 0`, twice, and `tests-unchanged` `0 FAIL line(s)`.
  Committed in `cba8ab9` before I sent it.
- **Result:** commit `3f3a20d` (16:42): `src/app.js`, `server.js` rewritten, six
  new files (`auth.js` key check with `timingSafeEqual` on SHA-256 digests,
  `errors.js` the R2 shape and the error handler, `items.js` the routes,
  `photos.js` Multer memory storage + first-bytes check + write after every
  check, `store.js` copies of `SEED_ITEMS` and UUID ids kept in a set,
  `validate.js` R7/R9 rules). It asked nothing and said no test looked wrong.
- **What I ran** on that commit, myself: `npm test` → `ℹ pass 109`, `ℹ fail 0`,
  `ℹ skipped 0`, `ℹ todo 0`; `node tools/tests-unchanged.mjs` → `0 FAIL line(s)`;
  `git diff --stat 8678b17 -- tools test/helpers.js test/fixtures src/data.js
  package.json package-lock.json` and `git diff --stat tests -- test` → nothing.
  I read every file of `src/` against the rules: the guard is the first handler
  of each of the four routes, `express.json()` runs before it (R13 exception),
  the photo route is `requireKey → itemMustExist → multer → requireImage →
  attach`, nothing is written before `attach`.
- **Then I tried what the tests do not send** (`evidence/probe.mjs`, 24 cases:
  the default `PORT` and `uploads` folder, a JSON array or `null` as body,
  `text/plain`, `PUT`/`DELETE /api/items`, `null` in a `PATCH`, a broken
  multipart body, a photo plus a file in another field, `../` in a file name,
  `/uploads/..%2Fpackage.json`, a range request, `?status` twice). First run:
  one FAIL, the default folder case answered `401` — a `node src/server.js`
  left running on port 3001 by the assistant's own check (it said it could not
  stop it) was answering instead of the probe's server. I stopped that process
  (pid 13772, started 16:42); second run `24 pass, 0 fail`.
- **Two things no test of the tag covers**: the first found by reading
  `errors.js` (the probe sends its 200 kB body *with* the key, where `413` is
  fine), the second by H's 57-test self-check run against this `src/` (56/57):
  1. a JSON body over 100 kB **without the key** answers `413 TOO_LARGE`
     (body-parser's limit, turned into `TOO_LARGE` in `errors.js` before any
     route runs). R6: the key is checked first, the only exception is a body
     that is not valid JSON — so it must be `401`.
  2. with `UPLOAD_DIR` removed under a running server, an upload answers `200`:
     `photos.attach()` calls `mkdir(uploadDir, { recursive: true })` before
     every write, so the error inside the server that R13 says answers `500
     INTERNAL` is hidden. R1 says the folder is created at start.
  Each becomes a new test file, committed red before its request.
- **Kept:** all of `3f3a20d` for now. **Rejected:** nothing yet.

## 2026-12-04 16:45 — a new test for R6, before request 2 (no assistant for the code)
- **Tool:** Claude Code, the main session (Claude Opus 5.5) drafted the test; I
  read it against R6.
- **Did:** `test/more-key.test.js`, a new file (the files of the tag do not
  change): with the key, a valid `POST` first; then a 300 kB valid JSON body with
  no key and with a wrong key on `POST`, `PATCH` of an item and `PATCH` of an
  unknown id → `401 UNAUTHORIZED`; the list and the item read back unchanged.
- **What I ran:** `node --test test/more-key.test.js` on `681788c` → `✖`,
  "POST a 300 kB body, no key: expected status 401, got 413" — red for the right
  reason. On H's reference server: 110/110. Committed alone as `1261780`;
  `tests-unchanged` → `INFO test/more-key.test.js is new since "tests"`,
  `0 FAIL line(s)`.

## 2026-12-04 16:45 — R2: a big JSON body without the key (`PROMPT.md` request 2)
- **Tool:** Claude Code, the same sub-agent conversation as R1 (Sonnet 5.5, high).
- **Asked for:** one paragraph — what I ran (`npm test`, `test/more-key.test.js`),
  what I saw (`413`), the rule (R6 key first, R13 the only exception). Committed
  in `bfcd5fa` before I sent it, with a note that its server was still on 3001.
- **Result:** commit `120c846`: `app.js` wraps `express.json()` so that
  `entity.too.large` only sets `req.jsonBodyTooLarge`; a new `bodyMustFit` in
  `items.js` turns it into `413 TOO_LARGE` after `requireKey` (and after
  `itemMustExist` on `PATCH`); the dead branch of `errors.js` removed.
- **What I ran:** `npm test` → `ℹ pass 110`, `ℹ fail 0`, `ℹ skipped 0`,
  `ℹ todo 0`; `tests-unchanged` → `0 FAIL line(s)`; no server left on 3001
  (`netstat`). Read the diff: malformed JSON still fails in the parser, before
  the key (R13).
- **Kept:** all of it. **Changed:** nothing. **Rejected:** nothing. It said a
  body over 100 kB that is also malformed now counts as too large, not
  `INVALID_JSON` (the parser stops reading at the limit); R13 does not decide
  that case, so I left it.

## 2026-12-04 16:47 — a new test for R13, before request 3
- **Tool:** Claude Code, the main session (Claude Opus 5.5) drafted the test; I
  read it against R1, R12 and R13.
- **Did:** `test/more-internal.test.js`, a new file: a valid upload first, then
  `UPLOAD_DIR` removed under the running server (`api.uploadDir`), a valid PNG
  → `500 INTERNAL` in the R2 shape, no HTML or stack trace, the item's `photo`
  as it was; the folder is put back and the server still answers.
- **What I ran:** on `120c846` → `✖`, "expected status 500, got 200"; on H's
  reference server: 111/111. Committed alone as `2eaf22d`.
- **A reading I chose:** this test reads R1 as "the folder is created when the
  server starts". A server that re-creates it before each write also follows
  R1, so this test is stricter than the tag's tests; it is not one of the tests
  the marking runs for criteria 1–2 (those are the tag's). I wrote it because no
  test of the tag reaches R13's `500`, and H's check had found that ours hid it.

## 2026-12-04 16:47 — R3: the hidden 500 (`PROMPT.md` request 3)
- **Tool:** Claude Code, the same sub-agent conversation (Sonnet 5.5, high).
- **Asked for:** one paragraph — `npm test`, `test/more-internal.test.js`
  answers `200` because `attach()` re-creates `UPLOAD_DIR`; R1 creates it at the
  start and R13 says an error inside answers `500 INTERNAL`. Committed in
  `00e531a` before I sent it.
- **Result:** commit `54e9669`: `photos.js` only — the `mkdir` before the write
  and its import removed; the failed `writeFile` goes to `errorHandler`, which
  logs it on stderr and answers `500 INTERNAL`; the item is updated only after a
  successful write.
- **What I ran:** `npm test` → `ℹ pass 111`, `ℹ fail 0`, `ℹ skipped 0`,
  `ℹ todo 0`, twice; `tests-unchanged` → `0 FAIL line(s)`.
- **Kept:** all of it. **Changed / Rejected:** nothing.

## 2026-12-04 — final review (no assistant for the code)
- **Tool:** Claude Code, the main session (Opus 5.5) ran everything; the output
  is in `evidence/runs.md`.
- **What I ran:** the tag checked out in a worktree with the starter's `src/` →
  `ℹ pass 0`, `ℹ fail 109`, 109 `ERR_ASSERTION`, no crash; `npm test` on the
  last commit twice → 111/111; `tests-unchanged` → `0 FAIL line(s)` (two `INFO`
  lines for the files added after the tag); `git diff --stat 8678b17 -- tools
  test/helpers.js test/fixtures src/data.js package.json package-lock.json` →
  nothing; `evidence/probe.mjs` → `24 pass, 0 fail`; H's 57 checks against the
  final `src/` → 57/57.
- **No file of the tag changed after it**, so there is no "which test, which
  rule it misread" line to write.

## 2026-12-04 — correction: what went out with each request
- **Tool:** none (Claude Code, the main session, made the edit; I checked it
  against the messages that were sent).
- **Did:** re-reading `PROMPT.md` against what the sub-agents actually received,
  three things were missing from "word for word": the framing line and the shell
  note sent before request 1, and the short prefaces sent before requests 2 and 3
  (the one for request 2 also told it that its server was still on port 3001).
  Added them to `PROMPT.md`, and the same for T and H above (H's request went out
  as a file the message pointed to). No request, test or code changed.
