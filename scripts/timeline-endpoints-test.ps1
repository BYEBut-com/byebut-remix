#!/usr/bin/env pwsh
# Timeline Endpoints Test Script
# Verifies all timeline-related endpoints are working

param(
    [string]$BackendUrl = "http://localhost:3102",
    [switch]$Staging = $false,
    [switch]$Verbose = $false,
    [switch]$Json = $false
)

# Configuration
if ($Staging) {
    $BackendUrl = "https://byebut-backend-staging.up.railway.app"
}

$Endpoints = @(
    @{ 
        Name = "Basic Health Check"; 
        Path = "/health"; 
        Method = "GET";
        ExpectedStatus = 200;
        Validate = {
            param($Response)
            $Data = $Response.Content | ConvertFrom-Json
            return ($Data.status -eq "healthy") -and ($Data.uptime -gt 0)
        }
    },
    @{ 
        Name = "Timeline Health Check"; 
        Path = "/health/timeline"; 
        Method = "GET";
        ExpectedStatus = 200;
        Validate = {
            param($Response)
            $Data = $Response.Content | ConvertFrom-Json
            return ($Data.timeline.currentDay -gt 0) -and ($Data.timeline.totalDays -eq 30)
        }
    },
    @{ 
        Name = "Liveness Probe"; 
        Path = "/health/liveness"; 
        Method = "GET";
        ExpectedStatus = 200;
        Validate = {
            param($Response)
            $Data = $Response.Content | ConvertFrom-Json
            return $Data.status -eq "alive"
        }
    },
    @{ 
        Name = "Readiness Probe"; 
        Path = "/health/readiness"; 
        Method = "GET";
        ExpectedStatus = 200;
        Validate = {
            param($Response)
            $Data = $Response.Content | ConvertFrom-Json
            return $Data.status -eq "ready" -and $Data.database -eq "connected"
        }
    },
    @{ 
        Name = "Prometheus Metrics"; 
        Path = "/metrics"; 
        Method = "GET";
        ExpectedStatus = 200;
        Validate = {
            param($Response)
            return $Response.Content -match "timeline_current_day" -and $Response.Content -match "timeline_progress_percentage"
        }
    },
    @{ 
        Name = "API v1 Health Check"; 
        Path = "/api/v1/health"; 
        Method = "GET";
        ExpectedStatus = 200;
        Validate = {
            param($Response)
            $Data = $Response.Content | ConvertFrom-Json
            return $Data.status -in @("healthy", "degraded")
        }
    },
    @{ 
        Name = "API v1 Timeline Health"; 
        Path = "/api/v1/health/timeline"; 
        Method = "GET";
        ExpectedStatus = 200;
        Validate = {
            param($Response)
            $Data = $Response.Content | ConvertFrom-Json
            return $Data.timeline -ne $null
        }
    }
)

# Results tracking
$Results = @()
$AllPassed = $true
$TotalResponseTime = 0

Write-Host "📊 TIMELINE ENDPOINTS VERIFICATION" -ForegroundColor Cyan
Write-Host "Environment: $(if ($Staging) { 'Staging' } else { 'Local' })" -ForegroundColor White
Write-Host "Backend URL: $BackendUrl" -ForegroundColor White
Write-Host "="*60

foreach ($Endpoint in $Endpoints) {
    $FullUrl = "$BackendUrl$($Endpoint.Path)"
    $StartTime = Get-Date
    
    try {
        $Response = Invoke-WebRequest -Uri $FullUrl -Method $Endpoint.Method -TimeoutSec 30 -ErrorAction Stop
        
        $EndTime = Get-Date
        $ResponseTime = ($EndTime - $StartTime).TotalMilliseconds
        $TotalResponseTime += $ResponseTime
        
        $StatusCode = $Response.StatusCode
        $IsStatusValid = $StatusCode -eq $Endpoint.ExpectedStatus
        
        # Run validation function if provided
        $IsContentValid = $true
        if ($Endpoint.Validate) {
            try {
                $IsContentValid = & $Endpoint.Validate $Response
            } catch {
                $IsContentValid = $false
            }
        }
        
        $IsPassed = $IsStatusValid -and $IsContentValid
        
        if ($IsPassed) {
            Write-Host "✅ $($Endpoint.Name)" -ForegroundColor Green
            Write-Host "   URL: $FullUrl" -ForegroundColor Gray
            Write-Host "   Status: $StatusCode (expected: $($Endpoint.ExpectedStatus))" -ForegroundColor Gray
            Write-Host "   Time: ${ResponseTime}ms" -ForegroundColor Gray
            
            # Show timeline data if available
            if ($Endpoint.Path -match "timeline") {
                try {
                    $Data = $Response.Content | ConvertFrom-Json
                    if ($Data.timeline) {
                        Write-Host "   Timeline: Day $($Data.timeline.currentDay)/$($Data.timeline.totalDays)" -ForegroundColor Gray
                        Write-Host "   Progress: $($Data.timeline.progress)% ($($Data.timeline.status))" -ForegroundColor Gray
                    }
                } catch {
                    # Ignore parse errors for non-JSON responses
                }
            }
        } else {
            Write-Host "❌ $($Endpoint.Name)" -ForegroundColor Red
            Write-Host "   URL: $FullUrl" -ForegroundColor Gray
            Write-Host "   Status: $StatusCode (expected: $($Endpoint.ExpectedStatus))" -ForegroundColor Gray
            Write-Host "   Content Valid: $IsContentValid" -ForegroundColor Gray
            $AllPassed = $false
        }
        
        $Result = @{
            endpoint = $Endpoint.Name
            url = $FullUrl
            passed = $IsPassed
            status_code = $StatusCode
            expected_status = $Endpoint.ExpectedStatus
            response_time_ms = [math]::Round($ResponseTime, 2)
            content_valid = $IsContentValid
            timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ"
        }
        
    } catch {
        $EndTime = Get-Date
        $ResponseTime = ($EndTime - $StartTime).TotalMilliseconds
        
        Write-Host "❌ $($Endpoint.Name)" -ForegroundColor Red
        Write-Host "   URL: $FullUrl" -ForegroundColor Gray
        Write-Host "   Error: $($_.Exception.Message)" -ForegroundColor Gray
        
        $AllPassed = $false
        
        $Result = @{
            endpoint = $Endpoint.Name
            url = $FullUrl
            passed = $false
            status_code = 0
            expected_status = $Endpoint.ExpectedStatus
            response_time_ms = [math]::Round($ResponseTime, 2)
            content_valid = $false
            error = $_.Exception.Message
            timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ"
        }
    }
    
    $Results += $Result
    
    # Small delay between requests
    Start-Sleep -Milliseconds 100
}

# Summary
Write-Host "`n" + "="*60
Write-Host "VERIFICATION SUMMARY" -ForegroundColor Cyan
Write-Host "="*60

$PassedCount = ($Results | Where-Object { $_.passed }).Count
$TotalCount = $Results.Count
$SuccessRate = [math]::Round(($PassedCount / $TotalCount) * 100, 2)
$AvgResponseTime = [math]::Round($TotalResponseTime / $TotalCount, 2)

if ($AllPassed) {
    Write-Host "🎉 ALL ENDPOINTS PASSED ($PassedCount/$TotalCount - ${SuccessRate}%)" -ForegroundColor Green
} else {
    Write-Host "⚠️  SOME ENDPOINTS FAILED ($PassedCount/$TotalCount - ${SuccessRate}%)" -ForegroundColor Yellow
    
    $FailedEndpoints = $Results | Where-Object { -not $_.passed }
    foreach ($Failed in $FailedEndpoints) {
        Write-Host "  - $($Failed.endpoint): $($Failed.error)" -ForegroundColor Red
    }
}

Write-Host "`n📈 PERFORMANCE METRICS:" -ForegroundColor Cyan
Write-Host "  Average Response Time: ${AvgResponseTime}ms" -ForegroundColor White
Write-Host "  Total Test Time: $([math]::Round(($Results.response_time_ms | Measure-Object -Sum).Sum / 1000, 2))s" -ForegroundColor White

# Timeline-specific metrics
$TimelineEndpoints = $Results | Where-Object { $_.url -match "timeline" }
if ($TimelineEndpoints.Count -gt 0) {
    $TimelinePassed = ($TimelineEndpoints | Where-Object { $_.passed }).Count
    $TimelineTotal = $TimelineEndpoints.Count
    
    Write-Host "`n📊 TIMELINE ENDPOINTS:" -ForegroundColor Cyan
    Write-Host "  $TimelinePassed/$TimelineTotal timeline endpoints passed" -ForegroundColor White
    
    # Extract timeline data from successful timeline endpoint
    $TimelineResult = $Results | Where-Object { $_.url -match "/health/timeline" -and $_.passed }
    if ($TimelineResult.Count -gt 0) {
        try {
            $Response = Invoke-WebRequest -Uri "$BackendUrl/health/timeline" -Method GET -TimeoutSec 10
            $Data = $Response.Content | ConvertFrom-Json
            
            Write-Host "  Current Day: $($Data.timeline.currentDay)" -ForegroundColor White
            Write-Host "  Total Days: $($Data.timeline.totalDays)" -ForegroundColor White
            Write-Host "  Progress: $($Data.timeline.progress)%" -ForegroundColor White
            Write-Host "  Status: $($Data.timeline.status)" -ForegroundColor White
        } catch {
            Write-Host "  Timeline data unavailable" -ForegroundColor Gray
        }
    }
}

# Health check recommendations
if (-not $AllPassed) {
    Write-Host "`n🔧 RECOMMENDED ACTIONS:" -ForegroundColor Cyan
    
    $FailedHealth = $Results | Where-Object { $_.url -match "health" -and -not $_.passed }
    if ($FailedHealth.Count -gt 0) {
        Write-Host "  1. Check backend server status" -ForegroundColor White
        Write-Host "  2. Verify database connectivity" -ForegroundColor White
        Write-Host "  3. Check environment variables" -ForegroundColor White
    }
    
    $FailedTimeline = $Results | Where-Object { $_.url -match "timeline" -and -not $_.passed }
    if ($FailedTimeline.Count -gt 0) {
        Write-Host "  4. Verify timeline endpoints are properly mounted" -ForegroundColor White
        Write-Host "  5. Check timeline-health.ts implementation" -ForegroundColor White
    }
}

# Output as JSON if requested
if ($Json) {
    $Summary = @{
        timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ"
        environment = if ($Staging) { "staging" } else { "local" }
        backend_url = $BackendUrl
        all_passed = $AllPassed
        success_rate = $SuccessRate
        passed_count = $PassedCount
        total_count = $TotalCount
        avg_response_time_ms = $AvgResponseTime
        endpoints = $Results
    }
    
    $Summary | ConvertTo-Json -Depth 3
}

# Exit code for CI/CD
if (-not $AllPassed) {
    exit 1
}

Write-Host "`n✅ Timeline endpoints verification completed successfully!" -ForegroundColor Green
exit 0