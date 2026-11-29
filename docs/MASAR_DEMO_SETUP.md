# MASAR isolated demo setup — work in progress

This setup creates synthetic, connected demonstration records. The browser suite exercises procurement and expense workflows in Arabic and English and tests two-step approval, but complete action-level module coverage remains to be verified. This is not a production deployment.

The demo uses Docker PostgreSQL on `127.0.0.1:55440`, database `masar_demo`. Integration tests use a different database on port 55439. Do not point these commands at Neon or a customer database.

In a PowerShell session, choose demo-only values without reusing production credentials:

```powershell
$env:MASAR_DEMO_DB_PASSWORD = '<your-local-demo-db-password>'
$env:MASAR_DEMO_USER_PASSWORD = '<your-local-demo-user-password-at-least-12-characters>'
$env:MASAR_DEMO_DATABASE_URL = "postgresql://masar_demo:$($env:MASAR_DEMO_DB_PASSWORD)@127.0.0.1:55440/masar_demo?schema=public"
docker compose -p masar-demo -f docker-compose.demo.yml up -d --wait
$env:DATABASE_URL = $env:MASAR_DEMO_DATABASE_URL
$env:DIRECT_URL = $env:MASAR_DEMO_DATABASE_URL
corepack pnpm --filter @construction-control/api exec prisma migrate deploy --schema prisma/schema.prisma
corepack pnpm --filter @construction-control/api exec tsx prisma/demo-seed.ts
```

Use URL-safe password characters or percent-encode them in the URL. Verify the Prisma output names `masar_demo` on `127.0.0.1:55440` before continuing. The demo seed itself refuses other hosts, ports and database names. Compose initialization passwords apply only when the new database is created; changing the environment value later does not change an existing database password.

In the same backend shell, set demo-only JWT secrets, `NODE_ENV=development`, `PORT=5000`, `FRONTEND_URL=http://localhost:8443`, retain the demo database variables, and run `corepack pnpm api:dev`. In a separate shell run `corepack pnpm dev`. Do not run a demo backend alongside another service on port 5000.

Alternatively, after setting the three `MASAR_DEMO_*` values above, choose two different demo-only values for `$env:JWT_SECRET` and `$env:JWT_REFRESH_SECRET`, then run `corepack pnpm demo:start`. This prepares the demo database and starts both services together. Open `http://localhost:8443`; the API is `http://localhost:5000/api/v1`. Stop the command with Ctrl+C before restarting it or running a backend build on Windows.

Synthetic accounts use `admin@masar-demo.test`, `project_manager@masar-demo.test`, `site_engineer@masar-demo.test`, `procurement@masar-demo.test`, `finance@masar-demo.test`, `quantity_surveyor@masar-demo.test`, and `storekeeper@masar-demo.test`. Their password is the local value provided in `MASAR_DEMO_USER_PASSWORD`; it is never printed by the demo seed. These accounts and this database are for local demonstration only.

The admin account may instead have a separately reset password. Once changed, `demo:start` preserves it; the other accounts continue to use `MASAR_DEMO_USER_PASSWORD`. A demo database reset deletes the demo accounts and recreates the admin with `MASAR_DEMO_USER_PASSWORD`, so an older separately saved admin password no longer applies after a reset. On Windows, a separately generated password can be stored using `ConvertFrom-SecureString` and retrieved by the same Windows user on the same machine; keep that encrypted file private.

The seed creates two assigned projects plus one deliberately unassigned project for authorization checks, members, sites, BOQ items, cost codes, budgets and suppliers. It uses the normal domain services to create three requests in different states, two RFQs with four quotations, one awarded order with two posted receipts, an approved expense and a posted expense, with approval and audit history. Browser tests create separate additional transactions. The seeded order total is SAR 11,000; accepted deliveries total 40 units. The posted expense is SAR 3,200 plus SAR 480 tax. These figures are synthetic examples, not accounting guidance.

To prepare the database from a configured shell use `corepack pnpm demo:prepare`. To reset **only** this disposable Compose project and its volumes, set `MASAR_CONFIRM_DEMO_RESET=masar-demo-only` in that shell and run `corepack pnpm demo:reset`. This irreversibly removes the local demo database and recreates its synthetic base data; it does not target the integration database or Neon. Because the command runs in a child shell, set `DATABASE_URL` and `DIRECT_URL` explicitly in the backend shell afterward.

For browser checks, install Chromium with `corepack pnpm exec playwright install chromium`, start the demo API and frontend, set `MASAR_DEMO_E2E=1` and `MASAR_DEMO_USER_PASSWORD` in the test shell, then run `corepack pnpm test:e2e`. Tests create additional demo transactions and can be rerun; use the guarded reset when a clean demonstration is required.

Suggested ten-minute walkthrough, starting immediately after a clean reset:

1. **Project manager** (`project_manager@masar-demo.test`): open Dashboard → Projects → Demo residential project → BOQ and Budget & Cost. The seeded project budget is SAR 100,000.
2. Open Material Requests: show the approved concrete package, the pending reinforcement request and the masonry draft. Open Approvals for the retained decisions.
3. **Procurement** (`procurement@masar-demo.test`): open RFQs and the electrical-cable comparison with two supplier quotes. Show the separate awarded concrete RFQ and its purchase order.
4. Open Purchase Orders and Goods Receiving: the seeded concrete order is SAR 11,000 and has two posted deliveries totaling 40 m³. On a clean reset, the project's posted actual is SAR 14,680: SAR 11,000 accepted materials plus SAR 3,680 posted equipment expense including tax. The approved transport expense is not yet posted and is excluded.
5. For a live action, **site engineer** (`site_engineer@masar-demo.test`) creates a cost-coded request; the project manager approves it. Procurement can then create an RFQ and invite the demo suppliers. **Storekeeper** (`storekeeper@masar-demo.test`) records receipts after PO issuance; **finance** (`finance@masar-demo.test`) posts approved expenses. Review the resulting values in Budget & Cost, Dashboard and Reports.

Optional guided checks: an admin can upload and download a small synthetic document and upload a new version, and can create a subcontractor or progress measurement. The demo seed now includes one named subcontractor/contract, a BOQ-linked progress measurement and a local synthetic document. The seed was run twice and checked for duplicates in the existing isolated demo; recreation after a clean reset has not been verified in this sprint. The progress form does not link a new update to a BOQ activity; subcontract lifecycle and document version-history UI are not verified end to end. Additional records created during QA are not base-seed fixtures and will disappear after a reset. Do not present these secondary workflows as complete.

Use the demo-only password configured in the environment. These totals describe the freshly reset seed; any completed walkthrough or browser test changes them. For recovery, stop the application, use the guarded `corepack pnpm demo:reset` procedure above, then restart with `corepack pnpm demo:start`. The reset deletes **only** the disposable demo Compose database and its contents.

The automated browser suite exercised procurement and expense scenarios in Arabic and English, an unassigned-project denial, and a separate two-stage PO approval on 2026-11-29. Three consecutive 10-test runs passed from clean demo databases. Route rendering was checked in both languages; complete action-level and visual coverage remains unverified. Demo values use provisional financial rules, not accounting guidance.
