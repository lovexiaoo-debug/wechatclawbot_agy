param(
    [switch]$KeepData
)

$ErrorActionPreference = "Stop"

$TargetDir = Join-Path $env:USERPROFILE ".gemini\config\plugins\wechat-antigravity"
$DataDir = Join-Path $env:USERPROFILE ".wechat-antigravity"
$LockFile = Join-Path $DataDir "listener.lock"

if (Test-Path $LockFile) {
    $rawPid = (Get-Content $LockFile -Raw -ErrorAction SilentlyContinue)
    if ($rawPid -and $rawPid.Trim() -match '^\d+$') {
        $lockPid = [int]$rawPid.Trim()
        $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $lockPid" -ErrorAction SilentlyContinue
        if ($proc -and $proc.CommandLine -match 'register_loader\.js.*main\.mjs') {
            Write-Host "Stopping running wechat-bridge sidecar (PID $lockPid)..."
            Stop-Process -Id $lockPid -Force -ErrorAction SilentlyContinue
            Start-Sleep -Milliseconds 300
        }
    }
}

if (Test-Path $TargetDir) {
    Remove-Item -Recurse -Force $TargetDir
    Write-Host "Removed plugin directory: $TargetDir"
}

if (-not $KeepData -and (Test-Path $DataDir)) {
    Remove-Item -Recurse -Force $DataDir
    Write-Host "Removed WeChat data directory: $DataDir"
}
