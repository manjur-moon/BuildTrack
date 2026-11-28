# Step 13E.4 — Security hardening and acceptance gates

## Status

Audit scope: original BuildTrack source reconstructed from the available patch archives through Step 13E.3D. This is not a penetration test, a live deployment audit, or a dependency vulnerability certification. Never overwrite local changes without checking diffs. No database migration or package installation is required for this patch. Do not merge into the live branch until release gates are satisfied.

## Changes

- S3 client permanently sets `requestChecksumCalculation` and `responseChecksumValidation` to `WHEN_REQUIRED`. Required checksums remain enabled. This matches the user-confirmed Supabase workaround; rerun the probe in a fresh shell without the AWS checksum overrides.
- Password reset requests revoke existing sessions (`revokeSessionsOnPasswordReset: true`). Retest using two separately logged-in browser sessions.
- Explicit same-origin checks added to the role grant, role revoke, and invitation mutation endpoints. Invitation issuance requires the selected active organization and its enabled owner membership, rather than silently choosing the first owned organization. Select the organization in Dashboard before opening Account to invite.
- Custom API JSON bodies are capped at 64 KiB of actual UTF-8 bytes while reading the stream, rather than buffering the entire body first. Exact JSON media type required; malformed UTF-8 rejected. This is not a replacement for upstream request size and rate limits.
- Defensive headers: no sniffing, no framing, no referrer, no framework signature, no-store on auth/account/dashboard pages. The minimal CSP prevents framing, unsafe base and plugin objects; it is not a complete script CSP.
- PDF publication requires a trusted private scanner to approve the exact downloaded bytes. No scanner means new PDF initialization is blocked before a new pending attachment is written. Infected, unscannable, unavailable, malformed, oversized or digest-mismatched scanner outcomes never publish. Existing unscanned PDFs cannot obtain signed URLs through the app; stored bytes and DB records are preserved. Previously issued bearer URLs may remain usable until their original expiry. Image receipts remain available.
- Native source and mock scanner tests; read-only, main-tenant local acceptance count and stock reconciliation command.

## PDF scanner contract (not provisioned)

This patch includes the client adapter, NOT a running malware scanning service. Do not configure an endpoint that simply returns `clean`. Use a trusted, access-controlled scanner service with a maintained engine (e.g. ClamAV with current signatures) and review document retention, encrypted PDFs, limits and regional data handling. Deploy a separate scanner/gateway; Vercel's web function does not itself run ClamAV. No public upload-scanning/sharing service should receive financial documents.

- Environment (server-side only): `BUILDTRACK_PDF_SCANNER_URL` = operator-controlled HTTPS scan endpoint, no query credentials; `BUILDTRACK_PDF_SCANNER_TOKEN` = random 32–512 character bearer token using `[A-Za-z0-9._~-]`. Leave both blank until a real service exists.
- Request: HTTPS POST raw `application/pdf` bytes (1–8 MiB), `Authorization: Bearer <token>`, `X-Content-SHA256: <hex digest>`. No redirects. 12-second client timeout; response max 4096 bytes.
- The service must authenticate the caller, compute the digest independently from the received bytes, scan those exact bytes, and respond HTTP 200 JSON `{ "verdict": "clean" | "infected" | "unscannable", "sha256": "<computed hex>" }`. Treat encryption, unsupported formats, stale signatures, scan-limit hits, timeouts, and ambiguous results as non-clean. No raw document or secret logging. Use service-specific retention, access, rate and concurrency limits. Do not expose an unauthenticated scanner daemon to the internet.
- Only a matching clean response allows publication. The server-only final key suffix `.scanned-v1.pdf` distinguishes new scanned objects. Do not rename old objects to bypass review. Legacy documents need a separate authorized rescan/migration with provenance; posted records remain immutable. Until this is done, do not release full PDF support.
- The existing private storage probe now uses image URLs for private access and expiry tests if no scanner is configured, and checks that valid PDFs fail closed. This is **not** a positive PDF scan test. With a real scanner, rerun it for a clean PDF; test infected/unscannable results, service outage and timeout in isolated QA, with approved harmless scanner test fixtures. Test that no final object/READY row exists after rejection. Never test with actual malware or real financial files.

## Windows local acceptance

Use fresh PowerShell terminals for separate QA modes. Stop existing Next.js server before starting a different one. Do not reuse Gmail/production credentials for integration tests. Keep local `.env` unchanged. Commands below never target Neon.

### Basic verification

```powershell
Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue
Get-ChildItem Env:RUN_* | Where-Object { $_.Name -match 'INTEGRATION|CONSTRUCTION_HARDENING|CONSTRUCTION_REPLAY' } | ForEach-Object { Remove-Item "Env:$($_.Name)" }
Remove-Item Env:BUILDTRACK_EMAIL_QA -ErrorAction SilentlyContinue
Remove-Item Env:BUILDTRACK_STORAGE_QA -ErrorAction SilentlyContinue
Remove-Item Env:BUILDTRACK_E2E -ErrorAction SilentlyContinue
Remove-Item Env:BUILDTRACK_DEMO_SEED -ErrorAction SilentlyContinue
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
npm run db:generate
npm run typecheck
$files = Get-ChildItem tests -Recurse -Filter '*.test.mjs' | ForEach-Object FullName
node --test $files
npm run test -- --maxWorkers=1
npm run lint -- --ignore-pattern '.buildtrack-e2e/**' --ignore-pattern '.buildtrack-storage-qa/**' --ignore-pattern '.buildtrack-backups/**'
npm run build
npm audit --omit=dev --audit-level=high
npm audit --audit-level=high
```

Expected native suite: 68 checks if no local additions. A successful audit exit is not proof that no vulnerabilities exist. Review every advisory and investigate high/critical results; do not run `npm audit fix --force` indiscriminately. Preserve locally installed dependency versions/lockfile. Vitest integration tests are skipped in this basic run by design.

### Integration regression

In a fresh PowerShell terminal select only the isolated `buildtrack_auth_test` URL; verify the database name, run migrations, then run each existing integration suite serially with local dummy SMTP (no emails sent externally). All 16 non-demo integration flags are listed below; the demo suite requires a different DB and is deliberately excluded. Existing fixtures may accumulate, so do not use this database for demo purposes. Do not reset another DB to make tests pass.

```powershell
Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue
Remove-Item Env:RUN_DEMO_INTEGRATION -ErrorAction SilentlyContinue
Remove-Item Env:BUILDTRACK_EMAIL_QA -ErrorAction SilentlyContinue
$env:DATABASE_URL = node -e "const e=require('dotenv').parse(require('fs').readFileSync('.env'));const u=new URL(e.DATABASE_URL);if(!['postgres:','postgresql:'].includes(u.protocol)||!['localhost','127.0.0.1'].includes(u.hostname)||u.port!=='5433'||u.pathname!=='/buildtrack_dev')throw Error('Unsafe source');u.pathname='/buildtrack_auth_test';u.search='';u.hash='';process.stdout.write(u.href)"
if ($LASTEXITCODE -ne 0 -or -not $env:DATABASE_URL) { throw 'Unsafe database selection' }
node -e "const u=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(u.hostname)||u.port!=='5433'||u.pathname!=='/buildtrack_auth_test')throw Error('Wrong DB');console.log('SAFE INTEGRATION TARGET')"
if ($LASTEXITCODE -ne 0) { throw 'Unsafe target' }
$env:BETTER_AUTH_URL = 'http://localhost:3000'
$env:BUILDTRACK_BOOTSTRAP_ENABLED = 'no'
$env:SMTP_HOST='127.0.0.1'; $env:SMTP_PORT='1'; $env:SMTP_SECURE='false'; $env:SMTP_USER=''; $env:SMTP_PASSWORD=''; $env:SMTP_FROM='BuildTrack QA <qa@example.test>'
npx prisma migrate deploy --config prisma7.config.ts
if ($LASTEXITCODE -ne 0) { throw 'Migration verification failed' }
$flags = @('RUN_AUTH_INTEGRATION','RUN_CONSTRUCTION_HARDENING','RUN_CONSTRUCTION_REPLAY','RUN_CONTRACTOR_INTEGRATION','RUN_DASHBOARD_INTEGRATION','RUN_EXPENSE_DOCUMENT_INTEGRATION','RUN_FINANCE_INTEGRATION','RUN_INVENTORY_INTEGRATION','RUN_MEDIA_INTEGRATION','RUN_MILESTONE_INTEGRATION','RUN_NOTIFICATION_INTEGRATION','RUN_PROGRESS_INTEGRATION','RUN_RBAC_INTEGRATION','RUN_REPORTS_INTEGRATION','RUN_STAFF_INTEGRATION','RUN_TASK_INTEGRATION')
$flags | ForEach-Object { Set-Item "Env:$_" '1' }
try { npm run test -- --maxWorkers=1; if ($LASTEXITCODE -ne 0) { throw 'Integration regression failed' } }
finally { $flags | ForEach-Object { Remove-Item "Env:$_" -ErrorAction SilentlyContinue } }
```

Review `pg` concurrent-query deprecation warnings if any; do not suppress them. Use `--trace-deprecation` in a separate isolated test run to identify source. Close this shell after tests.

### Read-only data acceptance

In a separate fresh shell:

```powershell
Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue
$env:DATABASE_URL = node -e "const e=require('dotenv').parse(require('fs').readFileSync('.env'));const u=new URL(e.DATABASE_URL);if(!['postgres:','postgresql:'].includes(u.protocol)||!['localhost','127.0.0.1'].includes(u.hostname)||u.port!=='5433'||u.pathname!=='/buildtrack_dev')throw Error('Unsafe source');u.pathname='/buildtrack_enterprise_demo';u.search='';u.hash='';process.stdout.write(u.href)"
if ($LASTEXITCODE -ne 0 -or -not $env:DATABASE_URL) { throw 'Unsafe database selection' }
$env:BUILDTRACK_DEMO_SEED='yes'
npx tsx scripts/verify-release-data.ts
```

Expected main-org minimums: 10 non-archived projects, 100 non-archived tasks in non-archived projects, 20 contractor companies, 50 expense records (all statuses), 30 non-archived catalog materials. Expected initial seeded counts 12/120/25/60/40. Zero stock discrepancies. Zero unreviewed READY legacy PDFs. Verification tolerates normal demo usage and excludes foreign tenant counts. No writes. Close shell when finished.

## Manual retests and release gates

- Use the existing Step 13E.3C isolated storage QA database/bucket with real QA S3 credentials; remove both AWS checksum environment overrides and rerun the updated `storage-qa.ts`. Positive PDF test is not verified unless a real scanner is configured. In browser check JPEG/PNG receipt, denied PDF initialization with no scanner, expiry and cross-tenant authorization. Check prior failed probe prefix for leftovers, delete only known synthetic QA objects manually. Never make the bucket public.
- Use Step 13E.3D email QA mode; select the active organization in Dashboard before opening Account. Test an invitation in the intended tenant, and reset a newly invited QA user's password. Keep a separate authenticated tab/browser session, verify old session can no longer access dashboard/API after reset. Do not use real user accounts. Repeat expired/replayed proof checks.
- Repeat Playwright against a fresh disposable clone per Step 13E.3B. Test role mutations and headers on local HTTP; run cross-origin rejection and unauthorized resource access checks. Test phone layout, browser upload, page navigation and error feedback; Chromium suite does not establish Firefox/WebKit parity.
- Verify clean git status/diffs and `git ls-files` for tracked secrets/backups. Keep .env, synthetic reports, generated code and .buildtrack-backups out of the submission. Rotate any previously exposed keys; never commit credentials or reports.
- P0 outstanding: real private PDF scanner and legacy document review (or explicitly approved image-only demonstration, not full feature compliance); live Vercel SMTP/HTTPS/storage checks; safe separate cloud enterprise demo provisioning with controlled access, non-shared credentials, no public owner account; actual dependency audit and local integration/browser execution of this patch. Never point the local seed at an existing Neon production database. Step 14 must cover backup, migration, release validation and rollback.
- P1 remaining: orphan upload cleanup, per-tenant storage quotas, distributed rate-limit review for serverless instances, concurrent pg warning, performance/load tests, comprehensive cross-browser coverage, deeper CSP, independent security review, and final README/submission pack. Do not claim production readiness until the relevant gates are satisfied.
