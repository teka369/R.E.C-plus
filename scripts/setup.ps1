#requires -Version 5.1
<#
.SYNOPSIS
  Prepara los archivos de entorno locales del monorepo Recedu.

.DESCRIPTION
  - Crea r.e.c-backend/.env.docker para PostgreSQL si no existe.
  - Crea r.e.c-backend/.env con secretos aleatorios si no existe.
  - Crea r.e.c-frontend/.env.local con el mismo JWT_SECRET del backend.
  - No sobreescribe archivos existentes salvo que se use -Force.
#>
[CmdletBinding()]
param(
  [switch]$Force
)

$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $repoRoot 'r.e.c-backend'
$frontendDir = Join-Path $repoRoot 'r.e.c-frontend'
$dockerEnv = Join-Path $backendDir '.env.docker'
$backendEnv = Join-Path $backendDir '.env'
$frontendEnv = Join-Path $frontendDir '.env.local'

function New-Secret {
  param([int]$Bytes = 48)
  $buffer = New-Object byte[] $Bytes
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $rng.GetBytes($buffer)
  } finally {
    $rng.Dispose()
  }
  return [Convert]::ToBase64String($buffer).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

function Read-EnvValue {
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

function Set-EnvValue {
  param(
    [string]$Content,
    [string]$Key,
    [string]$Value
  )
  $pattern = '(?m)^[ \t]*' + [regex]::Escape($Key) + '[ \t]*=[^\r\n]*'
  $replacement = "$Key=$Value"
  if ([regex]::IsMatch($Content, $pattern)) {
    return [regex]::Replace($Content, $pattern, { param($m) $replacement })
  }
  return $Content.TrimEnd() + "`r`n$Key=$Value`r`n"
}

function Write-Utf8NoBom {
  param(
    [string]$Path,
    [string]$Content
  )
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($Path, $Content, $utf8NoBom)
}

function Get-DbPasswordFromUrl {
  param([string]$Url)
  $parsed = $null
  if (-not [uri]::TryCreate($Url, [UriKind]::Absolute, [ref]$parsed)) { return $null }
  if ($parsed.Scheme -ne 'postgresql') { return $null }
  $separator = $parsed.UserInfo.IndexOf(':')
  if ($separator -lt 0) { return $null }
  return [uri]::UnescapeDataString($parsed.UserInfo.Substring($separator + 1))
}

function New-LocalDbUrl {
  param([string]$Database, [string]$Password)
  $builder = New-Object System.UriBuilder
  $builder.Scheme = 'postgresql'
  $builder.Host = '127.0.0.1'
  $builder.Port = 5432
  $builder.UserName = 'postgres'
  $builder.Password = [uri]::EscapeDataString($Password)
  $builder.Path = "/$Database"
  $builder.Query = 'schema=public'
  return $builder.Uri.AbsoluteUri
}

Write-Host '[setup] Preparando entorno local de Recedu...' -ForegroundColor Cyan

# ---------------------------------------------------------------------------
# 1. PostgreSQL en Docker
# ---------------------------------------------------------------------------
$dbPassword = 'postgres'
$backendDbPassword = $null
if ((Test-Path -LiteralPath $backendEnv) -and -not $Force) {
  $existingUrl = Read-EnvValue -Path $backendEnv -Key 'DATABASE_URL'
  $backendDbPassword = Get-DbPasswordFromUrl -Url $existingUrl
  if ($backendDbPassword) { $dbPassword = $backendDbPassword }
}

if ((Test-Path -LiteralPath $dockerEnv) -and -not $Force) {
  $dockerPassword = Read-EnvValue -Path $dockerEnv -Key 'POSTGRES_PASSWORD'
  if ($dockerPassword) {
    $dbPassword = $dockerPassword
  } else {
    $dbPassword = 'postgres'
  }
  if ($backendDbPassword -and ($backendDbPassword -ne $dbPassword)) {
    Write-Warning 'La contraseña de DATABASE_URL no coincide con POSTGRES_PASSWORD de .env.docker. El backend no podrá conectar.'
  }
  Write-Host '[setup] r.e.c-backend/.env.docker ya existe; no se modifica.'
} else {
  $dockerContent = @"
POSTGRES_USER=postgres
POSTGRES_PASSWORD=$dbPassword
POSTGRES_DB=rec_db
"@
  Write-Utf8NoBom -Path $dockerEnv -Content ($dockerContent.TrimEnd() + "`r`n")
  Write-Host '[setup] Creado r.e.c-backend/.env.docker.'
}

# ---------------------------------------------------------------------------
# 2. Backend
# ---------------------------------------------------------------------------
$backendJwtSecret = $null

if ((Test-Path -LiteralPath $backendEnv) -and -not $Force) {
  Write-Host '[setup] r.e.c-backend/.env ya existe; no se modifica.'
  $backendJwtSecret = Read-EnvValue -Path $backendEnv -Key 'JWT_SECRET'
} else {
  $accessSecret = New-Secret 48
  $refreshSecret = New-Secret 48
  $internalKey = New-Secret 32
  $backendJwtSecret = $accessSecret

  $dbUrl = New-LocalDbUrl -Database 'rec_db' -Password $dbPassword
  $dbTestUrl = New-LocalDbUrl -Database 'recedu_test' -Password $dbPassword

  $content = Get-Content -LiteralPath (Join-Path $backendDir '.env.example') -Raw -Encoding UTF8
  $content = Set-EnvValue -Content $content -Key 'NODE_ENV' -Value 'development'
  $content = Set-EnvValue -Content $content -Key 'PORT' -Value '4000'
  $content = Set-EnvValue -Content $content -Key 'DATABASE_URL' -Value $dbUrl
  $content = Set-EnvValue -Content $content -Key 'DATABASE_DIRECT_URL' -Value $dbUrl
  $content = Set-EnvValue -Content $content -Key 'DATABASE_URL_TEST' -Value $dbTestUrl
  $content = Set-EnvValue -Content $content -Key 'JWT_SECRET' -Value $accessSecret
  $content = Set-EnvValue -Content $content -Key 'JWT_REFRESH_SECRET' -Value $refreshSecret
  $content = Set-EnvValue -Content $content -Key 'INTERNAL_API_KEY' -Value $internalKey
  $content = Set-EnvValue -Content $content -Key 'CORS_ORIGIN' -Value 'http://localhost:3000'
  $content = Set-EnvValue -Content $content -Key 'EMBED_ORIGINS' -Value 'http://localhost:3000'
  $content = Set-EnvValue -Content $content -Key 'FRONTEND_URL' -Value 'http://localhost:3000'
  # En local no se envia correo real: dejar la clave vacia evita usar un placeholder invalido.
  $content = Set-EnvValue -Content $content -Key 'RESEND_API_KEY' -Value ''

  Write-Utf8NoBom -Path $backendEnv -Content $content
  Write-Host '[setup] Creado r.e.c-backend/.env con secretos nuevos.'
}

# ---------------------------------------------------------------------------
# 3. Frontend
# ---------------------------------------------------------------------------
if ((Test-Path -LiteralPath $frontendEnv) -and -not $Force) {
  Write-Host '[setup] r.e.c-frontend/.env.local ya existe; no se modifica.'
  $frontendSecret = Read-EnvValue -Path $frontendEnv -Key 'JWT_SECRET'
  if ($backendJwtSecret -and $frontendSecret -and ($backendJwtSecret -ne $frontendSecret)) {
    Write-Warning 'JWT_SECRET no coincide entre backend y frontend. El login no podra crear la sesion.'
  }
} else {
  if (-not $backendJwtSecret) {
    $backendJwtSecret = Read-EnvValue -Path $backendEnv -Key 'JWT_SECRET'
  }
  if (-not $backendJwtSecret) {
    throw 'No se pudo obtener JWT_SECRET del backend. Revisa r.e.c-backend/.env.'
  }

  $content = Get-Content -LiteralPath (Join-Path $frontendDir '.env.example') -Raw -Encoding UTF8
  $content = Set-EnvValue -Content $content -Key 'JWT_SECRET' -Value $backendJwtSecret
  $content = Set-EnvValue -Content $content -Key 'NEXT_PUBLIC_API_BASE_URL' -Value 'http://localhost:4000'
  $content = Set-EnvValue -Content $content -Key 'INTERNAL_API_URL' -Value 'http://127.0.0.1:4000'
  $content = Set-EnvValue -Content $content -Key 'NEXT_PUBLIC_SITE_URL' -Value 'http://localhost:3000'
  $content = Set-EnvValue -Content $content -Key 'NEXT_PUBLIC_EMAIL_DOMAIN' -Value 'example.edu.co'

  Write-Utf8NoBom -Path $frontendEnv -Content $content
  Write-Host '[setup] Creado r.e.c-frontend/.env.local.'
}

Write-Host ''
Write-Host '[setup] Entorno listo.' -ForegroundColor Green
Write-Host '  Siguiente paso: pnpm dev'
Write-Host ''
