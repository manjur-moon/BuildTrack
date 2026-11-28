# BuildTrack — Construction Management Platform

BuildTrack is a multi-tenant construction operations application for managing projects, sites, tasks, contractors, budgets, expenses, materials, milestones and site progress. It includes role-scoped dashboards, Kanban, reports, notifications and audit history.

- Repository: https://github.com/manjur-moon/BuildTrack
- Demo URL: https://build-track-chi.vercel.app/ (submission deployment must be verified by the operator)
- Status: synthetic evaluation/demo release; not approved for real customer data until outstanding security and operational gates are closed.

## Technology

Next.js (App Router), React, TypeScript, Tailwind CSS, PostgreSQL, Prisma 7 with the PostgreSQL adapter, Better Auth, Supabase S3-compatible private storage, Gmail SMTP, Vitest and Playwright. See `package.json` and `package-lock.json` for the exact installed versions. Node 24 and npm 10+ are required by the project.

## Functional scope

| Area | Capabilities |
| --- | --- |
| Construction | Projects, sites, task CRUD, assignment, Kanban, dependencies, milestones, progress reports |
| Contractors | Company management, affiliations, project assignments, scoped evidence submission |
| Finance | Budgets and revisions, expense drafts, independent posting, void/replacement corrections, receipt images |
| Inventory | Catalog, site stock, requisitions, issues, consumption, returns and stock movements |
| Access | Invitation-only signup, email verification, password reset, organization membership and scoped RBAC |
| Reporting | Role-aware analytics, reports, notifications and audit records |
| Storage | Private presigned uploads, image validation/normalization, authorized short-lived reads; PDFs require a trusted malware scanner |

## Local installation (Windows PowerShell)

1. Clone the repository and enter its directory. Install Node.js 24 and PostgreSQL. Create an empty local `buildtrack_enterprise_demo` database on port 5433 (or `buildtrack_demo` for the smaller QA dataset). Use an authorized local database role.
2. Run `npm ci`. Copy `.env.example` to `.env`, and set your local database URL, a unique random Better Auth secret, local auth URL, and SMTP settings. Never commit `.env`. For local demo login only, a valid dummy SMTP host can be used; actual email workflows require a reachable mail service. Set storage variables only when testing media with a dedicated private bucket. Do not set `NODE_ENV` explicitly.
3. In the same shell, set `DATABASE_URL` explicitly to the local demo database (the seed does not load `.env`), and confirm the host/port/database before continuing. Run:

```powershell
npx prisma migrate deploy --config prisma7.config.ts
npm run db:generate
$env:BUILDTRACK_DEMO_SEED = "yes"
$env:BUILDTRACK_DEMO_PASSWORD = [System.Net.NetworkCredential]::new("", (Read-Host "Unique local demo password (16+ characters)" -AsSecureString)).Password
npx tsx scripts/seed-demo.ts --enterprise
npx tsx scripts/seed-demo.ts --enterprise --verify
npx tsx scripts/verify-release-data.ts
Remove-Item Env:BUILDTRACK_DEMO_PASSWORD
Remove-Item Env:BUILDTRACK_DEMO_SEED
npm run dev
```

For the small dataset omit `--enterprise` and use `buildtrack_demo` instead; the release count verifier is for enterprise/submission only. Open http://localhost:3000/login. The local seeded owner is `owner@buildtrack.example.test`; use the local password entered during seeding. Other local roles are `admin`, `manager`, `engineer`, `finance`, `contractor`, `member`, `outside` at the same domain. These are synthetic, already-verified addresses, not real email inboxes.

## Evaluation data

The enterprise fixture targets the following counts **inside the main organization**. The foreign tenant is additional. Run `scripts/verify-release-data.ts` to verify actual records; the initial snapshot verifier requires an untouched fixture.

| Entity | Minimum | Initial target |
| --- | ---: | ---: |
| Projects | 10 | 12 |
| Tasks | 100 | 120 |
| Contractor companies | 20 | 25 |
| Expenses | 50 | 60 |
| Materials | 30 | 40 |

Other initial fixtures include 24 sites, 36 milestones, 120 stock balances, 200 receipt movements, 30 requisitions, 60 progress reports and 40 task dependencies. All data and historical audit examples are synthetic. Inventory balances reconcile; initial movements are receipts rather than a full issuance history.

## Testing

```powershell
npm run db:validate
npm run db:generate
npm run typecheck
npm run test -- --maxWorkers=1
$files = Get-ChildItem tests -Recurse -Filter '*.test.mjs' | ForEach-Object FullName
node --test $files
npm run lint -- --ignore-pattern ".buildtrack-backups/**" --ignore-pattern ".buildtrack-e2e/**" --ignore-pattern ".buildtrack-storage-qa/**"
npm run build
npm audit --omit=dev --audit-level=high
npm audit --audit-level=high
```

Database integration tests require explicit isolated local opt-ins; see `docs/step13e4-release-audit.md`. Browser tests use a disposable `buildtrack_e2e` clone; see `docs/step13e3b-playwright.md`. Email and storage QA must use their dedicated environments. Do not run local mutation tests against the cloud submission database. A public `/api/v1/health` response checks liveness only, not database readiness.

## Cloud deployment and credentials

See [deployment runbook](docs/step14-submission.md). Use a dedicated fresh Neon database, a private storage bucket, HTTPS and distinct role passwords. Share only evaluator credentials through a private channel; never publish secrets, database URLs, session cookies, signed file URLs or real customer data. Seed accounts use reserved `.test` addresses and cannot receive actual reset or verification emails. Test actual email delivery using separately invited addresses you control.

## Release limitations

- PDF publication is fail-closed until a trusted scanner is configured and tested; image receipts remain available. No real scanner deployment is included.
- The deployment runbook requires live database/count, login, authorization, email, storage and rollback verification. Do not imply these have passed just because the scripts are present.
- Distributed rate limiting, automated abandoned upload cleanup, storage quotas, load testing and comprehensive browser matrix remain production-hardening work.
- This is a synthetic evaluation environment, not a production security certification. Do not upload confidential documents or real employee/customer information.

## Technical references

- `docs/ARCHITECTURE.md` — architecture and schema design history
- `docs/api/openapi.yaml` — baseline API contract; implementation may contain later endpoints
- `docs/step13e4-release-audit.md` — security hardening and regression runbook
- `docs/step14-submission.md` — deployment, evaluation and rollback checklist
