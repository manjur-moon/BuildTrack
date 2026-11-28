# BuildTrack

**Multi-tenant Construction Project Management Platform**

BuildTrack centralizes construction planning, site operations, contractor coordination, financial control, and material inventory in a single web application. It helps project teams track work, manage resources, and maintain accountability through role-based access, approval workflows, and audit records.

[Live Demo](https://build-track-chi.vercel.app/) · [Source Code](https://github.com/manjur-moon/BuildTrack) · [Local Setup](#local-setup) · [Demo Accounts](#demo-accounts)

## Key Features

| Module | Capabilities |
| --- | --- |
| Project & Site Management | Project lifecycle, multiple construction sites, task assignments, deadlines, and progress tracking |
| Task Management | Task CRUD, Kanban drag-and-drop, dependencies, priorities, status updates, and milestones |
| Contractor Management | Contractor companies, user affiliations, project assignments, and scoped task access |
| Finance | Project budgets, budget revisions, expense recording, independent approval, void/replacement corrections, and receipt images |
| Materials & Inventory | Material catalog, site-level stock, requisitions, partial issuance, consumption, returns, and stock movement history |
| Site Progress | Daily progress reports, task-linked photo evidence, and private media gallery |
| Analytics & Reporting | Role-aware dashboards, budget utilization, project timelines, contractor outcomes, and financial reports |
| Authentication & Authorization | Invitation-based registration, email verification, password reset, organization membership, and scoped RBAC |
| Notifications & Audit | In-app notifications, read/unread state, activity history, and audited business operations |

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS |
| Backend | Next.js Route Handlers, REST APIs, Zod |
| Database | PostgreSQL, Prisma ORM 7, PostgreSQL adapter |
| Authentication | Better Auth |
| Visualization | Recharts, dnd-kit |
| Storage | Supabase S3-compatible private storage, AWS SDK, Sharp |
| Email | Nodemailer, Gmail SMTP |
| Testing | Vitest, Playwright, Node.js test runner |
| Deployment | Vercel, Neon PostgreSQL, GitHub |

Exact dependency versions are maintained in `package.json` and `package-lock.json`.

## Architecture

```mermaid
flowchart TD
    UI[Next.js / React UI] --> API[Route Handlers and Server Components]
    API --> AUTH[Better Auth and RBAC]
    AUTH --> SVC[Domain Services]
    SVC --> DB[(PostgreSQL / Neon via Prisma)]
    SVC --> MEDIA[Private Supabase Storage]
    AUTH --> MAIL[Gmail SMTP]
```

The application uses a modular, full-stack Next.js architecture. Domain services enforce business rules and authorization on the server, while Prisma migrations manage the relational schema. Organizations provide tenant boundaries; project and site assignments further restrict operational access.

### Engineering Highlights

- **Tenant isolation:** Server-side authorization scopes reads and writes to the active organization and permitted projects or sites. Hiding UI controls is not the security boundary.
- **Financial integrity:** Maker-checker approval prevents expense self-approval. Posted expenses are corrected through audited void-and-replacement workflows rather than silent edits.
- **Inventory consistency:** Transactional stock movements and material requisition workflows preserve stock balances and provide traceability.
- **Scalable listing patterns:** Server-side search, filtering, sorting, pagination, and database indexes reduce unnecessary data retrieval.
- **Secure media:** Presigned uploads, private object storage, content validation, image normalization, and short-lived authorized download URLs. PDF publication fails closed without a trusted malware scanner.
- **Authentication hardening:** Invitation-only registration, email verification, password reset with session revocation, same-origin mutation checks, and bounded JSON request validation.

## Role-Based Access

| Demo role | Example access |
| --- | --- |
| Owner | Organization administration and broad operational access |
| Administrator | Organization-wide operational management |
| Project Manager | Assigned projects, tasks, progress, and permitted expense workflows |
| Site Engineer | Assigned sites, tasks, and progress reporting |
| Finance Manager | Financial management and independent expense approval |
| Contractor | Assigned tasks and authorized progress evidence |
| Member | Basic organization access without operational grants |
| External Tenant | Separate organization used to demonstrate tenant isolation |

Access depends on effective server-side permissions and scope; role labels alone do not grant unrestricted access.

## Enterprise Demo Data

The initial submission dataset was seeded and verified on Neon PostgreSQL. All mandatory minimum record counts are satisfied within the main demonstration organization.

| Entity | Required | Verified at provisioning |
| --- | ---: | ---: |
| Projects | 10 | 12 |
| Tasks | 100 | 120 |
| Contractors | 20 | 25 |
| Expense records | 50 | 60 |
| Materials | 30 | 40 |

Additional fixtures include 24 sites, 36 milestones, 120 inventory balances, 200 receipt movements, 30 requisitions, 60 progress reports, 40 task dependencies, and 50 notifications. There are 32 synthetic user accounts across two organizations. The separate tenant is excluded from the mandatory counts. Inventory reconciliation reported zero mismatches at provisioning.

## Demo Accounts

**Live application:** [build-track-chi.vercel.app](https://build-track-chi.vercel.app/)

Eight primary accounts demonstrate the full role and tenant-access model.

| Role | Email | Live password |
| --- | --- | --- |
| Owner | `owner@buildtrack.example.test` |  |
| Administrator | `admin@buildtrack.example.test` | Provided privately |
| Project Manager | `manager@buildtrack.example.test` | 123456789000123456789000manager |
| Site Engineer | `engineer@buildtrack.example.test` | 123456789000123456789000engineer |
| Finance Manager | `finance@buildtrack.example.test` | 123456789000123456789000finance |
| Contractor | `contractor@buildtrack.example.test` | 123456789000123456789000contractor |
| Member | `member@buildtrack.example.test` | 123456789000123456789000member |
| External Tenant (Owner) | `outside@buildtrack.example.test` | 123456789000123456789000outside |

**For interviewers:** Request the private evaluator credentials from the project maintainer. Each live role has a distinct password set during cloud provisioning. Owner and External Tenant credentials are reserved for authorized evaluation of administrative and tenant-isolation workflows.

**For local evaluation:** All seeded roles use the password entered as `BUILDTRACK_DEMO_PASSWORD` during the [Local Setup](#local-setup) process. No live credentials are required to run the project locally.

The reserved `.test` addresses are pre-verified synthetic accounts and cannot receive real email. Additional contractor fixtures (`contractor-02` through `contractor-25` at the same domain) are not primary evaluator logins.

### Suggested Interview Walkthrough

1. Sign in as Administrator and explore the project portfolio and dashboard.
2. Open an active project and inspect its sites, milestones, and Kanban board.
3. Review its budget, expense records, and material requisitions; demonstrate approval controls with separate authorized accounts.
4. Compare Project Manager and Contractor access to show resource-level authorization.
5. Review progress evidence, reports, notifications, and audit history.

## Local Setup

**Prerequisites:** Node.js 24 (24.11 or newer within major version 24), npm 10+, PostgreSQL, and Git. The included local seed guard requires PostgreSQL on port `5433`.

### 1. Clone and install

```powershell
git clone https://github.com/manjur-moon/BuildTrack.git
cd BuildTrack
npm ci
Copy-Item .env.example .env
```

### 2. Configure the database and environment

Create an empty local database named `buildtrack_enterprise_demo` using pgAdmin or PostgreSQL tooling. Edit `.env` with a valid local database URL, for example:

```dotenv
DATABASE_URL="postgresql://YOUR_USER:YOUR_PASSWORD@localhost:5433/buildtrack_enterprise_demo?schema=public"
BETTER_AUTH_URL="http://localhost:3000"
```

Generate a unique authentication secret and place it in `.env` as `BETTER_AUTH_SECRET`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Keep `BUILDTRACK_BOOTSTRAP_ENABLED=no`. Configure the SMTP fields from `.env.example`; local demo login does not require actual email delivery. Real invitation/reset flows require a reachable SMTP server. Configure a dedicated private storage bucket only when testing media. Never commit `.env` or service credentials.

### 3. Migrate and seed

Run the following in PowerShell from the repository root. The seed intentionally requires an explicit local database URL rather than implicitly loading `.env`.

```powershell
Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue
$env:DATABASE_URL = node -e "const u=new URL(require('dotenv').parse(require('fs').readFileSync('.env')).DATABASE_URL);if(!['localhost','127.0.0.1'].includes(u.hostname)||u.port!=='5433'||u.pathname!=='/buildtrack_enterprise_demo')throw Error('Wrong local demo database');process.stdout.write(u.href)"
if ($LASTEXITCODE -ne 0 -or -not $env:DATABASE_URL) { throw 'Unsafe database target' }
npx prisma migrate deploy --config prisma7.config.ts
npm run db:generate
$env:BUILDTRACK_DEMO_SEED = 'yes'
$env:BUILDTRACK_DEMO_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Local demo password (16+ characters)' -AsSecureString)).Password
npx tsx scripts/seed-demo.ts --enterprise
npx tsx scripts/seed-demo.ts --enterprise --verify
npx tsx scripts/verify-release-data.ts
Remove-Item Env:BUILDTRACK_DEMO_PASSWORD
Remove-Item Env:BUILDTRACK_DEMO_SEED
```

Stop if any command fails. Seeding requires an empty database and does not overwrite existing records. The snapshot check is intended for an untouched fixture.

### 4. Start the application

```powershell
npm run dev
```

Open [http://localhost:3000/login](http://localhost:3000/login) and sign in as `owner@buildtrack.example.test` using the password entered during local seeding.

## Testing & Quality Assurance

```powershell
npm run db:validate
npm run db:generate
npm run typecheck
npm run test -- --maxWorkers=1
npm run lint -- --ignore-pattern '.buildtrack-backups/**' --ignore-pattern '.buildtrack-e2e/**' --ignore-pattern '.buildtrack-storage-qa/**'
npm run build
npm audit --omit=dev --audit-level=high
```

The project includes unit tests, isolated PostgreSQL integration tests, security regression checks, and 11 Chromium browser scenarios covering authentication, role scopes, core CRUD, Kanban, tenant isolation, financial approval, and mobile navigation. Storage and SMTP probes were also exercised against real services in dedicated QA environments. Database integration and browser tests require separate setup and explicit opt-in; follow the linked runbooks rather than running mutation tests against the live database.

## Project Structure

```text
src/
  app/           Pages, dashboards, authentication and API routes
  components/    Reusable UI and domain components
  server/        Authentication, RBAC, domain services and data access
prisma/          Schema and database migrations
scripts/         Seed, verification and QA scripts
tests/          Unit, integration and security tests
e2e/            Playwright browser tests
docs/           Architecture, API contract and operational runbooks
```

## Deployment & Documentation

The evaluation deployment uses Vercel, Neon PostgreSQL, a private Supabase bucket, and Gmail SMTP. The repository includes dedicated provisioning and verification scripts.

- [Deployment and submission runbook](docs/step14-submission.md)
- [Architecture notes](docs/ARCHITECTURE.md)
- [API contract (baseline)](docs/api/openapi.yaml)
- [Security and regression runbook](docs/step13e4-release-audit.md)
- [Playwright setup](docs/step13e3b-playwright.md)

## Release Scope

BuildTrack is an enterprise-oriented **evaluation release** using synthetic data. It is not certified for unrestricted commercial production. A live malware-scanning service has not been provisioned; PDF publication remains blocked until a trusted scanner is configured and tested. Interactive Gantt charts, historical contractor attribution, real-time push notifications, distributed rate limiting, automated abandoned-upload cleanup, and comprehensive load testing remain follow-up work. Do not upload confidential or real customer documents to the demo.
