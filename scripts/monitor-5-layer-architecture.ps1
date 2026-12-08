# Monitoring Script for 5-Layer Architecture
# Monitors the health and performance of each layer

param(
    [switch]$Continuous,
    [int]$IntervalSeconds = 60
)

$ErrorActionPreference = "Continue"

function Write-Log {
    param([string]$Message, [string]$Level = "INFO")
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $color = switch ($Level) {
        "INFO" { "Green" }
        "WARN" { "Yellow" }
        "ERROR" { "Red" }
        default { "White" }
    }
    Write-Host "[$timestamp] [$Level] $Message" -ForegroundColor $color
}

function Test-NextJS {
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:3100" -UseBasicParsing -TimeoutSec 5
        return $response.StatusCode -eq 200
    } catch {
        return $false
    }
}

function Test-RustSidecar {
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:8080" -UseBasicParsing -TimeoutSec 5
        return $response.StatusCode -eq 200
    } catch {
        return $false
    }
}

function Test-Express {
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:3102" -UseBasicParsing -TimeoutSec 5
        return $response.StatusCode -eq 200
    } catch {
        return $false
    }
}

function Get-PythonTestsStatus {
    $testPath = "C:\Users\byebu\Desktop\ByeBut Remix\device-agent\tests\test_state_gap_detector.py"
    if (Test-Path $testPath) {
        try {
            $result = & python -m pytest $testPath --tb=no -q 2>&1
            return $result -match "passed"
        } catch {
            return $false
        }
    }
    return $false
}

function Get-MemoryUsage {
    $process = Get-Process -Name "python" -ErrorAction SilentlyContinue | 
               Where-Object { $_.MainWindowTitle -like "*device-agent*" } | 
               Select-Object -First 1
    if ($process) {
        return [math]::Round($process.WorkingSet64 / 1MB, 2)
    }
    return 0
}

function Get-Layer1Metrics {
    # Capa 1 - El Cerebro: Simulado checking state_gap_detector.py
    $detectorPath = "C:\Users\byebu\Desktop\ByeBut Remix\device-agent\state_gap_detector.py"
    return @{
        DetectorExists = Test-Path $detectorPath
        DetectorSize = if (Test-Path $detectorPath) { (Get-Item $detectorPath).Length } else { 0 }
        LastModified = if (Test-Path $detectorPath) { (Get-Item $detectorPath).LastWriteTime } else { $null }
    }
}

function Get-Layer2Metrics {
    # Capa 2 - El Almacén: Check runtime_memory.json
    $memoryPath = "C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar\data\runtime_memory.json"
    return @{
        MemoryExists = Test-Path $memoryPath
        MemorySize = if (Test-Path $memoryPath) { (Get-Item $memoryPath).Length } else { 0 }
        LastModified = if (Test-Path $memoryPath) { (Get-Item $memoryPath).LastWriteTime } else { $null }
    }
}

function Get-Layer3Metrics {
    # Capa 3 - El Evaluador: Check agent_runtime.rs has evaluation logic
    $runtimePath = "C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar\src\autonomous\agent_runtime.rs"
    $hasEvaluation = if (Test-Path $runtimePath) {
        Select-String -Path $runtimePath -Pattern "PostExecutionEvaluation" -Quiet
    } else { $false }
    
    return @{
        RuntimeExists = Test-Path $runtimePath
        HasEvaluation = $hasEvaluation
    }
}

function Get-Layer4Metrics {
    # Capa 4 - El Mutador: Check agent_runtime.rs has mutation logic
    $runtimePath = "C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar\src\autonomous\agent_runtime.rs"
    $hasMutation = if (Test-Path $runtimePath) {
        Select-String -Path $runtimePath -Pattern "execute_with_mutation" -Quiet
    } else { $false }
    
    return @{
        RuntimeExists = Test-Path $runtimePath
        HasMutation = $hasMutation
    }
}

function Get-Layer5Metrics {
    # Capa 5 - El Scraping: Check scrapping_engine.rs
    $scrappingPath = "C:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar\src\modules\scrapping_engine.rs"
    return @{
        ScrappingExists = Test-Path $scrappingPath
        ScrappingSize = if (Test-Path $scrappingPath) { (Get-Item $scrappingPath).Length } else { 0 }
    }
}

function Get-OverallHealth {
    $nextjs = Test-NextJS
    $rust = Test-RustSidecar
    $express = Test-Express
    $pythonTests = Get-PythonTestsStatus
    
    $servicesUp = @($nextjs, $rust, $express).Where({ $_ }).Count
    $totalServices = 3
    
    $healthScore = if ($totalServices -gt 0) { [math]::Round(($servicesUp / $totalServices) * 100) } else { 0 }
    
    return @{
        HealthScore = $healthScore
        ServicesUp = $servicesUp
        TotalServices = $totalServices
        NextJS = $nextjs
        Rust = $rust
        Express = $express
        PythonTests = $pythonTests
    }
}

function Display-Metrics {
    Write-Log "=== 5-LAYER ARCHITECTURE MONITORING ===" "INFO"
    
    # Overall Health
    $health = Get-OverallHealth
    Write-Log "Overall Health: $($health.HealthScore)% ($($health.ServicesUp)/$($health.TotalServices) services up)" "INFO"
    Write-Log "  NextJS (3100): $(if ($health.NextJS) { 'UP' } else { 'DOWN' })" "INFO"
    Write-Log "  Rust (8080): $(if ($health.Rust) { 'UP' } else { 'DOWN' })" "INFO"
    Write-Log "  Express (3102): $(if ($health.Express) { 'UP' } else { 'DOWN' })" "INFO"
    Write-Log "  Python Tests: $(if ($health.PythonTests) { 'PASSING' } else { 'FAILING' })" "INFO"
    
    # Layer Metrics
    Write-Log "" "INFO"
    Write-Log "=== LAYER METRICS ===" "INFO"
    
    $layer1 = Get-Layer1Metrics
    Write-Log "Layer 1 (Cerebro): Detector=$($layer1.DetectorExists), Size=$($layer1.DetectorSize) bytes" "INFO"
    
    $layer2 = Get-Layer2Metrics
    Write-Log "Layer 2 (Almacén): Memory=$($layer2.MemoryExists), Size=$($layer2.MemorySize) bytes" "INFO"
    
    $layer3 = Get-Layer3Metrics
    Write-Log "Layer 3 (Evaluador): Runtime=$($layer3.RuntimeExists), HasEvaluation=$($layer3.HasEvaluation)" "INFO"
    
    $layer4 = Get-Layer4Metrics
    Write-Log "Layer 4 (Mutador): Runtime=$($layer4.RuntimeExists), HasMutation=$($layer4.HasMutation)" "INFO"
    
    $layer5 = Get-Layer5Metrics
    Write-Log "Layer 5 (Scraping): Scrapping=$($layer5.ScrappingExists), Size=$($layer5.ScrappingSize) bytes" "INFO"
    
    # System Metrics
    Write-Log "" "INFO"
    Write-Log "=== SYSTEM METRICS ===" "INFO"
    $memoryUsage = Get-MemoryUsage
    Write-Log "Python Agent Memory: $memoryUsage MB" "INFO"
    
    Write-Log "" "INFO"
}

# Main loop
if ($Continuous) {
    Write-Log "Starting continuous monitoring (interval: $IntervalSeconds seconds)" "INFO"
    while ($true) {
        Display-Metrics
        Start-Sleep -Seconds $IntervalSeconds
    }
} else {
    Display-Metrics
}
