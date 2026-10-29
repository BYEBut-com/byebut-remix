# 
# Profiling Orchestration Script (PowerShell)
# Executes comprehensive profiling of Rust Sidecar hotspots
#
# Usage: .\scripts\profile.ps1 -Phase setup|cpu|memory|async|all|report
#

param(
    [ValidateSet("setup", "cpu", "memory", "async", "all", "report")]
    [string]$Phase = "all"
)

$ErrorActionPreference = "Stop"

$SCRIPT_DIR = Split-Path -Parent $MyInvocation.MyCommand.Path
$SIDECAR_DIR = Split-Path -Parent $SCRIPT_DIR
$RESULTS_DIR = Join-Path $SIDECAR_DIR "profiling_results"
$TIMESTAMP = Get-Date -Format "yyyyMMdd_HHmmss"

# Colors
$Colors = @{
    Info    = "Cyan"
    Success = "Green"
    Warning = "Yellow"
    Error   = "Red"
}

function Write-Log {
    param([string]$Message, [string]$Level = "Info")
    $color = $Colors[$Level]
    $symbol = @{
        Info    = "[INFO]"
        Success = "[✓]"
        Warning = "[⚠]"
        Error   = "[✗]"
    }[$Level]
    Write-Host "$symbol $Message" -ForegroundColor $color
}

# Phase: Setup

function Invoke-Setup {
    Write-Log "Setting up profiling environment..."
    
    # Create results directory
    New-Item -ItemType Directory -Path $RESULTS_DIR -Force | Out-Null
    
    # Check for flamegraph
    Write-Log "Checking for flamegraph..."
    try {
        cargo flamegraph --version | Out-Null
        Write-Log "flamegraph ready" -Level Success
    } catch {
        Write-Log "flamegraph not found. Installing..." -Level Warning
        cargo install flamegraph
    }
    
    # Build release
    Write-Log "Building release binary (this may take a few minutes)..."
    Push-Location $SIDECAR_DIR
    cargo build --release --quiet
    Pop-Location
    Write-Log "Release binary built" -Level Success
    
    Write-Log "Setup complete. Results will be saved to: $RESULTS_DIR" -Level Success
}

# Phase: CPU Profiling

function Invoke-CPUProfiling {
    Write-Log "Starting CPU profiling with flamegraph..."
    
    Push-Location $SIDECAR_DIR
    
    # Generate flamegraph
    Write-Log "Generating CPU flamegraph from benchmark workload..."
    $flamegraphOutput = Join-Path $RESULTS_DIR "flamegraph_cpu_$TIMESTAMP.svg"
    cargo flamegraph --bench hotspot_detection --release -o $flamegraphOutput
    
    Write-Log "CPU flamegraph generated: $flamegraphOutput" -Level Success
    
    # Run criterion
    Write-Log "Running criterion benchmarks (detailed statistical analysis)..."
    $criterionOutput = Join-Path $RESULTS_DIR "criterion_report_$TIMESTAMP.txt"
    cargo criterion --bench hotspot_detection --output-format bencher > $criterionOutput 2>&1 | Out-Null
    
    Write-Log "Criterion report: $criterionOutput" -Level Success
    
    Pop-Location
}

# Phase: Memory Profiling

function Invoke-MemoryProfiling {
    Write-Log "Starting memory profiling..."
    
    # Check for heaptrack (Windows requires WSL)
    if ((Get-Command heaptrack -ErrorAction SilentlyContinue) -eq $null) {
        Write-Log "heaptrack not found. This requires WSL or Linux." -Level Warning
        Write-Log "Skipping memory profiling on Windows" -Level Warning
        return
    }
    
    Push-Location $SIDECAR_DIR
    
    # Compile with debug symbols
    Write-Log "Compiling with debug symbols for better memory profiling..."
    $env:CARGO_PROFILE_RELEASE_DEBUG = "true"
    cargo build --release --quiet
    
    # Run heaptrack
    Write-Log "Running heaptrack (this will create a .gz file)..."
    heaptrack ./target/release/byebut-sidecar.exe --help 2>$null | Out-Null
    
    # Move results
    $heaptrackFiles = Get-ChildItem "heaptrack.byebut-sidecar.*.gz" -ErrorAction SilentlyContinue
    if ($heaptrackFiles) {
        $heaptrackDest = Join-Path $RESULTS_DIR "heaptrack_$TIMESTAMP.gz"
        Move-Item -Path $heaptrackFiles[0] -Destination $heaptrackDest
        Write-Log "Memory profile: $heaptrackDest" -Level Success
        Write-Log "View with: heaptrack_gui $heaptrackDest" -Level Info
    }
    
    Pop-Location
}

# Phase: Async Task Profiling

function Invoke-AsyncProfiling {
    Write-Log "Starting async task profiling..." -Level Info
    
    Write-Log "Tokio console profiling requires TOKIO_UNSTABLE build flag" -Level Warning
    Write-Log "To enable async profiling, rebuild with:" -Level Info
    Write-Log '  $env:RUSTFLAGS="--cfg tokio_unstable"; cargo build --release' -Level Info
    Write-Log "Then run in one terminal:" -Level Info
    Write-Log '  $env:RUSTFLAGS="--cfg tokio_unstable"; cargo run --release' -Level Info
    Write-Log "And in another: tokio-console http://127.0.0.1:6669" -Level Info
    
    Write-Log "Skipping automated async profiling (requires manual setup)" -Level Warning
}

# Phase: Generate Report

function Invoke-Report {
    Write-Log "Generating profiling report..."
    
    $reportFile = Join-Path $RESULTS_DIR "PROFILING_REPORT_$TIMESTAMP.md"
    
    $reportContent = @"
# Rust Sidecar Profiling Report

## Summary

This report contains CPU, memory, and async profiling data for the ByeBut Rust Sidecar.

## Files Included

- `flamegraph_cpu_*.svg`: CPU time distribution (interactive SVG)
- `criterion_report_*.txt`: Statistical benchmark analysis
- `heaptrack_*.gz`: Memory allocation profiling (if available)

## How to Interpret Results

### Flamegraph (CPU)
1. Open the SVG file in a web browser
2. Width = time spent in function
3. Height = call stack depth
4. Click to zoom, search functions

Hotspots are functions with:
- Large width (>5% of total)
- Deep stacks (>10 levels)
- Multiple samples

### Criterion Report (Benchmarks)
- Shows ns/iteration for each workload
- Compares against previous runs if available
- Look for workloads > 1ms (likely hotspot)

### Heaptrack (Memory)
- Use `heaptrack_gui` to visualize
- Shows allocation sources and peak memory
- Look for allocations > 1MB or high frequency

## Next Steps

1. **Identify Top Hotspots**: Functions consuming >5% CPU
2. **Locate in Source**: Map flamegraph functions to Rust files
3. **Profile Again**: After optimization, compare results
4. **Document**: Record before/after improvements

## Modules Profiled

- PredictionEngine (lock contention)
- Co2Tracker (allocation patterns)
- MarketResearchEngine (vector operations)
- SubagentOrchestrator (async overhead)
- LLMClient (streaming workload)

---

Generated: $(Get-Date)
"@

    Set-Content -Path $reportFile -Value $reportContent
    Write-Log "Report template created: $reportFile" -Level Success
    
    Write-Log "Now analyze the profiling data:" -Level Info
    $flamegraphFile = Get-ChildItem "$RESULTS_DIR/flamegraph_cpu_*.svg" | Select-Object -Last 1
    if ($flamegraphFile) {
        Write-Log "1. Open flamegraph: $($flamegraphFile.FullName)" -Level Info
    }
    
    $criterionFile = Get-ChildItem "$RESULTS_DIR/criterion_report_*.txt" | Select-Object -Last 1
    if ($criterionFile) {
        Write-Log "2. Read criterion report: $($criterionFile.FullName)" -Level Info
    }
    
    $heaptrackFile = Get-ChildItem "$RESULTS_DIR/heaptrack_*.gz" -ErrorAction SilentlyContinue | Select-Object -Last 1
    if ($heaptrackFile) {
        Write-Log "3. View heap: heaptrack_gui $($heaptrackFile.FullName)" -Level Info
    }
}

# Main

Write-Host ""
Write-Log "Rust Sidecar Profiling Script (PowerShell)"
Write-Log "Timestamp: $TIMESTAMP" -Level Info
Write-Log "Phase: $Phase" -Level Info
Write-Host ""

switch ($Phase) {
    "setup" { Invoke-Setup }
    "cpu" { Invoke-CPUProfiling }
    "memory" { Invoke-MemoryProfiling }
    "async" { Invoke-AsyncProfiling }
    "all" {
        Invoke-Setup
        Invoke-CPUProfiling
        Invoke-MemoryProfiling
        Invoke-AsyncProfiling
        Invoke-Report
    }
    "report" { Invoke-Report }
    default {
        Write-Log "Unknown phase: $Phase" -Level Error
        Write-Host "Usage: .\scripts\profile.ps1 -Phase setup|cpu|memory|async|all|report"
        exit 1
    }
}

Write-Host ""
Write-Log "Profiling phase '$Phase' complete" -Level Success
