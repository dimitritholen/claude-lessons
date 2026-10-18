#!/bin/sh
# UserPromptSubmit: the few lessons that match this prompt (at most 3), as context for the turn. Nothing when none match,
# so a prompt that has no relevant lesson costs nothing. A slash command or a short prompt is skipped.
p=$(jq -r '.prompt // ""' 2>/dev/null)
case $p in /*) exit 0 ;; esac
[ "${#p}" -ge 20 ] || exit 0
hits=$("$(dirname "$0")/../bin/lessons" search "$p" --limit 3 --min "${LESSONS_RECALL_MIN:-0.45}" 2>/dev/null) || exit 0
[ -n "$hits" ] || exit 0
jq -cn --arg h "$hits" '{hookSpecificOutput: {hookEventName: "UserPromptSubmit",
  additionalContext: ("Lessons from earlier work that may apply here (use them where they fit, ignore them where they do not):\n" + $h)}}'
