# MASAR MVP completion ledger

This ledger records evidence for the current sprint. Historical reports are not treated as current verification.

## MVP acceptance

- [ ] Authentication, project selection and authorized project creation work in a browser.
- [ ] BOQ, budgets and costs are usable with correct project scope.
- [ ] Material request → approval → RFQ → quotation → comparison → award → PO → approval → issue → partial/final receipt works in a browser.
- [ ] Expense → approval → posting updates costs in the browser.
- [ ] Dashboard, cost control and reports reconcile on an agreed financial basis.
- [ ] Documents and audit history respect tenant, project and role permissions.
- [ ] Negative authenticated HTTP and concurrency tests pass against isolated PostgreSQL.
- [ ] Arabic RTL and English LTR critical workflows verified in a browser.
- [ ] Isolated demo database and repeatable startup verified; no connection to existing Neon or test databases.
- [ ] Pilot: session, storage, backup, monitoring, deployment, recovery and financial policy gates verified.

## Scope

Essential: projects, BOQ/budget/costs, request/approval, RFQ/quotes/award, PO/receipts, expense, essential roles and audit. Supporting analytics and secondary convenience features are nonblocking unless they interfere with core tasks. Full ERP and accounting/payables are outside MVP.

## Earlier checkpoint (superseded by the browser-demo checkpoint below)

- Existing uncommitted user work is preserved; do not reset or reseed Neon.
- Current baseline requires fresh build, unit, PostgreSQL and browser verification.
- Historical integration tests require opt-in `MASAR_LOCAL_INTEGRATION_TEST=1` and connect only to the isolated loopback test database.
- No evidence yet establishes a complete browser-tested workflow or pilot security/financial/operational gates.
- The 35% historical interaction-reduction claim remains unverified.

## Sprint checkpoint — 2026-11-29

- PASS: frontend `corepack pnpm exec tsc --noEmit` and `corepack pnpm build`.
- PASS: backend build / Prisma generation, Prisma validate, 18 unit tests.
- PASS: 15 opt-in real PostgreSQL integration tests against the dedicated `masar_integration_test` Docker database; includes concurrent PO submissions and approval-policy isolation.
- FIXED: new PO approval workflows are keyed by their role sequence; submitting a high-value PO no longer mutates the steps of an unrelated low-value pending PO. PO creation locks its awarded RFQ, and submission locks its PO before checking state.
- PASS: dedicated `masar_demo` Docker database on loopback port 55440; five existing migrations deployed there; guarded synthetic base seed executed twice. Demo and integration databases are separate. No Neon records changed. Setup: `docs/MASAR_DEMO_SETUP.md`.
- FIXED: removed hard-coded prefilled email/password from the login screen; the form now uses browser autocomplete and required fields.
- NOT VERIFIED: browser execution; no Playwright executable was found. No real browser E2E success is claimed.
- NOT VERIFIED: complete procurement and expense demo flows, role-by-role HTTP authorization, financial reconciliation and accounting policy.
- BLOCKER: demo seed currently contains only synthetic users, projects, sites, BOQ, budget and suppliers. It does not yet populate the connected procurement/approval/receipt/expense story or prove client presentation readiness.
- BLOCKER: existing pending approvals created using the former shared workflow may already have incorrect step sequences; no historical records were changed. Inspect and reconcile explicitly before pilot use.
- BLOCKER: broader authorization, quote/RFQ lifecycle races, financial number arithmetic, unbudgeted codes, VAT and storage/operational gates remain open.

## Resume order

### Browser-demo checkpoint — 2026-11-29

- PASS: Playwright Test and Chromium installed; four Chromium tests passed after the isolated demo reset and again after the dashboard alert change. The later run completed in 28.1 seconds.
- PASS: real browser login/logout, project and BOQ navigation, Arabic/English direction switch, persistence after refresh, and two forbidden HTTP actions.
- PASS: browser flow from cost-coded MR and PM approval to RFQ with two invited suppliers, two quotes, award, PO approval/issue, partial and final receipts. Cost-control actual and committed each changed by the expected 50; Dashboard and Reports agreed on actual and committed.
- PASS: browser expense create/submit/approve/post; project actual cost increased by 115 including the test's tax amount.
- PASS: project selector changed the project UUID while retaining the BOQ route in Chromium; the BOQ remained visible after browser refresh.
- PASS: guarded `demo:reset` removed and recreated only the disposable `masar-demo` Compose database; migrations and synthetic base seed were reapplied. `demo:start` launched API and frontend with the dedicated demo URL.
- PASS: final frontend TypeScript check, 18 backend unit tests and 15 opt-in PostgreSQL integration tests against the separate integration database. The standard unit run intentionally skips those 15 integration cases; they were run separately with explicit opt-in.
- FIXED: RFQ create button submitted its form; request cost code and source item are carried into the RFQ and resulting PO.
- FIXED: removed static sample critical alerts from the live dashboard and replaced them with an honest unavailable state.
- NOT VERIFIED: every core sidebar/action, unauthorized-project isolation in the browser, high-value multi-step PO approval, repeated reset under other operating systems, full Arabic/English visual coverage and an independently prepopulated historical demo dataset. The browser suite creates linked demo transactions, but a fresh reset seeds only the base entities. Client-demo readiness is not established until these gates are checked.
- Browser artifacts: `test-results/demo-boq.png` and `test-results/demo-cost-control.png` (local generated artifacts, not source-controlled).

1. Extend synthetic demo data with coherent linked procurement, approval, receiving and expense records without modifying other databases.
2. Install and execute browser automation in an isolated frontend/backend/demo environment; verify both languages and all MVP actions.
3. Add authenticated HTTP tenant/role tests and remaining transaction/concurrency regressions.
4. Establish agreed financial policy, implement Decimal aggregation across all views and reconcile using exact PostgreSQL fixtures.
5. Reassess document storage, session security, backup, monitoring and external configuration for pilot readiness.

## Accounting policy decisions still required

VAT inclusion/recovery, commitment recognition, forecast and rounding policy must be approved before accounting-grade or pilot-readiness claims. Demo data does not establish customer outcomes.

## Final demo acceptance checkpoint — 2026-11-29

- PASS: the guarded Docker demo reset ran twice with identical verified story counts: 3 material requests, 2 RFQs, 4 quotes, 1 PO, 2 receipts, 2 expenses and 4 completed approvals. The seed uses the existing service transitions and checks the dedicated `masar_demo` database. Neon was not changed.
- PASS: eight Chromium tests, including the procurement and expense flows; direct unassigned-project navigation and HTTP read/write denial; two-stage PO approval with forbidden out-of-order decisions, persisted approval actions and two audit events; an Arabic request submission; and main-route rendering in RTL and LTR without observed API errors during that smoke check.
- PASS: frontend TypeScript and production build; backend build after stopping the API to release the Windows Prisma engine file lock; Prisma validation; 18 unit tests; and 15 opt-in PostgreSQL integration tests on the separate test database.
- FIXED: dashboard project rows now open the selected project, and dashboard labels no longer claim a hard-coded year, a fixed Arabic project count, or planned cash flow for a committed-cost series.
- LIMIT: the route smoke test verifies rendering, direction and observed response errors, not every primary action or visual detail. The full golden procurement and expense flows have not both been repeated end-to-end in Arabic. Full bilingual action coverage and a separate human demonstration remain unverified. An earlier full-suite run had an intermittent login/navigation failure; a subsequent eight-test run passed.
- Browser evidence: `test-results/demo-boq.png`, `test-results/demo-cost-control.png`, `test-results/demo-arabic-request.png`, and `test-results/demo-navigation-english.png`. These are local generated artifacts, not committed files.
- DEMO DECISION: DEVELOPMENT INCOMPLETE against the requested full acceptance criteria until the unverified action-level and bilingual checks are completed. Pilot/security/operational readiness is outside this decision.

## Client demo module acceptance matrix — 2026-11-29

This matrix distinguishes browser actions from route-only checks. The route smoke test visits both directions but does not prove all controls, empty states or API data are correct. Unless noted, loading/error/empty scenarios and role-specific mutations remain **not verified**.

| Module | Executed evidence | Remaining acceptance |
| --- | --- | --- |
| Login/session | Browser login, logout, refresh and role changes | Intermittent navigation failure investigated; repeated clean runs determine stability. Expired sessions not exercised here. |
| Dashboard | Browser summary fetch; compares actual and commitment with reports | All dashboard actions, error and empty states not exercised. |
| Projects/project dashboard | Browser list, selection, switching and refresh; direct unauthorized project HTTP denied | Project creation and all dashboard actions not exercised. |
| BOQ | Browser list and project switching | Create/edit, empty/error and all role checks not exercised. |
| Cost codes/budget/cost control | Browser cost-code selector and cost-control financial deltas | Budget revisions, cost-code administration and empty/error states not exercised. |
| Material requests | Browser create, submit and PM approval in procurement flow; Arabic creation/submission | Editing, rejection and validation states not fully exercised. |
| Approvals | Browser ordered two-stage PO decisions and history; out-of-order API requests denied | All rejection/return cases and roles not exercised. |
| RFQs/quotations/comparison | Browser creates, invites, issues, enters two quotes, compares and awards | Quote edits and validation/error cases not exercised. |
| Purchase orders | Browser creates, submits, approves and issues; two-stage approval verified | Other lifecycle states, authorized edits and error states not fully exercised. |
| Goods receiving | Browser partial and final posted receipts; resulting actual cost checked | All rejected/invalid quantities and form validation not browser-exercised; PostgreSQL concurrency suite adds coverage. |
| Expenses | Browser create, submit, approve and post; cost-control delta checked | Draft editing and all validation/error states not exercised. |
| Suppliers | RFQ supplier selection uses real records; supplier route rendered | Supplier CRUD and empty/error states not exercised. |
| Progress, subcontractors | Routes rendered | Primary operations and data quality not exercised. |
| Documents, notifications, team, audit, settings | Routes rendered for admin | Primary operations, authorization variants and empty/error states not exercised. |
| Reports | Browser summary reconciled with dashboard actual/committed | Other report actions and error/empty states not exercised. |

The source and tests are available in `tests/e2e/demo.spec.ts` and `tests/e2e/demo-arabic.spec.ts`; the isolated database seed and verification are in `apps/api/prisma/demo-seed.ts` and `apps/api/prisma/verify-demo.ts`.

### Client demo stabilization checkpoint — 2026-11-29

- PASS: three consecutive clean, serial Chromium runs, each 10/10. Before each run the demo API was stopped, the disposable demo database reset and checked with `prisma/verify-demo.ts`, and the API and frontend restarted. Both the complete procurement/receiving path and the expense path ran in Arabic as well as English. The Arabic expense test also compares Dashboard and Reports actual and committed totals.
- PASS: 18 backend unit tests; 15 PostgreSQL integration tests against the separate loopback test database; frontend TypeScript and build; backend build; Prisma validation.
- INVESTIGATION: a run that reset PostgreSQL while leaving the demo API up produced Prisma `P1017` closed-connection errors and login failures. A separate parallel run caused a financial assertion collision because tests shared the same demo tenant. The demo reset now refuses to proceed while port 5000 is listening, the test suite uses one worker, and role transitions wait for logout navigation. These observations explain the failures seen in those runs; the original historical intermittent failure cannot be conclusively identified from its retained evidence.
- LIMIT: the matrix above remains the acceptance record. Browser route rendering and the golden flows do not establish that every primary action, validation message, loading/error/empty state, or role-specific control works. No separate human acceptance was performed. Therefore **automated demo acceptance has not fully passed** against the requested module-by-module standard.

### Client-demo hardening checkpoint — 2026-11-29

- PASS: four Chromium procurement/expense flows in Arabic and English; scoped document upload/download/version and unassigned-project checks; UI creation of one synthetic subcontractor and one unlinked progress measurement with refresh persistence.
- PASS: 19 backend unit tests, including subcontract project-access regression; 15 isolated PostgreSQL integration tests; frontend TypeScript/build and backend TypeScript. API was restarted and recompiled against the demo database.
- FIXED: subcontract progress now checks project access; document upload/version prechecks access before storing; subcontractor/progress form save buttons submit; unauthenticated header no longer requests notifications.
- NAVIGATION: a logged 21-route browser sweep passed after Suppliers. An earlier instrumented sweep completed but failed on a 401 and aborted requests; the 401 was fixed, while navigation-aborted requests were recorded separately. The older stalled run did not recur and its root cause is unknown.
- LIMIT: primary-action and role acceptance remain incomplete. The UI-created synthetic secondary data and uploaded files are not part of the deterministic base seed and will disappear on a demo reset. Document failure cleanup, full role policy, BOQ-linked progress, subcontract lifecycle and some technical identifiers remain open.
- Detailed PASS / NOT TESTED / OUT OF DEMO SCOPE matrix and evidence: `docs/MASAR_PRODUCT_AUDIT.md`. Verdict remains **GUIDED DEMO READY**, not client-demo release closure.

### Portfolio freeze checkpoint — 2026-11-29

- Added isolated, additive, named subcontractor/contract, BOQ-linked progress and local document fixtures to `apps/api/prisma/demo-seed.ts`; two seed executions and `verify-demo.ts` passed in the existing `masar_demo` database. A clean reset was not performed, so reconstruction after a clean reset remains unverified.
- Corrected company settings validation by decorating the optional settings object. The authenticated positive/negative API and browser visibility check in `tests/e2e/portfolio-permissions.spec.ts` passed; it checks an unchanged admin settings write and denies site-user settings, audit and role mutation. Full administration is not verified.
- Current selected Chromium checks: 8 passed (Arabic and English procurement and expense, document access/version checks, administrative permission check and two product audit scenarios). They created synthetic demo transactions and documents.
- Frontend TypeScript and production build, backend TypeScript, 19 backend unit tests and 15 isolated PostgreSQL integration tests passed. Tests do not establish full authorization, accounting, user acceptance or production readiness.
- Evidence and truthful portfolio scope are recorded in `MASAR_CASE_STUDY_EVIDENCE.md` and `MASAR_PORTFOLIO_RELEASE.md`. The 35% claim remains unverified: one accessible Git commit and no reproducible equivalent baseline were found.
