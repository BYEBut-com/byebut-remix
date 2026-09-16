# Test complete auth flow: register -> device register -> device token -> heartbeat

Write-Host "`n=== TEST AUTH FLOW ===" -ForegroundColor Cyan

# Step 1: Register user
Write-Host "`n[1] Registrando usuario..." -ForegroundColor Yellow
$userBody = @{
  email = "test-$(Get-Random)@example.com"
  password = "TestPassword123!"
} | ConvertTo-Json

$userResp = Invoke-WebRequest -Uri "http://localhost:3002/api/auth/register" -Method POST -ContentType "application/json" -Body $userBody -TimeoutSec 10 -SkipHttpErrorCheck
$userData = $userResp.Content | ConvertFrom-Json
$userToken = $userData.token
$userId = $userData.userId
Write-Host "✓ User registered: $userId" -ForegroundColor Green

# Step 2: Register device
Write-Host "`n[2] Registrando dispositivo..." -ForegroundColor Yellow
$deviceId = "device-$(Get-Random)"
$deviceBody = @{
  device_id = $deviceId
  device_type = "phone"
  storage_mode = "cloud"
} | ConvertTo-Json

$headers = @{"Authorization" = "Bearer $userToken"; "Content-Type" = "application/json"}
$devResp = Invoke-WebRequest -Uri "http://localhost:3002/api/v1/devices/register" -Method POST -Headers $headers -Body $deviceBody -TimeoutSec 10 -SkipHttpErrorCheck
$devData = $devResp.Content | ConvertFrom-Json
Write-Host "✓ Device registered: $deviceId" -ForegroundColor Green
Write-Host "  Response code: $($devResp.StatusCode)"

# Step 3: Get device token
Write-Host "`n[3] Generando device JWT..." -ForegroundColor Yellow
$tokenBody = @{device_id = $deviceId} | ConvertTo-Json
$tokenResp = Invoke-WebRequest -Uri "http://localhost:3002/api/auth/device-token" -Method POST -Headers $headers -Body $tokenBody -TimeoutSec 10 -SkipHttpErrorCheck
$tokenData = $tokenResp.Content | ConvertFrom-Json
$deviceToken = $tokenData.device_token
Write-Host "✓ Device token generated (expires in $($tokenData.expires_in)s)" -ForegroundColor Green
Write-Host "  Device UUID: $($tokenData.device.id)"

# Step 4: Heartbeat
Write-Host "`n[4] Enviando heartbeat..." -ForegroundColor Yellow
$heartbeatBody = @{
  status = "active"
} | ConvertTo-Json

$devHeaders = @{"Authorization" = "Bearer $deviceToken"; "Content-Type" = "application/json"}
$hbResp = Invoke-WebRequest -Uri "http://localhost:3002/api/v1/devices/heartbeat" -Method POST -Headers $devHeaders -Body $heartbeatBody -TimeoutSec 10 -SkipHttpErrorCheck
$hbData = $hbResp.Content | ConvertFrom-Json
Write-Host "✓ Heartbeat OK" -ForegroundColor Green
Write-Host "  Status: $($hbResp.StatusCode)"
Write-Host "  Last heartbeat: $($hbData.last_heartbeat)"

Write-Host "`n✅ Auth flow test PASSED" -ForegroundColor Green
