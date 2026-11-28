# Operations

## Production configuration

- Set `APP_ENV=production`, `APP_DEBUG=false`, a stable secret `APP_KEY`, and private service credentials through a secret manager. Create administrators interactively with `sharing:create-admin`.
- Use PHP-FPM behind HTTPS. Replace the development PHP server command in the image. Run the standalone Next server behind the same-site frontend proxy. Configure `APP_URL`, `FRONTEND_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_STORAGE_ORIGIN`, `SANCTUM_STATEFUL_DOMAINS`, cookie domain, `SESSION_SECURE_COOKIE=true` and `SESSION_SAME_SITE=lax`. Rebuild Next after public env changes. Storage must be on another registrable domain; never send app cookies there. Add HSTS at the proxy.
- Trust only your actual proxy IPs/CIDRs through `TRUSTED_PROXIES`. Configure proxy/storage access logs to omit query strings, credentials, bearer-link paths and Location headers. Disable request-body capture and third-party analytics on private pages.
- Use private authenticated Redis for shared rate limits, locks and queues. Enable persistence and monitor evictions. Keep `REDIS_QUEUE_RETRY_AFTER=7500` above the 7200-second worker timeout. Supervise queue workers and a scheduler; reload workers with `queue:restart` after deployments.
- Use InnoDB/strict MySQL 8.4 with limited runtime credentials. Migrations include foreign keys, unique invariants and owner/status indexes. Run migrations before traffic.
- Keep S3 buckets private with public-access blocking, TLS, storage encryption and scoped IAM. Separate setup credentials for bucket/CORS/lifecycle from runtime object access. Restrict CORS to the frontend and expose ETag. `sharing:storage-init` writes CORS/lifecycle configuration for the dedicated bucket, replacing existing rules; preserve unrelated rules in infrastructure management. Expire staging objects after one day; abort incomplete multipart uploads after one day. Verify lifecycle execution on your provider. Never expire referenced sealed keys by age alone.
- Configure the frontend CSP for the exact isolated storage origin using `NEXT_PUBLIC_STORAGE_ORIGIN`. Set `PREVIEW_ORIGIN` to match it. Apply restrictive storage headers (`nosniff`, CSP) and disable original-media previews if isolation is unavailable.
- Keep ClamAV signatures current, do not expose port 3310, and retain `AlertExceedsMax yes`. Scanner errors never count as clean. Configure `SCANNER_MAX_FILE_BYTES` to engine capacity. Local default is 1,900 MiB per file, with an 11 GiB expanded scan budget; oversized/nested containers are rejected. Larger files require a replacement Scanner implementation.
- Supply real SMTP and a verified sender. Keep development Mailpit private.
- Budget object storage, temporary staging duplication, archive storage, scanner CPU/memory, worker disk and storage bandwidth. Product defaults are not capacity guarantees. Adjust limits and `/capabilities` follows them. The Compose worker has a 26 GiB tmpfs **maximum**, which can consume that much RAM: lower archive/temp limits on small hosts or mount a dedicated encrypted disk with a filesystem quota. Provision each worker separately and limit concurrency.

## Cleanup and monitoring

`sharing:cleanup` runs every five minutes. Authorization blocks expired files immediately. Cleanup marks terminal rows, aborts multipart uploads, deletes originals/previews/archives and releases reservations only after deletion succeeds. Failure keeps transfers inaccessible and reservations held. The scheduler resubmits incomplete deletions; inspect `queue:failed`, pending reservations and stuck processing/archives. Alert on scanner freshness, failed deletes, storage capacity and queue age. Retry a failed archive explicitly after correcting the fault.

Process crashes can leave an object without a completed SQL update. The daily `sharing:reconcile` command queues paginated inventory jobs for sealed/preview/archive prefixes. It deletes only unreferenced objects older than 48 hours, beyond the upload/processing window. Each page checks current SQL references before deletion. Staging and incomplete uploads have their own storage lifecycle backstop. Monitor reconciliation job failures and audit storage inventories independently.

Download metadata contains only target, time and authorization ID; no recipient IP/user-agent fields. Events retain 30 days by default. Restrict/prune failed-job exception rows separately. Protect backups containing emails and password hashes. Account deletion and legal retention workflows are outside this version.

## Backup and restore

Back up MySQL consistently with `mysqldump --single-transaction` (credentials in a protected option file), private object data/versioning, `APP_KEY`, infrastructure configuration and secret references. Encrypt backups and test restoration privately. SQL/object storage are durable sources; Redis backups assist queue recovery.

Restore with traffic/workers stopped: restore SQL, matching object data and the original key. Reapply private bucket/CORS/lifecycle rules and verify object existence and scan states. Start Redis/workers, inspect failed jobs/reservations, then scheduler/application. Verify expiration cleanup against test fixtures before public traffic. Do not regenerate `APP_KEY` during restore.

## Benchmark procedure

Generate disposable random files of 1 MiB, 48 MiB, 512 MiB and several near the scanner ceiling. Record host hardware, versions, worker count, bandwidth and storage region. Browser network tools must show object PUT/GET bypassing PHP and Next. Measure upload bytes/time, CPU/memory, signing latency, scan latency, archive latency, temporary disk peaks and object request counts. Interrupt after a completed multipart part, refresh/reselect the original, and confirm reconciliation skips that part. Repeat with 1/3 upload concurrency and 1/4 workers; measure p50/p95 over repeated runs. Run the MySQL race harness separately for correctness. No throughput has been measured or promised.

## Real scanner integration check

Run `php artisan sharing:scanner-check` with clamd available. It checks a harmless clean temporary fixture and the standard EICAR antivirus test string. EICAR contains no malware but endpoint antivirus may quarantine it; use an isolated development environment. This command uses the real ClamAV adapter even if tests use a stub. Never treat a stub result as proof of ClamAV integration.
