# Step 13E.3C — real Supabase storage QA

Scope: test the actual application storage adapter and then browser/API permissions in a dedicated local clone. No production files or migrations are changed. Do not use sensitive files, production credentials in source, or a public bucket. Supabase S3 access keys bypass RLS and can access all project buckets: the guard constrains this test, not the credentials. Prefer a separate free project if one is available; otherwise a dedicated QA bucket in the current project.

## Preparation (PowerShell)

Create a private bucket `buildtrack-storage-qa` in Supabase, 10 MB limit, allowed MIME types `image/png,image/jpeg,image/webp,application/pdf`. Use the S3 endpoint/region and generated S3 credentials (not API keys). Do not change the Vercel settings. In a new terminal from project root:

```powershell
Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue
$env:BUILDTRACK_STORAGE_QA = 'yes'
$env:MEDIA_S3_BUCKET = 'buildtrack-storage-qa'
$env:MEDIA_S3_REGION = 'ap-southeast-1'
$env:MEDIA_S3_FORCE_PATH_STYLE = 'true'
$env:MEDIA_S3_ENDPOINT = Read-Host 'Paste complete direct Supabase S3 endpoint'
$env:MEDIA_S3_ACCESS_KEY_ID = [System.Net.NetworkCredential]::new('',(Read-Host 'S3 Access Key ID' -AsSecureString)).Password
$env:MEDIA_S3_SECRET_ACCESS_KEY = [System.Net.NetworkCredential]::new('',(Read-Host 'S3 Secret Access Key' -AsSecureString)).Password
node --test tests/storage/storage-qa-guard.test.mjs
npx tsx scripts/storage-qa.ts
```

The probe imports the real storage adapter and creates synthetic PNG/PDF files. It tests presigned PUT, normalization, signed GET, PDF byte equality and attachment disposition, unsigned/tampered/public REST rejection, invalid files and declared size, 60-second signed GET expiration, and cleanup of only its random `qa-probe/<run UUID>/` keys. It does not need a database. It uses Node fetch, not browser CORS. Failure output omits signed URLs and credentials. If cleanup is incomplete, inspect only the printed QA prefix in Supabase dashboard, never delete the staging bucket. A terminated run may leave objects. Do not treat a probe pass as application authorization or malware scanning evidence.

## Browser QA

Stop other Next servers. Using pgAdmin Query Tool connected to `postgres`, with auto-commit, clone the original small demo database (no active connections):

```sql
CREATE DATABASE buildtrack_storage_qa TEMPLATE buildtrack_demo;
```

If it already exists, inspect it; never reset a database blindly. In the SAME terminal with QA S3 variables:

```powershell
$env:DATABASE_URL = node -e "const e=require('dotenv').parse(require('fs').readFileSync('.env'));const u=new URL(e.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(u.hostname)||u.port!=='5433'||u.pathname!=='/buildtrack_dev')throw Error('Unsafe source');u.pathname='/buildtrack_storage_qa';u.search='';u.hash='';process.stdout.write(u.href)"
node --input-type=module -e "import {assertStorageQaDatabase} from './scripts/storage-qa-guard.mjs';assertStorageQaDatabase(process.env);console.log('SAFE STORAGE QA TARGET')"
# Only after safe target confirmation
npx prisma migrate deploy --config prisma7.config.ts
npm run db:generate
node scripts/start-storage-qa.mjs
```

Open http://127.0.0.1:3200/login (not localhost:3000). Use the original SMALL demo password. The launcher fixes the auth origin, generates a QA-only auth secret and points SMTP to a dummy local address. No test emails should be requested. Restart invalidates prior QA sessions. Do not run general E2E against this clone.

- Owner: `/dashboard/media`, select Demo Residential Tower and Tower Site A, upload `.buildtrack-storage-qa/qa-photo.png`; verify it displays and survives reload. In DevTools verify actual browser PUT and completion both succeed.
- Manager: `/dashboard/finance`, select Demo Residential Tower, open Documents under **Demo pending steel invoice** (manager is recorder), upload `qa-invoice.pdf` and `qa-photo.png`. Both should become READY; open/download and verify content. Remove one and verify the ledger reflects it.
- Save only the local application content path (not the signed redirect URL) of the remaining document and a site photo. Sign out and check an anonymous GET to each content path returns 401 (no signed redirect). Sign in separately as `outside@buildtrack.example.test`, select its tenant and repeat: access denied, no redirect. Contractor must be denied the finance document and general site gallery. Use DevTools with redirect details, do not share signed URL or cookie screenshots.
- Finance Manager/Owner: independently post the draft, after all uploads are READY; verify recorder can no longer remove or upload documents. Download remains authorized. Test a pending upload if one occurs: approval must be blocked until resolved. Optional contractor: choose a currently assigned site-linked task in Daily Progress, upload a QA image and submit a report; reload and verify attached evidence.

Stop the QA server; retain the QA clone and bucket until reviewing results. Close the terminal to remove temporary credentials. Remove only QA objects using the dashboard when no longer needed; do not delete storage objects linked to records you still need. Keep test reports, signed URLs and fixture artifacts out of Git. No paid services or additional dependencies needed. Browser, real Supabase and full semantic/lint checks are local tasks, not preverified. PDF format checks do not scan for malware. Live Vercel environment and storage verification after merging remain separate tasks.
