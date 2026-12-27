> **Archived.** Built in October 2026 as a Claude Code plugin that files short lessons once and recalls them in any project on any machine, with an optional check before a turn may end. No longer maintained.

# claude-lessons

A Claude Code plugin that makes learnings travel: short, general lessons from earlier work (a runtime trap, a
performance pitfall, an untested edge case class) are filed once and recalled in any project where a prompt matches,
on any of your machines. Plus an opt-in **done gate** that runs a repo's own checks before a turn may end.

## Getting started (5 minutes)

**1. Install the plugin** (needs `jq` and `git`; tasqx is optional but recommended):

```sh
claude plugin marketplace add dimitritholen/claude-lessons
claude plugin install lessons@dimitri-lessons
~/.claude/plugins/marketplaces/dimitri-lessons/bin/lessons install
```

The last line puts the `lessons` CLI on your PATH: a link in `~/.local/bin` (or `lessons install <folder>`), and it
tells you the line to add to your shell profile if that folder is not on your PATH yet. Restart Claude Code so the
hooks load.

**2. File your first lesson:**

```sh
lessons add "Node CLI crashes with EPIPE when output is piped to head" \
  "Handle EPIPE on process.stdout: exit 0 quietly when the reader closes early" \
  --why "a pipe closing early is normal use" --tags node,cli --source my-project
```

It lands in `~/.lessons/` as a Markdown file, and in tasqx memory when tasqx is installed.

**3. See it come back.** Start Claude Code in any project and ask something related, for example *"my script prints
a stack trace when I pipe it into head, fix it"*. The lesson arrives with the prompt as context. Check what would
match by hand with `lessons search "<your words>"`.

**4. Let Claude add lessons.** You don't have to file them yourself: the bundled skill tells Claude to add one when a
review or test finds a trap that would recur elsewhere, or when you correct how it works. You can also just say
*"remember this as a lesson"*. `lessons list` shows everything, most frequent first.

**5. Optional: turn on the done gate in a repo.**

```sh
cd your-repo && lessons gate init     # writes .claude/lessons-gate with your test command
```

From then on Claude can't end a turn with failing checks there (it gets sent back at most three times per change).
Open `.claude/lessons-gate` to enable the suggested lint, mutation and large-input checks.

**6. Optional: use the same lessons on another machine.**

```sh
git -C ~/.lessons remote add origin git@github.com:<you>/lessons.git   # a PRIVATE repo, once per machine
lessons sync                                                            # commit, pull, push, reindex
```

Or move a bundle: `lessons export lessons.tgz` here, `lessons import lessons.tgz` there.

## How it works

- **A lesson is one Markdown file** in `~/.lessons` (or `$LESSONS_DIR`): a `# title`, the rule in one line, an
  optional why, then `tags`, `hits` and `seen`. The folder is a git repo: readable, diffable, and yours.
- **tasqx is the index.** Every add re-imports the folder into tasqx memory, so search finds lessons by meaning, not
  only by words. Keys are `.lessons/<file>`, the same on every machine. Without tasqx, a keyword search over the
  files takes over; nothing else changes.
- **Recall is bounded.** A `UserPromptSubmit` hook adds at most three matching lessons to a prompt, and nothing when
  none match, so context does not grow with the number of lessons you keep.
- **Stack-aware.** Search reads the repo's stack from its marker files (`package.json` → node/javascript/typescript,
  `pyproject.toml` or `requirements.txt` → python, `go.mod`, `Cargo.toml`, `pom.xml`, `*.csproj`, `Gemfile`,
  `composer.json`, `Package.swift`) and leaves out lessons tagged with another stack. A lesson with no stack tag is for
  every project; outside a repo nothing is filtered. `--stack a,b` overrides, `--stack any` turns it off.
- **A lesson seen again** bumps its hit count instead of filing a copy; frequent lessons rank first in `lessons list`.

## Commands

| Command | What it does |
|---|---|
| `lessons add "<title>" "<rule>" [--why ..] [--tags a,b] [--source ..]` | file a lesson, or count one more hit for an existing one |
| `lessons search "<words>" [--limit N] [--stack a,b\|any]` | the best matches for this repo's stack (3 by default) |
| `lessons list` / `lessons show <slug>` | all lessons by hits / one in full |
| `lessons export [file.tgz]` / `lessons import <file.tgz\|folder>` | move lessons between machines |
| `lessons sync` | commit, pull and push `~/.lessons`, then reindex |
| `lessons reindex` | rebuild the tasqx index from the files |
| `lessons gate init` / `lessons gate` | set up / run this repo's done gate |
| `lessons install [folder]` | put the CLI on your PATH (`~/.local/bin` by default) |

Settings: `LESSONS_DIR` (default `~/.lessons`), `LESSONS_TASQX=none` (force the file fallback), `LESSONS_RECALL_MIN`
(how close a match the prompt hook needs, 0-1, default 0.45).

Claude records lessons itself when the bundled `lessons` skill applies: after a review or test finds a trap that would
recur elsewhere, or when you correct how it works. Write titles in the words a later search would use: they decide
what gets recalled.

## Between machines

- **Git (recommended):** give `~/.lessons` a private remote once (`git -C ~/.lessons remote add origin <url>`), then
  `lessons sync` on each machine: commit, pull, push, reindex. A lesson both machines changed is merged the way
  import merges it, so sync never stops on a conflict.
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
