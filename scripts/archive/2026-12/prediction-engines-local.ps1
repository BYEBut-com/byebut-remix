# Prediction Engines Local Runner (PowerShell)
# Facilitates local execution of OMNI-TEST, CHRONOS, and GUARDIAN engines

$ErrorActionPreference = "Stop"

$PREDICTION_SIDECAR_PORT = 8087
$HOST = "127.0.0.1"

function Print-Header {
    param([string]$Text)
    Write-Host "================================================" -ForegroundColor Cyan
    Write-Host $Text -ForegroundColor Cyan
    Write-Host "================================================" -ForegroundColor Cyan
}

function Print-Success {
    param([string]$Text)
    Write-Host "✓ $Text" -ForegroundColor Green
}

function Print-Error {
    param([string]$Text)
    Write-Host "✗ $Text" -ForegroundColor Red
}

function Print-Warning {
    param([string]$Text)
    Write-Host "⚠ $Text" -ForegroundColor Yellow
}

# Check if prediction-sidecar is running
function Test-Sidecar {
    try {
        $response = Invoke-RestMethod -Uri "http://${HOST}:${PREDICTION_SIDECAR_PORT}/live" -Method Get -TimeoutSec 2
        Print-Success "Prediction sidecar is running on port ${PREDICTION_SIDECAR_PORT}"
        return $true
    } catch {
        Print-Error "Prediction sidecar is not running on port ${PREDICTION_SIDECAR_PORT}"
        Write-Host "Start it with: cd rust-prediction-sidecar; cargo run"
        return $false
    }
}

# OMNI-TEST: Smart Test Impact Analysis
function Invoke-OmniTest {
    param([string]$ModifiedFiles)

    Print-Header "OMNI-TEST - Smart Test Impact Analysis"

    if ([string]::IsNullOrEmpty($ModifiedFiles)) {
        Print-Error "Usage: .\prediction-engines-local.ps1 omni-test <file1.ts,file2.rs,...>"
        exit 1
    }

    Write-Host "Analyzing modified files: $ModifiedFiles"

    $filesArray = $ModifiedFiles -split ','
    $filesJson = ($filesArray | ForEach-Object { "`"$_`"" }) -join ','

    $body = @{
        modified_files = $filesArray
    } | ConvertTo-Json -Depth 10

    $response = Invoke-RestMethod -Uri "http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/omni-test/evaluate" `
        -Method Post -ContentType "application/json" -Body $body

    $response | ConvertTo-Json -Depth 10

    $impacted = $response.impact.impacted_tests_count
    $reduction = $response.impact.execution_time_reduction_pct
    $speedup = $response.execution_plan.speedup_factor

    Print-Success "Impacted tests: $impacted"
    Print-Success "Execution time reduction: ${reduction}%"
    Print-Success "Speedup factor: ${speedup}x"
}

# CHRONOS: Build Orchestration
function Invoke-Chronos {
    param([string]$TargetTriple = "x86_64-pc-windows-msvc")

    Print-Header "CHRONOS + BICC - Build Orchestration"

    $body = @{
        target_triple = $TargetTriple
        manifest_deps = @(
            @("tokio", "^1.40", "cargo"),
            @("serde", "1.0", "cargo"),
            @("actix-web", "4.9", "cargo"),
            @("sqlx", "0.8", "cargo")
        )
        conflict_pairs = @()
        crates = @("rust-shared-modules", "rust-sidecar-core", "rust-prediction-sidecar")
        dag_deps = @{
            "rust-sidecar-core" = @("rust-shared-modules")
            "rust-prediction-sidecar" = @("rust-shared-modules")
        }
    } | ConvertTo-Json -Depth 10

    $response = Invoke-RestMethod -Uri "http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/chronos/orchestrate" `
        -Method Post -ContentType "application/json" -Body $body

    $response | ConvertTo-Json -Depth 10

    $totalDeps = $response.resolution.total_dependencies
    $conflicts = $response.conflicts.conflicts_detected
    $reduction = $response.optimization.build_time_reduction_pct
    $stages = $response.optimization.total_stages

    Print-Success "Total dependencies: $totalDeps"
    Print-Success "Conflicts detected: $conflicts"
    Print-Success "Build time reduction: ${reduction}%"
    Print-Success "Parallel stages: $stages"
}

# GUARDIAN: Security & Compliance Audit
function Invoke-Guardian {
    param(
        [string]$FilePath,
        [bool]$HasEncryption = $false,
        [bool]$HasAudit = $false,
        [bool]$HasGdpr = $false,
        [bool]$HasEsg = $false
    )

    Print-Header "GUARDIAN - Security & Compliance Audit"

    if ([string]::IsNullOrEmpty($FilePath)) {
        Print-Error "Usage: .\prediction-engines-local.ps1 guardian <file_path>"
        exit 1
    }

    if (-not (Test-Path $FilePath)) {
        Print-Error "File not found: $FilePath"
        exit 1
    }

    $codeContent = Get-Content $FilePath -Raw

    $body = @{
        file_path = $FilePath
        code_content = $codeContent
        has_encryption = $HasEncryption
        has_audit = $HasAudit
        has_gdpr = $HasGdpr
        has_esg = $HasEsg
    } | ConvertTo-Json -Depth 10

    $response = Invoke-RestMethod -Uri "http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/guardian/audit" `
        -Method Post -ContentType "application/json" -Body $body

    $response | ConvertTo-Json -Depth 10

    $totalVulns = $response.security_scan.total_vulnerabilities
    $critical = $response.security_scan.critical_count
    $compliance = $response.compliance.overall_compliance_pct
    $secure = $response.is_system_secure

    Print-Success "Total vulnerabilities: $totalVulns"
    Print-Success "Critical count: $critical"
    Print-Success "Compliance: ${compliance}%"
    Print-Success "System secure: $secure"

    if ($critical -ne 0) {
        Print-Error "Critical vulnerabilities detected!"
        exit 1
    }
}

# DIANA: Debt Intelligence Scan
function Invoke-Diana {
    param(
        [string]$ScanPath = ".",
        [int]$ScanDepth = 3
    )

    Print-Header "DIANA - Debt Intelligence Scan"

    $body = @{
        scan_path = $ScanPath
        scan_depth = $ScanDepth
    } | ConvertTo-Json

    $response = Invoke-RestMethod -Uri "http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/diana/scan" `
        -Method Post -ContentType "application/json" -Body $body

    $response | ConvertTo-Json -Depth 10

    $totalItems = $response.total_scanned_items
    $critical = $response.summary.critical_count
    $high = $response.summary.high_count
    $medium = $response.summary.medium_count
    $patches = $response.available_auto_patches

    Print-Success "Total items scanned: $totalItems"
    Print-Success "Critical: $critical, High: $high, Medium: $medium"
    Print-Success "Auto-patches available: $patches"
}

# SPARK: Performance Analysis
function Invoke-Spark {
    param(
        [long]$ResidentBytes = 150000000,
        [long]$TotalLimitBytes = 1073741824
    )

    Print-Header "SPARK - Performance Analysis"

    $body = @{
        resident_bytes = $ResidentBytes
        total_limit_bytes = $TotalLimitBytes
    } | ConvertTo-Json

    $response = Invoke-RestMethod -Uri "http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/spark/analyze" `
        -Method Post -ContentType "application/json" -Body $body

    $response | ConvertTo-Json -Depth 10

    $utilization = $response.oom_prediction.memory_utilization_pct
    $risk = $response.oom_prediction.risk_level
    $leaking = $response.leak_assessment.is_leaking

    Print-Success "Memory utilization: ${utilization}%"
    Print-Success "OOM risk level: $risk"
    Print-Success "Memory leaking: $leaking"
}

# NEXUS: Agent Mesh Analysis
function Invoke-Nexus {
    Print-Header "NEXUS - Agent Mesh Analysis"

    $response = Invoke-RestMethod -Uri "http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/nexus/mesh" -Method Get

    $response | ConvertTo-Json -Depth 10

    $totalAgents = $response.total_agents
    $active = $response.load_summary.active_nodes
    $rebalance = $response.load_summary.is_rebalance_recommended

    Print-Success "Total agents: $totalAgents"
    Print-Success "Active nodes: $active"
    Print-Success "Rebalance recommended: $rebalance"
}

# Run all engines
function Invoke-AllEngines {
    Print-Header "Running All Prediction Engines"

    if (-not (Test-Sidecar)) {
        exit 1
    }

    Write-Host ""
    Invoke-Diana "."
    Write-Host ""
    Invoke-Spark
    Write-Host ""
    Invoke-OmniTest "rust-sidecar-core/src/main.rs"
    Write-Host ""
    Invoke-Chronos
    Write-Host ""
    Invoke-Guardian "rust-sidecar-core/src/main.rs" $true $true $false $true
    Write-Host ""
    Invoke-Nexus

    Print-Header "All Engines Completed Successfully"
}

# Main script logic
$command = $args[0]

switch ($command) {
    "omni-test" {
        if (Test-Sidecar) {
            Invoke-OmniTest $args[1]
        }
    }
    "chronos" {
        if (Test-Sidecar) {
            Invoke-Chronos $args[1]
        }
    }
    "guardian" {
        if (Test-Sidecar) {
            Invoke-Guardian $args[1] $args[2] $args[3] $args[4] $args[5]
        }
    }
    "diana" {
        if (Test-Sidecar) {
            Invoke-Diana $args[1] $args[2]
        }
    }
    "spark" {
        if (Test-Sidecar) {
            Invoke-Spark $args[1] $args[2]
        }
    }
    "nexus" {
        if (Test-Sidecar) {
            Invoke-Nexus
        }
    }
    "all" {
        Invoke-AllEngines
    }
    default {
        Write-Host "Prediction Engines Local Runner (PowerShell)"
        Write-Host ""
        Write-Host "Usage: .\prediction-engines-local.ps1 <engine> [options]"
        Write-Host ""
        Write-Host "Engines:"
        Write-Host "  omni-test    - Smart test impact analysis"
        Write-Host "  chronos      - Build orchestration with BICC"
        Write-Host "  guardian     - Security & compliance audit"
        Write-Host "  diana        - Debt intelligence scan"
        Write-Host "  spark        - Performance analysis"
        Write-Host "  nexus        - Agent mesh analysis"
        Write-Host "  all          - Run all engines"
        Write-Host ""
        Write-Host "Examples:"
        Write-Host "  .\prediction-engines-local.ps1 omni-test rust-sidecar-core/src/main.rs"
        Write-Host "  .\prediction-engines-local.ps1 guardian rust-sidecar-core/src/main.rs true true false true"
        Write-Host "  .\prediction-engines-local.ps1 diana . 3"
        Write-Host "  .\prediction-engines-local.ps1 all"
        exit 1
    }
}
