# MASAR usability results

## Human study

**NOT COLLECTED.** No participant task attempts, completion times, interaction counts, SEQ ratings, quotes or qualitative findings have been collected or analyzed. Do not fill this report with scripted browser results.

| Task | Human attempts | Unassisted / assisted / failure / abandoned | Median successful time | Median interactions | Error totals | Median SEQ | Missing |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T01 | — | — | — | — | — | — | — |
| T02 | — | — | — | — | — | — | — |
| T03 | — | — | — | — | — | — | — |
| T04 | — | — | — | — | — | — | — |
| T05 | — | — | — | — | — | — | — |

Qualitative finding template: task; observation; number affected / number observed; severity; evidence/source; counterexamples; recommendation; confidence and limitations. Never include participant identity or sensitive entered data.

## Technical pilot (not human research)

On 29 November 2026, a Playwright/Chromium pilot created separately named synthetic study projects in the existing loopback Docker demo, then exercised T01–T05 in the real application. The first run exposed a scripted logout/login navigation race; the test was corrected to wait for logout and avoid reloading the login page, and a fresh fixture was used. Subsequent runs passed all five scripted scenarios in one test, including receipt remainder and staged expense approval/posting. `TECHPILOT3` additionally verified persisted API status, awarded supplier, accepted receipt quantity and posted expense. This validates the specific paths only; it does not show how a person will perform them.

The sanitized recorder pilot passed separately: click, client-side navigation and native invalid-form events were exported as `technical_pilot`, and the test checked that credentials, an entered sentinel and query strings were absent. `TECHPILOT3-technical-pilot.json` contains task markers for all five tasks; T05 has separate technical segments around role handoff. The headed launcher was also started and accepted `start T01`, `end`, `export`; its `TECHHEAD1.json` was explicitly marked `technical_pilot` and contains only start/end markers. These are ignored local artifacts, not human data. The headed launcher was not operated by a human participant, and should still be checked by the moderator on the actual study workstation. A fresh project rather than a destructive reset was used; database snapshot restoration has not been verified. Do not run the technical fixture a second time under the same session code.

## Case-study research section template

“We prepared a role-based formative evaluation of five construction-control tasks covering requests, approval, quote comparison, receiving and expense posting. Participants [describe actual recruitment and consent] attempted tasks under [language, environment and moderator conditions]. We recorded [actual measures] and analyzed [actual sample size and missingness].” Insert quantitative outcomes and quotes **only after** real sessions, consent and analysis. Do not use the unverified 35% historical claim.
