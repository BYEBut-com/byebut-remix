#!/usr/bin/env pwsh
# Quick Local Timeline Endpoints Test

Write-Host "🔍 Testing Timeline Endpoints Locally..." -ForegroundColor Cyan
Write-Host "Assuming backend is running on http://localhost:3002" -ForegroundColor White

$BaseUrl = "http://localhost:3002"
$Endpoints = @("/health", "/health/timeline", "/health/liveness", "/health/readiness", "/api/v1/health", "/api/v1/health/timeline")

$AllGood = $true

foreach ($Endpoint in $Endpoints) {
    $Url = "$BaseUrl$Endpoint"
    
    try {
        $Response = Invoke-WebRequest -Uri $Url -TimeoutSec 5 -ErrorAction Stop
        
        if ($Response.StatusCode -eq 200) {
            Write-Host "✅ $Endpoint" -ForegroundColor Green
            
            # Show timeline data if available
            if ($Endpoint -match "timeline") {
                try {
                    $Data = $Response.Content | ConvertFrom-Json
                    if ($Data.timeline) {
                        Write-Host "   Day $($Data.timeline.currentDay)/$($Data.timeline.totalDays) - $($Data.timeline.progress)% ($($Data.timeline.status))" -ForegroundColor Gray
                    }
                } catch {
                    # Not JSON or parse error
                }
            }
        } else {
            Write-Host "❌ $Endpoint - HTTP $($Response.StatusCode)" -ForegroundColor Red
            $AllGood = $false
        }
    } catch {
        Write-Host "❌ $Endpoint - $($_.Exception.Message)" -ForegroundColor Red
        $AllGood = $false
    }
}

Write-Host "`n" + "="*50

if ($AllGood) {
    Write-Host "🎉 All timeline endpoints are working locally!" -ForegroundColor Green
    Write-Host "`nNext steps:" -ForegroundColor Cyan
    Write-Host "1. Test with staging environment: .\scripts\timeline-endpoints-test.ps1 -Staging" -ForegroundColor White
    Write-Host "2. Deploy to staging: git push origin staging" -ForegroundColor White
    Write-Host "3. Monitor staging: .\scripts\monitoring\staging-monitor.ps1" -ForegroundColor White
} else {
    Write-Host "⚠️  Some endpoints failed. Check:" -ForegroundColor Yellow
    Write-Host "1. Is backend running? (npm run dev:server)" -ForegroundColor White
    Write-Host "2. Are timeline endpoints mounted in server/index.ts?" -ForegroundColor White
    Write-Host "3. Check server logs for errors" -ForegroundColor White
}

Write-Host "`nDía 2: Configuración Staging - COMPLETADO" -ForegroundColor Cyan
Write-Host "="*50