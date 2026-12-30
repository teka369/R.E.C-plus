# Exercises the actual setup entrypoint in a disposable directory, never the checkout.
$ErrorActionPreference = 'Stop'
$root = Join-Path ([IO.Path]::GetTempPath()) ("rec-setup-test-" + [guid]::NewGuid().ToString('N'))
$repo = Split-Path -Parent $PSScriptRoot

function Get-Value([string]$File, [string]$Key) {
  $line = Get-Content -LiteralPath $File | Where-Object { $_.StartsWith("$Key=") } | Select-Object -First 1
  if (-not $line) { throw "Missing $Key" }
  return $line.Substring($Key.Length + 1)
}

function Assert-LocalUrl([string]$Value, [string]$Database, [string]$Password) {
  $uri = [uri]$Value
  if ($uri.Scheme -ne 'postgresql' -or $uri.Host -ne '127.0.0.1' -or $uri.Port -ne 5432 -or $uri.AbsolutePath -ne "/$Database" -or $uri.Query -ne '?schema=public') {
    throw 'Unexpected local database URL components'
  }
  if ([uri]::UnescapeDataString($uri.UserInfo) -cne "postgres:$Password") { throw 'Unexpected local credentials' }
}

try {
  foreach ($dir in @('scripts', 'r.e.c-backend', 'r.e.c-frontend')) {
    New-Item -ItemType Directory -Path (Join-Path $root $dir) -Force | Out-Null
  }
  Copy-Item (Join-Path $PSScriptRoot 'setup.ps1') (Join-Path $root 'scripts/setup.ps1')
  foreach ($app in @('r.e.c-backend', 'r.e.c-frontend')) {
    Copy-Item (Join-Path $repo "$app/.env.example") (Join-Path $root "$app/.env.example")
  }
  $setup = Join-Path $root 'scripts/setup.ps1'
  $docker = Join-Path $root 'r.e.c-backend/.env.docker'
  $backend = Join-Path $root 'r.e.c-backend/.env'
  $frontend = Join-Path $root 'r.e.c-frontend/.env.local'

  & $setup
  Assert-LocalUrl (Get-Value $backend 'DATABASE_URL') 'rec_db' 'postgres'
  if ((Get-Value $backend 'DATABASE_URL') -cne (Get-Value $backend 'DATABASE_DIRECT_URL')) { throw 'Direct URL mismatch' }
  Assert-LocalUrl (Get-Value $backend 'DATABASE_URL_TEST') 'recedu_test' 'postgres'
  if ((Get-Value $backend 'JWT_SECRET') -cne (Get-Value $frontend 'JWT_SECRET')) { throw 'JWT mismatch' }
  $hashes = @(Get-FileHash $docker, $backend, $frontend | ForEach-Object Hash)
  & $setup
  if (Compare-Object $hashes @(Get-FileHash $docker, $backend, $frontend | ForEach-Object Hash)) { throw 'Setup is not idempotent' }

  # Existing Docker password may include reserved URI characters.
  $password = 'synthetic@pass:%+#/word'
  Set-Content -LiteralPath $docker -Value @('POSTGRES_USER=postgres', "POSTGRES_PASSWORD=$password", 'POSTGRES_DB=rec_db')
  Remove-Item -LiteralPath $backend, $frontend -Force
  & $setup
  Assert-LocalUrl (Get-Value $backend 'DATABASE_URL') 'rec_db' $password
  Assert-LocalUrl (Get-Value $backend 'DATABASE_URL_TEST') 'recedu_test' $password

  # Reconstruct a missing local Docker env from the already encoded backend URL.
  Remove-Item -LiteralPath $docker -Force
  & $setup
  if ((Get-Value $docker 'POSTGRES_PASSWORD') -cne $password) { throw 'Password did not round-trip' }
  Write-Host 'setup regression tests passed'
} finally {
  if (Test-Path -LiteralPath $root) { Remove-Item -LiteralPath $root -Recurse -Force }
}
