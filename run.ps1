# Khởi động toàn bộ stack dev "Băng Sóng Bạc": PostgreSQL (Docker) + API .NET + Vite.
# Dùng: .\run.ps1 [--client-only] [--stop] [--help] [tham số cho Vite…]
# Nếu bị chặn bởi ExecutionPolicy, chạy:
#   powershell -ExecutionPolicy Bypass -File .\run.ps1
# Tương thích Windows PowerShell 5.1 và pwsh 7. File phải lưu UTF-8 có BOM.

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Set-Location -LiteralPath $PSScriptRoot

function Write-Info($m) { Write-Host "==> $m" -ForegroundColor Cyan }
function Write-Ok($m)   { Write-Host "[OK] $m" -ForegroundColor Green }
function Write-Warn($m) { Write-Host "Cảnh báo: $m" -ForegroundColor Yellow }
function Stop-Script($m) {
  Write-Host "Lỗi: $m" -ForegroundColor Red
  exit 1
}

function Show-Usage {
  Write-Host @'
Cách dùng: .\run.ps1 [--client-only] [--stop] [--help] [tham số cho Vite…]

  (không tham số)  Bật CSDL PostgreSQL (Docker), chờ sẵn sàng, rồi chạy API .NET + Vite
                   (tương đương `npm run dev`). Ctrl+C tắt API và Vite.
  --client-only    Chỉ chạy Vite (bỏ qua Docker và API). Xem game chế độ giả ở
                   http://localhost:5173/?mock=1
  --stop           Dừng container CSDL (docker compose stop), giữ nguyên dữ liệu.
  --help, -h       In hướng dẫn này.

Mọi tham số khác được chuyển cho Vite.
Yêu cầu: Node ^22.12 || ^24 || >=26, .NET SDK 10.x, Docker (có docker compose).
Nếu bị chặn bởi ExecutionPolicy: powershell -ExecutionPolicy Bypass -File .\run.ps1
'@
}

$clientOnly = $false
$stop = $false
$viteArgs = @()
foreach ($a in $args) {
  if ($a -eq '--help' -or $a -eq '-h') { Show-Usage; exit 0 }
  elseif ($a -eq '--stop') { $stop = $true }
  elseif ($a -eq '--client-only') { $clientOnly = $true }
  else { $viteArgs += [string]$a }
}

$script:ComposeLegacy = $false

function Initialize-Compose {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Stop-Script "Không tìm thấy 'docker'. Cài Docker Desktop (https://www.docker.com/products/docker-desktop) rồi chạy lại."
  }
  & docker compose version 2>&1 | Out-Null
  if ($LASTEXITCODE -eq 0) {
    $script:ComposeLegacy = $false
  }
  elseif (Get-Command docker-compose -ErrorAction SilentlyContinue) {
    $script:ComposeLegacy = $true
  }
  else {
    Stop-Script "Không tìm thấy 'docker compose' (hay 'docker-compose'). Cài Docker Desktop hoặc plugin Compose rồi chạy lại."
  }
}

function Invoke-Compose {
  if ($script:ComposeLegacy) { & docker-compose @args }
  else { & docker compose @args }
}

function Assert-DockerDaemon {
  & docker info 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Stop-Script "Docker daemon chưa chạy. Hãy mở Docker Desktop rồi chạy lại."
  }
}

function Test-PortOpen([int]$port) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $task = $client.ConnectAsync('localhost', $port)
    if ($task.Wait(1000) -and $client.Connected) { return $true }
    return $false
  }
  catch { return $false }
  finally { $client.Close() }
}

# --stop: chỉ dừng container CSDL, giữ dữ liệu.
if ($stop) {
  Initialize-Compose
  Assert-DockerDaemon
  Write-Info 'Dừng container CSDL (dữ liệu được giữ nguyên)…'
  Invoke-Compose stop
  if ($LASTEXITCODE -ne 0) { Stop-Script 'docker compose stop thất bại.' }
  Write-Ok 'Đã dừng CSDL.'
  exit 0
}

# Kiểm công cụ.
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Stop-Script "Không tìm thấy 'node'. Cài Node.js 22.12+ (https://nodejs.org) rồi chạy lại."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  Stop-Script "Không tìm thấy 'npm'. Cài lại Node.js (kèm npm) từ https://nodejs.org rồi chạy lại."
}

$nodeVer = ((& node -v 2>$null) | Out-String).Trim()
$nodeOk = $false
if ($nodeVer -match '^v(\d+)\.(\d+)') {
  $nMajor = [int]$Matches[1]
  $nMinor = [int]$Matches[2]
  if ($nMajor -eq 22 -and $nMinor -ge 12) { $nodeOk = $true }
  if ($nMajor -eq 24 -or $nMajor -ge 26) { $nodeOk = $true }
}
if (-not $nodeOk) {
  Write-Warn "Node $nodeVer nằm ngoài khoảng được hỗ trợ (^22.12 || ^24 || >=26). Vẫn tiếp tục, nhưng có thể lỗi."
}

# Vite 8 không cho chạy hai phiên dev cùng một dự án: báo sớm thay vì để cả stack khởi động rồi mới sập.
$viteLock = ((& node scripts/vite-lock-check.mjs 2>$null) | Out-String).Trim()
# (Bỏ qua khi người dùng chủ động truyền --bypass-lock cho Vite.)
if (($LASTEXITCODE -eq 3) -and ($viteArgs -notcontains '--bypass-lock')) {
  Stop-Script "Dự án này đang có một phiên Vite dev chạy sẵn ở $viteLock. Hãy tắt phiên đó (Ctrl+C ở terminal đang chạy nó) rồi chạy lại."
}

if (-not $clientOnly) {
  Initialize-Compose
  Assert-DockerDaemon
  if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
    Stop-Script "Không tìm thấy 'dotnet'. Cài .NET SDK 10 (https://dotnet.microsoft.com/download/dotnet/10.0) rồi chạy lại."
  }
  $sdks = @(& dotnet --list-sdks 2>$null)
  $sdk10 = @($sdks | Where-Object { "$_" -match '^10\.' })
  if ($sdk10.Count -eq 0) {
    Stop-Script 'Chưa có .NET SDK 10.x (dự án dùng net10.0). Cài từ https://dotnet.microsoft.com/download/dotnet/10.0 rồi chạy lại.'
  }

  # Cổng 5080 phải trống.
  if (Test-PortOpen 5080) {
    Stop-Script 'Cổng 5080 đang có tiến trình lắng nghe. Có thể là phiên dev cũ đang chạy mã cũ, hãy tắt nó rồi chạy lại.'
  }

  Write-Info 'Bật CSDL PostgreSQL (docker compose up -d)…'
  Invoke-Compose up -d
  if ($LASTEXITCODE -ne 0) { Stop-Script 'docker compose up -d thất bại.' }

  Write-Info 'Chờ CSDL sẵn sàng (tối đa 60 giây)…'
  $cid = ((Invoke-Compose ps -q db 2>$null) | Out-String).Trim()
  if (-not $cid) { Stop-Script "Không tìm thấy container 'db'. Xem: docker compose ps" }
  $status = ''
  for ($i = 0; $i -lt 60; $i++) {
    $status = ((& docker inspect -f '{{.State.Health.Status}}' $cid 2>$null) | Out-String).Trim()
    if ($status -eq 'healthy') { break }
    Start-Sleep -Seconds 1
  }
  if ($status -ne 'healthy') {
    if (-not $status) { $status = 'không rõ' }
    Stop-Script "CSDL chưa healthy sau 60 giây (trạng thái: $status). Xem log: docker compose logs db"
  }
  Write-Ok 'CSDL đã sẵn sàng.'
}

# npm install khi cần.
$needInstall = $false
if (-not (Test-Path -LiteralPath 'node_modules')) {
  $needInstall = $true
}
else {
  $lock = Get-Item -LiteralPath 'package-lock.json' -ErrorAction SilentlyContinue
  $stamp = Get-Item -LiteralPath 'node_modules/.package-lock.json' -ErrorAction SilentlyContinue
  if ($lock -and (-not $stamp -or $lock.LastWriteTimeUtc -gt $stamp.LastWriteTimeUtc)) { $needInstall = $true }
}
if ($needInstall) {
  Write-Info 'Cài phụ thuộc (npm install)…'
  & npm install
  if ($LASTEXITCODE -ne 0) { Stop-Script 'npm install thất bại.' }
}
else {
  Write-Info 'Bỏ qua npm install (node_modules đã cập nhật).'
}

Write-Host ''
if ($clientOnly) {
  Write-Ok 'Chạy chế độ chỉ client.'
  Write-Host '  Game (chế độ giả): http://localhost:5173/?mock=1'
}
else {
  Write-Ok 'Sẵn sàng khởi động.'
  Write-Host '  Game:  http://localhost:5173  (nếu Vite chọn cổng khác, xem dòng [client] trong log)'
  Write-Host '  API:   http://localhost:5080/api/health'
  Write-Host '  Ctrl+C tắt API + Vite; CSDL vẫn chạy nền, dừng bằng: .\run.ps1 --stop'
}
Write-Host ''

$nodeArgs = @('scripts/dev.mjs')
if ($clientOnly) { $nodeArgs += '--client-only' }
$nodeArgs += $viteArgs
& node @nodeArgs
exit $LASTEXITCODE
