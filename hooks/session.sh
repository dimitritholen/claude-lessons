#!/bin/sh
# SessionStart: where the lessons CLI is, so the session can record a lesson (see the lessons skill).
jq -cn --arg c "$(cd "$(dirname "$0")/../bin" && pwd)/lessons" '{hookSpecificOutput: {hookEventName: "SessionStart",
  additionalContext: ("Lessons CLI: \($c) (add, search, list). Record a general lesson with it when the lessons skill says so.")}}'
