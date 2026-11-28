# Step 13E.3D — Real Gmail SMTP and auth workflow QA

## Boundary
Use a fresh local PostgreSQL clone `buildtrack_email_qa` on port 5433, not Neon. Use a Gmail inbox you own and a Gmail app password for the sender (2-Step Verification required). The guard allows exactly two plus aliases of that inbox for the current run, requires STARTTLS, rejects production and other database targets, and validates that mailed links target `http://127.0.0.1:3300`. Storage is deliberately disabled by the launcher. Normal application delivery is unchanged when `BUILDTRACK_EMAIL_QA` is unset. Do not deploy that flag. This is real Gmail delivery from local Next.js, not proof of delivery from Vercel.

## Set up
Stop other Next.js servers; close connections to `buildtrack_demo`. From pgAdmin Query Tool connected to `postgres`, with autocommit enabled, execute `CREATE DATABASE buildtrack_email_qa TEMPLATE buildtrack_demo;` once. If the target already exists, inspect it; never reset an unknown database. Use the original small demo owner password.

In PowerShell at repo root:

```powershell
Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue
$env:DATABASE_URL = node -e "const e=require('dotenv').parse(require('fs').readFileSync('.env'));const u=new URL(e.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(u.hostname)||u.port!=='5433'||u.pathname!=='/buildtrack_dev')throw Error('Unsafe source');u.pathname='/buildtrack_email_qa';u.search='';u.hash='';process.stdout.write(u.href)"
$env:BUILDTRACK_EMAIL_QA = 'yes'
$env:BETTER_AUTH_URL = 'http://127.0.0.1:3300'
$env:BUILDTRACK_BOOTSTRAP_ENABLED = 'no'
$env:BUILDTRACK_EMAIL_QA_RUN = 'btqa-' + [guid]::NewGuid().ToString('N').Substring(0,12)
$env:BUILDTRACK_EMAIL_QA_INBOX = (Read-Host 'Your own base Gmail inbox').Trim().ToLowerInvariant()
$env:SMTP_HOST = 'smtp.gmail.com'
$env:SMTP_PORT = '587'
$env:SMTP_SECURE = 'false'
$env:SMTP_USER = (Read-Host 'Gmail SMTP sender').Trim().ToLowerInvariant()
$env:SMTP_FROM = $env:SMTP_USER
$env:SMTP_PASSWORD = ([System.Net.NetworkCredential]::new('', (Read-Host 'Google app password' -AsSecureString)).Password) -replace '\s',''
node --input-type=module -e "import {assertEmailQa} from './src/server/auth/email-qa-guard.mjs';assertEmailQa(process.env);console.log('SAFE EMAIL QA TARGET')"
```

Stop if the guard fails. Run `npx prisma migrate deploy --config prisma7.config.ts`, `npm run db:generate`, `node --test tests/auth/email-qa-guard.test.mjs`, `npm run typecheck`, `npx tsx scripts/email-qa-probe.ts`. Confirm the probe subject in Gmail (Inbox, All Mail or Spam). `node scripts/start-email-qa.mjs` launches loopback port 3300 with a fresh secret; do not restart until verification and reset links are used. Note the two printed aliases. For the expiry fixture, a second terminal needs the same environment variables and run ID; easiest is to open a child PowerShell before launching the server (`Start-Process powershell -ArgumentList '-NoExit'`), then keep that child terminal for the fixture. Never print or share SMTP credentials, session cookies, invitation proof, reset links, or unredacted logs. The app server may log URL query strings in development.

## Manual workflow
1. Sign in to `http://127.0.0.1:3300/login` as `owner@buildtrack.example.test` with original small seed password. Open `/account`; send invitation to the primary alias. Confirm actual arrival.
2. In a separate browser profile/incognito (no extensions), open invitation link on the same computer, register with a fresh 12+ character password. Before opening the verification email, verify login fails. Open verification link, then login and accept invitation using original registration completion link (`/accept-invitation?id=...`). `/account` must show verified email and demo organization member; no owner permissions. Reusing original registration link with a submission must fail. Ordinary members may see limited dashboard; that's expected.
3. Logout the test invitee, use `/forgot-password` with primary alias. Confirm email arrival and reset to a different 12+ character password. In a fresh session, verify old password fails and new password works. Reopen used reset link and attempt a different password; must fail. Use no more than three sign-in attempts per 10 seconds; if rate limited wait for the rate limit window before trying again. A generic forgot-password success message is not proof of delivery.
4. Owner sends an invitation to the expired alias. Confirm email arrival without registering. In the child PowerShell with identical QA env run `npx tsx scripts/email-qa-expire-invitation.ts`. This modifies only the single registration proof of the unregistered expired alias in the demo organization; the invitation itself remains pending. Open the original link and submit registration: must fail. This checks expired invitation proof, not expired Better Auth reset token. Reset token replay and invalid link checks are separate. No token lifetime or auth rate limit is changed.
5. Verify the normal smoke/regression suite, lint and build. Stop both QA terminals and remove temporary credentials by closing them; do not add the flag/credentials to .env or Vercel. Do not share reset or verification links. If using an app password dedicated to this QA, revoke it after finishing, not the live sender credential. Retain the isolated clone until acceptance; no destructive cleanup is automatic.

## Release status
Real SMTP acceptance, inbox delivery, actual browser auth and database verification must be run locally. A separate deployed-runtime check is needed for Vercel SMTP. PDF malware scanning, permanent S3 checksum compatibility, enterprise cloud seed and final security acceptance are separate tasks. Expired reset/verification token timing, session revocation on reset and mail failure recovery are not established by this patch.
