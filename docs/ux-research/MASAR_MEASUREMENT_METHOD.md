# Measurement, instrumentation and analysis

## Definitions

- **Attempt:** one participant assigned one task; include failures and abandonment. One row per anonymous session/task; retries are notes, not extra participants.
- **Outcome:** `unassisted_success` only when all observable criteria are met without any task-specific intervention; `assisted_success` when met after one or more task-specific interventions; `failure` when attempted and not achieved; `abandoned` when participant explicitly stops or the agreed time limit is reached. Log product/environment blockers separately. Count attempts, including missing measures.
- **Time:** moderator clock from end of reading the card/start signal to success, abandonment or stop. In T05 moderator preparation and role sign-in occur before timing. Report median observed seconds for successful attempts and the count/missing values; distinguish assisted and unassisted outcomes.
- **Interaction:** one trusted click/tap or keyboard-generated click activation, plus one committed non-sensitive field change (`change` event). A click to focus and its later committed change count as two. Repeated choices count each time. Password and email controls and their changes are excluded. The recorder does **not** capture every keystroke, shortcuts, gestures, mouse movement or screen-reader action; observer adds missed meaningful non-text interactions under the same convention. Do not interpret `navigation`, `invalid`, `task_start` or `task_end` as interactions. Required versus extra actions are coded by the observer against the analytical path, not assumed by the recorder.
- **Errors:** record integer counts for validation messages, wrong navigation, repeated actions and task-blocking failures; one event may have one primary category to avoid double counting. `invalid` captures only native HTML invalid events, not server-side feedback. Record observed server errors manually.
- **Assistance:** count each intervention and describe its type (navigation hint, interpretation, technical recovery or other). Neutral reading and pre-task setup are not assistance. Never place participant names, free-text form content, credentials or customer details in notes.
- **SEQ:** participant-reported integer 1–7 after each task. No response is blank, not zero. Log qualitative confusion, hesitation, terminology, discoverability, positive feedback and unexpected actions as neutral observations with severity and task.

## Local event recorder

The recorder is a development-only separate Chromium launcher; no instrumentation is shipped in the MASAR UI. After independently verifying the running backend points to the isolated demo, launch from repo root:

```powershell
$env:MASAR_UX_CONFIRM_ISOLATED = 'masar-demo-only'
node scripts/ux-research/recorder.cjs P001
```

Type `start T01`, then `end`; repeat for each task and finally `export`. Sign in and set starting page **before** each `start`; use `end` before role changes. The exported `ux-research-output/P001.json` is `mode: human`, schema version 1. Use anonymous codes only; export refuses to overwrite an existing file. JSON holds UTC timestamps, task IDs, event types and sanitized route templates, not selectors, field values, typed keys, query strings, credentials or screenshots. The tool blocks browser network traffic except localhost ports 8443 and 5000; it cannot itself prove which database the API uses. Protect files and follow an explicit retention policy. Terminal interruption before `export` loses the in-memory events; retain manual notes.

The recorder measures **only when explicitly running** and is not a validated high-fidelity keylogger or an authoritative source of task success. Moderator timing, outcome, assistance, verbal answer, errors and SEQ belong in the observation CSV. Validate an outcome against the real API or screen. Recording requires prior consent; stop if consent is withdrawn.

## Observer entry and analysis

Copy `MASAR_OBSERVATION_TEMPLATE.csv` into a restricted local directory (e.g. ignored `ux-research-output/observations.csv`) and fill one row per anonymous session/task. Use only `mode=human` for real sessions; `technical_pilot` must never be included. For task T05 the finance-only participant row excludes PM setup. Keep raw event JSON separate from notes and identity mapping. Set `interaction_count` to trusted `activation` + `field_change` events during the task plus observer-counted missed non-text interactions. Put the source and any limitation in notes.

```powershell
python scripts/ux-research/analyze.py ux-research-output/observations.csv
```

The script rejects duplicate session/task pairs, non-human mode and invalid outcomes; it reports attempted counts, success rates, numeric sample sizes/missing values, medians and error totals. Manually group anonymized qualitative issues by task and severity, number of participants affected and example observations. Report denominators, assistance, deviations and missingness; do not generalize small samples to a market. Do not compute historic improvement percentages.

## Technical pilot versus human data

`tests/e2e/ux-recorder-pilot.spec.ts` checks sanitized event export. `tests/e2e/ux-tasks-pilot.spec.ts` runs five scripted tasks against a unique synthetic fixture and marks output `technical_pilot`. Automation produces no human time, ease or success-rate findings. Never merge its JSON into the human CSV. See `MASAR_USABILITY_RESULTS.md` for actual verification and gaps.
