# MaFolder

Private file sharing and a transfer-based file manager, built with Laravel 13 (PHP 8.4) and Next.js 16 (JavaScript, React 19, Tailwind 4). Dependency lockfiles are included. The interface uses Uppy for direct S3 uploads, TanStack Query, React Hook Form and Zod.

## Local setup

Requirements for the optional Docker setup: Docker Engine with Compose v2, storage for your transfers, and temporary disk sufficient for your configured archive budget. ClamAV is optional and requires additional memory if enabled. No paid services are required. Do not expose this development stack to the internet.

1. Copy root `.env.example` to `.env`, and `backend/.env.example` to `backend/.env`. Replace the four root development credential values with independently generated values. There is no seeded administrator or fixed admin password.
2. Add `127.0.0.1 storage.localhost` to the host machine's hosts file if your resolver does not resolve `.localhost` names. Both the browser and backend must reach the **same signed hostname**. Compose supplies container-side host resolution.
3. Run:

   ```sh
   docker compose build
   docker compose up -d mysql redis storage clamav mailpit
   ```

   Generate a key with `docker compose run --rm backend php artisan key:generate --show`, then place that value in host `backend/.env` as `APP_KEY`. Keep it secret and back it up. All application containers must use the same key.

4. Initialize the application and storage, then start the application:

   ```sh
   docker compose run --rm backend php artisan migrate --force
   docker compose run --rm backend php artisan sharing:storage-init
   docker compose up -d backend worker scheduler frontend
   docker compose exec backend php artisan sharing:create-admin
   ```

Open http://localhost:3000. The API is http://localhost:8000; development mail is at http://localhost:8025. Malware scanning is disabled by default (`MALWARE_SCANNING_ENABLED=false`): files become downloadable after upload preparation, without contacting ClamAV. The service records them as unscanned. If scanning is explicitly enabled, scanner failures keep transfers unavailable until the bounded retry process finishes.

The default storage service is SeaweedFS 4.55, using its private, credentialed S3 endpoint. Production may use Amazon S3 or another verified compatible service. MinIO community downloads are no longer available from the vendor, so they are not a default dependency. Storage configuration is applied through the S3 SDK command above.

## Native development

### Phone to PC

On the receiving computer, open **Phone to PC** in the workspace navigation (or the card on the uploader) and choose **Show QR code**. Scan it with the phone's camera, open the link, select files, and choose **Send to PC**. Keep the receiving page open: it polls the API and automatically opens the ordinary transfer page. Files are not downloaded automatically; passwords and download limits still apply. The phone can also send a recent guest transfer already saved in that browser.

Connections expire after ten minutes and accept one transfer. Refreshing the PC page restores the current connection from session storage; closing it invalidates the QR. Only hashed pairing credentials are stored on the server. The phone's upload credential is kept in the URL fragment and sent in a header; the PC's receiving credential and transfer management keys never appear in the QR. Expired connections are removed by `sharing:cleanup`.

Deployments need the new `device_sessions` migration, the updated CORS configuration, and a frontend rebuild/restart. Use a reachable HTTPS site address on both devices; a localhost QR cannot be opened from a real phone. This workflow does not require a PC camera, WebSockets, or an additional server service.

For a cPanel installation without S3 or Docker, use `FILESYSTEM_DISK=local`. Uploads use expiring signed PUT URLs and resumable 8 MiB parts stored under `backend/storage/app/private`. Completed files are sealed before scanning; downloads and re-encoded image previews require separate expiring signed URLs. Local PDF/audio/video inline previews are disabled; these files remain downloadable. Do not create a public storage symlink. Choose one storage driver per installation; changing drivers does not migrate existing transfers.

Start shared-hosting deployments with conservative limits and increase them only after checking the provider's disk, request, and process limits. For example, in the backend environment:

```dotenv
FILESYSTEM_DISK=local
QUEUE_CONNECTION=database
CACHE_STORE=database
SESSION_DRIVER=database
DB_QUEUE_RETRY_AFTER=350
SHARING_JOB_TIMEOUT=240
GUEST_TRANSFER_BYTES=104857600
USER_TRANSFER_BYTES=104857600
SCANNER_MAX_FILE_BYTES=104857600
ARCHIVE_MAX_BYTES=104857600
TEMP_MAX_BYTES=536870912
```

Run `php artisan sharing:storage-init`, `php artisan config:cache`, and `php artisan queue:restart` after deployment. Schedule `php artisan schedule:run` every minute. Queue processing can use a provider-supported worker or a cron command protected by `flock`, for example `flock -n /home/USERNAME/parcel-worker.lock /PATH/TO/PHP84 /home/USERNAME/parcel/backend/artisan queue:work --stop-when-empty --max-time=240 --timeout=240 --tries=4`. The maximum time is checked between jobs; confirm the hosting runtime limits. The PHP web server must permit the 8 MiB PUT bodies, and the upload and assembly requests must fit its timeout budget. No Docker or Redis service is required for these settings.

ClamAV is not required when `MALWARE_SCANNING_ENABLED=false`. Preparation runs immediately after upload rather than waiting for a scanning worker. Run `php artisan sharing:resume-processing` after deployment to prepare existing unexpired uploads stuck in processing. Failed, revoked, deleted, and expired transfers are not revived. Previews, ZIP archives, notifications, and deletion still use the queue. Existing scan results are nullable: older files are not retrospectively labeled as clean. Without scanning, there is no automatic malware detection or malware-based deletion. Abuse reports and administrator revocation remain available.

Build the Next.js frontend on the hosting platform with `NEXT_PUBLIC_API_URL` and `SITE_URL` set to the public HTTPS origins. Copy `.next/static` into `.next/standalone/.next/static` and `public` into `.next/standalone/public` if present. Set cPanel's application startup file to the included `frontend/server.js`, then restart the application. Application source should live outside the domain document root; the API domain must point only to `backend/public`.

### Production domain: mafolder.com

Use `https://mafolder.com` for the frontend and `https://api.mafolder.com` for Laravel. `www.mafolder.com` redirects permanently to `https://mafolder.com`, preserving the page path and query string.

1. Point the apex domain and `api` DNS records to the o2switch server IP. Point `www` to `mafolder.com` with a CNAME record.
2. Add the domain and its `www` alias in cPanel, and set the Node application's URL to `mafolder.com`. Both frontend hostnames must reach the same application. Point the API subdomain's document root to `backend/public`.
3. Install SSL certificates for `mafolder.com`, `www.mafolder.com`, and `api.mafolder.com`, then enable HTTPS in cPanel.
4. Apply the values in `frontend/.env.production.example` to the frontend's production environment. Merge the domain settings in `backend/.env.production.example` into the existing backend `.env`; retain the existing application key, database, storage, and mail configuration. Replace existing values rather than adding duplicate entries.
5. Update any existing `NEXT_PUBLIC_API_URL` and `SITE_URL` overrides in `~/.config/mafolder/deploy.env`, cPanel's Node environment, and GitHub Actions variables. They override the deployment defaults. Rebuild the frontend and run `php artisan config:cache` and `php artisan queue:restart` in the backend, or run the normal deployment script.

### Sending email through the o2switch mailbox

Create or confirm the `contact@mafolder.com` mailbox in cPanel's Email Accounts. Open Connect Devices and confirm the SMTP hostname. The production example uses the previously configured hosting server, `vacca.o2switch.net`, with SSL/TLS on port 465 (`MAIL_SCHEME=smtps`). Use the complete mailbox address as `MAIL_USERNAME` and the mailbox password as `MAIL_PASSWORD`, not the cPanel account password. See the [o2switch mailbox settings](https://faq.o2switch.fr/cpanel/emails/adresse-email/).

Merge the mail settings from `backend/.env.production.example` into the server's existing `backend/.env`, replacing existing mail keys. Set the real mailbox password only on the server. `MAIL_MAILER` must be `smtp`; the `log` mailer records messages without delivering them. `MAIL_URL=null` prevents an older SMTP URL from overriding the separate hostname and credential settings.

Then run on production:

```sh
cd /home/agha6919/public_html/mafolder/backend
php artisan config:cache
php artisan queue:restart
php artisan sharing:mail-test contact@mafolder.com
```

The test sends one message immediately without waiting for a queue worker. Success means the SMTP server accepted it; check the inbox and spam folder. The command does not print credentials. Transfer-link emails now attempt SMTP delivery immediately during the Send request, without waiting for a queue worker or cron. A successful response confirms SMTP acceptance. Existing queued deliveries can be retried with Send now; SMTP failures can be retried without another upload. Other background tasks still need the queue worker. Verification and password-reset emails use the same configured sender. Transfer emails use the verified user's address as Reply-To while the authenticated service mailbox sends the message.

Check cPanel's Email Deliverability page for valid SPF and DKIM records for `mafolder.com`. If DNS is hosted elsewhere, publish the exact records provided by cPanel at that DNS provider.

### Deployment after a manual production pull

Production updates only when an operator pulls `main` on the server. GitHub pushes do not trigger a deployment workflow or fetch code on production. The GitHub workflow is a manually opened instruction page only; it has no production credentials or deployment commands.

Remove the old deployment-polling cron entry before setup; keep the queue and scheduler jobs. After these scripts are available on the server, run this one-time setup in cPanel Terminal:

```sh
cd /home/agha6919/public_html/mafolder
git pull --ff-only origin main
bash scripts/install-deploy-hook.sh
bash scripts/deploy-pull.sh
```

The installer adds a repository-local `post-merge` hook only in that checkout. Existing custom hooks or a custom `core.hooksPath` are preserved: the installer stops and explains how to chain the deployment command manually. Do not install the production hook in a development checkout.

For later updates, run only:

```sh
cd /home/agha6919/public_html/mafolder
git pull --ff-only origin main
```

After Git updates `main`, the hook automatically runs dependency installation when needed, the frontend build, migrations, storage initialization, configuration refresh, application/queue restart, and health checks. An unchanged successfully deployed commit does not rebuild. Other branches do not deploy. A deployment lock prevents overlapping runs, and tracked local edits stop deployment for review.

Remove the old cPanel deployment-polling cron entry for `scripts/deploy-pull.sh`. That script now deploys only the commit already checked out; it never fetches or merges GitHub changes. Keep the separate queue and scheduler cron jobs below.

If deployment fails, the pulled commit remains checked out and is not marked successfully deployed. Fix the reported error and retry without another pull:

```sh
bash scripts/deploy-pull.sh --force
```

`--force` also rebuilds the current commit after environment-only changes. Migrations are forward-only; deployment failures do not roll back the database. Keep regular backups.

The script locates the existing cPanel Node environment from `frontend/node_modules` or the account's Node 22/24 environment directories. If detection fails or PHP/Composer need custom paths, configure `~/.config/mafolder/deploy.env` outside the repository:

```sh
NODE_ACTIVATE='/exact/path/from/cpanel/nodevenv/frontend/22/bin/activate'
PHP_BINARY='/full/path/to/php'
COMPOSER_BINARY='/full/path/to/composer'
NEXT_PUBLIC_API_URL='https://api.mafolder.com'
SITE_URL='https://mafolder.com'
```

Use the activation path shown by cPanel's Setup Node.js App and paths reported by `command -v php` and `command -v composer`. Unset optional entries to use existing defaults. Production environment files, uploaded files, and database configuration remain on the server.

Run the isolated deployment checks with `python -B -m unittest discover -s scripts/tests -p 'test_deploy_*.py' -v`. They use local fixtures and temporary Git repositories without contacting production or GitHub.

Keep recurring queue and scheduler jobs configured in **cPanel → Cron Jobs**. Deployment only drains the queue once; it cannot process files uploaded later. For this installation, use these two commands every minute, replacing `PHP84` with your full PHP CLI path:

```cron
* * * * * cd /home/agha6919/public_html/mafolder/backend && flock -n storage/framework/mafolder-queue.lock PHP84 artisan queue:work --stop-when-empty --max-time=50 --timeout=240 --tries=3 >> storage/logs/queue-worker.log 2>&1
* * * * * cd /home/agha6919/public_html/mafolder/backend && PHP84 artisan schedule:run >> storage/logs/scheduler.log 2>&1
```

The deployment worker uses the same queue lock as this cron example. Keep `DB_QUEUE_RETRY_AFTER` greater than the worker timeout (for example `350` with `240`). ZIPs up to `ARCHIVE_SYNC_MAX_BYTES` (default 32 MiB) on local storage can prepare without a worker; larger ZIPs, previews, notifications, and deletion still need queue processing.

Use PHP 8.4 with PDO MySQL/SQLite, fileinfo, mbstring, GD, ZIP, intl, curl, and OpenSSL; Composer 2; Node 22; MySQL 8.4; and SMTP. Redis, S3-compatible storage, and ClamAV are optional according to the chosen configuration. Copy env examples, configure reachable service hosts, then:

```sh
cd backend
composer install
php artisan key:generate
php artisan migrate
php artisan sharing:storage-init
php artisan serve --host=127.0.0.1 --port=8000
# Separate terminals, same backend environment:
php artisan queue:work --timeout=7200 --tries=4
php artisan schedule:work
# Frontend:
cd ../frontend
npm ci
cp .env.example .env.local
npm run dev
```

SQLite is useful for isolated unit/feature tests. Production and concurrency verification require MySQL. The PHP development server and `next dev` are local tools; use PHP-FPM behind a TLS reverse proxy and the standalone Next server in production. The Docker backend image's default command is a development server and must be replaced for production.

## Search visibility and public launch

The homepage, `/how-it-works`, and `/security` have unique titles/descriptions, canonical URLs, social preview metadata, and crawlable HTML. A branded 1200×630 PNG is served at `/social/og`. The homepage includes WebSite/WebApplication structured data with actual features and no invented reviews or pricing.

Search indexing is **off by default**, including on localhost and staging. Before a public HTTPS launch, configure the frontend environment (or root `.env` for Compose):

```dotenv
SITE_URL=https://your-actual-domain.com
SEO_INDEXING_ENABLED=true
```

Replace the example hostname with your real public origin. Rebuild and restart the frontend after changes (`npm run build` then restart the Node server, or `docker compose build frontend` and `docker compose up -d frontend`). Keep the same values at build and runtime. The launch switch requires an HTTPS hostname; loopback, IP-only, `.local`, `.test`, and `.invalid` hosts remain non-indexable. Set the flag to false for private/staging environments.

When enabled, `/sitemap.xml` contains only the three public pages and `/robots.txt` advertises that sitemap. Private transfer URLs, guest management, accounts, authentication and admin routes retain noindex/nofollow response headers and metadata, with no canonical bearer links or transfer-specific social previews. Private HTML remains crawlable so search engines can read noindex; robots.txt is not an authorization mechanism. Backend access rules still protect files.

After public launch, verify site ownership in Google Search Console and submit your real `/sitemap.xml`. Test SEO with `npm test` and `npx playwright test e2e/seo.spec.js`; set `E2E_SITE_URL` and `E2E_SEO_INDEXING_ENABLED=true` when testing an indexing-enabled build.

## Google AdSense

The configured publisher is `ca-pub-1482806624309021`. The frontend includes the asynchronous AdSense script in the document head, publishes the matching verification meta tag, and serves `/ads.txt`. `ADSENSE_PUBLISHER_ID` can override the public publisher identifier. Set `ADSENSE_ENABLED=false` to disable the integration; the development environment examples do this by default. Keep these values consistent at build and runtime, then rebuild after changes.

Configure Auto ads and any regional consent messages in the AdSense account. The privacy page describes the advertising integration. Browser verification uses a stub script, so local tests do not make real advertising requests.

## Banner placements

One 300×250 banner (placement `32642124`) appears below the homepage uploader and one below the ready transfer download/share controls at `/t/[token]`. Both use the supplied embed key. The embed runs in a sandboxed iframe served by `/ads/banner`, supports the provider's synchronous script, and passes only the site origin as the referrer; transfer paths, queries, and fragments are excluded. The fixed banner HTML is prerendered and cacheable, while the provider still delivers ads in the browser. Its ad delivery policy is confined to that document. These banners are independent of `ADSENSE_ENABLED`. Rebuild and restart the frontend to deploy changes.

Registered units for `mafolder.com` (only the 300×250 banner is embedded):

| Website | Ad unit | Placement ID |
| --- | --- | --- |
| mafolder.com | Social Bar | 32642120 |
| mafolder.com | Popunder | 32642121 |
| mafolder.com | Native Banner | 32642122 |
| mafolder.com | Banner 468x60 | 32642123 |
| mafolder.com | Banner 300x250 | 32642124 |
| mafolder.com | Banner 160x600 | 32642125 |
| mafolder.com | Banner 160x300 | 32642126 |
| mafolder.com | Banner 320x50 | 32642127 |
| mafolder.com | Banner 728x90 | 32642128 |

Supplied 300×250 embed code:

```html
<script>
  atOptions = {
    'key' : '26ce58264be81e02f519f432080bd8fb',
    'format' : 'iframe',
    'height' : 250,
    'width' : 300,
    'params' : {}
  };
</script>
<script data-cfasync="false" src="https://bauval.org/22/26ce58264be81e02f519f432080bd8fb"></script>
```

## Product behavior

- Guests: 2 GiB / 20 files / 1-day default expiration. Accounts: 10 GiB / 100 files / 7-day default expiration and 20 GiB storage quota. Maximum configurable retention in the UI is 30 days. `/api/v1/capabilities` supplies actual configured limits.
- The default per-file size ceiling remains **1,900 MiB** (1,992,294,400 bytes), configured by the legacy `SCANNER_MAX_FILE_BYTES` setting even when malware scanning is disabled. Transfer totals remain 2 / 10 GiB. Set smaller limits for shared hosting. If scanning is enabled, keep files within the scanner's verified capacity. 1 GiB = 1,073,741,824 bytes; 1 MiB = 1,048,576 bytes.
- Files upload directly to private storage; multipart begins at 32 MiB, with 16 MiB parts and three concurrent requests. Uppy displays progress, speed and estimated time. Pause/resume/retry/cancel are available. Refresh recovery asks for the original files and verifies name, size, modification time, and first/last 64 KiB SHA-256 samples; it is an identity safeguard, not a full-file integrity hash. Completed parts are reconciled with storage.
- A guest receives a separate 256-bit management credential. Only its SHA-256 hash is stored in the database. The browser stores the credential separately from the public link. Save the transfer ID and key securely: losing both browser storage and your copy means losing management access. Never put this key in a URL or analytics.
- With malware scanning disabled, files become downloadable after upload preparation without malware verification. With scanning explicitly enabled, rejected or permanently failed scans fail the entire transfer and queue deletion. Scanner outages retry at 30, 120 and 600 seconds; exhausted attempts fail closed.
- Account overview and My files show real, paginated transfer data, search and status filters. Files belong to immutable transfers; rename/settings/revoke/delete act on their transfer. There is no folder hierarchy, independent file moving, or editing of an uploaded file set.
- Password grants are session-bound, transfer-scoped, expire in 15 minutes, and invalidate when the password changes. Public metadata is withheld until authorization.
- One new file or ZIP download authorization consumes one count. Previews and ZIP preparation do not. A UUID idempotency key lets retries within the authorization lifetime reuse the count. A download count means a URL was authorized, not that every byte was delivered.
- ZIPs are created on demand in background jobs and reuse the immutable transfer file set. Names are flattened, traversal components removed, and duplicates receive ` (2)`, ` (3)` suffixes. Default maximum archive is 10 GiB, with 24 GiB temporary budget. Sources and ZIPs use disk streams, not full-transfer memory buffers.
- Original HTML/SVG are attachment-only. Small JPEG/PNG/WebP files receive re-encoded PNG previews. PDF/audio/video originals open on an isolated storage origin. Raster derivatives above the configured 20 MiB / 24 megapixel processing guard may have no preview. Downloads still work.
- Registered senders may opt in to email notification of authorized downloads. Administrators can suspend users, review reports, inspect transfers, revoke access and inspect audit logs. Suspension stops account management; existing recipient links remain until revoked by an admin.

## Verification

```sh
cd backend
php artisan test --compact
php vendor/bin/pint --test
cd ../frontend
npm test
npm run build
npx playwright test e2e/interface.spec.js e2e/csrf.spec.js
# Full workflows require working API, selected storage and a worker for ZIP/previews:
npx playwright test e2e/sharing.spec.js
```

Playwright uses installed Chrome by default; use `E2E_BROWSER_CHANNEL=msedge` for Edge or install a supported browser. Set `E2E_BASE_URL` if the frontend is elsewhere. The expired-transfer scenario requires `E2E_EXPIRED_TOKEN` pointing to an expired fixture in your isolated test database. These are real browser workflows with real storage, not route-mocked successes.

For controlled automated scans, explicitly enable `MALWARE_SCANNING_ENABLED=true` and run the API **and worker** with `APP_ENV=testing` and `TEST_SCANNER_MODE=clean`, `reject`, or `outage`. This explicit fixture is never selected in `local` or `production`. Do not use testing mode on a public instance. The scanner interface is also replaced directly by test doubles in feature tests. Tests for disabled scanning assert the scanner is never called.

The real MySQL race harness refuses to run unless the configured database ends in `_test` or `_race`. It **recreates that database's tables**. Create a disposable database, configure DB environment values, then run:

```sh
cd backend
DB_CONNECTION=mysql DB_DATABASE=parcel_race DB_HOST=127.0.0.1 DB_USERNAME=parcel DB_PASSWORD=... CACHE_STORE=array php tests/mysql-races.php
```

It runs 16 PHP processes for each quota reservation, download limit, and same-key idempotency case. PowerShell users should set `$env:DB_CONNECTION`, `$env:DB_DATABASE` and the other environment variables before running PHP.

See [verification results](docs/verification.md) for what was actually run, [architecture](docs/architecture.md), [operations](docs/operations.md), and the [OpenAPI contract](docs/openapi.json). Regenerate the contract after route changes with `node scripts/openapi.mjs`.
