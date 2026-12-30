#requires -Version 5.1
<#
.SYNOPSIS
  Levanta PostgreSQL en Docker y arranca backend y frontend con pnpm.

.DESCRIPTION
  - Comprueba que Docker Desktop este corriendo.
  - Crea/levanta el contenedor postgres_rec.
  - Espera a que PostgreSQL este healthy.
  - Instala dependencias, genera Prisma, aplica migraciones y crea accesos demo.
  - Arranca NestJS y Next.js en paralelo con recarga en caliente.

.EXAMPLE
  pnpm dev

.EXAMPLE
  pnpm dev -DbOnly
#>
[CmdletBinding()]
param(
  [switch]$SkipInstall,
  [switch]$SkipMigrate,
  [switch]$SkipBootstrap,
  [switch]$WithRedis,
  [switch]$DbOnly
)

$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $repoRoot 'r.e.c-backend'
$frontendDir = Join-Path $repoRoot 'r.e.c-frontend'
$setupScript = Join-Path $PSScriptRoot 'setup.ps1'
$composeFile = Join-Path $backendDir 'docker-compose.yml'
$dockerEnv = Join-Path $backendDir '.env.docker'
$backendEnv = Join-Path $backendDir '.env'
$frontendEnv = Join-Path $frontendDir '.env.local'

function Get-EnvValue {
  param(
    [string]$Path,
    [string]$Key
  )
  if (-not (Test-Path -LiteralPath $Path)) { return $null }
  $pattern = '^[ \t]*' + [regex]::Escape($Key) + '[ \t]*=[ \t]*(.*)$'
  foreach ($line in Get-Content -LiteralPath $Path) {
    if ($line -match $pattern) {
      return $matches[1].Trim()
    }
  }
  return $null
}

$script:PnpmMode = 'pnpm'
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
  if (-not (Get-Command corepack -ErrorAction SilentlyContinue)) {
    throw 'No se encontro pnpm ni corepack. Instala pnpm con: npm install -g pnpm@12.25.1'
  }
  $script:PnpmMode = 'corepack'
}

function Invoke-Pnpm {
  param([string[]]$Arguments)
  if ($script:PnpmMode -eq 'corepack') {
    & corepack pnpm @Arguments
  } else {
    & pnpm @Arguments
  }
  if ($LASTEXITCODE -ne 0) {
    throw "Fallo el comando: pnpm $($Arguments -join ' ')"
  }
}

Write-Host '[dev] Iniciando Recedu en local...' -ForegroundColor Cyan

# ---------------------------------------------------------------------------
# 1. Archivos de entorno
# ---------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $backendEnv) -or -not (Test-Path -LiteralPath $frontendEnv)) {
  Write-Host '[dev] Faltan archivos de entorno; ejecutando setup...'
  & $setupScript
}

if (-not (Test-Path -LiteralPath $dockerEnv)) {
  throw 'Falta r.e.c-backend/.env.docker. Ejecuta: pnpm setup'
}

# Exportar DATABASE_URL para scripts que no leen .env (bootstrap, Prisma).
$databaseUrl = Get-EnvValue -Path $backendEnv -Key 'DATABASE_URL'
if ($databaseUrl) {
  $env:DATABASE_URL = $databaseUrl
  $env:DATABASE_DIRECT_URL = $databaseUrl
}
$backendPort = Get-EnvValue -Path $backendEnv -Key 'PORT'
if (-not $backendPort) { $backendPort = '4000' }

# ---------------------------------------------------------------------------
# 2. Docker
# ---------------------------------------------------------------------------
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw 'Docker no esta instalado o no esta en PATH.'
}

& docker info *> $null
if ($LASTEXITCODE -ne 0) {
  throw 'Docker Desktop no esta corriendo. Abrelo y vuelve a intentar.'
}

$composeArgs = @('compose', '-f', $composeFile, '--env-file', $dockerEnv)
$services = @('postgres')
if ($WithRedis) { $services += 'redis' }

Write-Host '[dev] Levantando servicios en Docker...'
& docker @($composeArgs + @('up', '-d') + $services)
if ($LASTEXITCODE -ne 0) {
  throw 'No se pudo levantar los servicios con Docker Compose.'
}

$containerId = (& docker @($composeArgs + @('ps', '-q', 'postgres')) | Out-String).Trim()
if (-not $containerId) {
  throw 'No se encontro el contenedor de PostgreSQL.'
}

Write-Host '[dev] Esperando a que PostgreSQL acepte conexiones...'
$healthy = $false
$lastStatus = ''
for ($i = 0; $i -lt 60; $i++) {
  $lastStatus = (& docker inspect --format '{{.State.Health.Status}}' $containerId 2>$null | Out-String).Trim()
  if ($lastStatus -eq 'healthy') {
    $healthy = $true
    break
  }
  if ($lastStatus -eq 'unhealthy') {
    break
  }
  Start-Sleep -Seconds 2
}

if (-not $healthy) {
  Write-Host '[dev] PostgreSQL no quedo healthy. Ultimos logs:' -ForegroundColor Red
  & docker @($composeArgs + @('logs', '--tail', '80', 'postgres'))
  throw "PostgreSQL no esta listo (estado: $lastStatus)."
}
Write-Host '[dev] PostgreSQL listo.' -ForegroundColor Green

if ($WithRedis) {
  $redisId = (& docker @($composeArgs + @('ps', '-q', 'redis')) | Out-String).Trim()
  if (-not $redisId) {
    throw 'No se encontro el contenedor de Redis.'
  }
  Write-Host '[dev] Esperando a que Redis acepte conexiones...'
  $redisReady = $false
  for ($i = 0; $i -lt 30; $i++) {
    $redisStatus = (& docker inspect --format '{{.State.Health.Status}}' $redisId 2>$null | Out-String).Trim()
    if ($redisStatus -eq 'healthy') {
      $redisReady = $true
      break
    }
    Start-Sleep -Seconds 2
  }
  if (-not $redisReady) {
    throw "Redis no esta listo (estado: $redisStatus)."
  }
  $env:REDIS_URL = 'redis://127.0.0.1:6379'
  Write-Host '[dev] Redis listo (REDIS_URL=redis://127.0.0.1:6379).' -ForegroundColor Green
}

if ($DbOnly) {
  if ($WithRedis) {
    Write-Host '[dev] -DbOnly: PostgreSQL y Redis quedaron corriendo. Backend y frontend no se iniciaron.'
  } else {
    Write-Host '[dev] -DbOnly: la base quedo corriendo. Backend y frontend no se iniciaron.'
  }
  exit 0
}

# ---------------------------------------------------------------------------
# 3. Dependencias y base de datos
# ---------------------------------------------------------------------------
if (-not $SkipInstall) {
  Write-Host '[dev] Instalando dependencias con pnpm...'
  Invoke-Pnpm @('install')
}

if (-not $SkipMigrate) {
  Write-Host '[dev] Generando Prisma Client...'
  Invoke-Pnpm @('--filter', 'r.e.c-backend', 'run', 'prisma:generate')
  Write-Host '[dev] Aplicando migraciones...'
  Invoke-Pnpm @('--filter', 'r.e.c-backend', 'run', 'db:deploy')
}

if (-not $SkipBootstrap) {
  Write-Host '[dev] Creando accesos de desarrollo (idempotente)...'
  $defaults = [ordered]@{
    SUPER_ADMIN_EMAIL    = 'admin@rec-dev.local'
    SUPER_ADMIN_PASSWORD = 'RecDev2026!Sa'
    SECRETARIA_EMAIL     = 'secretaria@rec-dev.local'
    SECRETARIA_PASSWORD  = 'RecDev2026!Se'
  }
  foreach ($name in $defaults.Keys) {
    $current = [Environment]::GetEnvironmentVariable($name)
    if (-not $current) {
      $fromFile = Get-EnvValue -Path $backendEnv -Key $name
      if ($fromFile) {
        [Environment]::SetEnvironmentVariable($name, $fromFile, 'Process')
      } else {
        [Environment]::SetEnvironmentVariable($name, $defaults[$name], 'Process')
      }
    }
  }
  Invoke-Pnpm @('--filter', 'r.e.c-backend', 'run', 'bootstrap:dev-access')

  Write-Host ''
  Write-Host '  Accesos locales (solo si se crearon ahora):' -ForegroundColor Yellow
  Write-Host "    Super Admin: $env:SUPER_ADMIN_EMAIL / $env:SUPER_ADMIN_PASSWORD"
  Write-Host "    Secretaria:  $env:SECRETARIA_EMAIL / $env:SECRETARIA_PASSWORD"
  Write-Host ''
}

# ---------------------------------------------------------------------------
# 4. Backend + frontend
# ---------------------------------------------------------------------------
Write-Host ''
Write-Host '  Frontend: http://localhost:3000' -ForegroundColor Green
Write-Host "  Backend:  http://localhost:$backendPort" -ForegroundColor Green
Write-Host "  Swagger:  http://localhost:$backendPort/docs" -ForegroundColor Green
Write-Host '  Ctrl+C detiene backend y frontend. PostgreSQL sigue corriendo.' -ForegroundColor DarkGray
Write-Host '  Para bajar la base: pnpm dev:db:down' -ForegroundColor DarkGray
Write-Host ''

Invoke-Pnpm @('--parallel', '--filter', 'r.e.c-backend', '--filter', 'r.e.c-frontend', 'run', 'dev')
