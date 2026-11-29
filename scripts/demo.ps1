param([switch]$Reset, [switch]$Start)
$ErrorActionPreference = 'Stop'
$demoUrl = $env:MASAR_DEMO_DATABASE_URL
if (-not $demoUrl -or -not $env:MASAR_DEMO_DB_PASSWORD -or -not $env:MASAR_DEMO_USER_PASSWORD) { throw 'Set MASAR_DEMO_DATABASE_URL, MASAR_DEMO_DB_PASSWORD and MASAR_DEMO_USER_PASSWORD first.' }
$target = [System.Uri]$demoUrl
if ($target.Host -ne '127.0.0.1' -or $target.Port -ne 55440 -or $target.AbsolutePath -ne '/masar_demo' -or $target.UserInfo.Split(':')[0] -ne 'masar_demo') { throw 'Refusing a non-demo database target.' }
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
  if ($Reset) {
    if ($env:MASAR_CONFIRM_DEMO_RESET -ne 'masar-demo-only') { throw 'To reset the disposable demo database, set MASAR_CONFIRM_DEMO_RESET=masar-demo-only for this command.' }
    if (Get-NetTCPConnection -LocalPort 5000 -State Listen -ErrorAction SilentlyContinue) { throw 'Stop the API on port 5000 before resetting the demo database; restart it after the reset.' }
    Write-Warning 'Removing the masar-demo Compose project and its disposable demo volumes.'
    docker compose -p masar-demo -f docker-compose.demo.yml down --volumes
    if ($LASTEXITCODE -ne 0) { throw 'Demo reset failed.' }
  }
  docker compose -p masar-demo -f docker-compose.demo.yml up -d --wait
  if ($LASTEXITCODE -ne 0) { throw 'Demo database startup failed.' }
  $env:DATABASE_URL = $demoUrl
  $env:DIRECT_URL = $demoUrl
  corepack pnpm --filter @construction-control/api exec prisma migrate deploy --schema prisma/schema.prisma
  if ($LASTEXITCODE -ne 0) { throw 'Demo migrations failed.' }
  corepack pnpm --filter @construction-control/api exec tsx prisma/demo-seed.ts
  if ($LASTEXITCODE -ne 0) { throw 'Demo seed failed.' }
  if ($Start) {
    if (-not $env:JWT_SECRET -or -not $env:JWT_REFRESH_SECRET) { throw 'Set demo-only JWT_SECRET and JWT_REFRESH_SECRET before starting.' }
    $env:NODE_ENV = 'development'
    $env:PORT = '5000'
    $env:FRONTEND_URL = 'http://localhost:8443'
    corepack pnpm -r --parallel --include-workspace-root --filter figma-make-app --filter @construction-control/api dev
    if ($LASTEXITCODE -ne 0) { throw 'Demo application startup failed.' }
  } else {
    Write-Output 'Demo database prepared. Set DATABASE_URL and DIRECT_URL to MASAR_DEMO_DATABASE_URL in your backend shell, then start the API and frontend.'
  }
} finally { Pop-Location }
