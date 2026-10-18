---
name: lessons
description: Record a general, reusable lesson after a defect, a review finding or a correction that would recur in other projects, with the lessons CLI (filed in tasqx when present, plain files otherwise). Use when a review or test fails on a trap that is not specific to this codebase (a runtime pitfall, a performance trap, an untested edge case class, docs that drift), when the user corrects how you work in a way that applies beyond this repo, or when the user says "remember this lesson", "add a lesson", "lessons learned". Recalled lessons arrive as context on matching prompts; apply them where they fit.
---

# Lessons

A lesson is one general rule that would have prevented a real defect, short enough to recall in a line. The prompt
hook brings back at most three that match the work at hand, so every lesson you add is read in later projects: add
few, and make each one count.

## When to add one

- A review, test or acceptance found a defect whose cause is a trap, not a typo: a runtime pitfall (EPIPE when stdout
  closes, `Math.max(...hugeArray)` overflowing the stack), a performance trap (a regex that backtracks
  exponentially, a quadratic scan), a class of edge case (an empty field, a duplicate key, a symlinked path), docs that
  drift from the code.
- The user corrected how you work, and the correction holds in other repos too.
- The same lesson again: add it again. The CLI counts a hit instead of filing a second copy, and frequent lessons
  rank first.

Not a lesson: anything specific to this codebase (put that in the repo's own docs or tasqx project memory), a client
name, a secret, a path on this machine.

## How

```sh
lessons add "<title: the trap, in the words a later search would use>" "<the rule, one line, imperative>" \
  --why "<what went wrong and how the rule prevents it, two lines at most>" --tags node,cli --source "<repo or task>"
```

Tag the stack (`node`, `javascript`, `typescript`, `python`, `go`, `rust`, `java`, `kotlin`, `dotnet`, `csharp`,
`ruby`, `php`, `swift`) only when the trap belongs to it, like EPIPE on `process.stdout`; leave it off when it holds
anywhere, like a backtracking regex. Search reads the stack from the repo's marker files (`package.json`,
`pyproject.toml`, `go.mod`, ...) and never shows a lesson tagged for another stack.

The CLI path is in the session context (SessionStart). `lessons search "<words>"` shows what exists; `lessons list`
ranks all by hits.

Example:

```sh
lessons add "Node CLI crashes with EPIPE when output is piped to head" \
  "Handle EPIPE on process.stdout: exit 0 quietly when the reader closes early" \
  --why "linkq big.md | head -1 printed a stack trace; a pipe closing early is normal use" --tags node,cli,stdout --source swarm/linkq
```

## Recalled lessons

They arrive as "Lessons from earlier work" on a prompt they match. Apply one where it fits the task, say so briefly
when it changes what you do, and ignore it where it does not fit.
