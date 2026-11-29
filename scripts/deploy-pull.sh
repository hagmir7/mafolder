#!/usr/bin/env bash
set -euo pipefail

# Keep the running function in memory when Git updates this script during deployment.
main() {
  local app_root config_file lock_file state_file attempt_file target previous attempt_sha attempt_time now
  app_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
  cd -- "$app_root"
  export GIT_TERMINAL_PROMPT=0
  export GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o BatchMode=yes -o ConnectTimeout=20}"

  for binary in git flock; do
    command -v "$binary" >/dev/null || { echo "Missing command: $binary" >&2; return 1; }
  done
  [[ "$(pwd -P)" == "$(git rev-parse --show-toplevel)" ]] || { echo 'Run this from the production Git checkout.' >&2; return 1; }
  [[ "$(git branch --show-current)" == main ]] || { echo 'Production must be on main.' >&2; return 1; }
  lock_file=$(git rev-parse --git-path mafolder-deploy.lock)
  exec 9>"$lock_file"
  flock -n 9 || return 0
  [[ -z "$(git status --porcelain --untracked-files=no)" ]] || { echo 'Deployment stopped: tracked production files have local edits.' >&2; return 1; }

  config_file=${MAFOLDER_DEPLOY_CONFIG:-${HOME:?}/.config/mafolder/deploy.env}
  if [[ -f "$config_file" ]]; then
    set -a
    source "$config_file"
    set +a
  fi
  if [[ -z "${NODE_ACTIVATE:-}" && -L frontend/node_modules ]]; then
    local modules activation
    modules=$(readlink -f frontend/node_modules)
    activation="${modules%/lib/node_modules}/bin/activate"
    if [[ "$modules" == */lib/node_modules && -f "$activation" ]]; then
      export NODE_ACTIVATE="$activation"
    fi
  fi
  if [[ -z "${NODE_ACTIVATE:-}" && "$app_root" == "$HOME/"* ]]; then
    local version candidate
    for version in 22 24; do
      candidate="$HOME/nodevenv/${app_root#"$HOME/"}/frontend/$version/bin/activate"
      if [[ -f "$candidate" ]]; then export NODE_ACTIVATE="$candidate"; break; fi
    done
  fi

  git -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=30 fetch --quiet origin main
  target=$(git rev-parse refs/remotes/origin/main)
  state_file=$(git rev-parse --git-path mafolder-last-deployed)
  attempt_file=$(git rev-parse --git-path mafolder-last-deploy-attempt)
  previous=''
  if [[ -f "$state_file" ]]; then previous=$(cat "$state_file"); fi
  if [[ "$previous" == "$target" && "$(git rev-parse HEAD)" == "$target" ]]; then return 0; fi
  git merge-base --is-ancestor HEAD "$target" || { echo 'Deployment stopped: main cannot fast-forward. Resolve the production branch manually.' >&2; return 1; }

  now=$(date +%s)
  if [[ -f "$attempt_file" && "${1:-}" != --force ]]; then
    attempt_sha='' attempt_time=''
    read -r attempt_sha attempt_time < "$attempt_file" || true
    if [[ "$attempt_sha" == "$target" && "$attempt_time" =~ ^[0-9]{1,12}$ ]] && (( now - attempt_time < 300 )); then return 0; fi
  fi
  printf '%s %s\n' "$target" "$now" > "$attempt_file"
  printf '[%s] Deploying main commit %s\n' "$(date -u +%FT%TZ)" "$target"
  git merge --ff-only --quiet "$target"
  if ! bash scripts/deploy-production.sh; then
    echo 'Deployment failed. The next cron run can retry after five minutes; run deploy-pull.sh --force to retry immediately.' >&2
    return 1
  fi
  printf '%s\n' "$target" > "$state_file.tmp"
  mv -- "$state_file.tmp" "$state_file"
}

main "$@"
