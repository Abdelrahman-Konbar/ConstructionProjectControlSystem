# MASAR portfolio release

## Verdict

**PORTFOLIO READY WITH DOCUMENTED LIMITATIONS** for a guided case study of the scoped working prototype. This verdict is conditional on presenting the limitations below and the actual local evidence. It is not pilot or production readiness, and is not proof of user or customer acceptance.

## Verified product scope

The evidence-backed demonstration is the local synthetic project → material request → approval → RFQ → supplier quotations → comparison/award → purchase order → approval/issue → partial and final receiving → cost views, plus expense submission/approval/posting. Browser tests exercise these paths in Arabic and English against NestJS and isolated PostgreSQL. The scenarios add synthetic transactions and are not a customer deployment.

## Module completeness

| Module | Classification | Evidence / limitation |
| --- | --- | --- |
| Login, project navigation | VERIFIED CORE FEATURE | Scoped role login, project selection and switching tested; complete session security remains unverified. |
| Dashboard, projects, BOQ, cost control | VERIFIED CORE FEATURE | Live pages and scoped data/cost checks; BOQ CRUD and complete financial-policy coverage not established. |
| Material requests and approvals | VERIFIED CORE FEATURE | Browser create/submit/approve; full rejection and role matrix not established. |
| RFQs, quotations, comparison, award | VERIFIED CORE FEATURE | Real browser path with two offers and award; quote editing/validation coverage is limited. |
| Purchase orders and goods receiving | VERIFIED CORE FEATURE | Submit, approval, issue, partial/final receipt tested; full lifecycle not established. |
| Expenses and reports | VERIFIED CORE FEATURE | Expense approval/posting and actual/committed reconciliation tested in representative scenarios; accounting-grade correctness not established. |
| Suppliers | VERIFIED SUPPORTING FEATURE | Live supplier selection and comparison; supplier CRUD not fully tested. |
| Documents | VERIFIED SUPPORTING FEATURE | Scoped browser upload/download/new version and unauthorized-project denial; version-history UI and full role coverage remain limited. |
| Progress | LIMITED / OUT OF DEMO SCOPE | Seed includes a BOQ-linked example; UI create was tested but its form does not link activity or demonstrate full history. |
| Subcontractors and subcontracts | LIMITED / OUT OF DEMO SCOPE | Seed includes a contractor and contract; contractor creation works, full subcontract lifecycle UI not verified. |
| Team, Settings and Audit | LIMITED / OUT OF DEMO SCOPE | Scoped administrator and forbidden-user checks exist; full administrative workflows not verified. |
| Notifications | LIMITED / OUT OF DEMO SCOPE | Route exists; populated notification lifecycle not verified. |
| Global search | LIMITED / OUT OF DEMO SCOPE | Explicitly disabled. |

No claim that every listed action is working follows from a route render. `MASAR_PRODUCT_AUDIT.md` contains the detailed action matrix and unresolved issues.

## Security and regression

Scoped authorization tests cover selected cross-project document and subcontract access and unauthorized administration. The local PostgreSQL integration suite exercises additional role, tenant and concurrency boundaries. Security remains incompletely reviewed, file-storage failure cleanup remains open, and refresh-token/browser security, monitoring, backup, deployment and financial-policy acceptance are not fully verified. Do not present this as production-ready.

Current sprint verification: frontend TypeScript and production Vite build passed; backend TypeScript passed; backend unit suite 19 passed; opt-in isolated PostgreSQL integration suite 15 passed. Eight selected Chromium scenarios passed: Arabic and English procurement and expense, document permissions/versions, administrative permission checks, and two product-audit scenarios. Prior three consecutive 10-test runs are historical, not a substitute for current runs.

## Portfolio assets

All images show synthetic data from the real running local application. They may include test-generated entries and should be labelled as demo/prototype screens.

- [Executive Dashboard, English](product-audit-evidence/dashboard.png) and [Arabic RTL](product-audit-evidence/dashboard-ar.png)
- [Project Portfolio](product-audit-evidence/projects.png), [Project Dashboard](product-audit-evidence/project.png)
- [BOQ](product-audit-evidence/boq.png), [Budget and Cost Control](product-audit-evidence/cost-control.png)
- [Material Requests](product-audit-evidence/material-requests.png), [Approvals](product-audit-evidence/approvals.png)
- [RFQ register](product-audit-evidence/rfqs.png), [Quote Comparison](product-audit-evidence/comparison.png)
- [Purchase Orders](product-audit-evidence/purchase-orders-after.png), [Goods Receiving](product-audit-evidence/goods-receiving-after.png)
- [Reports](product-audit-evidence/reports.png), [Documents](product-audit-evidence/documents.png)

Review each image before publication: technical IDs, placeholder content, test-generated names, empty modules and responsive defects may still be visible. Do not crop or retouch an image in a way that misrepresents functionality.

## Evidence-based claims

Suitable: “Built a bilingual construction-control prototype connecting material requests, approvals, procurement, receiving and cost reporting, and exercised representative workflows in Chromium against a PostgreSQL-backed API.” See `MASAR_CASE_STUDY_EVIDENCE.md` for sources and scope.

Do not claim 35% fewer interactions, customer adoption, user research findings, commercial impact, deployment or comprehensive security. The historical comparison baseline is unavailable.

## Architecture and demo operation

React/Vite frontend → NestJS REST API → Prisma → PostgreSQL, with local binary document storage and metadata in PostgreSQL. See `MASAR_DEMO_SETUP.md` for isolated setup and user-owned credentials. Never run demo reset against Neon. The supporting fixtures were created and checked idempotently in the current demo database; their recreation after a fresh destructive reset was not independently verified in this sprint.
