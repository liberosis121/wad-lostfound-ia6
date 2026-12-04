# evidence/runs.md — the runs behind SELF_ASSESSMENT_REPORT.md

All run on 2026-12-04, Windows 11, Node 24.16.0, after commit `54e9669` (the last code commit).

## 1. The tagged tests on the starter (criterion 4)

A worktree at the tag `tests` (`0f45cfb`), with `src/` of the starter (`git checkout 8678b17 -- src`), then `npm test`:

```text
ℹ tests 109
ℹ pass 0
ℹ fail 109
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

109 of 109 failures are `ERR_ASSERTION` (`grep -c "code: 'ERR_ASSERTION'"` → 109); none is a crash. The first one:

```text
AssertionError [ERR_ASSERTION]: POST /api/items with a valid body: expected status 201, got 404 (text/html; charset=utf-8)
```

## 2. `npm test` on the last commit, twice (criteria 1, 4)

```text
ℹ tests 111
ℹ pass 111
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0

ℹ tests 111
ℹ pass 111
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

111 = the 109 tests of the tag + `test/more-key.test.js` (1) + `test/more-internal.test.js` (1).

## 3. `node tools/tests-unchanged.mjs` on the last commit (criterion 4)

```text
OK    "tests" is commit 0f45cfb tests: R1-R13, 109 tests, red on the starter
OK    "tests" changes no file in src/
OK    15 of 15 file(s) of test/ unchanged since "tests"
INFO  test/more-internal.test.js is new since "tests"
INFO  test/more-key.test.js is new since "tests"
0 FAIL line(s)
```

## 4. Files that are not mine to change (criteria 3, 4)

```text
$ git diff --stat 8678b17 -- tools test/helpers.js test/fixtures src/data.js package.json package-lock.json
(nothing)
```

## 5. `git log --reverse --name-only` (criterion 4)

```text
8678b17 15:56 starter
.gitignore
README.md
brief-ia6.md
package-lock.json
package.json
src/app.js
src/data.js
src/server.js
test/fixtures/bottle.jpg
test/fixtures/key-tag.png
test/fixtures/not-a-photo.html
test/helpers.js
tools/tests-unchanged.mjs
0f45cfb 16:34 tests: R1-R13, 109 tests, red on the starter
test/desk-key.test.js
test/errors.test.js
test/expect.js
test/ids.test.js
test/items-add.test.js
test/items-change.test.js
test/items-read.test.js
test/items-remove.test.js
test/photos-refused.test.js
test/photos.test.js
test/start.test.js
cba8ab9 16:36 PROMPT.md: request 1, implement test/; AI-LOG: set-up, tests draft, reference check
AI-LOG.md
PROMPT.md
3f3a20d 16:42 R1: the assistant implements test/ (src/app.js, server.js, auth, errors, items, photos, store, validate)
src/app.js
src/auth.js
src/errors.js
src/items.js
src/photos.js
src/server.js
src/store.js
src/validate.js
681788c 16:44 AI-LOG: R1 and what the probe found; evidence/probe.mjs
AI-LOG.md
evidence/probe.mjs
1261780 16:45 test: R6 a 300 kB JSON body without the key is 401 (new file, red on 681788c: 413)
test/more-key.test.js
bfcd5fa 16:45 PROMPT.md: request 2, a big JSON body without the key; AI-LOG: what found it
AI-LOG.md
PROMPT.md
120c846 16:46 R2: the assistant checks the key before a JSON body over the parser limit (src/app.js, items.js, errors.js)
src/app.js
src/errors.js
src/items.js
2eaf22d 16:47 test: R13 500 INTERNAL when UPLOAD_DIR is removed under the server (new file, red on 120c846: 200)
test/more-internal.test.js
00e531a 16:47 PROMPT.md: request 3, the 500 hidden by mkdir at upload time
PROMPT.md
54e9669 16:47 R3: the assistant stops re-creating UPLOAD_DIR at upload time (src/photos.js)
src/photos.js
```

## 6. `node evidence/probe.mjs` — what the tests do not send (criterion 3)

```text
PASS  R1 no PORT: the server answers on 3001
PASS  R1 no UPLOAD_DIR: the folder "uploads" is created and holds the photo
PASS  R1 a change to a seed item does not reach the next start
PASS  R7 a JSON array as body: 400 VALIDATION (the three fields are missing)
PASS  R7 the JSON value null as body: a JSON error, not 500
PASS  R7 a text/plain body: 400 VALIDATION, nothing added
PASS  R2 a JSON body over the parser limit: a JSON error, not HTML
PASS  R13 PUT /api/items/i1 (no such route): a JSON error, not HTML
PASS  R13 DELETE /api/items (no such route): a JSON error, not HTML
PASS  R13 GET /api: 404 NOT_FOUND JSON
PASS  R13 malformed JSON without a key: INVALID_JSON before UNAUTHORIZED
PASS  R9 title null: 400 VALIDATION fields.title, nothing changed
PASS  R9 a JSON array as body: not a 500, item unchanged
PASS  R9 a valid change answers the whole item
PASS  R12 a JSON body instead of a form: 400 VALIDATION fields.photo, nothing stored
PASS  R12 a broken multipart body: a 400 JSON error, not 500
PASS  R12 a photo and a file in another field: 400 VALIDATION, nothing stored
PASS  R12 a web page over the limit: refused (413 or 400), nothing stored
PASS  R11 a file name with ../ : stored inside UPLOAD_DIR under a server name
PASS  R11 /uploads/..%2Fpackage.json does not serve a file outside UPLOAD_DIR
PASS  R11 a name that was never stored: 404
PASS  R11 the served photo keeps nosniff and its type on a range request
PASS  R4 newest first after a delete and a change
PASS  R4 status given twice: 400 VALIDATION fields.status
24 pass, 0 fail
```

## 7. Outside the repository: the tests against a reference server and 40 mutants (criteria 1, 2)

Request H of `AI-LOG.md` built, in a scratch folder outside this repository, a reference server written from
the brief by a conversation that never saw `test/`, 40 copies of it with one rule broken each, and a runner
that puts a `test/` folder and a `src/` together in a temporary copy of the project and runs `npm test`.
None of it is committed: it is not part of the work, only a way to check the tests before the tag.

- The tests of the tag (`0f45cfb`, 109 tests): `ref: 109/109 pass`, `mutants caught: 40/40` — a mutant is
  caught when a test that passes on the reference fails on it. The 40 mutants and the tests that caught them
  are listed in `AI-LOG.md` (entries T and H) by rule: R1 (2), R2 (2), R3 (2), R4 (3), R5 (1), R6 (6),
  R7 (4), R8 (1), R9 (4), R10 (2), R11 (6), R12 (4), R13 (3).
- The two test files added after the tag: the reference passes 110/110, then 111/111.
- That conversation's own 57 checks, written from the brief, against this repository's `src/`: 56/57 at
  `3f3a20d` (the 500 of request 3), **57/57** at `54e9669`.
