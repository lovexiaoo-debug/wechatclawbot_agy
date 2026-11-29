$ErrorActionPreference = "Stop"

$RepoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
$TargetDir = Join-Path $env:USERPROFILE ".gemini\config\plugins\wechat-antigravity"
$StagingDir = Join-Path $env:TEMP "wechat-antigravity-staging"

Push-Location $RepoRoot
try {
    if (-not (Test-Path (Join-Path $RepoRoot "node_modules\typescript"))) {
        Write-Host "Installing build dependencies..."
        & cmd /c "npm install --no-audit --no-fund"
        if ($LASTEXITCODE -ne 0) {
            throw "npm install failed with exit code $LASTEXITCODE"
        }
    }

    Write-Host "Building wechat-antigravity..."
    & cmd /c "npx tsc"
    if ($LASTEXITCODE -ne 0) {
        throw "TypeScript build failed with exit code $LASTEXITCODE"
    }
} finally {
    Pop-Location
}

if (Test-Path $StagingDir) {
    Remove-Item -Recurse -Force $StagingDir
}
New-Item -ItemType Directory -Path $StagingDir -Force | Out-Null

# Copy runtime files
Copy-Item -Path (Join-Path $RepoRoot "plugin.json") -Destination $StagingDir -Force
Copy-Item -Path (Join-Path $RepoRoot "package.json") -Destination $StagingDir -Force
Copy-Item -Path (Join-Path $RepoRoot "dist") -Destination $StagingDir -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "sidecars") -Destination $StagingDir -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "scripts") -Destination $StagingDir -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "skills") -Destination $StagingDir -Recurse -Force
Copy-Item -Path (Join-Path $RepoRoot "rules") -Destination $StagingDir -Recurse -Force

$AssetsSrc = Join-Path $RepoRoot "assets"
if (Test-Path $AssetsSrc) {
    Copy-Item -Path $AssetsSrc -Destination $StagingDir -Recurse -Force
}

$NeedNpmInstall = -not (Test-Path (Join-Path $TargetDir "node_modules\qrcode"))
if ($NeedNpmInstall) {
    Push-Location $StagingDir
    try {
        & cmd /c "npm install --omit=dev --no-audit --no-fund"
        if ($LASTEXITCODE -ne 0) {
            throw "Production npm install failed with exit code $LASTEXITCODE"
        }
    } finally {
        Pop-Location
    }
}

if (-not (Test-Path $TargetDir)) {
    New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null
}
$TargetDist = Join-Path $TargetDir "dist"
if (Test-Path $TargetDist) {
    Remove-Item -Recurse -Force (Join-Path $TargetDist "*") -ErrorAction SilentlyContinue
}
Copy-Item -Path (Join-Path $StagingDir "*") -Destination $TargetDir -Recurse -Force
Remove-Item -Recurse -Force $StagingDir -ErrorAction SilentlyContinue

Write-Host "Installed wechat-antigravity plugin to: $TargetDir"

$LockFile = Join-Path $env:USERPROFILE ".wechat-antigravity\listener.lock"
if (Test-Path $LockFile) {
    $rawPid = (Get-Content $LockFile -Raw -ErrorAction SilentlyContinue)
    if ($rawPid -and $rawPid.Trim() -match '^\d+$') {
        $lockPid = [int]$rawPid.Trim()
        $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $lockPid" -ErrorAction SilentlyContinue
        if ($proc -and $proc.CommandLine -match 'register_loader\.js.*main\.mjs') {
            Write-Host "Stopping running wechat-bridge sidecar (PID $lockPid) to trigger restart..."
            Stop-Process -Id $lockPid -Force -ErrorAction SilentlyContinue
        }
    }
}
