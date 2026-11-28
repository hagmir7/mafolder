# Architecture and security model

Next.js controls file selection, forms, progress and recovery. Laravel owns authorization, quotas, lifecycle and signing. Only metadata passes through application servers. Browsers PUT directly to private S3 storage and download through short-lived GET URLs.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> uploading: quota reserved and manifest registered
    uploading --> processing: all objects verified and sealed
    processing --> ready: every file scans clean
    uploading --> failed: cancellation or fatal failure
    processing --> failed: rejection or retry exhaustion
    uploading --> expired: upload deadline or retention
    processing --> expired: retention
    ready --> expired: retention
    ready --> revoked: owner or admin
    uploading --> revoked: owner or admin
    processing --> revoked: owner or admin
    uploading --> deleted: owner
    processing --> deleted: owner
    ready --> deleted: owner
    failed --> deleted: owner
```

Files progress `pending → uploading → uploaded → scanning → ready`, or scanning rejection. Deletion sets files to `deleted`. The schema permits `failed` for future explicit file failures, while exhausted scan jobs currently fail the entire transfer. Upload sessions progress `pending → uploading → complete` or `aborted`. Completion and finalization are idempotent under row locks. File manifests and archive contents are immutable after finalization. Expiration is enforced at authorization time; scheduler timing never grants extra access. Preview creation is optional; required scans are mandatory.

## Storage and quota invariants

Internal UUIDs, 192-bit public bearer tokens and 256-bit management keys are separate. Filenames never become object paths. Management keys are SHA-256 hashed; passwords use Laravel password hashing.

Reservation transactions lock the user row, perform a **locking current read** of reservations, then insert one reservation per transfer. This handles MySQL REPEATABLE READ snapshots created before waiting on the user row. Unique session/reservation/archive/idempotency constraints prevent duplicate records. Reservations remain held until physical deletion succeeds. Admin summary separates committed logical usage, reservations and declared incomplete multipart usage. Physical staging duplication does not consume logical account quota but does consume infrastructure capacity.

Uploads target random `staging/UUID` keys. Finalization verifies HEAD size and conditionally copies the expected ETag to `sealed/SHA256(staging-key)`. No browser write URL targets sealed keys. Old upload URLs therefore cannot replace scanned bytes. Large server-side copies use multipart copy. Staging remains recoverable across transaction failures and expires after one day via storage lifecycle. A crash between copy and SQL commit can leave an orphan sealed object; inventory reconciliation is documented in operations.

Multipart IDs and object keys are server-owned. The browser submits only registered file IDs and part numbers. Completion lists provider parts and verifies actual size. Per-file scanner capacity is validated before signing. Upload URLs last 120 seconds and sessions last six hours. Cancellation terminates the transfer and queues abort/deletion.

## Sessions and downloads

API routes explicitly use encrypted cookies, sessions and CSRF middleware. Sanctum resolves the web guard. Its stateful middleware is not stacked a second time. CORS allows one configured frontend. Initialize CSRF at `/sanctum/csrf-cookie`; mutations send URL-decoded `XSRF-TOKEN` as `X-XSRF-TOKEN`. Production frontend/API must share a site, use HTTPS, and have compatible cookie domains/SameSite settings.

Password grants are session-bound, transfer-scoped, expire after 15 minutes, and include a digest of the password hash so password changes invalidate them. Public links are bearer credentials; never send them to analytics. Private pages use no-referrer and noindex policies.

Download transactions lock the transfer, verify availability and file membership, check the unique `(transfer_id, idempotency_key)`, enforce the counter and sign storage. Files and ZIPs each consume one count; previews and ZIP preparation do not. Same-key retries during the authorization lifetime reuse the count with a fresh URL. Expired keys require a new key. A reused key for another target conflicts. Revocation stops future signing, while issued URLs remain valid until their short expiration. Counts measure issuance, not completed delivery.

## Jobs and previews

Queue payloads contain IDs and simple notification strings, not credentials or signed URLs. Scan/preview/archive/deletion jobs share a Redis per-transfer overlap lock. Previews enqueue after scanning finishes. Cleanup retries unsuccessful terminal deletions. ZIPs stream source objects to bounded temporary files, then upload the completed archive as a stream. They never buffer whole transfers in memory. One worker per container makes the disk budget local; provision the sum across parallel containers.

Untrusted originals are never embedded in the application. Small JPEG/PNG/WebP previews are re-encoded to PNG under byte/pixel guards. SVG/HTML remain attachment-only. PDF/audio/video originals open with noopener on the isolated storage origin. Production storage must be on a separate registrable domain, receive no application cookies, have no executable app endpoints, remain private, and serve restrictive headers including nosniff. Restrict storage CORS. `PREVIEW_ORIGIN` must match the signed hostname. Original previews can be disabled by configuring a nonmatching preview origin.

The server can read files to scan them; this is not end-to-end encryption. Require TLS and storage encryption. Logging drops arbitrary exception/request context and redacts URLs/tokens. Restrict failed-job exception tables and configure retention: external SDK exceptions may contain operational information. Obtain a security review before public production use.
