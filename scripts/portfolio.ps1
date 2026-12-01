$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$configPath = Join-Path $root '.env.masar-portfolio.local'
if (!(Test-Path $configPath)) { throw 'Create .env.masar-portfolio.local with portfolio-only database and user passwords; see the portfolio guide.' }
$settings = @{}
Get-Content $configPath | ForEach-Object { $parts = $_ -split '=', 2; if ($parts.Count -eq 2) { $settings[$parts[0]] = $parts[1] } }
if (!$settings.MASAR_PORTFOLIO_DB_PASSWORD -or !$settings.MASAR_PORTFOLIO_USER_PASSWORD) { throw 'Portfolio credentials missing.' }
$env:MASAR_PORTFOLIO_DB_PASSWORD = $settings.MASAR_PORTFOLIO_DB_PASSWORD
$env:MASAR_PORTFOLIO_USER_PASSWORD = $settings.MASAR_PORTFOLIO_USER_PASSWORD
$env:MASAR_PORTFOLIO_CONFIRM = 'isolated-portfolio-only'
$env:MASAR_PORTFOLIO_DATABASE_URL = 'postgresql://masar_portfolio:' + [Uri]::EscapeDataString($settings.MASAR_PORTFOLIO_DB_PASSWORD) + '@127.0.0.1:55441/masar_portfolio?schema=public'
$env:DATABASE_URL = $env:MASAR_PORTFOLIO_DATABASE_URL
$env:DIRECT_URL = $env:MASAR_PORTFOLIO_DATABASE_URL
Push-Location $root
try {
  if (Get-NetTCPConnection -State Listen -LocalPort 5001,8444 -ErrorAction SilentlyContinue) { throw 'Portfolio port 5001 or 8444 is already in use; stop the existing portfolio process first.' }
  docker compose -p masar-portfolio -f docker-compose.portfolio.yml up -d --wait
  if ($LASTEXITCODE -ne 0) { throw 'Portfolio database did not start.' }
  $identity = docker exec masar-portfolio-postgres-1 psql -U masar_portfolio -d masar_portfolio -Atc 'select current_database()'
  if ($identity.Trim() -ne 'masar_portfolio') { throw 'Unexpected database identity.' }
  corepack pnpm --filter @construction-control/api exec prisma migrate deploy --schema prisma/schema.prisma
  if ($LASTEXITCODE -ne 0) { throw 'Portfolio migrations failed.' }
  corepack pnpm --filter @construction-control/api exec tsx prisma/portfolio-seed.ts
  if ($LASTEXITCODE -ne 0) { throw 'Portfolio seed failed.' }
  corepack pnpm --filter @construction-control/api exec tsc -p tsconfig.json
  if ($LASTEXITCODE -ne 0) { throw 'Backend build failed.' }
  $env:NODE_ENV = 'development'
  $env:PORT = '5001'
  $env:MASAR_API_HOST = '127.0.0.1'
  $env:FRONTEND_URL = 'http://localhost:8444'
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $bytes = New-Object byte[] 48
  $rng.GetBytes($bytes); $env:JWT_SECRET = [Convert]::ToBase64String($bytes)
  $rng.GetBytes($bytes); $env:JWT_REFRESH_SECRET = [Convert]::ToBase64String($bytes)
  $rng.Dispose()
  $env:DOCUMENT_STORAGE_PROVIDER = 'local'
  $env:DOCUMENT_STORAGE_DIR = Join-Path $root '.tmp-portfolio-documents'
  $env:VITE_MASAR_PORTFOLIO_MODE = '1'
  $node = (Get-Command node.exe).Source
  $corepack = (Get-Command corepack.cmd).Source
  Start-Process -FilePath $node -ArgumentList 'dist/src/portfolio-main.js' -WorkingDirectory (Join-Path $root 'apps/api') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $root '.tmp-portfolio-api.log') -RedirectStandardError (Join-Path $root '.tmp-portfolio-api-error.log')
  Start-Process -FilePath $corepack -ArgumentList @('pnpm','exec','vite','--port','8444','--strictPort','--host','127.0.0.1') -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $root '.tmp-portfolio-ui.log') -RedirectStandardError (Join-Path $root '.tmp-portfolio-ui-error.log')
  Write-Output 'Portfolio UI: http://localhost:8444; API: http://localhost:5001/api/v1'
} finally { Pop-Location }
