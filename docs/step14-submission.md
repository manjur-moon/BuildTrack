# Step 14 — Controlled evaluation deployment

## Scope and decision

Keep the existing Neon `neondb` and previous Vercel deployment intact. Create a dedicated empty `buildtrack_submission` database (prefer a separate Neon project/role if available) and a private `buildtrack-submission-media` bucket. Use the existing Vercel project/domain only after the seed and local release gates pass. This is a **restricted synthetic demo**, not unrestricted production. PDF uploads must remain blocked until a trusted scanner is implemented, configured and independently verified. Never set fake scanner credentials or relax the fail-closed check.

## 1. Prerequisites

Stop all local QA servers. Use a clean PowerShell shell at the repository root. Verify the local dependency remediation, lint/build and acceptance tests from Step 13E.4. Retain current local `package.json` and lockfile; this patch does not overwrite either. Check `git status` and `git diff` before staging. Inspect `git ls-files` for previously tracked `.env` files, reports and backups; `.gitignore` does not untrack existing files. If a secret was ever committed, rotate it and address repository history before publishing. Do not commit logs, test credentials, database connection strings, or generated QA evidence.

## 2. New database and guarded migration

In Neon Console select the intended project/branch, create a new database named `buildtrack_submission` and choose its authorized role. Do not reset, rename or delete `neondb`. In Connect select the new database, turn Connection pooling OFF and copy the direct connection string. Separately note the direct host shown by Neon. Confirm free-tier quota before creating extra resources.

In the **same** PowerShell shell:

```powershell
Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
$env:BUILDTRACK_SUBMISSION_SEED = "yes"
$env:BUILDTRACK_SUBMISSION_HOST = (Read-Host "Exact direct Neon hostname").Trim().ToLowerInvariant()
$env:DATABASE_URL = [System.Net.NetworkCredential]::new("", (Read-Host "Direct submission DB URL (hidden)" -AsSecureString)).Password.Trim()
$normalized = node -e "const u=new URL(process.env.DATABASE_URL);if(u.hostname!==process.env.BUILDTRACK_SUBMISSION_HOST||u.pathname!=='/buildtrack_submission')throw Error('Wrong target');u.search='?sslmode=verify-full';process.stdout.write(u.href)"
if ($LASTEXITCODE -ne 0 -or -not $normalized) { throw 'Invalid Neon submission URL' }
$env:DATABASE_URL = $normalized
Remove-Variable normalized
node --input-type=module -e "import {assertSubmissionTarget} from './scripts/submission-guard.mjs';const u=assertSubmissionTarget(process.env);console.log('SAFE SUBMISSION TARGET',u.hostname,u.pathname)"
if ($LASTEXITCODE -ne 0) { throw 'Unsafe target; stop' }
```

No connection string is printed. The guard permits only the confirmed direct Neon endpoint, exact database, strict TLS and non-production operator invocation. Stop if it fails. Keep the same shell and explicitly check the target before running migrations:

```powershell
npx prisma migrate deploy --config prisma7.config.ts
if ($LASTEXITCODE -ne 0) { throw 'Migration failed; stop' }
npm run db:generate
if ($LASTEXITCODE -ne 0) { throw 'Client generation failed; stop' }
```

## 3. Synthetic cloud seed

Generate eight different random passwords with a password manager (24+ characters). Store them privately, not in the repository. Do not reuse a local shared demo password, Gmail password or database password. The additional contractor fixture accounts receive random inaccessible credentials; only the eight primary accounts are intended for evaluation.

```powershell
$roles = @('OWNER','ADMIN','MANAGER','ENGINEER','FINANCE','CONTRACTOR','MEMBER','OUTSIDE')
foreach ($role in $roles) {
  $value = [System.Net.NetworkCredential]::new("", (Read-Host "Unique $role demo password (24+ characters)" -AsSecureString)).Password
  Set-Item -Path "Env:BUILDTRACK_SUBMISSION_PASSWORD_$role" -Value $value
}
Remove-Variable value
npx tsx scripts/seed-demo.ts --submission
if ($LASTEXITCODE -ne 0) { throw 'Seed error; verify before retrying; no reset' }
npx tsx scripts/seed-demo.ts --submission --verify
if ($LASTEXITCODE -ne 0) { throw 'Initial verification failed; stop' }
npx tsx scripts/verify-release-data.ts --submission
if ($LASTEXITCODE -ne 0) { throw 'Release count verification failed; stop' }
```

Expected: 12 projects, 120 tasks, 25 contractor companies, 60 expenses and 40 materials in the primary tenant; inventory mismatches and legacy unscanned PDF count both zero. The seed uses a single transaction and refuses populated identity/organization data. A failed network response does not prove a rollback; use the read-only verification command before considering any retry. The exact snapshot verifier is intended before normal use; later use the minimum-count verifier only.

```powershell
Get-ChildItem Env:BUILDTRACK_SUBMISSION_PASSWORD_* | ForEach-Object { Remove-Item "Env:$($_.Name)" }
Remove-Item Env:BUILDTRACK_SUBMISSION_SEED -ErrorAction SilentlyContinue
Remove-Item Env:BUILDTRACK_SUBMISSION_HOST -ErrorAction SilentlyContinue
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
```

Close the shell when finished. The seed never runs in Vercel and must not be added to build scripts or production environment variables.

## 4. Private bucket and Vercel cutover

Create a new private `buildtrack-submission-media` Supabase bucket with the existing allowed MIME types (JPEG, PNG, WebP, PDF) and 10 MB bucket limit; app enforces 8 MiB. Do not make it public. Keep existing staging bucket unchanged. Supabase S3 access keys are project-wide; use a separately isolated project if possible. Keep S3 credentials server-only.

In Vercel project settings save the previous deployment URL/commit and previous environment configuration securely. Set the **Production** environment only for the new release. Keep `BETTER_AUTH_URL` equal to the existing HTTPS public domain and use a new random `BETTER_AUTH_SECRET` (rotates existing sessions). Set `DATABASE_URL` to the new Neon database; use the pooled connection string if compatible with your local Prisma adapter/runtime verification; use `sslmode=verify-full` and no TLS bypass. Use the direct connection only for migrations and provisioning. Set the existing verified Gmail settings (`SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_FROM`, `SMTP_PASSWORD`). Configure `MEDIA_S3_ENDPOINT`, `MEDIA_S3_REGION`, `MEDIA_S3_BUCKET=buildtrack-submission-media`, `MEDIA_S3_ACCESS_KEY_ID`, `MEDIA_S3_SECRET_ACCESS_KEY`, `MEDIA_S3_FORCE_PATH_STYLE=true`. Set `BUILDTRACK_BOOTSTRAP_ENABLED=no`. Do not add QA/seed/password flags, `NODE_ENV`, or scanner placeholders. Leave both `BUILDTRACK_PDF_SCANNER_URL` and `BUILDTRACK_PDF_SCANNER_TOKEN` unset when there is no real scanner.

Before merging, review staged diff, validate that no secrets or local backup files are included, and ensure local tests are green. The existing production branch is `main`; confirm in Vercel. Commit approved changes on `development`, push, and merge only once production environment changes are prepared and the current deployment is recorded. Deployment starts on the production branch push. Never force-push or replace an unrelated branch. Use the GitHub PR flow if available. Vercel environment changes take effect on new deployments, not existing ones.

## 5. Live acceptance

Use a clean browser and the public domain. Verify the deployment commit, production build logs, public `/api/v1/health`, sign-in with the synthetic owner, and visible enterprise counts. Verify manager/engineer/contractor scoping, outside tenant isolation, unauthorized requests and role-based navigation. Use new synthetic records to test project/task creation and Kanban, an image receipt upload and private download, authorized financial posting, and actual invitation/verification/password-reset delivery using your own real Gmail aliases (the `.test` addresses cannot receive mail). Do not expose signed links or secrets. Check PDF upload fails closed, not that PDF functionality is available. Test session revocation after reset, inspect deployment error logs, and verify minimum data counts again using the guarded direct database connection. Record actual pass/fail, not assumed results. Avoid deleting or archiving seed records below minima.

If a deployment fails, restore the previous deployment via Vercel and restore the previous production environment values before future deploys. Rollback of application code does not undo database writes; separation means the old database was not overwritten. A new deployment with old code alone is not equivalent to restoring old environment settings. Keep the new database isolated for diagnostics. Do not delete resources until acceptance and rollback needs are settled.

## 6. Private evaluator handoff

Public repository: https://github.com/manjur-moon/BuildTrack
Public URL: https://build-track-chi.vercel.app/ (verify new deployment)

Provide `admin@buildtrack.example.test` and `member@buildtrack.example.test` with their separate passwords **privately**; additional manager, finance or contractor credentials can be shared privately if required. Keep the owner and outside account credentials under operator control unless a specific evaluation requires them. All identities are synthetic, not real inboxes. No credentials in README, commits, screenshots, or public reports. Rotate or disable evaluator access after assessment.

Submission evidence: exact deployment commit, actual minimum counts, build and audit output, E2E results, live storage/email result, and limitations. State clearly that PDF publication is blocked until a scanner is available; do not present the demo as a full production release.
