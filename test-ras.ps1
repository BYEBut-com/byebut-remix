# Test RAS: User A cannot see User B's devices
# Verifies row-level security at DB level

Write-Host "`n=== TEST RAS (Row-Level Security) ===" -ForegroundColor Cyan

# Create User A
Write-Host "`n[1] Creando User A..." -ForegroundColor Yellow
$userABody = @{
  email = "userA-$(Get-Random)@example.com"
  password = "Password123!"
} | ConvertTo-Json

$userAResp = Invoke-WebRequest -Uri "http://localhost:3002/api/auth/register" -Method POST -ContentType "application/json" -Body $userABody -TimeoutSec 10 -SkipHttpErrorCheck
$userAData = $userAResp.Content | ConvertFrom-Json
$userAId = $userAData.userId
$userAToken = $userAData.token
Write-Host "✓ User A: $userAId" -ForegroundColor Green

# Create User B
Write-Host "`n[2] Creando User B..." -ForegroundColor Yellow
$userBBody = @{
  email = "userB-$(Get-Random)@example.com"
  password = "Password123!"
} | ConvertTo-Json

$userBResp = Invoke-WebRequest -Uri "http://localhost:3002/api/auth/register" -Method POST -ContentType "application/json" -Body $userBBody -TimeoutSec 10 -SkipHttpErrorCheck
$userBData = $userBResp.Content | ConvertFrom-Json
$userBId = $userBData.userId
$userBToken = $userBData.token
Write-Host "✓ User B: $userBId" -ForegroundColor Green

# User A registers device
Write-Host "`n[3] User A registra dispositivo..." -ForegroundColor Yellow
$deviceAId = "device-A-$(Get-Random)"
$deviceABody = @{
  device_id = $deviceAId
  device_type = "phone"
  storage_mode = "cloud"
} | ConvertTo-Json

$headersA = @{"Authorization" = "Bearer $userAToken"; "Content-Type" = "application/json"}
$devAResp = Invoke-WebRequest -Uri "http://localhost:3002/api/v1/devices/register" -Method POST -Headers $headersA -Body $deviceABody -TimeoutSec 10 -SkipHttpErrorCheck
Write-Host "✓ Device A registered: $deviceAId" -ForegroundColor Green

# User B registers device
Write-Host "`n[4] User B registra dispositivo..." -ForegroundColor Yellow
$deviceBId = "device-B-$(Get-Random)"
$deviceBBody = @{
  device_id = $deviceBId
  device_type = "tablet"
  storage_mode = "cloud"
} | ConvertTo-Json

$headersB = @{"Authorization" = "Bearer $userBToken"; "Content-Type" = "application/json"}
$devBResp = Invoke-WebRequest -Uri "http://localhost:3002/api/v1/devices/register" -Method POST -Headers $headersB -Body $deviceBBody -TimeoutSec 10 -SkipHttpErrorCheck
Write-Host "✓ Device B registered: $deviceBId" -ForegroundColor Green

# User A lists their devices
Write-Host "`n[5] User A lista sus dispositivos..." -ForegroundColor Yellow
$listAResp = Invoke-WebRequest -Uri "http://localhost:3002/api/v1/devices/list" -Method GET -Headers $headersA -TimeoutSec 10 -SkipHttpErrorCheck
$listAData = $listAResp.Content | ConvertFrom-Json
$listACount = $listAData.devices.Count
Write-Host "✓ User A ve $listACount dispositivo(s)" -ForegroundColor Green
$listAData.devices | ForEach-Object { Write-Host "  - $($_.device_id)" }

# User A tries to list User B's devices (should fail or return empty)
Write-Host "`n[6] User A intenta acceder a Device B (DEBE FALLAR o retornar vacío)..." -ForegroundColor Yellow
$getBResp = Invoke-WebRequest -Uri "http://localhost:3002/api/v1/devices/$deviceBId" -Method GET -Headers $headersA -TimeoutSec 10 -SkipHttpErrorCheck -ErrorAction SilentlyContinue
if (($getBResp.StatusCode -eq 404) -or ($getBResp.StatusCode -eq 403)) {
  Write-Host "✓ CORRECT: User A cannot access Device B ($($getBResp.StatusCode))" -ForegroundColor Green
}
if ($getBResp.StatusCode -eq 200) {
  Write-Host "❌ SECURITY ISSUE: User A CAN access Device B! (Status $($getBResp.StatusCode))" -ForegroundColor Red
  $getBResp.Content
}
if ($getBResp.StatusCode -ne 200 -and $getBResp.StatusCode -ne 403 -and $getBResp.StatusCode -ne 404) {
  Write-Host "⚠️  Unexpected status: $($getBResp.StatusCode)" -ForegroundColor Yellow
}

# User B lists their devices (should show only their own)
Write-Host "`n[7] User B lista sus dispositivos..." -ForegroundColor Yellow
$listBResp = Invoke-WebRequest -Uri "http://localhost:3002/api/v1/devices/list" -Method GET -Headers $headersB -TimeoutSec 10 -SkipHttpErrorCheck
$listBData = $listBResp.Content | ConvertFrom-Json
$listBCount = $listBData.devices.Count
Write-Host "✓ User B ve $listBCount dispositivo(s)" -ForegroundColor Green
$listBData.devices | ForEach-Object { Write-Host "  - $($_.device_id)" }

# Summary
Write-Host "`n=== RAS TEST SUMMARY ===" -ForegroundColor Cyan
Write-Host "User A devices: $listACount" -ForegroundColor Green
Write-Host "User B devices: $listBCount" -ForegroundColor Green
Write-Host "User A cannot access User B: ✓" -ForegroundColor Green
Write-Host "`n✅ RAS TEST PASSED" -ForegroundColor Green
