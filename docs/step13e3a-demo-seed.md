# Step 13E.3A — local demo dataset

Use a disposable **local** PostgreSQL database `buildtrack_demo` on port 5433. Do not use Neon, the live app, buildtrack_dev, or buildtrack_auth_test. No migrations added. Do not deploy this seed or its accounts. Create the new empty database in pgAdmin with the same local role used by the project's .env, then set the process DATABASE_URL explicitly (schema=public is the only allowed query option).

PowerShell, new terminal in repository root:

```powershell
Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue
$env:DATABASE_URL = node -e "const fs=require('node:fs');const dotenv=require('dotenv');const u=new URL(dotenv.parse(fs.readFileSync('.env')).DATABASE_URL);if(!['localhost','127.0.0.1'].includes(u.hostname)||u.port!=='5433'||u.pathname!=='/buildtrack_dev')throw Error('Unsafe source database');u.pathname='/buildtrack_demo';u.search='';u.hash='';process.stdout.write(u.href)"
$env:BUILDTRACK_DEMO_SEED = 'yes'
node -e "const u=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(u.hostname)||u.port!=='5433'||u.pathname!=='/buildtrack_demo')throw Error('Wrong demo DB');console.log('SAFE DEMO TARGET')"
if ($LASTEXITCODE -ne 0) { throw "Unsafe demo target" }
npx prisma migrate deploy --config prisma7.config.ts
if ($LASTEXITCODE -ne 0) { throw "Demo migration failed" }
npm run db:generate
$env:BUILDTRACK_DEMO_PASSWORD = [System.Net.NetworkCredential]::new('',(Read-Host 'Enter unique demo-only password (16+ chars)' -AsSecureString)).Password
npx tsx scripts/seed-demo.ts
npx tsx scripts/seed-demo.ts --verify
npm run typecheck
npm run test -- tests/demo/seed-guard.test.ts
node --test tests/demo/seed.static.test.mjs
$env:BETTER_AUTH_URL = 'http://localhost:3000'
$env:BUILDTRACK_BOOTSTRAP_ENABLED = 'no'
$env:RUN_DEMO_INTEGRATION = '1'
npm run test -- tests/demo/demo.integration.test.ts
Remove-Item Env:RUN_DEMO_INTEGRATION,Env:BUILDTRACK_DEMO_PASSWORD,Env:BUILDTRACK_DEMO_SEED -ErrorAction SilentlyContinue
```

The seed uses direct transactional fixture creation, Better Auth's password hash routine, and verified synthetic credential accounts; no SMTP, external storage or public signup. The same operator-provided password is intentionally shared across eight local demo roles only. Dates are relative to the Dhaka calendar day of execution; identifiers and password salts are generated. A repeat seed refuses a populated DB; `--verify` verifies initial counts and finance totals without writing. It is not an upsert, reset, or full data-integrity audit. For a fresh identical scenario create a new empty local demo database after explicitly backing up any wanted work; no automated deletion provided. The credential integration test creates real sessions and attempts sign-out, and must be run before manual edits. It does not verify SMTP or browser behavior.

## Expected initial snapshot

Two organizations, eight users/credential accounts/members, five operational grants, three projects (two main, one outside), two sites, eight tasks (seven main, one outside), three milestones, two expenses, two materials and matching receipt movements, one pending request, two daily reports, no fake file attachments. Approved budget BDT 550000.00, posted 125000.00, remaining 425000.00. Main site cement 12 bags vs threshold 20, steel 250 kg vs threshold 50. Contractor has two assigned tasks; one blocked by unfinished predecessor. Main project manager sees six tasks; engineer five site-A tasks; finance and no-grant member see zero tasks. Owner/admin seven main tasks; outside owner one task. Initial site A has one completed task, one in progress, one review and two TODO. Seeded audit records are explicitly synthetic; service mutations are exercised by separate tests, not claimed from fixture insertion.

## Manual UI

Keep DATABASE_URL pointing to local demo DB and BETTER_AUTH_URL at localhost. Start `npm run dev`, sign in as `<role>@buildtrack.example.test`, choose the organization if prompted, verify task counts and restricted modules. Password is the one entered at seed time. `manager` owns the seeded draft; `finance` can independently approve it. No seeded user is a real email destination. Avoid email actions until a controlled test mailbox is configured. Use a separate development storage bucket before actual uploads; never use the live storage bucket for local QA. Stop the dev server and close terminal to clear all temporary env values before resuming normal local development. Do not commit secrets.

## Deferred

Playwright, live SMTP and Supabase verification, reproducible cloud showcase provisioning, malware scanning, final QA and release. No existing files changed; package.json and package-lock.json are intentionally untouched.
