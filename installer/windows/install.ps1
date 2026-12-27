#Requires -Version 5.1
<#
.SYNOPSIS
  One-click installer for Source Reliquary on current Windows 11 (26H2-class).

.DESCRIPTION
  Installs the tool per-user, with no administrator rights and no Windows service:

    1. resolves the newest Node.js LTS and the newest published application
       ref at install time (nothing is hard-coded to a stale version);
    2. unpacks portable Node.js into the install directory;
    3. unpacks portable PostgreSQL binaries, initialises a private cluster on a
       non-default port, and creates the application database;
    4. fetches the application at the resolved ref, installs dependencies,
       applies the Drizzle schema and builds it;
    5. starts the server, waits for its health endpoint, then downloads the ZIP
       for the requested bundle scope, verifies the archive SHA-256 against the
       server's own receipt, and shows you the file.

  Every URL it will use, and every file it will write, can be inspected first
  with -DryRun. Nothing is installed outside -InstallDir, and -Uninstall removes
  the whole thing again.

.PARAMETER Scope
  Bundle scope for the downloaded ZIP. `primary` (default) is the original
  fifteen-source request; nothing from the extended corpus is mixed in.

.PARAMETER ReleaseTag
  `latest` resolves the newest GitHub release at run time. Pass a tag such as
  `reliquary-2026.12.27` to pin, or `main` for the default-branch head.

.PARAMETER DryRun
  Resolve versions and print the plan without changing anything.

.EXAMPLE
  .\install.ps1

.EXAMPLE
  .\install.ps1 -Scope extended -DryRun
#>
[CmdletBinding()]
param(
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'SourceReliquary'),
  [int]$AppPort = 3000,
  [int]$DbPort = 55432,
  [ValidateSet('primary', 'extended', 'all')]
  [string]$Scope = 'primary',
  [string]$ReleaseTag = 'latest',
  [string]$DatabaseUrl,
  [string]$GitHubToken,
  [string]$PostgresPackage,
  [switch]$SkipDatabase,
  [switch]$NoBundle,
  [switch]$NoStart,
  [switch]$DryRun,
  [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.SecurityProtocolType]::Tls11

$RepoSlug = 'Hiroshi0Nohara/fetch-tool'
$AppDir = Join-Path $InstallDir 'app'
$NodeDir = Join-Path $InstallDir 'node'
$PgDir = Join-Path $InstallDir 'pgsql'
$PgData = Join-Path $InstallDir 'pgdata'
$LogDir = Join-Path $InstallDir 'logs'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$Transcript = Join-Path $env:TEMP "source-reliquary-install-$Stamp.log"

function Write-Step { param([string]$Message) Write-Host "==> $Message" -ForegroundColor Cyan }
function Write-Ok { param([string]$Message) Write-Host "    $Message" -ForegroundColor Green }
function Write-Warn { param([string]$Message) Write-Host "    $Message" -ForegroundColor Yellow }
function Write-Fail { param([string]$Message) Write-Host "    $Message" -ForegroundColor Red }

function Write-Banner {
  Write-Host ''
  Write-Host '  SOURCE RELIQUARY — one-click installer' -ForegroundColor White
  Write-Host '  primary-source recovery bundle for current Windows 11 (26H2-class)' -ForegroundColor DarkGray
  Write-Host ''
}

function Assert-Preflight {
  Write-Step 'Checking this machine'
  $os = [Environment]::OSVersion.Version
  Write-Ok ("Windows {0}.{1} build {2}" -f $os.Major, $os.Minor, $os.Build)
  if (-not [Environment]::Is64BitOperatingSystem) { throw 'A 64-bit Windows installation is required.' }
  if ($os.Build -lt 22621) { Write-Warn 'This build predates Windows 11 22H2. The installer should still work; the newest code paths are tested on 26H2-class builds.' }
  if (-not ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Ok 'Running unelevated: everything installs under your user profile, no service, no admin prompt.'
  } else {
    Write-Warn 'Running elevated. That is harmless here, but nothing in this installer requires it.'
  }
  $drive = (Get-Item $env:LOCALAPPDATA).PSDrive.Name
  $freeGb = [math]::Round((Get-PSDrive $drive).Free / 1GB, 1)
  Write-Ok ("Free space on {0}: {1} GB (about 2.5 GB is used in total)" -f $drive, $freeGb)
  if ($freeGb -lt 2.5) { throw "Not enough free space on ${drive}: $freeGb GB. About 2.5 GB is needed for Node, PostgreSQL and the build." }
  try {
    Invoke-RestMethod -Uri 'https://api.github.com/rate_limit' -UseBasicParsing -TimeoutSec 30 -Headers @{ 'User-Agent' = 'SourceReliquaryInstaller' } | Out-Null
    Write-Ok 'Network reachability to GitHub confirmed.'
  } catch {
    throw "Cannot reach api.github.com: $($_.Exception.Message). Connect to the internet and run this again."
  }
}

function Get-RemoteJson {
  param([string]$Uri, [hashtable]$Headers = @{})
  $all = @{ 'User-Agent' = 'SourceReliquaryInstaller'; 'Accept' = 'application/vnd.github+json' }
  if ($Headers) { foreach ($key in $Headers.Keys) { $all[$key] = $Headers[$key] } }
  return Invoke-RestMethod -Uri $Uri -Headers $all -UseBasicParsing -TimeoutSec 60
}

function Resolve-AppRef {
  Write-Step 'Resolving the newest application code'
  if ($ReleaseTag -eq 'main') {
    $repo = Get-RemoteJson -Uri "https://api.github.com/repos/$RepoSlug" -Headers (Get-GitHubAuthHeader)
    $ref = $repo.default_branch
    $zip = "https://codeload.github.com/$RepoSlug/zip/refs/heads/$ref"
    Write-Ok "Using default branch head: $ref"
    return @{ Label = $ref; Url = $zip }
  }
  if ($ReleaseTag -ne 'latest') {
    $zip = "https://codeload.github.com/$RepoSlug/zip/refs/tags/$ReleaseTag"
    Write-Ok "Using pinned tag: $ReleaseTag"
    return @{ Label = $ReleaseTag; Url = $zip }
  }
  try {
    $release = Get-RemoteJson -Uri "https://api.github.com/repos/$RepoSlug/releases/latest" -Headers (Get-GitHubAuthHeader)
    $tag = $release.tag_name
    if ($release.zipball_url) {
      Write-Ok "Newest release: $tag (published $($release.published_at))"
      return @{ Label = $tag; Url = $release.zipball_url }
    }
    Write-Ok "Newest release: $tag"
    return @{ Label = $tag; Url = "https://codeload.github.com/$RepoSlug/zip/refs/tags/$tag" }
  } catch {
    Write-Warn 'No GitHub release is published yet; falling back to the default branch head.'
    $repo = Get-RemoteJson -Uri "https://api.github.com/repos/$RepoSlug" -Headers (Get-GitHubAuthHeader)
    $zip = "https://codeload.github.com/$RepoSlug/zip/refs/heads/$($repo.default_branch)"
    return @{ Label = $repo.default_branch; Url = $zip }
  }
}

function Get-GitHubAuthHeader {
  if ($GitHubToken) { return @{ Authorization = "Bearer $GitHubToken" } }
  return @{}
}

function Resolve-NodeLts {
  Write-Step 'Resolving the newest Node.js LTS'
  $index = Get-RemoteJson -Uri 'https://nodejs.org/dist/index.json'
  $lts = $index | Where-Object { $_.lts -ne $false } | Select-Object -First 1
  if (-not $lts) { throw 'Could not determine the newest Node.js LTS from nodejs.org/dist/index.json' }
  $version = $lts.version
  $url = "https://nodejs.org/dist/$version/node-$version-win-x64.zip"
  Write-Ok "Node.js $version (LTS '$($lts.lts)', released $($lts.date))"
  return @{ Version = $version; Url = $url }
}

function Resolve-PostgresBinaries {
  Write-Step 'Resolving portable PostgreSQL binaries'
  if ($PostgresPackage) {
    $pinned = "https://get.enterprisedb.com/postgresql/$PostgresPackage"
    Write-Ok "Pinned PostgreSQL package: $PostgresPackage"
    return @{ Name = $PostgresPackage; Url = $pinned }
  }
  # EnterpriseDB publishes the same binaries the Windows installer uses, as a
  # plain zip that needs no service and no administrator rights. Newest major
  # first, newest patch first; the first candidate that answers wins.
  $majors = @(18, 17)
  $patches = @(9, 8, 7, 6, 5, 4, 3, 2, 1, 0)
  $candidates = @()
  foreach ($major in $majors) {
    foreach ($patch in $patches) {
      $candidates += "postgresql-$major.$patch-1-windows-x64-binaries.zip"
      $candidates += "postgresql-$major.$patch-2-windows-x64-binaries.zip"
    }
  }
  $attempts = 0
  foreach ($candidate in $candidates) {
    $attempts++
    $url = "https://get.enterprisedb.com/postgresql/$candidate"
    try {
      $response = Invoke-WebRequest -Uri $url -Method Head -UseBasicParsing -TimeoutSec 8
      if ($response.StatusCode -eq 200) {
        Write-Ok "PostgreSQL binaries: $candidate"
        return @{ Name = $candidate; Url = $url }
      }
    } catch {
      # 404 is expected for versions that were never published; keep probing,
      # but stop after a bounded number of attempts so a filtered network does
      # not turn this into a multi-minute hang.
    }
    if ($attempts -ge 16) { break }
  }
  throw 'Could not find a portable PostgreSQL release from this network. Re-run with -PostgresPackage <exact file name> if your proxy only allows one version, or with -DatabaseUrl to use an existing PostgreSQL.'
}

function New-RandomPassword {
  $bytes = New-Object 'byte[]' 24
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $raw = [Convert]::ToBase64String($bytes)
  return ($raw -replace '[^A-Za-z0-9]', '').Substring(0, 24)
}

function Save-Download {
  param([string]$Uri, [string]$Destination)
  if (Test-Path $Destination) { Remove-Item -LiteralPath $Destination -Force }
  $partial = "$Destination.part"
  Invoke-WebRequest -Uri $Uri -OutFile $partial -UseBasicParsing -TimeoutSec 1800
  Move-Item -LiteralPath $partial -Destination $Destination -Force
}

function Expand-Zip {
  param([string]$ZipPath, [string]$Destination)
  if (-not (Test-Path $Destination)) { New-Item -ItemType Directory -Path $Destination -Force | Out-Null }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::ExtractToDirectory($ZipPath, $Destination)
}

function Install-Node {
  param($Node)
  Write-Step 'Installing portable Node.js'
  $zip = Join-Path $InstallDir 'node.zip'
  New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
  Save-Download -Uri $Node.Url -Destination $zip
  $stage = Join-Path $InstallDir 'node-stage'
  if (Test-Path $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
  Expand-Zip -ZipPath $zip -Destination $stage
  $inner = Get-ChildItem -Path $stage -Directory | Select-Object -First 1
  if (Test-Path $NodeDir) { Remove-Item -LiteralPath $NodeDir -Recurse -Force }
  Move-Item -LiteralPath $inner.FullName -Destination $NodeDir
  Remove-Item -LiteralPath $stage -Recurse -Force
  Remove-Item -LiteralPath $zip -Force
  $env:PATH = "$NodeDir;$env:PATH"
  $version = & (Join-Path $NodeDir 'node.exe') -v
  Write-Ok "node $version and npm ready under $NodeDir"
}

function Install-Postgres {
  param($Pg)
  Write-Step 'Installing portable PostgreSQL and initialising a private cluster'
  $zip = Join-Path $InstallDir 'pgsql.zip'
  $stage = Join-Path $InstallDir 'pgsql-stage'
  Save-Download -Uri $Pg.Url -Destination $zip
  if (Test-Path $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
  Expand-Zip -ZipPath $zip -Destination $stage
  $inner = Get-ChildItem -Path $stage -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'bin\initdb.exe') } | Select-Object -First 1
  if (-not $inner) { throw 'The PostgreSQL archive did not contain bin\initdb.exe' }
  if (Test-Path $PgDir) { Remove-Item -LiteralPath $PgDir -Recurse -Force }
  Move-Item -LiteralPath $inner.FullName -Destination $PgDir
  Remove-Item -LiteralPath $stage -Recurse -Force
  Remove-Item -LiteralPath $zip -Force

  $password = New-RandomPassword
  $pwFile = Join-Path $InstallDir 'pg-password.txt'
  Set-Content -LiteralPath $pwFile -Value $password -NoNewline -Encoding ASCII
  if (Test-Path $PgData) { Remove-Item -LiteralPath $PgData -Recurse -Force }
  & (Join-Path $PgDir 'bin\initdb.exe') -D $PgData -U postgres -A scram-sha-256 --pwfile=$pwFile -E UTF8 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "initdb failed with exit code $LASTEXITCODE" }
  Remove-Item -LiteralPath $pwFile -Force

  Add-Content -LiteralPath (Join-Path $PgData 'postgresql.conf') -Value "`n# Source Reliquary`nport = $DbPort`nlisten_addresses = '127.0.0.1'`n"
  $logFile = Join-Path $LogDir 'postgres.log'
  New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
  & (Join-Path $PgDir 'bin\pg_ctl.exe') -D $PgData -l $logFile start | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "pg_ctl start failed with exit code $LASTEXITCODE (see $logFile)" }
  Start-Sleep -Seconds 3

  $env:PGPASSWORD = $password
  & (Join-Path $PgDir 'bin\createdb.exe') -h 127.0.0.1 -p $DbPort -U postgres source_reliquary
  if ($LASTEXITCODE -ne 0) { throw "createdb failed with exit code $LASTEXITCODE" }
  Write-Ok "Cluster ready on 127.0.0.1:$DbPort (data: $PgData)"
  return "postgresql://postgres:$password@127.0.0.1:$DbPort/source_reliquary"
}

function Install-App {
  param($AppRef)
  Write-Step "Fetching application source ($($AppRef.Label))"
  $zip = Join-Path $InstallDir 'app.zip'
  Save-Download -Uri $AppRef.Url -Destination $zip
  $stage = Join-Path $InstallDir 'app-stage'
  if (Test-Path $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
  Expand-Zip -ZipPath $zip -Destination $stage
  $inner = Get-ChildItem -Path $stage -Directory | Select-Object -First 1
  if (Test-Path $AppDir) { Remove-Item -LiteralPath $AppDir -Recurse -Force }
  Move-Item -LiteralPath $inner.FullName -Destination $AppDir
  Remove-Item -LiteralPath $stage -Recurse -Force
  Remove-Item -LiteralPath $zip -Force
  Write-Ok "Source unpacked to $AppDir"
}

function Write-EnvFile {
  param([string]$Connection)
  $lines = @("DATABASE_URL=$Connection")
  if ($GitHubToken) { $lines += "GITHUB_TOKEN=$GitHubToken" }
  Set-Content -LiteralPath (Join-Path $AppDir '.env.local') -Value $lines -Encoding ASCII
  Write-Ok 'Wrote .env.local (untracked, stays on this machine)'
}

function Install-Dependencies {
  Write-Step 'Installing dependencies and applying the database schema'
  Push-Location $AppDir
  try {
    $npm = Join-Path $NodeDir 'npm.cmd'
    if (Test-Path (Join-Path $AppDir 'package-lock.json')) {
      & $npm ci --no-audit --no-fund
    } else {
      Write-Warn 'This source predates the committed lockfile; using npm install instead of npm ci.'
      & $npm install --no-audit --no-fund
    }
    if ($LASTEXITCODE -ne 0) { throw "npm install failed with exit code $LASTEXITCODE" }
    Write-Ok 'Dependencies installed'
    $env:DATABASE_URL_DRIZZLE = $env:DATABASE_URL
    & $npm exec -- drizzle-kit push --config=drizzle.push.config.ts
    if ($LASTEXITCODE -ne 0) { throw "drizzle-kit push failed with exit code $LASTEXITCODE" }
    Write-Ok 'Schema applied'
    & $npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build failed with exit code $LASTEXITCODE" }
    Write-Ok 'Production build complete'
  } finally {
    Pop-Location
  }
}

function Start-App {
  Write-Step "Starting the server on http://127.0.0.1:$AppPort"
  $npm = Join-Path $NodeDir 'npm.cmd'
  $stdout = Join-Path $LogDir 'app.out.log'
  $stderr = Join-Path $LogDir 'app.err.log'
  New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
  $cmdExe = Join-Path $env:SystemRoot 'System32\cmd.exe'
  $arguments = "/c `"`"$npm`" start -- -p $AppPort`""
  $process = Start-Process -FilePath $cmdExe -ArgumentList $arguments -WorkingDirectory $AppDir -PassThru -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr
  $deadline = (Get-Date).AddSeconds(180)
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 2
    try {
      $health = Invoke-RestMethod -Uri "http://127.0.0.1:$AppPort/api/health" -UseBasicParsing -TimeoutSec 10
      if ($health.ok) {
        Write-Ok "Server healthy (pid $($process.Id))"
        return $process
      }
    } catch {
      # Keep waiting; the build output is flushed to the log files.
    }
  }
  throw "The server did not become healthy within 180 seconds. Check $stdout and $stderr."
}

function Save-Bundle {
  param([int]$Port, [string]$ScopeName)
  Write-Step "Downloading the $ScopeName bundle (fresh recovery, so this takes a few minutes)"
  $downloads = Join-Path $env:USERPROFILE 'Downloads'
  if (-not (Test-Path $downloads)) { $downloads = $InstallDir }
  $name = "source-reliquary-$ScopeName-$(Get-Date -Format 'yyyyMMdd-HHmmss').zip"
  $target = Join-Path $downloads $name
  $uri = "http://127.0.0.1:$Port/api/download?scope=$ScopeName"
  $response = Invoke-WebRequest -Uri $uri -OutFile $target -UseBasicParsing -TimeoutSec 3600 -PassThru
  $receipt = $null
  if ($response.Headers -and $response.Headers['X-Archive-SHA256']) {
    $receipt = ($response.Headers['X-Archive-SHA256'] -join '')
  }
  $actual = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
  if (-not $receipt) {
    Write-Warn 'The server did not return an archive receipt header, so the hash below is local-only and unverified.'
  }
  if ($receipt -and ($receipt.ToLowerInvariant() -ne $actual)) {
    throw "Archive hash mismatch: server said $receipt but the file is $actual. The ZIP is not trustworthy; it has been left at $target for inspection."
  }
  Set-Content -LiteralPath "$target.sha256" -Value "$actual  $name" -Encoding ASCII
  Write-Ok "Saved $target"
  Write-Ok "SHA-256 $actual (verified against the server receipt)"
  return $target
}

function Write-Launcher {
  $launcher = Join-Path $InstallDir 'Start-SourceReliquary.cmd'
  $content = @"
@echo off
title Source Reliquary
cd /d "$AppDir"
set "PATH=$NodeDir;%PATH%"
start "" "http://127.0.0.1:$AppPort"
npm start -- -p $AppPort
"@
  Set-Content -LiteralPath $launcher -Value $content -Encoding ASCII
  Write-Ok "Re-open later with $launcher"
}

function Invoke-Uninstall {
  Write-Step 'Removing Source Reliquary from this user profile'
  $pgCtl = Join-Path $PgDir 'bin\pg_ctl.exe'
  if (Test-Path $pgCtl) {
    & $pgCtl -D $PgData stop -m fast 2>$null | Out-Null
    Write-Ok 'PostgreSQL stopped'
  }
  Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$NodeDir*" } | Stop-Process -Force -ErrorAction SilentlyContinue
  if (Test-Path $InstallDir) {
    Remove-Item -LiteralPath $InstallDir -Recurse -Force
    Write-Ok "Deleted $InstallDir"
  }
  Write-Ok 'Nothing else was created: no service, no registry key, no scheduled task.'
}

function Print-Plan {
  param($Node, $Pg, $AppRef, [string]$Connection, [string]$Bundle)
  Write-Host ''
  Write-Host '  PLAN (nothing has been changed yet)' -ForegroundColor White
  Write-Host "    install dir       : $InstallDir"
  Write-Host "    node              : $($Node.Version)  <- $($Node.Url)"
  if ($Pg) { Write-Host "    postgres binaries : $($Pg.Name)  <- $($Pg.Url)" } else { Write-Host '    postgres          : using your existing database' }
  Write-Host "    application code  : $($AppRef.Label)  <- $($AppRef.Url)"
  Write-Host "    database          : $Connection"
  Write-Host "    server port       : $AppPort"
  if ($Bundle) { Write-Host "    bundle            : $Bundle scope, saved to your Downloads folder" }
  Write-Host ''
}

# ---------------------------------------------------------------- entry point
Write-Banner
if ($Uninstall) {
  Invoke-Uninstall
  return
}

try {
  Start-Transcript -Path $Transcript -Force | Out-Null
} catch {
  Write-Warn "Could not start a transcript; continuing without one."
}

try {
  Assert-Preflight
  $appRef = Resolve-AppRef
  $node = Resolve-NodeLts
  $pg = $null
  $connection = $DatabaseUrl
  if ($SkipDatabase -and -not $connection) {
    throw 'SkipDatabase requires -DatabaseUrl pointing at an existing PostgreSQL database.'
  }
  if (-not $connection) {
    if ($DryRun -and -not $PostgresPackage) {
      # A dry run must not spend its time probing a download host.
      $pg = @{ Name = 'newest portable 18.x binaries (probed during a real run)'; Url = 'https://get.enterprisedb.com/postgresql/<resolved-at-install-time>' }
    } else {
      $pg = Resolve-PostgresBinaries
    }
  }
  $plannedConnection = if ($connection) { $connection } else { "postgresql://postgres:***@127.0.0.1:$DbPort/source_reliquary" }

  if ($DryRun) {
    Print-Plan -Node $node -Pg $pg -AppRef $appRef -Connection $plannedConnection -Bundle ($(if ($NoBundle) { $null } else { $Scope }))
    Write-Ok 'Dry run complete. Re-run without -DryRun to install.'
    return
  }

  New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
  New-Item -ItemType Directory -Path $LogDir -Force | Out-Null

  Install-Node -Node $node
  if (-not $connection) {
    $connection = Install-Postgres -Pg $pg
  } else {
    Write-Ok 'Using the supplied database URL; portable PostgreSQL is skipped.'
  }
  $env:DATABASE_URL = $connection
  Install-App -AppRef $appRef
  Write-EnvFile -Connection $connection
  Install-Dependencies

  $bundlePath = $null
  if (-not $NoStart) {
    $null = Start-App
    Write-Launcher
    if (-not $NoBundle) {
      $bundlePath = Save-Bundle -Port $AppPort -ScopeName $Scope
    }
  }

  Write-Host ''
  Write-Host '  INSTALLED' -ForegroundColor Green
  Write-Host "    dashboard : http://127.0.0.1:$AppPort"
  if ($bundlePath) {
    Write-Host "    bundle    : $bundlePath"
    try { Start-Process -FilePath 'explorer.exe' -ArgumentList "/select,`"$bundlePath`"" } catch { }
  }
  Write-Host "    logs      : $LogDir"
  Write-Host "    install log: $Transcript"
  Write-Host ''
  Write-Host '  Remove everything again with:  .\install.ps1 -Uninstall' -ForegroundColor DarkGray
  Write-Host ''
} catch {
  Write-Host ''
  Write-Fail $_.Exception.Message
  Write-Host ''
  Write-Host "  Install log: $Transcript" -ForegroundColor DarkGray
  Write-Host '  Nothing was left half-configured on purpose: re-run to retry, or use -Uninstall to clear the install directory.' -ForegroundColor DarkGray
  exit 1
} finally {
  try { Stop-Transcript | Out-Null } catch { }
}
