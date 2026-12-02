#!/usr/bin/env bash
set -euo pipefail

app_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
cd -- "$app_root"
git rev-parse --is-inside-work-tree >/dev/null
[[ "$(git branch --show-current)" == main ]] || { echo 'Install this hook in the production main checkout.' >&2; exit 1; }

if [[ -n "$(git config --get core.hooksPath || true)" ]]; then
  echo 'A custom core.hooksPath is configured. Add the MaFolder post-merge hook there manually; existing hooks were preserved.' >&2
  exit 1
fi
hook_directory=$(git rev-parse --git-path hooks)
hook="$hook_directory/post-merge"
if [[ -e "$hook" ]] && ! grep -Fq '# MaFolder production deploy hook' "$hook"; then
  echo 'An existing post-merge hook was preserved. Chain scripts/deploy-pull.sh from that hook manually.' >&2
  exit 1
fi
mkdir -p "$hook_directory"
cp -- scripts/git-hooks/post-merge "$hook"
chmod +x "$hook"
printf 'Installed deployment after pulls into main. Pushes do not deploy.\n'
printf 'Hook: %s\n' "$hook"
if [[ "$(git config --get pull.rebase || true)" == true ]]; then
  printf 'Your Git pull uses rebase. Use git -c pull.rebase=false pull --ff-only origin main so the post-merge hook runs.\n'
fi
printf 'Next: git pull --ff-only origin main\n'
printf 'Deploy the current checkout once with: bash scripts/deploy-pull.sh\n'
