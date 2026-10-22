// The lessons CLI and its hooks, against a temporary lessons folder. tasqx is a stub (or absent), so a test never
// touches the real tasqx store.
const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const root = path.join(__dirname, '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lessons-test-'));
// A tasqx stand-in: logs its arguments; `memory search` answers with the lesson files named in $STUB_HITS, or fails
// when $STUB_FAIL is set.
function stub() {
  const bin = tmp(), log = path.join(bin, 'calls');
  fs.writeFileSync(path.join(bin, 'tasqx'), `#!/bin/sh
printf '%s\\n' "$*" >> "${log}"
[ -z "$STUB_FAIL" ] || exit 1
case "$1 $2" in "memory search") printf '{"hits":[%s]}' "$STUB_HITS" ;; esac
`, { mode: 0o755 });
  return { tasqx: path.join(bin, 'tasqx'), calls: () => { try { return fs.readFileSync(log, 'utf8'); } catch (e) { return ''; } } };
}
const run = (args, env, opts) => spawnSync(path.join(root, 'bin/lessons'), args, Object.assign({ encoding: 'utf8', env: Object.assign({}, process.env, env) }, opts));

test('add files a lesson once; the same title again bumps its hits and remembers where it was seen', () => {
  const dir = path.join(tmp(), '.lessons'), env = { LESSONS_DIR: dir, LESSONS_TASQX: 'none' };
  assert.match(run(['add', 'Node CLI crashes with EPIPE when piped to head', 'Handle EPIPE on stdout: exit 0 quietly', '--tags', 'node,cli', '--source', 'swarm/linkq', '--why', 'a pipe closing early is normal'], env).stdout, /added node-cli-crashes-with-epipe-when-piped-to-head/);
  const f = path.join(dir, 'node-cli-crashes-with-epipe-when-piped-to-head.md');
  assert.match(fs.readFileSync(f, 'utf8'), /^# Node CLI crashes with EPIPE when piped to head\n\nHandle EPIPE on stdout: exit 0 quietly\n\na pipe closing early is normal\n\ntags: node,cli\nhits: 1\nseen: \d{4}-\d\d-\d\d swarm\/linkq\n$/);
  assert.match(run(['add', 'Node CLI crashes with EPIPE when piped to head', 'x', '--source', 'swarm/varq'], env).stdout, /seen again \(2 hits\)/);
  run(['add', 'Node CLI crashes with EPIPE when piped to head', 'x', '--source', 'swarm/varq'], env);
  const text = fs.readFileSync(f, 'utf8');
  assert.match(text, /hits: 3/); assert.equal(text.match(/^seen: /gm).length, 2, 'each place once');
  assert.equal(fs.readdirSync(dir).filter((x) => x.endsWith('.md')).length, 1, 'never a second copy');
  assert.ok(fs.existsSync(path.join(dir, '.git')), 'a git folder, ready to sync');
});

test('search without tasqx ranks lessons by shared words; with tasqx it reads the hits under the folder name', () => {
  const dir = path.join(tmp(), '.lessons'), none = { LESSONS_DIR: dir, LESSONS_TASQX: 'none' };
  run(['add', 'Spreading a huge array into Math.max overflows the stack', 'Reduce with a loop for arrays that can be large', '--tags', 'js,perf'], none);
  run(['add', 'Regex with nested quantifiers backtracks exponentially', 'Avoid nested quantifiers on untrusted text; test 30 repeats under 100 ms', '--tags', 'regex,perf'], none);
  assert.equal(run(['search', 'compute the max of a huge array of widths'], none).stdout,
    '- Spreading a huge array into Math.max overflows the stack: Reduce with a loop for arrays that can be large\n');
  assert.equal(run(['search', 'unrelated words entirely'], none).stdout, '', 'nothing matches: nothing printed');
  const s = stub(), env = { LESSONS_DIR: dir, LESSONS_TASQX: s.tasqx,
    STUB_HITS: '{"source":"task:#9"},{"source":".lessons/regex-with-nested-quantifiers-backtracks-exponentially.md"}' };
  assert.equal(run(['search', 'link text regex hangs', '--limit', '1'], env).stdout,
    '- Regex with nested quantifiers backtracks exponentially: Avoid nested quantifiers on untrusted text; test 30 repeats under 100 ms\n');
  assert.match(s.calls(), /^memory search --json --scope docs --limit 1000 --min-similarity 0.35 -- link text regex hangs$/m);
});

test('search finds a lesson by one word, survives a failing tasqx, and passes a dash-led prompt as the query', () => {
  const dir = path.join(tmp(), '.lessons'), none = { LESSONS_DIR: dir, LESSONS_TASQX: 'none' };
  run(['add', 'Tests pass but do not prove the code', 'Mutate each new branch once', '--tags', 'testing'], none);
  const want = '- Tests pass but do not prove the code: Mutate each new branch once\n';
  assert.equal(run(['search', 'mutate'], none).stdout, want, 'a one-word query needs one matching word');
  assert.equal(run(['search', 'mutate unrelated'], none).stdout, '', 'two or more words still need two');
  const s = stub();
  assert.equal(run(['search', 'mutate branch'], { LESSONS_DIR: dir, LESSONS_TASQX: s.tasqx, STUB_FAIL: '1' }).stdout, want,
    'tasqx failing: the keyword search takes over');
  run(['search', '- fix the flaky test'], { LESSONS_DIR: dir, LESSONS_TASQX: s.tasqx, STUB_HITS: '' });
  assert.match(s.calls(), /^memory search .* -- - fix the flaky test$/m);
});

test('add indexes the folder in tasqx from inside it, so every file keys as .lessons/<file> on any machine', () => {
  const dir = path.join(tmp(), '.lessons'), s = stub();
  run(['add', 'Docs drift from the code', 'Run the README examples as a test'], { LESSONS_DIR: dir, LESSONS_TASQX: s.tasqx });
  assert.match(s.calls(), /^memory import \.$/m);
});

test('export writes one bundle; import on another machine adds what is new and merges what both have', () => {
  const a = path.join(tmp(), '.lessons'), b = path.join(tmp(), '.lessons'), bundle = path.join(tmp(), 'l.tgz');
  const A = { LESSONS_DIR: a, LESSONS_TASQX: 'none' }, B = { LESSONS_DIR: b, LESSONS_TASQX: 'none' };
  run(['add', 'Shared lesson', 'rule', '--source', 'one'], A); run(['add', 'Shared lesson', 'rule', '--source', 'two'], A);
  run(['add', 'Only on A', 'rule'], A);
  run(['add', 'Shared lesson', 'rule', '--source', 'three'], B); run(['add', 'Only on B', 'rule'], B);
  assert.match(run(['export', bundle], A).stdout, /exported 2 lessons/);
  assert.match(run(['import', bundle], B).stdout, /imported 1 new, merged 1 existing/);
  const shared = fs.readFileSync(path.join(b, 'shared-lesson.md'), 'utf8');
  assert.match(shared, /hits: 2/, 'the copy with more hits wins');
  for (const w of ['one', 'two', 'three']) assert.match(shared, new RegExp('seen: \\S+ ' + w), 'every place either saw it: ' + w);
  assert.deepEqual(run(['list'], B).stdout.split('\n').filter(Boolean).map((l) => l.split('\t')[1]).sort(), ['only-on-a', 'only-on-b', 'shared-lesson']);
});

test('sync: two machines with lessons of their own share one private remote, no manual git needed', () => {
  const t = tmp(), remote = path.join(t, 'remote.git'); execFileSync('git', ['init', '-q', '--bare', remote]);
  const a = path.join(t, 'a/.lessons'), b = path.join(t, 'b/.lessons');
  const A = { LESSONS_DIR: a, LESSONS_TASQX: 'none', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  const B = Object.assign({}, A, { LESSONS_DIR: b });
  run(['add', 'Lesson from A', 'rule A'], A); run(['add', 'Lesson from B', 'rule B'], B);
  assert.match(run(['sync'], A).stderr, /no git remote/, 'says how to add one');
  for (const d of [a, b]) execFileSync('git', ['-C', d, 'remote', 'add', 'origin', remote]);
  for (const [env, n] of [[A, 1], [B, 2], [A, 2]]) { const r = run(['sync'], env); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, new RegExp(`synced ${n} lessons`)); }
  for (const d of [a, b]) assert.deepEqual(fs.readdirSync(d).filter((x) => x.endsWith('.md')).sort(), ['lesson-from-a.md', 'lesson-from-b.md']);
});

test('the prompt hook adds at most 3 matching lessons, and nothing for a short prompt, a slash command or no match', () => {
  const dir = path.join(tmp(), '.lessons'), env = { LESSONS_DIR: dir, LESSONS_TASQX: 'none' };
  for (const i of [1, 2, 3, 4]) run(['add', `Stdout pipe lesson number ${i}`, `stdout pipe rule ${i}`], env);
  const hook = (prompt) => spawnSync('sh', [path.join(root, 'hooks/recall.sh')], { input: JSON.stringify({ prompt }), encoding: 'utf8', env: Object.assign({}, process.env, env) }).stdout;
  const out = JSON.parse(hook('write the stdout pipe handling for this tool'));
  assert.equal(out.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
  assert.equal((out.hookSpecificOutput.additionalContext.match(/^- /gm) || []).length, 3);
  for (const p of ['stdout pipe', '/review stdout pipe handling please', 'nothing related to anything at all here']) assert.equal(hook(p), '', p);
});

test('the done gate is opt-in, runs only on a changed tree, blocks with the output, and lets go after 3 blocks', () => {
  const repo = tmp(); const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { encoding: 'utf8' });
  git('init', '-q'); fs.writeFileSync(path.join(repo, 'a.txt'), '1'); git('add', '.'); git('commit', '-qm', 'i');
  const stop = () => spawnSync('sh', [path.join(root, 'hooks/gate.sh')], { input: JSON.stringify({ cwd: repo }), encoding: 'utf8' }).stdout;
  fs.writeFileSync(path.join(repo, 'a.txt'), '2');
  assert.equal(stop(), '', 'no .claude/lessons-gate: not gated');
  fs.mkdirSync(path.join(repo, '.claude')); fs.writeFileSync(path.join(repo, '.claude/lessons-gate'), '# a comment\ntrue\necho broken >&2; exit 3\n');
  for (const n of [1, 2, 3]) {
    const b = JSON.parse(stop()); assert.equal(b.decision, 'block');
    assert.match(b.reason, new RegExp(`failed \\(${n} of 3\\): \`echo broken >&2; exit 3\``)); assert.match(b.reason, /broken/);
  }
  assert.equal(stop(), '', 'three blocks for this change: it lets the turn end');
  fs.writeFileSync(path.join(repo, '.claude/lessons-gate'), 'true\n');
  assert.equal(stop(), '', 'passes'); assert.match(fs.readFileSync(path.join(repo, '.git/lessons-gate'), 'utf8'), / pass\n$/);
  git('add', '.'); git('commit', '-qm', 'c'); assert.equal(stop(), '', 'a clean tree is never checked');
});

test('install links the CLI into a folder and says when that folder is not on PATH', () => {
  const to = path.join(tmp(), 'bin');
  const r = run(['install', to], { PATH: '/usr/bin:/bin' });
  assert.equal(r.status, 0, r.stderr); assert.equal(fs.realpathSync(path.join(to, 'lessons')), fs.realpathSync(path.join(root, 'bin/lessons')));
  assert.match(r.stdout, /is not on your PATH yet: add {2}export PATH=/);
  assert.doesNotMatch(run(['install', to], { PATH: to + ':/usr/bin:/bin' }).stdout, /not on your PATH/, 'again, already on PATH: no hint');
  assert.equal(spawnSync(path.join(to, 'lessons'), ['list'], { encoding: 'utf8', env: Object.assign({}, process.env, { LESSONS_DIR: path.join(tmp(), 'x') }) }).status, 0, 'the link runs');
});

test('gate init writes a starter file with the stack test command, and never overwrites one', () => {
  const repo = tmp(); execFileSync('git', ['init', '-q', repo]); fs.writeFileSync(path.join(repo, 'package.json'), '{}');
  const init = () => spawnSync(path.join(root, 'bin/lessons'), ['gate', 'init'], { cwd: repo, encoding: 'utf8' });
  assert.equal(init().status, 0);
  assert.match(fs.readFileSync(path.join(repo, '.claude/lessons-gate'), 'utf8'), /^npm test --silent$/m);
  const again = init(); assert.equal(again.status, 1); assert.match(again.stderr, /exists already/);
});

test('search keeps a lesson tagged with another stack out: detected from the repo, --stack overrides, --stack any keeps all', () => {
  const dir = path.join(tmp(), '.lessons'), env = { LESSONS_DIR: dir, LESSONS_TASQX: 'none' };
  run(['add', 'Spreading a large array into Math.max overflows the stack', 'Use a loop over large arrays', '--tags', 'javascript,perf'], env);
  run(['add', 'Mutable default argument shared across calls of a large function', 'Default to None, build the list inside', '--tags', 'python'], env);
  run(['add', 'Quadratic scan over a large input', 'Keep the scan over large input linear', '--tags', 'perf,parsing'], env);
  const titles = (out) => out.split('\n').filter(Boolean).map((l) => l.slice(2, 12)).sort();
  const node = tmp(); fs.writeFileSync(path.join(node, 'package.json'), '{}');
  const py = tmp(); fs.writeFileSync(path.join(py, 'pyproject.toml'), '');
  const q = ['search', 'large array input function stack', '--limit', '5'];
  assert.deepEqual(titles(run(q, env, { cwd: node }).stdout), ['Quadratic ', 'Spreading '], 'node repo: the JS lesson and the general one');
  assert.deepEqual(titles(run(q, env, { cwd: py }).stdout), ['Mutable de', 'Quadratic '], 'python repo: never the JS lesson');
  assert.deepEqual(titles(run(q, env, { cwd: tmp() }).stdout).length, 3, 'no repo markers: every lesson');
  assert.deepEqual(titles(run([...q, '--stack', 'python'], env, { cwd: node }).stdout), ['Mutable de', 'Quadratic ']);
  assert.equal(titles(run([...q, '--stack', 'any'], env, { cwd: py }).stdout).length, 3);
  assert.deepEqual(titles(run(['search', 'large array input function stack', '--limit', '1'], env, { cwd: py }).stdout).length, 1, 'the limit counts kept lessons only');
});
