# Moderator guide and fixture protocol

## Before a session

1. Start Docker and the existing app. Confirm the backend was started explicitly with `DATABASE_URL` and `DIRECT_URL` for `postgresql://masar_demo@127.0.0.1:55440/masar_demo`; health alone does not identify the database. Do not print credentials. If the running API target cannot be established from the launch environment, stop: do not create fixtures or run participants.
2. Use an anonymous unique code such as `P001`. In PowerShell, obtain the local demo container's database password into the current process without displaying it, construct the explicitly loopback-only URL, then prepare the project:

   ```powershell
   $demoDbPassword = docker exec masar-demo-postgres-1 printenv POSTGRES_PASSWORD
   $env:MASAR_DEMO_DATABASE_URL = 'postgresql://masar_demo:' + [Uri]::EscapeDataString($demoDbPassword) + '@127.0.0.1:55440/masar_demo?schema=public'
   $env:MASAR_UX_CREATE_FIXTURES = 'study-only'
   $env:MASAR_UX_SESSION = 'P001'
   corepack pnpm --filter @construction-control/api exec tsx prisma/ux-fixtures.ts
   ```

   The script rejects non-loopback/non-demo targets and duplicate project codes. It creates `UX-P001`, role memberships, `CIVIL`, a site, T02 pending request, T03 open RFQ with two submitted quotes, T04 separate issued PO for 10 units and T05 pending expense. The local ignored `ux-research-output/P001-fixtures.json` holds IDs and expected quantities. It does not delete data or reset the running API. A failure may leave an incomplete project: mark it unusable and use another code. Do not create fixtures in Neon.
3. Check all five demo accounts can authenticate, the intended project is visible, and each fixture has the expected status before the participant arrives. Login uses credentials supplied separately, never write them in the observation form. Because users are shared and projects are separately scoped rather than isolated tenants, run one session at a time and verify the project selection for each task.
4. Prepare T05 **outside measurement**: as project manager approve the fixture expense, then sign in as finance. Do not post it. This is a moderator preparation action, not a participant success. T02 remains a separate pending material-request decision.
5. Follow the consent protocol. Put the participant on the specified start screen with the relevant demo role already signed in. No initial navigation or login is counted unless explicitly designated for a separate study.

## During each task

Read the relevant Arabic card; do not read the analytical path. Give a neutral prompt, not a navigation hint. Say “Please think aloud if you are comfortable” only if the protocol uses think-aloud for everyone. Start the clock/recorder on completion of the card; stop at the first stated outcome or when the participant abandons. Do not stop just because a button was clicked: verify the displayed result. Record interventions, timing, errors and observations separately. Ask SEQ immediately afterward. Avoid implying that an error is the participant's fault.

| Task | Start / fixture | Objective end and success | Error and assistance rules | Analytical reference only |
| --- | --- | --- | --- | --- |
| T01 | Site engineer; study project's MR list, no T01 request yet; CIVIL code exists | A newly created request with quantity 2, unit ea and cost code CIVIL is `PENDING_APPROVAL` | Missing/wrong project, code or quantity; failed validation; repeated submissions. Any hint on where/how to submit is assistance. | New request → fields/code → save draft → detail → submit. |
| T02 | Project manager; pending fixture request detail (`pending_request_id`) | Fixture becomes `APPROVED`, with approval action attributed to PM | Reject/return, wrong request or navigation; a hint counts as assistance. | Review detail → approve → observe status. |
| T03 | Procurement; fixture RFQ comparison (`comparison_rfq_id`), two submitted offers | Eligible 1,000 SAR / 5-day supplier is awarded; alternatives include 1,100 SAR / 9 days | Awarding wrong offer or wrong RFQ is an error; giving decision criteria or control location is assistance. | Compare values/delivery → award eligible quote → check awarded state. |
| T04 | Storekeeper; issued fixture PO (`purchase_order_id`), 10 ordered and 0 received | Posted receipt has 4 received/accepted, 0 rejected, and participant reports 6 outstanding | Incorrect quantities or misleading outstanding answer; prompts to re-open the receipt or calculate are assistance. | Open receipt → enter 4/4/0 → post → inspect remaining. |
| T05 | Finance; fixture expense detail (`expense_id`), **already approved by moderator** | Expense `POSTED`, amount 100 plus tax 15; correct project/cost code | Submit/reject/wrong expense, failure to post, or hint on posting. Moderator's earlier approval/sign-in is not part of the participant attempt. | Review approved expense → post → observe status. |

Verify persisted status with authorized API/detail view after the timed attempt; use fixture manifest IDs internally and never give them as a hint. Record source of verification and whether it failed. If an API, role or fixture is broken, log a task-blocking product/environment error and do not label the participant a failure because of it. Maintain task outcome as failure/abandoned as actually observed, with the cause clearly coded.

## After each participant / restoration

Stop the recorder and export. Protect files, fill `MASAR_OBSERVATION_TEMPLATE.csv` (one row per participant/task) and separately retain consent. Prepare the next anonymous project using a **new** code; this is a fresh equivalent fixture, not a reset or a destructive restore. Do not automatically reset the existing demo or remove project data. The project-scoped fixtures are shared-account-accessible; sequential facilitation is required. If stronger isolation, cleanup or repeatable restoration is needed, provision a separate disposable environment with explicit approval and test it before use. The existing `demo:reset` destroys all demo records and refuses to run while API port 5000 is listening; never use it as an automatic session step. No restore procedure has been tested in this study.
