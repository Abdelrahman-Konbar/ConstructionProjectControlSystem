# Deployment readiness — 2026-11-29

This is an inspection record, not an authorization to apply migrations or an assertion that production has been deployed.

## Repository and hosting discovery

- Git remote: `https://github.com/Abdelrahman-Konbar/ConstructionProjectControlSystem.git`; local branch `main` and remote `main` pointed to `ed015a0940ad6c0bb21d1dac52332075d63e8d2a` when inspected.
- GitHub reports successful Vercel statuses for projects named `construction-project-control-system` and `construction-project-control-system-xnis`. Project settings, production branches, frontend/API mapping, and automatic promotion could not be inspected: the local Vercel CLI is logged out.
- The GitHub homepage `https://construction-project-control-system.vercel.app` returned a Nest-style 404 at `/`; `/api/v1/health` returned HTTP 200 with an API health response. This does not establish that the frontend or the intended production API is correctly deployed. The Vercel response does not by itself establish the API's underlying hosting configuration.
- The frontend uses `VITE_API_BASE_URL` when provided, otherwise `/api/v1` in production. Actual Vercel environment settings, routing, SPA fallback and CORS remain unverified.

## Database

- The developer's local backend environment references Neon. A read-only Prisma migration status and schema comparison against that configured database reported the migrations applied and no schema difference. The actual deployed API's database identity was not established; do not equate these two observations.
- Five local Prisma migrations were present during inspection. No migration, seed, reset or data modification was performed against the configured external database.
- Before any migration: identify the actual target and environment without revealing its URL; verify a restorable backup with the database owner; review every pending SQL statement; and obtain explicit authorization. Use `prisma migrate deploy` only after those steps. Never use `migrate reset` or demo seeds against the external database.

## Verification performed

- Frontend TypeScript and production build passed; backend TypeScript passed.
- Backend production build, including Prisma generation, passed in an isolated temporary copy using the existing frozen lockfile. This avoided replacing a Prisma DLL locked by the running Windows development server.
- Backend unit suite: 19 passed, 15 integration tests skipped by the unit command. The 15 PostgreSQL integration tests passed separately against the dedicated local integration database, not Neon.
- GitHub credentials were available to local Git; Vercel authentication was not available. Nothing was committed, pushed or deployed during this verification.

## Publication safety

- Local environment files, storage, research output, and the original historical report containing demo credentials are ignored. A sanitized historical-report copy is provided for documentation links; the original remains local.
- The legacy seed requires explicit opt-in, an externally supplied password, and a loopback PostgreSQL target. It no longer prints the demo password. Credentials in existing Git history remain in history and should be rotated wherever still used.
- The project has uncommitted source, test, documentation and synthetic screenshot assets. Review these and any research material before staging; do not publish private participant records or secrets.

## Required next steps

1. Authenticate the Vercel CLI locally and identify the existing frontend and API projects. Do not paste tokens into chat or repository files.
2. Inspect project-to-repository mappings, production branches, root/build/output settings, deployment protection, environment variable names and target domains. Establish a preview deployment that does not auto-promote or alter production.
3. Confirm the deployed API target, CORS, production database identity, schema status and backup/recovery readiness. Apply no production migration without separate explicit approval.
4. Review and stage legitimate changes, perform a final secret scan, then publish the intended branch only when its deployment behavior is understood. Do not force-push.
5. Verify preview UI, authentication, API connectivity and safe read-only workflows. Promote only under the user's existing deployment authorization after preview succeeds; never use destructive business transactions for live verification.

Until these steps are complete, the deployment is **blocked**, not verified.

## Follow-up infrastructure inspection

- Vercel CLI authentication is now available. Both projects are connected to the same GitHub repository and use `main` as their production branch.
- The NestJS API project is `construction-project-control-system`, root `apps/api`; the Vite frontend project is `construction-project-control-system-xnis`, root `.`. Both use Node.js 24.x.
- `https://construction-project-control-system-sooty.vercel.app/` returned HTTP 200, as did the API health endpoint at `https://construction-project-control-system.vercel.app/api/v1/health`. These checks do not verify login or business workflows.
- The backend's `DATABASE_URL` and `DIRECT_URL` are each a single environment-variable entry targeting both Production and Preview. No independent preview database is configured in the inspected list. The production frontend API variable is not configured for Preview.
- Pushing a non-production branch can create a Vercel preview automatically. Do not expose a preview backend backed by the shared production database for functional testing. Configure a separate, appropriately initialized preview database and preview-only URLs before triggering that deployment. See [Vercel environment documentation](https://vercel.com/docs/environment-variables).
- The actual deployed database provider and schema have not been independently established. A Neon connection in local configuration does not establish that the live API uses that same database.
- Vercel classifies the database variables as secrets and does not permit pulling their values into the CLI, so the deployed database identity could not be compared with the local connection. The owner confirmed no separate preview database is currently available.
- A headless Chromium read-only check loaded the deployed frontend and reached `/login` with no uncaught page errors. A production frontend-origin CORS preflight to the API succeeded. Login and authenticated workflows were not tested.
- A local `release/masar-preview-20261129` branch and release commit have been prepared. The branch has not been pushed: a push can trigger a preview backend using the shared database before an isolated target exists. No preview or production deployment was initiated.

## Preview configuration follow-up

- The owner reports creating the isolated Neon project `masar-preview` and setting preview-only `DATABASE_URL` and `DIRECT_URL` entries. Vercel's environment list confirms separate Production and Preview entries for both names.
- Both values are Vercel Secrets. `vercel env run` reports that secret values cannot be pulled, so their actual endpoints and project identity remain unverified; separate entries alone do not prove isolation. No database write or deployment was attempted.
- The frontend still lists `VITE_API_BASE_URL` for Production only. Backend `FRONTEND_URL`, `JWT_SECRET`, and `JWT_REFRESH_SECRET` remain shared Production/Preview entries. Their values and preview CORS behavior are not verified. Preview-specific configuration requires the isolated database to be verified and the preview endpoints determined.
- Release branch HEAD at this check: `00004a957f83d9ccea15471cb5bf131ac1840015`, local only. The original release commit remains intact; this follow-up is an uncommitted documentation update.

## Verified Neon preview connections

- `.env.masar-preview.local` is ignored by Git. Without logging connection strings, read-only SQL on both supplied URLs returned Neon project ID `green-math-82269654`; both use the same branch and database. The project is different from the project configured in the existing local API environment.
- The production Vercel database secret cannot be read back, and the owner could not confirm that its target is the existing local API database. Accordingly, separation from the actual deployed production database is not yet independently verified.
- The verified Preview database had zero public tables at inspection; Prisma reported pending migrations. Five local migration files contain no obvious standalone destructive statements in a preliminary scan. No migration was applied.
- Preview JWT secrets were not added: Vercel refused branch-scoped entries because the release branch has not been pushed. The branch must not be pushed until the database target safety condition is satisfied, because a push can automatically trigger preview deployment.
- Frontend preview API configuration and preview CORS remain outstanding. No Vercel database secret was changed, no data was written, and no deployment was created during this verification.

## Preview preparation after production candidate identification

- The owner identified `rough-flower-30099666` as the original Neon production candidate. The hidden Vercel Production connection has not been independently retrieved or altered.
- Rechecked the Neon project ID on both preview connections, rotated the preview account password, verified the new connections and updated only the two Preview database secrets in Vercel from the verified local values. The ignored local rotation recovery file was retained.
- The Prisma migration deployment was guarded by SQL checks requiring both connections to match `green-math-82269654`, the same branch and database, and an initially empty public schema. All five migrations applied successfully to that isolated preview target.
- Temporary branch-specific `git.deploymentEnabled` rules have been added to the frontend and API configuration so the release branch can be pushed without starting a deployment while preview-specific JWT and CORS settings are prepared. These rules do not target `main`.

## Preview deployment and verification

- The guarded release branch was pushed, branch-specific Preview JWT secrets and API/CORS settings were configured, and the temporary deployment guards were subsequently removed. The current deployed code commit is `fcfc3dd` on `release/masar-preview-20261129`; `main` was not changed.
- Preview frontend: `https://construction-project-control-git-1d9edd-abdelrahmankonbar-5968.vercel.app`; Preview API: `https://construction-project-control-git-4af581-abdelrahmankonbar-5968.vercel.app`. Vercel Authentication protects these deployments. Temporary automation bypass secrets were created for testing and revoked afterward.
- Fixed a real frontend deep-link 404 by adding an SPA fallback. Chromium loaded `/login` and reached Dashboard using a synthetic preview account; the test used Vercel protection bypass, not a normal unaided browser session.
- Prisma reports all five migrations applied and the Preview schema up to date. Synthetic seeding exceeded the 120-second process timeout, so full seed completion is unverified; read-only checks confirmed synthetic projects, users, requests, RFQs, POs, receipts, expenses, subcontractor and progress records.
- Real Preview HTTP calls completed a synthetic material request submission and approval, RFQ issuance, two quotations, comparison, award, PO creation, approval and issue, and partial/final receiving. A separate synthetic expense was created, submitted, approved and posted. The PO reached `RECEIVED` and the expense `POSTED`.
- After those transactions, Dashboard and Reports agreed on company actual and committed values, and the populated project's cost control matched those transaction totals. The company budget aggregates two projects, while the project's budget is scoped to one project.
- Preview document storage is explicitly local and ephemeral under `/tmp`; it is not suitable for durable files. Preview access and cross-origin behavior without the automation bypass have not been verified. Production database identity remains unverified and no production migration, seed, push to `main` or promotion occurred.
- Synthetic account credentials are kept in an ignored local file. The rotated preview connection file and an ignored recovery copy remain local and must never be published.

## Cloud Preview acceptance — 2026-11-30

- Five real Chromium scenarios passed against the Vercel branch deployments: full procurement and expense flows in Arabic and English, plus project switching and refresh. The test runner used temporary Vercel automation bypasses, separate from MASAR login; those bypasses are revoked after the run. An unaided Vercel-protected browser session and its cross-origin access remain unverified.
- Two additional cloud Chromium scenarios passed: restricted actions were rejected for a site engineer, and direct URL/API attempts to access an unassigned project were denied.
- Preview seed preparation previously exceeded a 120-second wrapper timeout. The expected connected story was found in the database. The seed now accepts an explicit `MASAR_PREVIEW_SEED_PROJECT=green-math-82269654` opt-in, requires a Neon endpoint, and verifies the project ID using SQL before any writes. Two runs completed successfully without a reset; one approved foundation request, one comparison RFQ with two quotes, one posted seed expense, one subcontract and one progress record remained, with two demo projects and seven role accounts.
- For a repeat run, set `MASAR_DEMO_DATABASE_URL` to the verified preview direct URL and `MASAR_DEMO_USER_PASSWORD` to the locally stored preview account password, set the explicit `MASAR_PREVIEW_SEED_PROJECT` above, and run `corepack pnpm --filter @construction-control/api exec tsx prisma/demo-seed.ts`. Do not print or commit either secret. Existing seed logic deliberately aborts if its transactional story is partially present without the posted expense; automatic recovery of that interrupted state is not implemented.
- Vercel's ephemeral local filesystem is not durable storage. Uploads now reject with HTTP 503 on Vercel rather than falsely reporting persistent success; production-grade document storage and version downloads remain a release dependency.
- Local checks: frontend TypeScript and build passed; backend TypeScript and a backend build in an isolated copy passed; 20 unit and 15 isolated PostgreSQL integration tests passed. The normal Windows backend build hit a Prisma DLL lock held by another process; the isolated build used the changed source and succeeded.
- Production database identity, backup and migration status remain unverified. Production migration requires an identified target, reviewed migration plan, a verified recovery backup and separate explicit approval. No production migration, seed or deployment was performed.
- A production-dependency audit initially found three high and one moderate advisories. Workspace overrides update `multer`, `effect` and `js-yaml` to patched versions; the frozen install, backend build and all 35 backend tests, including 15 isolated PostgreSQL tests, passed with these versions. One high advisory remains for `deepmerge-ts` via Prisma configuration; its fix requires a major-version override and has not been applied without compatibility review. Audit severity is not proof of an exploitable application path.
- The tested serverless upload rejection was verified against the deployed Preview with an authenticated synthetic account: HTTP 503 and a persistent-storage-unavailable message. This deliberately leaves document upload out of the working Preview scope until a persistent provider is configured.
- Smallest durable-storage path: implement the existing `DocumentStorageProvider` contract with a private object-storage bucket, unique company-scoped object keys and authenticated server-side reads/writes; retain each document version's key in PostgreSQL. Configure bucket, region/endpoint and least-privilege credentials separately for Preview and Production, then test upload/download, version access, tenant/project authorization and object survival across independent serverless instances. No object-storage provider or credentials have been configured or verified.
- The Preview seed's project opt-in was tested negatively: an incorrect project identifier was rejected before database writes. Seed repeatability was verified for a complete baseline; recovery from an interrupted, incomplete transaction story remains a known limitation.
- After dependency overrides were deployed at functional commit `6931b80`, all seven cloud Chromium scenarios passed again. Both temporary automation bypasses were revoked. The remaining high `deepmerge-ts` advisory, persistent document storage and ordinary protected-session access are open acceptance concerns; no production promotion is authorized by these test results.

## Private document storage and advisory remediation

- A private Vercel Blob store named `masar-preview-documents` was created and connected only to the backend Preview environment. Production storage was not created or changed. The application supports private server-side upload and download with company/project-scoped keys; browser clients never receive Blob credentials or public document URLs.
- Uploads are limited to 4 MiB and supported file signatures. Downloads check the authenticated document's tenant and project, use attachment/no-store headers, and retain individual version keys. Client-supplied metadata keys are replaced with server-generated metadata-only keys.
- `@prisma/config` uses `deepmerge-ts` while merging Prisma configuration, not in the application's normal HTTP request handlers. GHSA-ggr8-5vv4-36mx requires recursive object graphs; no route feeding untrusted request data into that Prisma configuration merge was identified. A scoped override to 8.0.2 addresses the advisory, with Prisma generation, validation, isolated migration deploy, build and backend tests checked. This major-version override remains a maintenance item to remove when upgrading to a compatible supported Prisma release.
- `pnpm audit --prod` reported zero advisories after also updating the vulnerable `zod` transitive dependency. Current storage and workflow results must still be verified against the deployed Preview before claiming cloud acceptance.
- Actual Preview verification uploaded a synthetic file and a second version to the private Blob store, then downloaded both from a separate Vercel deployment and matched the bytes. Upload/download of an unassigned project and a forged metadata storage key were rejected; a disallowed file type returned HTTP 400. A Vercel automation bypass was used for these tests and revoked afterward.
- Vercel's OPTIONS-only allowlist now permits `/api/v1/` preflight while normal protected requests remain behind Vercel Authentication. Preview API calls, refresh and document downloads include credentials so an authorized browser can send the Vercel session; normal user-session and cross-site cookie behavior still require human verification.
- Cloud regression on the private-storage deployment: 8 Chromium scenarios passed with Vercel automation bypass, including both procurement and expense workflows in Arabic/English, role restrictions, project switching, and document upload/version/download. A separate Chromium check verified MASAR session persistence and refresh. Other-tenant document metadata and both download routes returned 404; an oversized upload returned 413. The owner reached the protected frontend normally, but initially reported a MASAR login/data error; resolution in an ordinary browser session remains unverified.
