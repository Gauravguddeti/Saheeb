# start.ps1 - Start Saheeb backend + frontend
$root = $PSScriptRoot

Write-Host ""
Write-Host " Starting Saheeb..." -ForegroundColor Cyan
Write-Host ""

# --- Backend ---
$python = Join-Path $root ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) {
    Write-Host "[ERROR] Python venv not found at $python" -ForegroundColor Red
    Write-Host "        Run: python -m venv .venv  then  pip install -r requirements.txt" -ForegroundColor Yellow
    exit 1
}

Write-Host "[1/2] Starting backend  (http://localhost:8000) ..." -ForegroundColor Green
$backend = Start-Process -FilePath $python `
    -ArgumentList (Join-Path $root "backend\server.py") `
    -WorkingDirectory $root `
    -PassThru `
    -WindowStyle Normal

# --- Frontend ---
$frontendDir = Join-Path $root "dSMsj0iBpjL-1772387860465"
$nodeModules  = Join-Path $frontendDir "node_modules"

if (-not (Test-Path $nodeModules)) {
    Write-Host "[INFO] node_modules missing - running npm install..." -ForegroundColor Yellow
    Push-Location $frontendDir
    npm install --silent
    Pop-Location
}

Write-Host "[2/2] Starting frontend (http://localhost:3000) ..." -ForegroundColor Green
$frontend = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", "npm run dev" `
    -WorkingDirectory $frontendDir `
    -PassThru `
    -WindowStyle Normal

# --- Summary ---
Write-Host ""
Write-Host "  Both servers are starting in separate windows." -ForegroundColor Cyan
Write-Host ""
Write-Host "  Backend  ->  http://localhost:8000" -ForegroundColor White
Write-Host "  Frontend ->  http://localhost:3000" -ForegroundColor White
Write-Host ""
Write-Host "  Close the server windows (or press Ctrl+C) to stop." -ForegroundColor DarkGray
Write-Host ""

try {
    $pids = @($backend.Id)
    if ($frontend -and $frontend.Id) { $pids += $frontend.Id }
    Wait-Process -Id $pids
} catch {
    try { Stop-Process -Id $backend.Id  -Force -ErrorAction SilentlyContinue } catch {}
    try { Stop-Process -Id $frontend.Id -Force -ErrorAction SilentlyContinue } catch {}
}
