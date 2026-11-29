# MASAR case-study evidence

Evidence checkpoint: 29 November 2026. This is an evidence register for a portfolio case study, not a customer research report or an assertion of commercial deployment. The application and screenshots use synthetic local demo data.

## Product problem and audience

The stated product goal is to help a construction company coordinate projects, requests, purchasing, approvals and costs. Target roles in the implementation include project managers, site engineers, procurement, finance, quantity surveyors, storekeepers and company administrators. These are **product assumptions and role definitions**, not verified interviews, customer observations or validated market findings. The original project notes describe a Figma-exported prototype and its proposed operational workflows: see `MASAR_ORIGINAL_REPORTS_REDACTED.md`, especially its architecture and workflow sections.

## Product strategy and tradeoffs

The portfolio narrative can describe a focused construction-control MVP: connect a cost-coded material request to approval, RFQ, supplier offers, award, purchase order, receiving and cost reporting. An expense follows its own submit/approve/post path. These relationships are visible in `apps/api/prisma/schema.prisma`, `apps/api/src/core/core.service.ts`, `apps/api/src/procurement/procurement.service.ts` and the browser scenarios in `tests/e2e/demo-arabic.spec.ts` and `tests/e2e/demo.spec.ts`.

Tradeoffs documented in `MASAR_PRODUCT_AUDIT.md`: global search is explicitly deferred; progress and subcontractor lifecycle depth, full document version-history UI, comprehensive administration and many error states are limited. Financial recognition and VAT policies are provisional, not a completed accounting specification.

## UX and UI

- The running interface organizes navigation by overview, cost control, procurement and control. See `../src/App.tsx` and `../src/app/router/paths.ts`.
- Project routes use UUIDs. The selected project is retained through detail navigation within the current session; see `../src/app/providers/ProjectContext.tsx` and `../tests/e2e/product-audit.spec.ts`.
- Arabic and English labels and RTL/LTR layouts are implemented. Browser workflow tests execute both languages, but comprehensive translation, accessibility and user comprehension have not been independently validated.
- The approved construction-inspired visual direction is evidenced by actual screenshots, not by a claim of formal design-system research: [Arabic dashboard](product-audit-evidence/dashboard-ar.png), [project portfolio](product-audit-evidence/projects.png), [BOQ](product-audit-evidence/boq.png), [comparison](product-audit-evidence/comparison.png), [orders](product-audit-evidence/purchase-orders-after.png) and [receiving](product-audit-evidence/goods-receiving-after.png).

## Engineering and verification

The implemented stack is React, TypeScript, Vite, React Router and TanStack Query on the frontend; NestJS, Prisma and PostgreSQL on the backend. Sources: root and API `package.json`, `../src/main.tsx`, `../src/App.tsx`, `../apps/api/src` and `../apps/api/prisma/schema.prisma`.

The code contains company/project scope checks and role checks, sequential approval actions, transaction and row-lock protections in selected procurement workflows, and real local file storage with document metadata/version records. Examples and their limits are documented in `MASAR_PRODUCT_AUDIT.md`; this is **not** evidence that all endpoints are secure or accounting-grade.

Regression evidence from this sprint: 19 unit tests and 15 opt-in PostgreSQL integration tests passed on an isolated database; frontend build and frontend/backend typechecks passed. Browser test results are recorded in `MASAR_PORTFOLIO_RELEASE.md` and the release ledger. Historical results are explicitly labelled in `MASAR_RELEASE_COMPLETION.md`.

## The 35% approval-interaction claim

**UNVERIFIED. Do not use the 35% figure in a CV or case study.** `git rev-list --all --count` returns one commit and the available branch listing contains no earlier branch. `MASAR_ORIGINAL_REPORTS_REDACTED.md` describes an earlier prototype but does not provide a reproducible, equivalent start-to-finish interaction path or interaction count. The local documentation search did not establish an independently identifiable baseline. No Figma file, archived design state or empirical user-study evidence was available in this workspace for a comparable count.

If a real historical design becomes available, define the same actor, starting screen, permissions, target approval and success condition for both versions; record every required click, keystroke and navigation under the same counting rules; independently recount; and compute `(old - new) / old × 100`. Label the result a **design interaction comparison**, not a user productivity improvement. Until then there is no defensible original count, final count or percentage.

Truthful alternative wording: “Designed and implemented a bilingual construction-control prototype connecting material requests, approvals, procurement and cost reporting; validated representative workflows in a local browser against a PostgreSQL-backed API.” The implementation and the scoped browser tests support this statement. They do not establish adoption, time saved, revenue, client satisfaction or production results.

## Claims to avoid

Do not claim customer interviews, real clients, measured business impact, a 35% improvement, complete ERP coverage, audited financial correctness, universal security coverage, a live production launch, or user-tested usability. Synthetic demo records and automated checks are not evidence of those outcomes.
