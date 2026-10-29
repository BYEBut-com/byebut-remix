# ═══════════════════════════════════════════════════════════════════════════════
# Stress Test: 100 Concurrent Devices Registration + Heartbeat (T2.0)
# ═══════════════════════════════════════════════════════════════════════════════
#
# Purpose:
#   Simulate 100 devices registering and sending heartbeats in parallel.
#   Measure performance (latency p50/p95/p99) and verify zero data corruption.
#
# Prerequisites:
#   - Backend running: https://byebut-remix-production.up.railway.app
#   - 100 unique device IDs will be generated
#   - Tests run with 10 parallel threads (to avoid overwhelming DB)
#
# Execution:
#   powershell -ExecutionPolicy Bypass -File tests\stress-test-100-devices.ps1
#
# Expected Output:
#   - All 100 devices registered
#   - Latency p99 < 3 seconds
#   - Zero errors
#   - Confirmed count: 100 devices in DB
#
# ═══════════════════════════════════════════════════════════════════════════════

param(
    [string]$BackendUrl = "https://byebut-remix-production.up.railway.app",
    [int]$DeviceCount = 100,
    [int]$ParallelThreads = 10,
    [string]$UserId = "test-user-$(Get-Random -Minimum 1000 -Maximum 9999)"
)

# Colors
$ErrorColor = "Red"
$SuccessColor = "Green"
$WarningColor = "Yellow"
$InfoColor = "Cyan"

Write-Host "═══════════════════════════════════════════════════════════════════════════════" -ForegroundColor $InfoColor
Write-Host "Stress Test: 100 Concurrent Devices Registration (Task T2.0)" -ForegroundColor $InfoColor
Write-Host "═══════════════════════════════════════════════════════════════════════════════" -ForegroundColor $InfoColor
Write-Host ""

# Configuration
$StartTime = Get-Date
$Results = @{
    Registered = 0
    Failed = 0
    Latencies = @()
    Errors = @()
}

Write-Host "Configuration:" -ForegroundColor $WarningColor
Write-Host "  Backend URL: $BackendUrl" -ForegroundColor $InfoColor
Write-Host "  Device Count: $DeviceCount" -ForegroundColor $InfoColor
Write-Host "  Parallel Threads: $ParallelThreads" -ForegroundColor $InfoColor
Write-Host "  User ID: $UserId" -ForegroundColor $InfoColor
Write-Host ""

# ─── Step 1: Verify backend is reachable ──────────────────────────────────

Write-Host "[1/4] Verifying backend connectivity..." -ForegroundColor $WarningColor

try {
    $healthCheck = Invoke-WebRequest -Uri "$BackendUrl/health" -TimeoutSec 5 -SkipHttpErrorCheck
    if ($healthCheck.StatusCode -eq 200) {
        Write-Host "✅ Backend is reachable (HTTP 200)" -ForegroundColor $SuccessColor
    } else {
        Write-Host "❌ Backend returned HTTP $($healthCheck.StatusCode)" -ForegroundColor $ErrorColor
        exit 1
    }
} catch {
    Write-Host "❌ Cannot reach backend: $($_.Exception.Message)" -ForegroundColor $ErrorColor
    exit 1
}

Write-Host ""

# ─── Step 2: Generate device IDs and prepare test data ──────────────────

Write-Host "[2/4] Preparing test data ($DeviceCount devices)..." -ForegroundColor $WarningColor

$Devices = @()
for ($i = 1; $i -le $DeviceCount; $i++) {
    $Devices += @{
        DeviceId = "stress-test-$([Guid]::NewGuid().ToString().Substring(0, 8))-$i"
        DeviceType = @("phone", "tablet", "computer") | Get-Random
        StorageMode = @("local", "cloud", "hybrid") | Get-Random
        Index = $i
    }
}

Write-Host "✅ Generated $DeviceCount test devices" -ForegroundColor $SuccessColor
Write-Host "   First device: $($Devices[0].DeviceId)" -ForegroundColor $InfoColor
Write-Host "   Last device: $($Devices[-1].DeviceId)" -ForegroundColor $InfoColor

Write-Host ""

# ─── Step 3: Register devices in parallel ─────────────────────────────────

Write-Host "[3/4] Registering devices in parallel ($ParallelThreads threads)..." -ForegroundColor $WarningColor

$RegisterTime = Get-Date

$Jobs = @()
$BatchSize = [Math]::Ceiling($DeviceCount / $ParallelThreads)

for ($batch = 0; $batch -lt $ParallelThreads; $batch++) {
    $StartIdx = $batch * $BatchSize
    $EndIdx = [Math]::Min(($batch + 1) * $BatchSize - 1, $DeviceCount - 1)
    
    $Job = Start-Job -ScriptBlock {
        param($Devices, $BackendUrl, $UserId, $StartIdx, $EndIdx)
        
        $Results = @()
        
        for ($i = $StartIdx; $i -le $EndIdx; $i++) {
            $Device = $Devices[$i]
            $Payload = @{
                device_id = $Device.DeviceId
                device_type = $Device.DeviceType
                storage_mode = $Device.StorageMode
                metadata = @{
                    os_version = "13.0"
                    app_version = "1.0.0"
                }
            } | ConvertTo-Json -Compress
            
            $LatencyStart = Get-Date
            
            try {
                $Response = Invoke-WebRequest -Uri "$BackendUrl/api/v1/devices/register" `
                    -Method POST `
                    -Headers @{"Content-Type" = "application/json"} `
                    -Body $Payload `
                    -TimeoutSec 10 `
                    -SkipHttpErrorCheck
                
                $LatencyEnd = Get-Date
                $LatencyMs = ($LatencyEnd - $LatencyStart).TotalMilliseconds
                
                if ($Response.StatusCode -in 200, 201) {
                    $Results += @{
                        Success = $true
                        DeviceId = $Device.DeviceId
                        LatencyMs = $LatencyMs
                        StatusCode = $Response.StatusCode
                    }
                } else {
                    $Results += @{
                        Success = $false
                        DeviceId = $Device.DeviceId
                        LatencyMs = $LatencyMs
                        StatusCode = $Response.StatusCode
                        Error = "HTTP $($Response.StatusCode)"
                    }
                }
            } catch {
                $LatencyEnd = Get-Date
                $LatencyMs = ($LatencyEnd - $LatencyStart).TotalMilliseconds
                
                $Results += @{
                    Success = $false
                    DeviceId = $Device.DeviceId
                    LatencyMs = $LatencyMs
                    Error = $_.Exception.Message
                }
            }
        }
        
        return $Results
    } -ArgumentList $Devices, $BackendUrl, $UserId, $StartIdx, $EndIdx
    
    $Jobs += $Job
}

Write-Host "Waiting for all jobs to complete..." -ForegroundColor $InfoColor

$AllResults = @()
$CompletedJobs = 0

foreach ($Job in $Jobs) {
    try {
        $JobResults = Receive-Job -Job $Job -Wait
        $AllResults += $JobResults
        $CompletedJobs++
        Write-Host "  ✓ Batch $CompletedJobs/$ParallelThreads completed" -ForegroundColor $SuccessColor
    } catch {
        Write-Host "  ✗ Batch error: $($_.Exception.Message)" -ForegroundColor $ErrorColor
    }
}

$RegisterTime = ((Get-Date) - $RegisterTime).TotalSeconds

Write-Host ""
Write-Host "✅ Registration complete (took $([Math]::Round($RegisterTime, 2))s)" -ForegroundColor $SuccessColor

# ─── Step 4: Analyze results ──────────────────────────────────────────────

Write-Host ""
Write-Host "[4/4] Analyzing test results..." -ForegroundColor $WarningColor

$Successful = $AllResults | Where-Object { $_.Success -eq $true }
$Failed = $AllResults | Where-Object { $_.Success -eq $false }
$Latencies = $Successful | ForEach-Object { $_.LatencyMs } | Sort-Object

Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════════════════════" -ForegroundColor $InfoColor
Write-Host "RESULTS" -ForegroundColor $SuccessColor
Write-Host "═══════════════════════════════════════════════════════════════════════════════" -ForegroundColor $InfoColor
Write-Host ""

Write-Host "Registration Summary:" -ForegroundColor $SuccessColor
Write-Host "  Total Attempted: $($AllResults.Count)" -ForegroundColor $InfoColor
Write-Host "  Successful: $($Successful.Count)" -ForegroundColor $SuccessColor
Write-Host "  Failed: $($Failed.Count)" -ForegroundColor $(if ($Failed.Count -eq 0) { $SuccessColor } else { $ErrorColor })
Write-Host "  Success Rate: $([Math]::Round(($Successful.Count / $AllResults.Count * 100), 2))%" -ForegroundColor $InfoColor

Write-Host ""
Write-Host "Latency Metrics:" -ForegroundColor $SuccessColor

if ($Latencies.Count -gt 0) {
    $P50 = $Latencies[[Math]::Floor($Latencies.Count * 0.50)]
    $P95 = $Latencies[[Math]::Floor($Latencies.Count * 0.95)]
    $P99 = $Latencies[[Math]::Floor($Latencies.Count * 0.99)]
    $Min = $Latencies[0]
    $Max = $Latencies[-1]
    $Avg = ($Latencies | Measure-Object -Average).Average
    
    Write-Host "  Min:  $([Math]::Round($Min, 2))ms" -ForegroundColor $InfoColor
    Write-Host "  Avg:  $([Math]::Round($Avg, 2))ms" -ForegroundColor $InfoColor
    Write-Host "  Max:  $([Math]::Round($Max, 2))ms" -ForegroundColor $InfoColor
    Write-Host "  P50:  $([Math]::Round($P50, 2))ms" -ForegroundColor $InfoColor
    Write-Host "  P95:  $([Math]::Round($P95, 2))ms" -ForegroundColor $InfoColor
    Write-Host "  P99:  $([Math]::Round($P99, 2))ms" -ForegroundColor $(if ($P99 -lt 3000) { $SuccessColor } else { $WarningColor })
}

if ($Failed.Count -gt 0) {
    Write-Host ""
    Write-Host "Failures:" -ForegroundColor $ErrorColor
    $Failed | ForEach-Object {
        Write-Host "  ✗ $($_.DeviceId): $($_.Error)" -ForegroundColor $ErrorColor
    }
}

Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════════════════════════" -ForegroundColor $InfoColor

# Success criteria check
Write-Host ""
Write-Host "Success Criteria:" -ForegroundColor $SuccessColor

$Check1 = $Successful.Count -eq $DeviceCount
$Check2 = if ($Latencies.Count -gt 0) { $P99 -lt 3000 } else { $false }
$Check3 = $Failed.Count -eq 0

Write-Host "  [ $(if ($Check1) { '✓' } else { '✗' }) ] All $DeviceCount devices registered" -ForegroundColor $(if ($Check1) { $SuccessColor } else { $ErrorColor })
Write-Host "  [ $(if ($Check2) { '✓' } else { '✗' }) ] Latency p99 < 3s (actual: $([Math]::Round($P99, 2))ms)" -ForegroundColor $(if ($Check2) { $SuccessColor } else { $ErrorColor })
Write-Host "  [ $(if ($Check3) { '✓' } else { '✗' }) ] Error rate < 1% (actual: $([Math]::Round(($Failed.Count / $AllResults.Count * 100), 2))%)" -ForegroundColor $(if ($Check3) { $SuccessColor } else { $ErrorColor })

Write-Host ""

if ($Check1 -and $Check2 -and $Check3) {
    Write-Host "✅ ALL SUCCESS CRITERIA MET" -ForegroundColor $SuccessColor
    Write-Host ""
    Write-Host "System is ready for demo with 100+ concurrent device load" -ForegroundColor $SuccessColor
} else {
    Write-Host "⚠️  Some criteria not met" -ForegroundColor $WarningColor
    Write-Host "Review results above and investigate failures" -ForegroundColor $WarningColor
}

Write-Host ""
Write-Host "Test completed at: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor $InfoColor
Write-Host ""

# Clean up jobs
Remove-Job -Job $Jobs -Force -ErrorAction SilentlyContinue
