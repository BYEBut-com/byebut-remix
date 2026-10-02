#!/bin/bash
# 
# Profiling Orchestration Script
# Executes comprehensive profiling of Rust Sidecar hotspots
#
# Usage: bash scripts/profile.sh [phase]
# Phases: setup | cpu | memory | async | all | report
#

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SIDECAR_DIR="$(dirname "$SCRIPT_DIR")"
RESULTS_DIR="$SIDECAR_DIR/profiling_results"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Helper functions

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[✓]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[⚠]${NC} $1"
}

log_error() {
    echo -e "${RED}[✗]${NC} $1"
}

# Phase: Setup

phase_setup() {
    log_info "Setting up profiling environment..."
    
    # Create results directory
    mkdir -p "$RESULTS_DIR"
    
    # Check for required tools
    log_info "Checking for flamegraph..."
    if ! cargo flamegraph --version &> /dev/null; then
        log_warning "flamegraph not found. Installing..."
        cargo install flamegraph
    fi
    log_success "flamegraph ready"
    
    log_info "Checking for criterion..."
    # Criterion is a dev-dependency, will be installed during first cargo bench
    log_success "criterion will be installed on first run"
    
    # Build release binary
    log_info "Building release binary (this may take a few minutes)..."
    cd "$SIDECAR_DIR"
    cargo build --release --quiet
    log_success "Release binary built"
    
    log_success "Setup complete. Results will be saved to: $RESULTS_DIR"
}

# Phase: CPU Profiling

phase_cpu() {
    log_info "Starting CPU profiling with flamegraph..."
    
    cd "$SIDECAR_DIR"
    
    # Generate flamegraph for benchmark
    log_info "Generating CPU flamegraph from benchmark workload..."
    cargo flamegraph --bench hotspot_detection --release -o "$RESULTS_DIR/flamegraph_cpu_$TIMESTAMP.svg"
    
    log_success "CPU flamegraph generated: $RESULTS_DIR/flamegraph_cpu_$TIMESTAMP.svg"
    
    # Generate criterion report
    log_info "Running criterion benchmarks (detailed statistical analysis)..."
    cargo criterion --bench hotspot_detection --output-format bencher > "$RESULTS_DIR/criterion_report_$TIMESTAMP.txt" 2>&1 || true
    
    log_success "Criterion report: $RESULTS_DIR/criterion_report_$TIMESTAMP.txt"
}

# Phase: Memory Profiling

phase_memory() {
    log_info "Starting memory profiling..."
    
    # Check if heaptrack is available
    if ! command -v heaptrack &> /dev/null; then
        log_warning "heaptrack not found. Attempting to install..."
        if command -v apt-get &> /dev/null; then
            sudo apt-get install -y heaptrack
        else
            log_error "heaptrack not available for this system. Skipping memory profiling."
            return 1
        fi
    fi
    
    cd "$SIDECAR_DIR"
    
    # Compile with debug symbols
    log_info "Compiling with debug symbols for better memory profiling..."
    CARGO_PROFILE_RELEASE_DEBUG=true cargo build --release --quiet
    
    # Run heaptrack
    log_info "Running heaptrack (this will create a .gz file)..."
    heaptrack ./target/release/byebut-sidecar --help &> /dev/null || true
    
    # Move results
    if ls heaptrack.byebut-sidecar.*.gz 1> /dev/null 2>&1; then
        mv heaptrack.byebut-sidecar.*.gz "$RESULTS_DIR/heaptrack_$TIMESTAMP.gz"
        log_success "Memory profile: $RESULTS_DIR/heaptrack_$TIMESTAMP.gz"
        log_info "View with: heaptrack_gui $RESULTS_DIR/heaptrack_$TIMESTAMP.gz"
    fi
}

# Phase: Async Task Profiling

phase_async() {
    log_info "Starting async task profiling..."
    
    cd "$SIDECAR_DIR"
    
    # Check if tokio-console is available (requires special build)
    log_warning "Tokio console profiling requires TOKIO_UNSTABLE build flag"
    log_info "To enable async profiling, rebuild with:"
    log_info "  RUSTFLAGS=\"--cfg tokio_unstable\" cargo build --release"
    log_info "Then run in one terminal: RUSTFLAGS=\"--cfg tokio_unstable\" cargo run --release"
    log_info "And in another: tokio-console http://127.0.0.1:6669"
    
    log_warning "Skipping automated async profiling (requires manual setup)"
}

# Phase: Generate Report

phase_report() {
    log_info "Generating profiling report..."
    
    local report_file="$RESULTS_DIR/PROFILING_REPORT_$TIMESTAMP.md"
    
    cat > "$report_file" << 'EOF'
# Rust Sidecar Profiling Report

## Summary

This report contains CPU, memory, and async profiling data for the ByeBut Rust Sidecar.

## Files Included

- `flamegraph_cpu_*.svg`: CPU time distribution (interactive SVG)
- `criterion_report_*.txt`: Statistical benchmark analysis
- `heaptrack_*.gz`: Memory allocation profiling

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

Generated: $(date)
EOF

    log_success "Report template created: $report_file"
    
    log_info "Now analyze the profiling data:"
    log_info "1. Open flamegraph: $RESULTS_DIR/flamegraph_cpu_$TIMESTAMP.svg"
    log_info "2. Read criterion report: $RESULTS_DIR/criterion_report_$TIMESTAMP.txt"
    if ls "$RESULTS_DIR"/heaptrack_*.gz 1> /dev/null 2>&1; then
        log_info "3. View heap: heaptrack_gui $RESULTS_DIR/heaptrack_$TIMESTAMP.gz"
    fi
}

# Main

main() {
    local phase="${1:-all}"
    
    log_info "Rust Sidecar Profiling Script"
    log_info "Timestamp: $TIMESTAMP"
    log_info "Phase: $phase"
    echo
    
    case "$phase" in
        setup)
            phase_setup
            ;;
        cpu)
            phase_cpu
            ;;
        memory)
            phase_memory
            ;;
        async)
            phase_async
            ;;
        all)
            phase_setup
            phase_cpu
            phase_memory
            phase_async
            phase_report
            ;;
        report)
            phase_report
            ;;
        *)
            log_error "Unknown phase: $phase"
            echo "Usage: bash scripts/profile.sh [setup|cpu|memory|async|all|report]"
            exit 1
            ;;
    esac
    
    log_success "Profiling phase '$phase' complete"
}

# Run
main "$@"
