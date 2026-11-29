# MASAR running-product review

Date: 29 November 2026. Environment: local Vite and NestJS connected explicitly to the isolated Docker `masar_demo` PostgreSQL database. The application was started without resetting or reseeding. Synthetic transactions were added through the UI while exercising procurement and expense workflows; existing Neon data was not touched.

## Executive assessment

**Verdict: GUIDED DEMO READY**, for a carefully rehearsed demonstration of the paths exercised below. This is not a claim of production or pilot readiness, nor an independent human acceptance. Several secondary modules are sparse and important actions remain untested. A presenter should avoid suggesting that empty screens, global search, reporting depth, or every administrative workflow is complete.

No connected interactive browser plugin was available. The review used a real headless Chromium session controlled by Playwright, interacted with live React controls and the NestJS API, and visually inspected captured screenshots. This is not equivalent to an independent human usability study. The local demo contains records created by previous and current browser runs, in addition to the seed.

## Evidence and verification

- [Desktop dashboard and data](product-audit-evidence/dashboard.png); [Arabic RTL dashboard](product-audit-evidence/dashboard-ar.png).
- [Quote comparison](product-audit-evidence/comparison.png); [purchase orders after fixes](product-audit-evidence/purchase-orders-after.png); [receiving at laptop width](product-audit-evidence/laptop-receipts.png).
- [Browser route observations](product-audit-evidence/observations.json) record page text, controls, routes, observed API errors, and screenshot paths. These are local synthetic demo artifacts.
- `tests/e2e/product-audit.spec.ts`: route exploration across 21 destinations and a separate interactive check of request search, request/RFQ forms, supplier selection, comparison, expense selector, and purchasing/receiving navigation. Both checks passed after fixes.
- A subsequent full route rerun after the approval-list display change stalled after the Suppliers screenshot and was interrupted; the cause was not established. The separate interactive check passed again, but the final full route sweep was not completed. Do not interpret the earlier successful sweep as proof that the later stall cannot recur.
- `tests/e2e/demo-arabic.spec.ts`: two real-browser scenarios passed on this running demo: request → approval → RFQ → two quotes → award → PO approval/issue → partial and final receiving → cost-control/report checks, and expense → approval → posting → cost-control/dashboard/report checks. These are automated UI interactions, not a manual human test. They create real synthetic demo transactions.
- Frontend TypeScript and Vite build passed. No full backend or security suite was rerun in this review; earlier results in `MASAR_RELEASE_COMPLETION.md` are historical evidence only.

## Module review

| Area | Observed on running product | Limits |
| --- | --- | --- |
| Dashboard | Live portfolio and cost KPIs, trend area and project rows rendered. Risk alerts explicitly deferred. Arabic RTL captured. | Only two populated historical periods were visible; chart needs a legend. The expense/commitment comparison is not an accounting audit. |
| Projects/project dashboard | Three demo projects visible to admin; project selection opened a UUID route. Project dashboard rendered. | Project creation and all dashboard actions not executed. |
| BOQ | Two API-backed items visible in the residential project. | Add form and edit/detail lifecycle not completely tested. |
| Budget/Cost Control | Budget, committed and actual values rendered from the API. Actual and committed deltas were checked during the Arabic workflow. | Revision editing and full financial-policy correctness not independently established. |
| Material Requests | Lists and details rendered; request form and cost-code selector opened; search was broken and repaired. Complete request creation/submission/approval exercised in Chromium. | All validation, rejection and role variants not tested. |
| Approvals | Approval history and actions visible; approvals used in live workflow. | Every approval role and unauthorized action not re-exercised in this review. |
| RFQs/quotations/comparison | RFQ form opened, supplier checkbox changed; real seeded offers opened in comparison. Separate browser workflow issued RFQ, entered two quotes and awarded one. | Edit, error and empty states not comprehensively tested. |
| Purchase Orders | Live order list rendered; supplier and project labels repaired. Live workflow created, approved and issued an order. | High-value multi-step approval not rerun in this review. |
| Goods Receiving | Existing receipt rows opened; displayed PO/supplier identifiers corrected. Browser workflow posted partial and final receipts. | Rejected quantities and concurrent/over-receipt cases not independently rerun here. |
| Expenses | Form and cost-code selector opened; browser created, approved and posted an expense, and verified the resulting cost change. | Edit and validation errors not exhaustively checked. |
| Suppliers | Three API-backed demo suppliers appeared. | Supplier CRUD not tested. |
| Subcontractors | Route opened, but no records appeared. | Primary actions and workflow not verified; poor presentation density. |
| Progress | Route opened, but the measurement table was empty. | Create/update/history and calculation accuracy not verified; poor presentation density. |
| Documents | Route opened with upload control and an empty table. | Upload, download, versioning and permissions were not exercised during this review. |
| Team | Admin list and role controls rendered. | Role changes, membership changes and invitation acceptance not executed. |
| Notifications | Route displayed a truthful no-notifications message. | Delivery and read actions not exercised with a populated notification. |
| Reports | Summary rendered; browser workflow checked actual and committed totals against dashboard values. | Other financial fields, filters and exports not fully reconciled. |
| Settings and audit | Authorized admin routes rendered; audit list contained login events and filter. | Mutations and denial for other roles not rerun here. |

## Confirmed findings and fixes

1. **P1, fixed and retested — project context was lost on detail routes.** Reproduction: select residential project → RFQ comparison → Expenses or Purchase Orders; the app switched to the first project. `ProjectContext.tsx` only derived context from `/projects/:id`. It now retains the last selected project through navigation, clears it on project-list/logout paths, and the sidebar validates it against the authorized project list. The interactive Chromium test now stays on the residential project's real orders. Test direct-detail refresh and every role separately before broader release.
2. **P1, fixed and retested — material-request search sent text as status.** The request hook's second argument was a status filter, while the screen passed search text. The hook now accepts a separate search argument and query key. Chromium searched the seeded reinforcement request and verified a nonmatching request disappeared.
3. **P1, fixed and retested — request/purchasing/receipt tables exposed supplier, project and PO UUIDs instead of useful labels.** Lists now resolve names and PO numbers using existing queries; unavailable references display a dash. The browser confirmed real project and supplier names and receipt PO numbers. Other screens still expose technical IDs.
4. **P1, fixed visually — project cards and dashboard asserted zero spending and “on track” without a supporting calculation.** Spending now shows unavailable and the dashboard displays actual project status instead of invented health. This does not add cost aggregation per project.
5. **P1, fixed by explicit deferral — global search appeared interactive but had no handler.** The header now marks global search unavailable and removes the shortcut claim. Module-specific search remains available where implemented.
6. **P1, fixed — project dashboard described the general Reports destination as a weekly report.** The action is now labelled Reports. A weekly report was not implemented or tested.

## Remaining findings and priorities

- **P1 — data density:** Progress and Subcontractors are empty; Documents has no demonstration documents. These routes are not credible examples of active company usage yet. See [progress](product-audit-evidence/progress.png) and [documents](product-audit-evidence/documents.png).
- **P1 — incomplete assurance:** full module actions, role-specific authorization, documents and error handling have not been verified in this review. This is an evidence gap, not a proven defect in each operation.
- **P1 — technical identifiers:** approval lists still expose entity UUID fragments, and some details use technical identifiers. This impairs a client-facing walkthrough. Project names and statuses in the approval list were corrected; resolving entity reference numbers requires additional API data. See [approvals](product-audit-evidence/approvals.png).
- **P2 — weak empty states:** some empty tables simply show column headers, without guidance; progress and documents are examples.
- **P2 — comparison and list density:** RFQ lists show dashes for supplier/quote counts even when comparison has offers; PO list shows dashes for receiving/delivery. Do not interpret these cells as verified zero values.
- **P2 — language and copy:** raw technical subtitles such as “from the API”, status and reference values reduce commercial polish. Arabic layout was visually checked on the dashboard; complete translation coverage remains unverified.
- **P2 — dashboard trend:** only two monthly periods were populated in this demo and the bars lack a visible legend. No fabricated data should be added to hide that gap.
- **P2 — responsive:** a 1024×768 screenshot showed the receipt table usable, but the header sign-out text wrapped; other laptop/tablet screens and keyboard accessibility remain unverified.
- **P3 — polish:** comparison cards have large unused space and project dashboards would benefit from clearer explanatory content.

No P0 was proven by this limited review. That statement is not an assertion that no critical security or financial defect exists.

## Recommended next release work

Complete role-aware document and admin browser checks; populate coherent synthetic progress, subcontractor and document scenarios without touching Neon; replace remaining technical identifiers with authorized display names; provide useful empty/error/validation states; verify reporting policies and accounting treatment; and conduct a separate human-led bilingual desktop/laptop walkthrough with actual construction-company users. Expand the project-switch test to cover deep-link refresh, multiple roles and company-level document scope.

## Client-demo hardening checkpoint — 29 November 2026

This checkpoint supersedes the earlier empty-module and document-verification observations where stated. The environment remained the isolated Docker demo; no reset or Neon operation was performed.

### Fixes and actual tests

- **Subcontract project isolation:** `subcontractProgress` previously checked company but not project membership. It now checks project access before writing. A new unit test checks the denied path and a Chromium-driven authenticated HTTP test received 404 for an unassigned project's subcontract.
- **Document upload authorization ordering:** project/document access is now checked before writing an uploaded file, including a new version. This prevents an unauthorized request from leaving an uploaded file behind before the access check. It does not guarantee removal of files if a later database write fails.
- **Progress and subcontractor save actions:** both forms had buttons with the shared default `type=button`, so they did not submit. They now use `type=submit`. Chromium created a synthetic subcontractor and a progress update through the UI and verified persistence after refresh. The progress form does not currently attach the measurement to a BOQ activity.
- **Documents:** Chromium uploaded a synthetic file, observed it in the list, downloaded and compared its content, uploaded a second version, and checked persistence. Authenticated HTTP requests verified both versions and current bytes, and rejected unauthorized project metadata/download/version upload; a site-user browser view did not list the restricted document. This creates synthetic demo documents and a restricted authorization fixture. The UI does not offer version-history browsing.
- **Navigation/console:** an instrumented 21-route sweep passed and reached the screens after Suppliers. A prior instrumented run exposed a 401 notifications request while unauthenticated; this query is now enabled only after authentication. Requests aborted by intentional page navigation are recorded separately in `product-audit-evidence/observations.json`. The prior stalled run was not reproduced, so its root cause remains unknown. No Playwright trace was retained for this check, to avoid storing authenticated session material; screenshots and sanitized route/network observations are available.
- **Regression:** four real Chromium workflow tests passed: procurement/receiving and expense in Arabic and English. Backend unit suite: 19 passed; isolated PostgreSQL integration: 15 passed. Frontend TypeScript and Vite production build, and backend TypeScript check passed. Backend was recompiled by the restarted `api:dev` process. These tests add synthetic transactions; no demo reset occurred.

### Acceptance matrix

`PASS` means only the specifically named behavior passed. `NOT TESTED` is not a defect assertion. A route sweep is not acceptance of all actions, error states or roles.

| Module | Status | Evidence and limitation |
| --- | --- | --- |
| Login/project selection | PASS (scoped) | Chromium role logins and project navigation; expired-session scenarios not retested. |
| Dashboard | PASS (scoped) | API summary in workflow checks; chart completeness and all actions not established. |
| Projects / BOQ / budget | NOT TESTED | Routes rendered; create/edit/revision actions and error states not fully exercised. |
| Material requests / approvals | PASS (scoped) | Both language workflows created, submitted and approved; full role matrix and rejection paths not retested. |
| RFQs / quotations / comparison | PASS (scoped) | Both language workflows created, compared and awarded quotes; editing and validation not fully tested. |
| Purchase orders / receiving | PASS (scoped) | Both language workflows submitted/approved/issued and posted partial/final receipts; all concurrency and rejection cases not rerun through browser. |
| Expenses / cost control / reports | PASS (scoped) | Both language workflows posted expenses and checked actual totals; accounting policies and all financial dimensions remain unverified. |
| Suppliers | NOT TESTED | Existing supplier selection used in workflows; CRUD not fully exercised. |
| Subcontractors | PASS (create only) | UI create persisted; subcontract lifecycle and role matrix are not complete. |
| Progress | PASS (create only) | UI create and refresh persisted; BOQ linking, history and aggregation are not complete. |
| Documents | PASS (scoped) | UI upload/download/version upload and project-isolation denial verified; full roles, version-history UI and failure recovery remain unverified. |
| Team / Settings / Audit | NOT TESTED | Admin routes rendered; mutations and full role permissions not established. |
| Notifications | NOT TESTED | Route rendered; delivery and actions not verified with a populated notification. |
| Global search | OUT OF DEMO SCOPE | Explicitly disabled, not advertised as working. |

**Release verdict: GUIDED DEMO READY.** The two core workflows and scoped document checks pass, but the complete advertised-action, security and role acceptance gates do not. Important remaining work includes completing and verifying progress/BOQ linkage and subcontract lifecycle, full document/role checks, meaningful repeatable seed data for the newly populated secondary screens, and fixing remaining technical IDs and incomplete action feedback. No human client acceptance, pilot or production readiness is claimed.

## Portfolio checkpoint — 29 November 2026

- `SettingsDto.settings` now has explicit object validation. A live authenticated test confirmed an administrator can submit unchanged settings, and a site engineer receives 403 for settings read/write, audit access and team role mutation. The browser also confirmed the settings and audit navigation controls are hidden for that role. It did not exercise every administrative operation or role.
- The guarded demo seed now adds named synthetic subcontractor/contract, BOQ-linked progress and local document fixtures. Two additive seed runs and the fixture verifier passed on the existing demo database. Re-creation after a clean reset is not verified; the current progress form still does not link new measurements to BOQ, and subcontract/version-history UI remains limited.
- Eight selected Chromium tests passed on the running demo, covering Arabic and English procurement and expense flows, scoped document versions/access, the permissions check and two audit scenarios. Backend unit tests: 19 passed; isolated PostgreSQL integration tests: 15 passed; frontend build and frontend/backend typechecks passed.
- Portfolio-only status and feature scope: `MASAR_PORTFOLIO_RELEASE.md`. Case study evidence and the unverified 35% claim: `MASAR_CASE_STUDY_EVIDENCE.md`. This does not change the earlier guided-client-demo, pilot or production assessment.
