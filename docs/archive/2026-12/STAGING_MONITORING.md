> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

#!/usr/bin/env pwsh

# Staging Environment Monitoring Script

# Ejecutar manualmente o en cron job

param(
[switch]$Verbose = $false,
[switch]$Slack = $false,
[switch]$Email = $false
)

# Configuration

$BackendUrl = "[https://byebut-backend-staging.up.railway.app"](https://byebut-backend-staging.up.railway.app")
$FrontendUrl = "[https://byebut-staging.vercel.app"](https://byebut-staging.vercel.app")
$SlackWebhook = $env:SLACK_WEBHOOK_URL
$EmailRecipient = "devops@byebut.com"

# Status tracking

$global:AllServicesHealthy = $true
$global:FailedServices = @()

function Write-Log {
param([string]$Message, [string]$Level = "INFO")

    $Timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $LogMessage = "[$Timestamp] [$Level] $Message"

    if ($Verbose) {
        Write-Host $LogMessage
    }

    # Also write to file
    Add-Content -Path "staging-monitor.log" -Value $LogMessage

}

function Test-Service {
param(
[string]$ServiceName,
        [string]$Url,
[int]$TimeoutSeconds = 10
)

    try {
        Write-Log "Testing $ServiceName ($Url)..."

        $Response = Invoke-WebRequest -Uri $Url -TimeoutSec $TimeoutSeconds -ErrorAction Stop

        if ($Response.StatusCode -eq 200) {
            $Body = $Response.Content | ConvertFrom-Json

            Write-Log "✅ $ServiceName is healthy (Status: $($Body.status))" -Level "SUCCESS"
            return @{
                Status = "healthy"
                Details = $Body
                ResponseTime = $Response.Headers["X-Response-Time"]
            }
        } else {
            Write-Log "❌ $ServiceName returned status $($Response.StatusCode)" -Level "ERROR"
            $global:AllServicesHealthy = $false
            $global:FailedServices += $ServiceName
            return @{ Status = "unhealthy" }
        }
    } catch {
        Write-Log "❌ $ServiceName failed: $($_.Exception.Message)" -Level "ERROR"
        $global:AllServicesHealthy = $false
        $global:FailedServices += $ServiceName
        return @{ Status = "unreachable" }
    }

}

function Send-Alert {
param([string]$Message)

    if ($Slack -and $SlackWebhook) {
        $SlackMessage = @{
            text = "🚨 Staging Alert: $Message"
            color = "danger"
        } | ConvertTo-Json

        try {
            Invoke-RestMethod -Uri $SlackWebhook -Method Post -Body $SlackMessage -ContentType "application/json"
            Write-Log "Alert sent to Slack"
        } catch {
            Write-Log "Failed to send Slack alert: $_" -Level "WARN"
        }
    }

    if ($Email -and $EmailRecipient) {
        # Simple email alert
        $Subject = "Staging Alert: Service Unhealthy"
        $Body = @"

Staging Environment Alert
Time: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")
Message: $Message
Failed Services: $($global:FailedServices -join ", ")
"@

        try {
            Send-MailMessage -To $EmailRecipient -Subject $Subject -Body $Body -From "monitor@byebut.com"
            Write-Log "Alert sent via email"
        } catch {
            Write-Log "Failed to send email alert: $_" -Level "WARN"
        }
    }

}

function Generate-Report {
$Report = @"
===========================================

STAGING ENVIRONMENT MONITORING REPORT
===========================================

Timestamp: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")
Overall Status: $(if ($global:AllServicesHealthy) { "✅ HEALTHY" } else { "❌ UNHEALTHY" })

SERVICES:

- Backend API: $(if ($BackendHealth.Status -eq "healthy") { "✅" } else { "❌" })
- Frontend App: $(if ($FrontendHealth.Status -eq "healthy") { "✅" } else { "❌" })
- Backend Liveness: $(if ($BackendLiveness.Status -eq "healthy") { "✅" } else { "❌" })
- Backend Readiness: $(if ($BackendReadiness.Status -eq "healthy") { "✅" } else { "❌" })
- Timeline Health: $(if ($TimelineHealth.Status -eq "healthy") { "✅" } else { "❌" })

RESPONSE TIMES:

- Backend Health: $($BackendHealth.ResponseTime)
- Timeline Health: $($TimelineHealth.ResponseTime)

TIMELINE PROGRESS:

- Current Day: $($TimelineHealth.Details.timeline.currentDay)
- Total Days: $($TimelineHealth.Details.timeline.totalDays)
- Progress: $($TimelineHealth.Details.timeline.progress)%
- Status: $($TimelineHealth.Details.timeline.status)

FAILED SERVICES: $(if ($global:FailedServices.Count -gt 0) { $global:FailedServices -join ", " } else { "None" })
===========================================

"@

    Write-Host $Report

    # Save report to file
    Add-Content -Path "staging-report-$(Get-Date -Format 'yyyyMMdd-HHmm').txt" -Value $Report

    return $Report

}

# Main execution

Write-Log "Starting staging environment monitoring..." -Level "INFO"

# Test all services

$BackendHealth = Test-Service -ServiceName "Backend API" -Url "$BackendUrl/health"
$FrontendHealth = Test-Service -ServiceName "Frontend App" -Url "$FrontendUrl/api/health"
$BackendLiveness = Test-Service -ServiceName "Backend Liveness" -Url "$BackendUrl/health/liveness"
$BackendReadiness = Test-Service -ServiceName "Backend Readiness" -Url "$BackendUrl/health/readiness"
$TimelineHealth = Test-Service -ServiceName "Timeline Health" -Url "$BackendUrl/health/timeline"

# Generate report

$Report = Generate-Report

# Send alert if any service failed

if (-not $global:AllServicesHealthy) {
    $AlertMessage = "The following staging services are unhealthy: $($global:FailedServices -join ', ')"
Send-Alert -Message $AlertMessage

    # Exit with error code for cron job monitoring
    exit 1

}

Write-Log "All staging services are healthy!" -Level "SUCCESS"
exit 0
