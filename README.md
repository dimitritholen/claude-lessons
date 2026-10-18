# claude-lessons

A Claude Code plugin that makes learnings travel: short, general lessons from earlier work (a runtime trap, a
performance pitfall, an untested edge case class) are filed once and recalled in any project where a prompt matches,
on any of your machines. Plus an opt-in **done gate** that runs a repo's own checks before a turn may end.

## How it works

- **A lesson is one Markdown file** in `~/.lessons` (or `$LESSONS_DIR`): a `# title`, the rule in one line, an
  optional why, then `tags`, `hits` and `seen`. The folder is a git repo: readable, diffable, and yours.
- **tasqx is the index.** Every add re-imports the folder into tasqx memory, so search finds lessons by meaning, not
  only by words. Keys are `.lessons/<file>`, the same on every machine. Without tasqx, a keyword search over the
  files takes over; nothing else changes.
- **Recall is bounded.** A `UserPromptSubmit` hook adds at most three matching lessons to a prompt, and nothing when
  none match, so context does not grow with the number of lessons you keep.
- **A lesson seen again** bumps its hit count instead of filing a copy; frequent lessons rank first in `lessons list`.

## Install

```sh
claude plugin marketplace add dimitritholen/claude-lessons
claude plugin install lessons@dimitri-lessons
ln -s ~/.claude/plugins/marketplaces/dimitri-lessons/bin/lessons ~/.local/bin/lessons   # optional: the CLI on your PATH
```

Needs `jq` and `git`. tasqx is optional.

## Use

```sh
lessons add "Node CLI crashes with EPIPE when output is piped to head" \
  "Handle EPIPE on process.stdout: exit 0 quietly when the reader closes early" \
  --why "a pipe closing early is normal use" --tags node,cli --source swarm/linkq
lessons search "my tool prints a stack trace when piped into head"
lessons list                     # all lessons, most hits first
```

Claude records lessons itself when the bundled `lessons` skill applies: after a review or test finds a trap that would
recur elsewhere, or when you correct how it works. Write titles in the words a later search would use: they decide
what gets recalled.

## Between machines

- **Git (recommended):** give `~/.lessons` a private remote once (`git -C ~/.lessons remote add origin <url>`), then
  `lessons sync` on each machine: commit, pull, push, reindex.
- **A bundle:** `lessons export lessons.tgz` on one machine, `lessons import lessons.tgz` on the other. A lesson both
  have keeps the higher hit count and every place either saw it.
- After restoring the folder by hand, `lessons reindex` rebuilds the tasqx index.

## The done gate (opt-in per repo)

```sh
cd your-repo && lessons gate init      # writes .claude/lessons-gate with your stack's test command
```

`.claude/lessons-gate` holds one shell command per line. Before a turn ends, the Stop hook runs them from the repo
root, but only when the working tree changed since the last pass. A failing command sends Claude back with its output,
at most three times for the same change, so it can never trap a session. The starter file suggests the checks that
catch what reviews kept finding: targeted lint rules (exponential regex backtracking, not style), a mutation pass on
what changed, and a large-input smoke test with a time limit. Run it by hand with `lessons gate`.

## What not to put in a lesson

Anything specific to one codebase (that belongs in its docs), client names, secrets, paths on one machine. Lessons are
read in every project.

## Test

```sh
npm test      # node --test; tasqx is stubbed, the real store is never touched
```
