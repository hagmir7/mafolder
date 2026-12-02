#!/usr/bin/env bash
set -euo pipefail

app_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
cd -- "$app_root"
trap 'echo "Deployment failed at line $LINENO. Check the deployment log before retrying." >&2' ERR

if [[ -n "${NODE_ACTIVATE:-}" ]]; then
  [[ -f "$NODE_ACTIVATE" ]] || { echo 'The cPanel Node environment activation file does not exist.' >&2; exit 1; }
  set +u
  source "$NODE_ACTIVATE"
  set -u
fi

PHP_BINARY=${PHP_BINARY:-php}
COMPOSER_BINARY=${COMPOSER_BINARY:-composer}
export NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL:-https://api.mafolder.com}
export SITE_URL=${SITE_URL:-https://mafolder.com}
export NODE_ENV=production

for binary in "$PHP_BINARY" "$COMPOSER_BINARY" node npm curl flock; do
  command -v "$binary" >/dev/null || { echo "Required command is unavailable: $binary" >&2; exit 1; }
done
[[ -f backend/.env ]] || { echo 'Configure backend/.env on the server before deployment.' >&2; exit 1; }
"$PHP_BINARY" -r 'if (PHP_VERSION_ID < 80300 || !extension_loaded("zip")) { fwrite(STDERR, "PHP 8.3+ with the ZIP extension is required.\n"); exit(1); }'
node -e 'if (Number(process.versions.node.split(".")[0]) < 22) { console.error("Activate Node.js 22 or newer in cPanel."); process.exit(1); }'

cd "$app_root/backend"
dependency_hash=$("$PHP_BINARY" -r 'echo hash("sha256", file_get_contents("composer.json")."\n".file_get_contents("composer.lock"));')
dependency_state=vendor/composer/.mafolder-dependency-hash
installed_hash=''
if [[ -f "$dependency_state" ]]; then installed_hash=$(cat "$dependency_state"); fi
if [[ -f vendor/autoload.php && "$installed_hash" == "$dependency_hash" ]]; then
  echo 'Backend dependencies unchanged; skipping Composer.'
else
  echo 'Installing backend dependencies with standard autoloading (no optimization scan).'
  "$COMPOSER_BINARY" install --no-dev --prefer-dist --no-interaction --no-progress
  printf '%s\n' "$dependency_hash" > "$dependency_state.tmp"
  mv -- "$dependency_state.tmp" "$dependency_state"
fi

cd "$app_root/frontend"
npm ci --include=dev --no-audit --no-fund
npm run build
mkdir -p .next/standalone/.next
cp -a .next/static .next/standalone/.next/
if [[ -d public ]]; then
  cp -a public .next/standalone/
fi

cd "$app_root/backend"
"$PHP_BINARY" artisan optimize:clear
"$PHP_BINARY" artisan migrate --force --no-interaction
"$PHP_BINARY" artisan sharing:storage-init --no-interaction
"$PHP_BINARY" artisan config:cache
"$PHP_BINARY" artisan queue:restart

mkdir -p "$app_root/frontend/tmp"
touch "$app_root/frontend/tmp/restart.txt"

# Process pending work once; a recurring cPanel cron or supervised worker is still required.
flock -n -E 75 storage/framework/mafolder-queue.lock \
  "$PHP_BINARY" artisan queue:work --stop-when-empty --max-time=50 --timeout=240 --tries=3 || {
    result=$?
    if [[ "$result" != 75 ]]; then exit "$result"; fi
    echo 'Another worker holds the queue lock; leaving it running.'
  }

check_url() {
  local attempt
  for attempt in 1 2 3 4 5 6; do
    if curl --fail --silent --show-error --location --max-time 30 "$1" --output /dev/null; then return 0; fi
    if [[ "$attempt" != 6 ]]; then sleep 5; fi
  done
  echo "Health check failed: $1" >&2
  return 1
}
check_url "$NEXT_PUBLIC_API_URL/api/v1/capabilities"
check_url "$SITE_URL/"
printf 'Deployed commit %s successfully.\n' "$(git -C "$app_root" rev-parse --short HEAD)"
