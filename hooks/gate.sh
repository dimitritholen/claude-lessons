#!/bin/sh
# The done gate: before a turn may end, run this repo's own checks (tests, targeted lint, a mutation pass, a large-input
# smoke test), so a defect is fixed now instead of found in review. Opt-in: only a repo with .claude/lessons-gate, one
# shell command per line (# for comments), is gated. It runs only when the working tree changed since its last pass,
# and blocks at most 3 times for the same change, so it can never trap a session.
#   As a Stop hook: reads the hook's JSON on stdin.   By hand: lessons gate (run now) | lessons gate init (starter file)
set -u
cwd=''; [ -t 0 ] || [ $# -gt 0 ] || cwd=$(jq -r '.cwd // empty' 2>/dev/null || true)
root=$(git -C "${cwd:-.}" rev-parse --show-toplevel 2>/dev/null) || exit 0
cfg=$root/.claude/lessons-gate

if [ "${1:-}" = init ]; then
  [ ! -e "$cfg" ] || { echo "lessons: $cfg exists already" >&2; exit 1; }
  if [ -f "$root/package.json" ]; then t='npm test --silent'
  elif [ -f "$root/Cargo.toml" ]; then t='cargo test --quiet'
  elif [ -f "$root/go.mod" ]; then t='go test ./...'
  elif [ -f "$root/pyproject.toml" ] || [ -f "$root/pytest.ini" ]; then t='python -m pytest -q'
  else t='# your test command'; fi
  mkdir -p "$root/.claude"
  cat > "$cfg" <<EOF
# The done gate (claude-lessons): one shell command per line, run from the repo root before a turn may end, whenever
# the working tree changed. A failing command sends the session back with its output. Lines starting with # are off.
$t
# Targeted lint: rules that catch real defects, not style. JS: npx eslint --no-eslintrc --plugin regexp --rule 'regexp/no-super-linear-backtracking: error' src
# Mutation pass on what changed (slower; worth it for core logic). JS: npx stryker run --incremental   Python: mutmut run
# Large-input smoke test with a time limit, for a tool that reads input, e.g.: node test/big-input.js
EOF
  echo "lessons: wrote $cfg"; exit 0
fi

[ -f "$cfg" ] || exit 0
# The tree's fingerprint: what git sees changed, the diff, and the content of new files (status alone misses an edit to
# a file that is not committed yet).
tree() { { git -C "$root" status --porcelain=v1 -uall; git -C "$root" diff HEAD 2>/dev/null
  (cd "$root" && git ls-files -o --exclude-standard -z | xargs -0 shasum 2>/dev/null); } | shasum | cut -c1-16; }
fp=$(tree)
[ -n "$(git -C "$root" status --porcelain=v1 -uall)" ] || exit 0          # nothing changed: nothing to check
st=$(git -C "$root" rev-parse --git-path lessons-gate 2>/dev/null); case $st in /*) ;; *) st=$root/$st ;; esac
last=$(cat "$st" 2>/dev/null || true)
[ "$last" != "$fp pass" ] || exit 0
n=0; case $last in "$fp fail "*) n=${last##* } ;; esac
[ "$n" -lt 3 ] || exit 0                                                     # blocked 3 times for this change: let it end
out=$(mktemp)
# Each check gets no stdin: one that reads it would swallow the lines after it, and those checks would never run.
grep -v '^[[:space:]]*\(#\|$\)' "$cfg" | while IFS= read -r c; do
  (cd "$root" && sh -c "$c" < /dev/null) > "$out" 2>&1 || { echo "$c" > "$out.cmd"; exit 1; }
done
if [ -f "$out.cmd" ]; then
  echo "$fp fail $((n + 1))" > "$st"
  jq -cn --arg c "$(cat "$out.cmd")" --arg o "$(tail -n 30 "$out")" --argjson n "$((n + 1))" '{decision: "block",
    reason: "The done gate failed (\($n) of 3): `\($c)`. Fix it before you finish, or say plainly why it cannot pass. Last lines:\n\($o)"}'
  rm -f "$out" "$out.cmd"; exit 0
fi
# A pass is recorded for the tree as the checks left it (a test that writes a file does not make it run again).
echo "$(tree) pass" > "$st"; rm -f "$out"
