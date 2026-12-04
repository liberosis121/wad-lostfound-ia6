# Self-assessment — IA#6 Tests first, code second

Submitted by: 23120193 — Trần Kim Yến

Repository: https://github.com/liberosis121/wad-lostfound-ia6 (private)

Total I claim: 100 / 100

| # | Criterion | Max | I claim | Evidence |
|---|---|---|---|---|
| 1 | Your tests are right — they pass on a correct server | 15 | 15 | The tag `tests` = `0f45cfb`: 109 tests in 10 files + `test/expect.js`. No `skip`/`only`/`todo` (`tests-unchanged` scans for them: `0 FAIL line(s)`, `evidence/runs.md` §3). Every rule has tests whose name starts with it: R1 5, R2 7, R3 3, R4 6, R5 3, R6 12, R7 17, R8 5, R9 17, R10 8, R11 9, R12 11, R13 6 (`grep -ohE "^test\('R[0-9]+ " test/*.test.js`). Nothing beyond the brief is asserted: `assertError` checks `message` is a non-empty string, never its words; ids are compared, never matched; `createdAt` is any ISO UTC string within ±1 s; key order is never compared (`deepEqual` on objects, `sort()` on key lists); what the brief leaves open is not sent (`null` in `PATCH`, `DELETE /api/items`, a non-object body, oversize + not-a-photo). Run against a reference server written from the brief by a conversation that never saw the tests: **109/109** (`evidence/runs.md` §7; `AI-LOG.md` entries T and H). My own server: 111/111, twice (§2) |
| 2 | Your tests catch broken servers | 25 | 25 | 40 mutants of that reference, one rule broken each the way assistants break it (R1 2, R2 2, R3 2, R4 3, R5 1, R6 6, R7 4, R8 1, R9 4, R10 2, R11 6, R12 4, R13 3): **40/40 caught** by a test of the tag that passes on the reference (`evidence/runs.md` §7). Per rule, what a broken server answers and the test that fails: R1 starts without `DESK_KEY` → `R1 DESK_KEY set to an empty string…`; R2 `fields: {}` / extra keys → `assertError` in every refusal; R3 `createdAt` number / no `photo` → `assertItem` (exactly seven keys) on every item; R4 `?status=` as no filter → `R4 any other value of status…`; R5 HTML 404 → `R5 an id that does not exist`; R6 guard after routes, `startsWith`, case, 404/400 before 401 → `R6 …` (7 wrong keys × 4 routes, order tests); R7 first error only, no trim, extra fields stored → `R7 every invalid field…`, `R7 spaces…`, `R7 other fields…`; R8 `items.length + 1` → `R8 after a seed item is removed…`; R9 `Object.assign`, partial apply → `R9 id, photo, createdAt…`, `R9 every invalid field is reported, and nothing changes…`; R10 `200`, file left → `R10 DELETE answers 204…`, `R10 the photo of a removed item is gone…`; R11 MIME / name decides, 4-byte PNG, no `nosniff`, old file kept, off-by-one → `R11 the type comes from the first bytes…`, `assertServed`, `R11 a second accepted photo replaces…`, `R11 a file of exactly 262,144 bytes…`; R12 `500` for size, disk before key, two files → `R12 a file over 262,144 bytes…`, `R12 the checks come in this order…`, `R12 two files…`; R13 HTML 404, key before JSON → `R13 a path under /api…`, `R13 a body that is not valid JSON…` |
| 3 | Your server follows the brief — our checks | 20 | 20 | `src/` of `54e9669`: `npm test` 111/111 twice (§2); `evidence/probe.mjs` 24/24 on what the tests do not send — default `PORT` and `uploads/`, a JSON array or `null` body, `text/plain`, `PUT`/`DELETE /api/items`, `null` in `PATCH`, broken multipart, a photo plus another file, `../` names, `/uploads/..%2Fpackage.json`, `?status` twice (§6); an independent set of 57 checks written from the brief (request H) → **57/57** (§7). `git diff --stat 8678b17 -- tools test/helpers.js test/fixtures src/data.js package.json package-lock.json` prints nothing (§4); no dependency added. The two holes the tag did not cover were found and fixed with a test first: a 300 kB JSON body without the key (`413` → `401`, R6, `1261780` → `120c846`) and the `500` hidden by `mkdir` at upload time (R13, `2eaf22d` → `54e9669`) |
| 4 | Tests first, code second — the commit history | 20 | 20 | `git log --reverse --name-only` (§5): `8678b17 starter` (untouched) → `0f45cfb` **tagged `tests`**, only `test/` → `cba8ab9` `PROMPT.md` request 1 → `3f3a20d` first `src/` change. At the tag, with the starter's `src/`: `ℹ pass 0`, `ℹ fail 109`, 109 `ERR_ASSERTION`, no crash (§1) — every refusal test sends its success first. After it no file of the tag changed: `tests-unchanged` on the last commit → `OK 15 of 15 file(s) of test/ unchanged`, `0 FAIL line(s)` (§3). Tests added later are new files, each committed alone and red before the request and the code it is for: `1261780` → `bfcd5fa` request 2 → `120c846`; `2eaf22d` → `00e531a` request 3 → `54e9669`. One commit per request, `PROMPT.md` before each. Nothing in `tools/`, `test/helpers.js`, `test/fixtures/` changed (§4) |
| 5 | `PROMPT.md` — the tests handed to the assistant | 10 | 10 | Request 1 names `test/` as the specification to implement and says the tests win where anything disagrees, `brief-ia6.md` for the reasons; lists what must not be touched (`test/` incl. helpers and fixtures, `tools/`, `src/data.js`, `package.json`/lock, no new dependency); tells it to stop and ask with the test's name and line when it thinks a test is wrong, not to change, skip or work around it; *Done means* `npm test` `pass 109`, `fail 0`, `cancelled 0`, `skipped 0`, `todo 0` twice, `tests-unchanged` `0 FAIL line(s)`, the protected diff empty, the `DESK_KEY` start check. Requests 2 and 3 are one paragraph each: what I ran (`npm test`, the new test file), what I saw (`expected status 401, got 413`; `expected status 500, got 200`), the rule (R6 + R13 exception; R1 + R13 + R12) |
| 6 | `AI-LOG.md` | 10 | 10 | One entry per request, in order, with tool, request, result commit and what I ran: T (the draft of the tests, quoted word for word), H (the reference server and mutants, quoted word for word), R1, R2, R3, the two tests added after the tag, the final review. Changed/Rejected name what was wrong and what caught it — the stray server on port 3001 that made the probe fail once; the `413` before the key (reading `errors.js`, then `test/more-key.test.js`); the hidden `500` (H's 57 checks, then `test/more-internal.test.js`); H's weaker mutant `R7-extra-fields-stored`; H's server rejected as a source for `src/` — and say what was run where nothing was wrong (`npm test` counts, `tests-unchanged`, the 40 mutants, the probe). Matches `PROMPT.md` and the commits |

**Final run.** `evidence/runs.md` holds the output of every command above on the
final code: the tag on the starter, `npm test` twice, `tests-unchanged`, the
protected diff, the history, the probe, and the reference/mutant results.

## What I did not manage

- **The assistant wrote all of it: every test of the tag and every line of
  `src/`.** My part was what the tests had to catch (the list of broken servers
  in request T), the review against the brief, the decision to tag, the requests,
  the commits and the checks. Claude Code (Opus 5.5) ran those for me and drafted
  this report, the two tests added after the tag and `AI-LOG.md`; I read them
  against the commits.
- **Criteria 2 and 3 are estimates.** The 40 mutants and the 57 checks are ours,
  not the course's: they are only as good as the ways of breaking a rule we
  thought of. The marking's 13 copies and 28 checks may break a rule in a way
  none of ours did.
- **The `500 INTERNAL` of R2/R13 has no test in the tag.** On a correct server it
  cannot be caused from outside without choosing a reading of R1; the test that
  does it (`test/more-internal.test.js`) came after the tag and reads R1 as
  "created at the start" — a server that re-creates the folder on each upload
  would also follow R1.
- **Some readings are mine:** "characters" counted as code points, `trim()`
  removing tabs and newlines as well as spaces, a `null` field in `PATCH` counted
  as sent (400), a non-object JSON body read as "no fields". No test of the tag
  depends on them.

## What I would do differently

Ask, for every rule, "how does this server fail *inside*?" before tagging. The
two holes after the tag were both about the edges of the server — the JSON
parser's own limit and a folder that disappears — not about a route.
