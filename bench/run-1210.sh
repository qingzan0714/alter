#!/bin/sh
# 2026-12-10 round: hard set, Alter (window 17 临时浏览) vs EGO Lite, 2 runs per task, per agent.
cd "$(dirname "$0")"
for a in "$@"; do
  node run.mjs --agent "$a" --set hard --browser both --task h01,h06,h05 --runs 2 --timeout 300 --duokai-window 17 --out results-1210.jsonl
done
