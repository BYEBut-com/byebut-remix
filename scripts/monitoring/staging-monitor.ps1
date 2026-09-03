#!/usr/bin/env pwsh
# Staging Environment Monitor
# Check health of all staging services

param(
    [string]$BackendUrl = "https://byebut-backend-staging.up.railway.app",
    [string]$FrontendUrl = "https://byebut-staging.vercel.app",
    [switch]$Alert = $false,
    [switch]$Json = $false
)

# Configuration
$ServiceEndpoints = @(
    @{ Name = "Backend API"; Url = "$BackendUrl/health"; Type = "health" }
    @{ Name = "Frontend App"; Url = "$FrontendUrl/api/health"; Type = "health" }
    @{ Name = "Backend Liveness"; Url = "$BackendUrl/health/liveness"; Type = "liveness" }
    @{ Name = "Backend Readiness"; Url = "$BackendUrl/health/readiness"; Type = "readiness" }
    @{ Name = "Timeline Health"; Url = "$BackendUrl/health/timeline"; Type = "timeline" }
    @{ Name = "Prometheus Metrics"; Url = "$BackendUrl/metrics"; Type = "metrics" }
)

# Results storage
$Results = @()
$AllHealthy = $true

foreach ($Endpoint in $ServiceEndpoints) {
    $StartTime = Get-Date
    
    try {
        $Response = Invoke-WebRequest -Uri $Endpoint.Url -TimeoutSec 15 -ErrorAction Stop
        
        $EndTime = Get-Date
        $ResponseTime = ($EndTime - $StartTime).TotalMilliseconds
        
        if ($Response.StatusCode -eq 200) {
            $Status = "healthy"
            $Body = $Response.Content | ConvertFrom-Json -ErrorAction SilentlyContinue
            
            $Result = @{
                service = $Endpoint.Name
                url = $Endpoint.Url
                status = $Status
                response_code = $Response.StatusCode
                response_time_ms = [math]::Round($ResponseTime, 2)
                timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ"
            }
            
            # Add specific metrics based on endpoint type
            switch ($Endpoint.Type) {
                "health" {
                    $Result.status_detail = $Body.status
                    $Result.uptime = $Body.uptime
                }
                "timeline" {
                    $Result.current_day = $Body.timeline.currentDay
                    $Result.total_days = $Body.timeline.totalDays
                    $Result.progress = $Body.timeline.progress
                    $Result.timeline_status = $Body.timeline.status
                }
                "metrics" {
                    $Result.content_type = "text/plain"
                    $Result.content_length = $Response.Content.Length
                }
                default {
                    $Result.details = $Body
                }
            }
            
            Write-Host "✅ $($Endpoint.Name): $Status ($([math]::Round($ResponseTime, 2))ms)" -ForegroundColor Green
        } else {
            $Status = "unhealthy"
            $AllHealthy = $false
            $Result = @{
                service = $Endpoint.Name
                url = $Endpoint.Url
                status = $Status
                response_code = $Response.StatusCode
                response_time_ms = [math]::Round($ResponseTime, 2)
                error = "HTTP $($Response.StatusCode)"
                timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ"
            }
            
            Write-Host "❌ $($Endpoint.Name): $Status (HTTP $($Response.StatusCode))" -ForegroundColor Red
        }
    } catch {
        $EndTime = Get-Date
        $ResponseTime = ($EndTime - $StartTime).TotalMilliseconds
        
        $AllHealthy = $false
        $Result = @{
            service = $Endpoint.Name
            url = $Endpoint.Url
            status = "unreachable"
            response_code = 0
            response_time_ms = [math]::Round($ResponseTime, 2)
            error = $_.Exception.Message
            timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ"
        }
        
        Write-Host "❌ $($Endpoint.Name): Unreachable ($($_.Exception.Message))" -ForegroundColor Red
    }
    
    $Results += $Result
    
    # Small delay between requests
    Start-Sleep -Milliseconds 200
}

# Summary
Write-Host "`n" + "="*50
Write-Host "STAGING MONITORING SUMMARY" -ForegroundColor Cyan
Write-Host "="*50

$HealthyCount = ($Results | Where-Object { $_.status -eq "healthy" }).Count
$TotalCount = $Results.Count
$HealthPercentage = [math]::Round(($HealthyCount / $TotalCount) * 100, 2)

if ($AllHealthy) {
    Write-Host "✅ ALL SERVICES HEALTHY ($HealthyCount/$TotalCount - $HealthPercentage%)" -ForegroundColor Green
} else {
    Write-Host "❌ SOME SERVICES UNHEALTHY ($HealthyCount/$TotalCount - $HealthPercentage%)" -ForegroundColor Yellow
    
    $FailedServices = $Results | Where-Object { $_.status -ne "healthy" }
    foreach ($Failed in $FailedServices) {
        Write-Host "  - $($Failed.service): $($Failed.error)" -ForegroundColor Red
    }
}

# Timeline progress (if available)
$TimelineResult = $Results | Where-Object { $_.service -eq "Timeline Health" -and $_.status -eq "healthy" }
if ($TimelineResult) {
    Write-Host "`n📊 TIMELINE PROGRESS:" -ForegroundColor Cyan
    Write-Host "  Day $($TimelineResult.current_day)/$($TimelineResult.total_days)" -ForegroundColor White
    Write-Host "  Progress: $($TimelineResult.progress)%" -ForegroundColor White
    Write-Host "  Status: $($TimelineResult.timeline_status)" -ForegroundColor White
}

# Response time stats
$AvgResponseTime = [math]::Round(($Results.response_time_ms | Measure-Object -Average).Average, 2)
$MaxResponseTime = [math]::Round(($Results.response_time_ms | Measure-Object -Maximum).Maximum, 2)

Write-Host "`n⏱️  PERFORMANCE:" -ForegroundColor Cyan
Write-Host "  Avg Response Time: ${AvgResponseTime}ms" -ForegroundColor White
Write-Host "  Max Response Time: ${MaxResponseTime}ms" -ForegroundColor White

# Output as JSON if requested
if ($Json) {
    $Summary = @{
        timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ"
        overall_status = if ($AllHealthy) { "healthy" } else { "unhealthy" }
        health_percentage = $HealthPercentage
        services_healthy = $HealthyCount
        services_total = $TotalCount
        avg_response_time_ms = $AvgResponseTime
        max_response_time_ms = $MaxResponseTime
        services = $Results
    }
    
    $Summary | ConvertTo-Json -Depth 3
}

# Exit code for CI/CD
if (-not $AllHealthy) {
    exit 1
}

exit 0