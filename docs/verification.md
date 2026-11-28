# Verification and delivery status

Verified on November 28, 2026, in the supplied Windows workspace. No public deployment or paid service was used. Lockfiles are included; the workspace did not initially contain a Git repository.

| Check | Result |
| --- | --- |
| Laravel feature/unit suite | 27 tests passing, including multipart completion regression and orphan retry protection |
| Frontend unit tests | 2 passing: refresh identity checks and binary size units |
| Chrome browser acceptance suite | 9 passing, no skipped scenarios in the verified run |
| MySQL 8.4, 16 simultaneous quota reservations | Exactly 10 accepted / 6 denied for 100-byte quota with 10-byte reservations |
| MySQL 8.4, 16 simultaneous download authorizations | Exactly 5 accepted / 11 denied for a five-download limit |
| MySQL 8.4, 16 simultaneous same-key retries | All 16 accepted, exactly one authorization count consumed |
| Next.js production build | Passed; all 14 application routes generated/compiled |
| PHP formatting | Laravel Pint completed; full mode used because no Git index exists for `--dirty` |
| Dependency audits | Composer audit and npm production audit reported no known vulnerabilities |
| Compose configuration | Parsed successfully as YAML with all nine services |
| Real ClamAV / Docker Compose startup | Not run: no Docker or ClamAV daemon available on this host |

The browser suite used an isolated SQLite test database, a real SeaweedFS 4.55 private S3 endpoint, a real queue worker, and the explicitly test-only clean scanner. The MySQL race tests used a separate disposable MySQL database. Backend tests cover clean/rejected/unavailable scanner outcomes through controlled doubles. None of these results claims that a real ClamAV scan was performed.

Browser coverage includes desktop/mobile layout and theme changes, client validation, real cookie registration/dashboard access, CSRF acceptance/rejection, two-file guest upload, separate management credentials, recipient file download, background ZIP generation and ZIP download, password unlock, authorization limits, registered-owner rename/revoke, expiration and interrupted 48 MiB multipart upload after refresh. The multipart test confirms the completed first part is not resent.

Important defects found and corrected during verification: MySQL stale snapshots after waiting on quota locks; duplicate session middleware; competing initial guest session cookies; accidental multipart cancellation during UI unmount; and strict integer/float comparison of completed part counts. A focused backend regression now covers completion when the provider has parts but no final object yet.

## Boundaries before production

- Run Docker Compose startup on a Docker-capable host and `sharing:scanner-check` against real ClamAV. Validate signature freshness, resource limits, large-file scan policy and storage lifecycle execution.
- The local scanner permits 1,900 MiB per file. Product transfer totals remain 2 GiB guest / 10 GiB account. Larger individual files require an independently verified replacement scanner.
- The file manager organizes immutable transfer contents. It supports search, filters, pagination, inspection and transfer settings/revoke/delete; independent file moves, folders and replacing files inside finalized transfers are not part of this version.
- Originals are not end-to-end encrypted. Configure HTTPS, private encrypted storage, same-site app/API cookies, and an isolated storage origin before production use. Replace the image's PHP development-server command with PHP-FPM behind a TLS proxy. The image includes PHP-FPM.
- Verify SMTP delivery and production reverse-proxy/header configuration. Development mail and the automated scanner are not production services.
- Refresh recovery requires original-file reselection and checks sampled content; it does not grant persistent browser filesystem access or supply a whole-file checksum guarantee.
- No throughput benchmark, full-scale 10 GiB archive benchmark, penetration test or independent security audit has been performed. Follow the documented benchmark and production checklist.

Source entry points: `backend/routes/api.php`, `backend/app/Services`, `backend/app/Jobs`, `frontend/src/app` and `frontend/src/components`. Operational configuration is in `compose.yaml`, both env examples and `infra/`. API documentation is generated in `docs/openapi.json` from implemented routes.
