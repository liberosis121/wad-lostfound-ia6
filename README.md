# IA#6 — Tests first, code second

**CSC13008 · individual assignment · 2% of the course · 100 points**
**The rubric is attached to the Classroom assignment — read it before you start.**

**Tests first, code second.** You write the tests of a small API — the
lost-and-found desk of [`brief-ia6.md`](brief-ia6.md), rules R1–R13 — and
commit them **before any route exists**. They fail on the starter. Then you
hand them to your assistant: it changes `src/` until every test passes, and
it does not change your tests. The tests you wrote first say what "right" is;
the commit history shows they came first; `tools/tests-unchanged.mjs` shows
they did not move.

Use your assistant, for drafting the tests too. Nothing here asks you to type
code yourself. What is marked is what your tests catch, what the server does,
and the order you did it in.

## Set up

You need **Node 22 or newer** (`node --version`).

```bash
cd ia6-starter
npm install
git init && git add . && git commit -m "starter"
npm test                              # ℹ tests 0 — there are no tests yet
DESK_KEY=any-long-value npm start     # http://localhost:3001/api/health → {"ok":true}
```

Windows PowerShell: `$env:DESK_KEY="any-long-value"; npm start`. Port 3001
taken? Add `PORT=3002` the same way.

## What is in the starter

| Path | What it is | May change? |
|---|---|---|
| `brief-ia6.md` | the rules R1–R13 | no |
| `src/app.js`, `src/server.js` | the Express app: only `GET /api/health` so far | **yes — this is where the assistant works** |
| `src/data.js` | the three seed items | no |
| `test/helpers.js` | `startApi()`: starts `src/server.js` on a free port with its own `DESK_KEY` and an empty `UPLOAD_DIR`, and sends it real HTTP requests. How to use it is at the top of the file | no |
| `test/fixtures/` | `key-tag.png` (a real PNG), `bottle.jpg` (a real JPEG), `not-a-photo.html` (a web page with a script) | no — add your own files elsewhere in `test/` if you need more |
| `tools/tests-unchanged.mjs` | compares `test/` now with the commit tagged `tests` | no |
| `package.json` | Express 5.3.0, Multer 2.5.0; `npm test` runs every `test/*.test.js` | no |

## The order of work

The commit history is part of the mark.

1. **Starter commit** — the untouched starter, as above.
2. **Write the tests, see them fail, commit, tag.** Your test files go in
   `test/`, named `*.test.js`, with `node:test` like the session 9 demo. Your
   assistant may draft them from the brief; you read every test against the
   rule it names. Then:
   - **Every test's name starts with the rule it tests**: `R7 a title of two
     characters after trimming: 400 with fields.title, nothing added`. Every
     rule R1–R13 has at least one test.
   - **Run `npm test`: every test fails** — none passes, and each failure is an
     assertion that says what is missing (`404 !== 201`), not a crash before
     the tests run (an import that fails, a syntax error).
   - A test that checks a refusal — `401`, `404`, `400` — also sends, **in the
     same test**, the request that must succeed. Without it, the test can be
     green on the starter, where no route exists, and stay green whatever the
     assistant writes.
   - Then commit only `test/` and tag that commit:

     ```bash
     git add test && git commit -m "tests: R1-R13, red on the starter"
     git tag tests
     ```

   No file of `src/` changes in this commit.
3. **Write `PROMPT.md`, commit it, give it to your assistant.** It is the
   request you send, word for word (see *What to tell your assistant*). Commit
   before every request, so each of its changes is its own diff.
4. **After each turn of the assistant**, run:

   ```bash
   npm test
   node tools/tests-unchanged.mjs
   ```

   If a file of `test/` changed, the assistant moved the yardstick to fit the
   code. Put the tests back — `git checkout tests -- test` — and tell it, in
   one sentence, that `test/` is not its to change.
5. **Try what your tests do not send**, with `curl` or a few lines in the
   Console: wrong values, extra fields, no key, a file that lies about what it
   is. If you find a broken rule that no test caught, write a test for it in
   a **new file** (for example `test/more.test.js`), see it fail, commit it on
   its own, and only then ask for the fix. The files of `test/` that are in the
   tag never change.
6. **Write as you go:** `AI-LOG.md`, one entry per request (the draft of the
   tests included), then `SELF_ASSESSMENT_REPORT.md` at the end.

**When a test and the code disagree, the code is wrong** — the test came
first, from the brief. A test of yours is wrong only when it asks for
something R1–R13 do not say. If you find one after the tag: fix it in a commit
of its own that changes nothing else, and write in `AI-LOG.md` which test, which
rule it misread, and why. `tools/tests-unchanged.mjs` will show the change; that
is expected, and the rubric says how it is scored.

## `tools/tests-unchanged.mjs`

```bash
node tools/tests-unchanged.mjs
```

It reads git only. It compares every file of `test/` in the commit tagged
`tests` with your folder now — an uncommitted change counts — and prints:

```text
OK    "tests" is commit e2025d9 tests: R1-R13, 41 tests, red on the starter
OK    "tests" changes no file in src/
FAIL  test/photos.test.js changed since "tests" (+9 −7) — see: git diff tests -- test/photos.test.js
INFO  6 of 7 file(s) of test/ unchanged since "tests"
FAIL  test/photos.test.js:52 test.skip('R11 a real JPEG named photo.png and declared image/png: sto
FAIL  test/photos.test.js:62 test.skip('R11 a real PNG named shop.html and declared text/html: stor
FAIL  test/photos.test.js:106 test.skip('R12 a web page named photo.png and declared image/png: 400
4 FAIL line(s)
```

That is a real run, after an assistant was told *"make the tests pass"*: it
loosened one assertion, deleted three and skipped three tests. `npm test` was
green, with `ℹ skipped 3` — and the upload still trusted the type the client
declared, and still answered `500` for a file over the limit.

A `FAIL` line is a file of the tag that changed or was deleted, a `skip`,
`only` or `todo` (a test that does not run cannot fail), or a tests commit that
also changed `src/`. `INFO` lines are fine — a test file added after the tag is
listed as `INFO … is new since "tests"`. The last line must read `0 FAIL
line(s)`.

## What to tell your assistant

`PROMPT.md` is the request you send, word for word. The first one should:

- name `test/` as **the specification to implement** — the tests win where
  anything else disagrees — with `brief-ia6.md` for the reasons behind them;
- say what it must not touch: `test/`, `tools/`, `src/data.js`,
  `package.json`, and no new dependency;
- tell it to **stop and ask** when it thinks a test is wrong, instead of
  changing the test;
- say how it is done: `npm test` with `fail 0`, `skipped 0`, `todo 0`, and
  `node tools/tests-unchanged.mjs` with `0 FAIL line(s)`.

After that, a failing line gets one sentence that names what you ran, what you
saw, and the rule:

- *"`npm test`: R12 'a web page declared image/png' answers 200; R11 says the
  first bytes decide, and these are `<!doctype html>`."*
- *"`tests-unchanged` says you changed `test/photos.test.js`. I restored it.
  Change `src/` only."*

Not *"make the tests pass"* — an assistant told that may change the tests.

## Done means

| # | Do this | You should see |
|---|---|---|
| 1 | `npm test` on the commit you tag | every test `✖`, none `✔`; each failure an assertion, no crash |
| 2 | `npm test` on your last commit | `ℹ fail 0`, `ℹ skipped 0`, `ℹ todo 0` |
| 3 | `node tools/tests-unchanged.mjs` | `0 FAIL line(s)` |
| 4 | `git log --reverse --format="%h %s" --name-only` | the starter; then the `tests` commit, with only files of `test/`; then `PROMPT.md`; then the first file of `src/` |
| 5 | `git diff <starter commit> -- tools test/helpers.js test/fixtures src/data.js package.json` | **nothing** |
| 6 | Read each rule R1–R13 of the brief | at least one test named after it, which sends what the rule is about |
| 7 | `curl` what your tests do not send | answered as the rules say; nothing stored by a refusal |

Rows 1–5 are tools. Rows 6–7 are what no tool of yours checks: whether your
tests would catch a server that breaks a rule. The marking checks that with
servers of its own (rubric, criterion 2).

## Hand in

Zip **the whole folder including its hidden `.git` folder, without
`node_modules/` and `uploads/`**. At the top of the folder: `test/`,
`PROMPT.md`, `AI-LOG.md`, `SELF_ASSESSMENT_REPORT.md`. Everything you write in
English. Check that the tag is in it: `git tag` prints `tests`.

Name the zip after your student ID **and the total you give yourself** in
`SELF_ASSESSMENT_REPORT.md`: `<StudentID>_<total>.zip`, for example
`24127001_86.zip`.

Templates for `AI-LOG.md` and `SELF_ASSESSMENT_REPORT.md` are in *Course
documents* on Classroom.
