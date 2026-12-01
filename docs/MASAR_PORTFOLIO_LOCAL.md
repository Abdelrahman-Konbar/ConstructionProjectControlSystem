# MASAR local portfolio environment

This environment contains fictional portfolio data only. It is separate from
the research demo database (`masar_demo`, port 55440), the integration test
database (port 55439), Neon, and Vercel.

The Compose project `masar-portfolio` has its own persistent volume and binds
PostgreSQL only to 127.0.0.1:55441. Its database is `masar_portfolio`.
The API entry point independently validates both database URLs and binds only
to 127.0.0.1:5001. The UI runs at http://localhost:8444.

Create an ignored `.env.masar-portfolio.local` containing distinct long
synthetic values for `MASAR_PORTFOLIO_DB_PASSWORD` and
`MASAR_PORTFOLIO_USER_PASSWORD`. Do not reuse customer or production
passwords. Start Docker Desktop, then run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/portfolio.ps1
```

The script verifies the local database identity, applies existing migrations
only there, prepares additive synthetic data, builds and starts the API and
UI. Stop the portfolio processes before rerunning if ports 5001 or 8444 are
already occupied. The seed requires an explicit portfolio confirmation and
refuses other hosts, ports and database names. It does not reset any database.
The synthetic accounts use role names such as
`admin@masar-portfolio.test` and `project_manager@masar-portfolio.test`;
the local password is the value set in the ignored file.

On 2026-12-01 the local dataset contained 16 projects, 64 BOQ items and
budget lines, 64 material requests, 125 approval instances, 16 RFQs, 32
quotes, 11 purchase orders, 12 receipts, 64 expenses, six suppliers, four
subcontractors, 16 subcontracts and 72 progress updates. Repeating the seed
preserved those counts. These figures describe the synthetic local dataset,
not production or user-research activity.

The original demo and research data remain in their original Docker volume.
For normal research use, start the existing demo according to
`docs/MASAR_DEMO_SETUP.md`; it uses http://localhost:8443 and port 5000.
A local backup created during this work is stored outside the repository at
`C:\Users\dreams\MASAR-Local-Backups\masar-demo-research-20261201.dump`.
It contains research data and must remain private. Do not restore over the
research database; a restore must target a separately created local database.

Run the isolated browser check after starting the portfolio:

```powershell
$line = Get-Content .env.masar-portfolio.local | Where-Object { $_ -match '^MASAR_PORTFOLIO_USER_PASSWORD=' } | Select-Object -First 1
$env:MASAR_PORTFOLIO_USER_PASSWORD = $line.Substring($line.IndexOf('=') + 1)
$env:MASAR_PORTFOLIO_E2E = '1'
corepack pnpm exec playwright test tests/e2e/portfolio.spec.ts --workers=1
```

Screenshots are written to the ignored `portfolio-screenshots/` directory.
They are synthetic interface examples, not real customer records or
evidence of commercial results. Monthly expense dates are synthetic; most
purchase orders were generated in the current month, so historical
commitment distribution is limited.

The screenshot set includes the executive dashboard, project portfolio and
overview, BOQ, cost control, RFQs and comparison, approvals, expenses,
reports, material requests, purchase orders, goods receiving and progress.
The dashboard is captured in both Arabic and English.
