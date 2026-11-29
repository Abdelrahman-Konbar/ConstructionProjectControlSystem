# MASAR task-based usability study plan

Status: **preparation / technical pilot**, not a completed human study. No participant observations, usability results or satisfaction scores have been collected. Study scope is the local synthetic demo, not production acceptance or accounting validation.

## Objectives and research questions

Observe whether participants representing site engineering, project management, procurement, storekeeping and finance can complete five construction-control tasks without direction, locate the correct project and interpret status and quantities. Ask where terminology, navigation, validation and role handoffs cause hesitation. Compare languages descriptively only when sample size and design support it; do not infer market-wide results.

## Participants and ethics

Recruit adults with relevant day-to-day experience in the assigned role, preferably across multiple employers and experience levels. Record role/experience bands, not employers' confidential details. Target a small, explicitly reported formative sample; this is not statistical representation of Gulf construction companies. No participants are claimed recruited. Obtain informed consent, explain synthetic data, voluntary participation, recording/retention, right to stop and compensation where applicable. Separate consent/contact information from the anonymous observation files; access and retention must be agreed by the study owner. No real customer data or personal identifiers in the app, logs, screenshots or notes.

## Tasks and roles

Participant-facing neutral scenarios are in `MASAR_PARTICIPANT_TASKS.md`; the analytical paths, fixture setup and observer rules are in `MASAR_MODERATOR_GUIDE.md`. Roles: T01 site engineer, T02 project manager, T03 procurement officer, T04 storekeeper, T05 finance officer. T05 starts after a **moderator**, acting as project manager, has approved the fixture expense; the finance participant performs posting only. T02 separately observes an approval task. No participant is scored for a different role's actions or for moderator sign-in/handoff.

## Design and controls

One fresh, uniquely coded synthetic study project per participant; do not reuse a consumed project. Use the same fields, amounts, status and task order for all participants, and hold the screen size, language, starting state and moderator script constant. Arabic RTL is primary; run English LTR as a separate condition and report sample sizes. To limit contamination, run sessions sequentially: role accounts are shared demo accounts and retain access to all study projects. Assign only an anonymous code; keep any identity mapping outside this repository. Fixtures are project-separated, not tenant-isolated; never promise privacy isolation between shared accounts.

Measure unassisted/assisted completion, observed time, interactions, errors, interventions and SEQ as defined in `MASAR_MEASUREMENT_METHOD.md`. Record deviations and failed setup; do not discard failures. The five-task technical pilot is automation, not a participant.

## Readiness and limitations

The fixtures and recorder work against the existing isolated demo when its running API has been independently verified to target `masar_demo` on loopback 55440. The fixture script creates new synthetic records and **never resets** the database. Full provisioning must be checked before every participant; a failed fixture run can leave an incomplete uniquely coded project, which must not be reused. No automatic cleanup is performed. Existing project-list pagination (20 by default) can affect discoverability as study projects accumulate; verify the new project appears before each session. Backup/restore and clean-room isolation are not verified, and may require an external environment decision if project-separated data is insufficient.
