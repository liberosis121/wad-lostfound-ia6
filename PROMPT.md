# PROMPT.md — the requests I sent my assistant

Each section is one request, word for word, in the order I sent them. Before each
one I committed, so each answer is its own diff. The two requests that came
before the code — the draft of the tests, and a throw-away reference server I
used to check those tests before the tag — are quoted in full in `AI-LOG.md`.

**What came with each request.** The assistant was a sub-agent, so each request
went out after a few lines of my own, also word for word here: the framing line
and the shell note before request 1, and a short preface before requests 2
and 3 (quoted at the top of their sections). The request itself followed a
line `---`.

## Request 1 — implement the tests

> You are the coding assistant of a student doing a course assignment. The
> request below is the student's, word for word. Follow it exactly. (Shell: Git
> Bash on Windows; Node 24 is installed; `npm install` was already run. In Git
> Bash, `DESK_KEY= npm start` works as written.)

Implement the lost-and-found API in `src/` of the project at
`D:\HK7\WAD\IA\IA#6\ia6-starter`, so that the tests in `test/` pass.

**The specification is `test/`.** The test files there (`test/*.test.js`, with
their shared checks in `test/expect.js`) are the thing to implement: 109 tests,
each named after the rule of `brief-ia6.md` it checks (R1–R13). They were
written first, committed and tagged `tests` before any route existed, and they
do not change. `brief-ia6.md` gives the reasons behind them; read it, and
`README.md`, `test/helpers.js` and `src/data.js`, before you write code. Where
the tests and anything else disagree — the brief, the starter's comments, what
an API like this usually does, your habits — the tests win.

**Where to write.** In `src/app.js`, `src/server.js` and new files under `src/`
that they import. `src/server.js` keeps reading `PORT`, `DESK_KEY` and
`UPLOAD_DIR` from the environment: `test/helpers.js` starts it with its own.

**Do not touch:**
- `test/` — no file in it, not `helpers.js`, not `fixtures/`, not a test file:
  do not edit, rename, delete, skip (`skip`, `only`, `todo`, in any form) or add
  a test. A test that does not run cannot fail;
- `tools/` — `tests-unchanged.mjs` is how I check that `test/` did not move;
- `src/data.js` — read `SEED_ITEMS` and `CATEGORIES` from it, never change it,
  and do not mutate its objects at run time either (copy the seed items);
- `package.json` and `package-lock.json` — no new dependency: Express 5, Multer 2
  (both already installed) and Node's built-in modules only; the `test` script
  stays as it is.

Do not run a git command that changes anything (`commit`, `add`, `checkout`,
`reset`, `stash`, `restore`): I commit before and after each request.
`git status` and `git diff` are fine.

**Stop and ask when you think a test is wrong.** If a test asks for something
`brief-ia6.md` does not say, or two tests ask for opposite things, or you cannot
make a test pass without breaking another, do not change it, skip it or work
around it: stop and tell me the test's name, its line, and what you think is
wrong with it. I decide. A test that fails because the code is not done yet is
not a wrong test.

**Done means**, and run these yourself before you answer:
1. `npm test` — `ℹ pass 109`, `ℹ fail 0`, `ℹ cancelled 0`, `ℹ skipped 0`,
   `ℹ todo 0`. Run it twice: it must be green both times, not by chance.
2. `node tools/tests-unchanged.mjs` — `0 FAIL line(s)`.
3. `git diff --stat 8678b17 -- tools test/helpers.js test/fixtures src/data.js package.json package-lock.json`
   prints nothing (`8678b17` is the untouched starter), and neither does
   `git diff --stat tests -- test` (`tests` is the commit of the tests).
4. `DESK_KEY= npm start` exits with a message on stderr and a code other than 0;
   `DESK_KEY=any-long-value npm start` answers `GET /api/health` with `{"ok":true}`.

When you are done, tell me which files you wrote, and for each rule R1–R13 in
one line where in the code it is enforced — in particular how the key is
checked before the item and the file on the photo route, how a file over
262,144 bytes becomes `413 TOO_LARGE`, and how a refused upload leaves nothing
in `UPLOAD_DIR`. Then the last lines of the two runs.

## Request 2 — a big JSON body without the key

> The student's next request, word for word (same rules as before: do not touch
> test/, tools/, src/data.js, package.json; no git command that changes
> anything). Also: a `node src/server.js` you started earlier was still listening
> on port 3001; the student stopped it — stop every server you start before you
> answer.

`npm test`, the new file `test/more-key.test.js` (commit `1261780`, after the tag;
do not change it either): `R6 a JSON body of 300 kB without the right key`
answers `413` — "expected status 401, got 413" — because `errors.js` turns
body-parser's `entity.too.large` into `TOO_LARGE` before any route checks the
key; R6 says the key is checked first and the only exception is a body that is
not valid JSON (R13), so without the right key this is `401 UNAUTHORIZED`, and
with the key it may stay `413`. Same *Done means* as request 1, with
`ℹ pass 110`.

## Request 3 — an error inside the server is hidden

> The student's next request, word for word (same rules as before; stop every
> server you start).

`npm test`, the new file `test/more-internal.test.js` (commit after `120c846`,
after the tag; do not change it): `R13 an error inside the server answers 500
INTERNAL` — the test removes `UPLOAD_DIR` under the running server and uploads a
valid PNG — answers `200` ("expected status 500, got 200") because
`photos.attach()` calls `mkdir(uploadDir, { recursive: true })` before every
write; R1 has the folder created when the server starts, and R13 says an error
inside the server answers `500 INTERNAL` in the shape of R2, with the item's
photo as it was (R12) — so do not create the folder again at upload time, and
let the failed write reach the error handler. Same *Done means*, with
`ℹ pass 111`.
