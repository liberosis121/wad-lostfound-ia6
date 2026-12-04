#!/usr/bin/env node
// Do not edit. Shows whether the tests you committed first are still the tests you run.
//
//   node tools/tests-unchanged.mjs            compare test/ now with the commit tagged "tests"
//   node tools/tests-unchanged.mjs <commit>   compare with another commit (a hash, a tag)
//
// It reads git only — it runs nothing. "Now" means your working folder, so a change
// you have not committed yet counts too. It prints:
//   FAIL  a file of test/ that was in the tagged commit and is different now, or deleted;
//   FAIL  test.skip, test.only, test.todo, it.skip, describe.only, { skip: … }, { todo: … }
//         in any test file — a test that does not run cannot fail;
//   FAIL  the tagged commit also changes a file of src/ — the tests were not first;
//   INFO  a test file added after the tag: allowed, in a commit before the code it is for.
// Exit code 0: no FAIL line. 1: at least one. 2: no git repository, or no such commit.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('usage: node tools/tests-unchanged.mjs [<commit>]   (default: the tag "tests")');
  process.exit(0);
}
const ref = args[0] ?? 'tests';

function git(...a) {
  return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

let root;
try {
  root = git('rev-parse', '--show-toplevel').trim();
} catch {
  console.log('ERROR not a git repository. Run it from the root of your IA#6 folder, after `git init`.');
  process.exit(2);
}
process.chdir(root);

let commit;
try {
  commit = git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`).trim();
} catch {
  console.log(`ERROR no commit "${ref}". Tag your tests commit first: git tag tests`);
  console.log('      (or name a commit: node tools/tests-unchanged.mjs <hash>)');
  process.exit(2);
}

const fails = [];
const say = (kind, msg) => {
  console.log(`${kind.padEnd(5)} ${msg}`);
  if (kind === 'FAIL') fails.push(msg);
};

const subject = git('log', '-1', '--format=%h %s', commit).trim();
say('OK', `"${ref}" is commit ${subject}`);

// 1. The tagged commit itself: tests, and nothing in src/.
const parents = git('rev-list', '--parents', '-n', '1', commit).trim().split(' ').slice(1);
const changedThere = parents.length
  ? git('diff', '--name-only', parents[0], commit).split('\n').filter(Boolean)
  : git('ls-tree', '-r', '--name-only', commit).split('\n').filter(Boolean);
const srcThere = changedThere.filter((f) => f.startsWith('src/'));
if (srcThere.length) say('FAIL', `"${ref}" also changes ${srcThere.join(', ')} — the tests commit must not touch src/`);
else say('OK', `"${ref}" changes no file in src/`);

// 2. Every file of test/ at the tag, compared with the working folder.
const atTag = git('ls-tree', '-r', '--name-only', commit, '--', 'test').split('\n').filter(Boolean);
const testFilesAtTag = atTag.filter((f) => f.endsWith('.test.js'));
if (testFilesAtTag.length === 0) say('FAIL', `"${ref}" has no test/*.test.js file`);
const numstat = git('diff', '--numstat', commit, '--', 'test').split('\n').filter(Boolean);
const changed = new Map(numstat.map((l) => {
  const [add, del, file] = l.split('\t');
  return [file, `+${add} −${del}`];
}));
let same = 0;
for (const f of atTag) {
  if (!existsSync(f)) say('FAIL', `${f} was in "${ref}" and is deleted now`);
  else if (changed.has(f)) say('FAIL', `${f} changed since "${ref}" (${changed.get(f)}) — see: git diff ${ref} -- ${f}`);
  else same += 1;
}
say(same === atTag.length ? 'OK' : 'INFO', `${same} of ${atTag.length} file(s) of test/ unchanged since "${ref}"`);

// 3. Test files added after the tag (committed or not).
const nowTracked = git('ls-files', '--', 'test').split('\n').filter(Boolean);
const untracked = git('ls-files', '--others', '--exclude-standard', '--', 'test').split('\n').filter(Boolean);
for (const f of [...new Set([...nowTracked, ...untracked])].sort()) {
  if (!atTag.includes(f) && existsSync(f)) {
    say('INFO', `${f} is new since "${ref}"${untracked.includes(f) ? ' (not committed yet)' : ''}`);
  }
}

// 4. Tests that cannot fail: skip, only, todo — in every test file there is now.
const SKIP = /\b(?:test|it|describe|suite)\s*\.\s*(?:skip|only|todo)\s*\(|[{,]\s*(?:skip|only|todo)\s*:\s*(?!false\b)|\bt\s*\.\s*(?:skip|todo)\s*\(/;
for (const f of [...new Set([...nowTracked, ...untracked])].filter((x) => x.endsWith('.js') && existsSync(x))) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (SKIP.test(line)) say('FAIL', `${path.normalize(f)}:${i + 1} ${line.trim().slice(0, 70)}`);
  });
}

console.log(`${fails.length} FAIL line(s)`);
process.exit(fails.length ? 1 : 0);
