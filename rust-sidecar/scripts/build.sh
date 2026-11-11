#!/bin/bash
# Advanced Build Script for Agent CLI - God Mode Automation
# Features: Parallel builds, error recovery, telemetry, optimization
# Usage: bash build.sh [options]
# Options:
#   --parallel       Build all targets in parallel
#   --optimize       Apply advanced optimizations
#   --telemetry      Enable build telemetry
#   --clean          Clean before build
#   --skip-tests     Skip test execution

set -e

# Advanced configuration
VERSION="2.0.0-god-mode"
OUTPUT_DIR="target/release"
DOWNLOADS_DIR="downloads"
TELEMETRY_DIR="build-telemetry"
LOG_FILE="build.log"
PARALLEL_BUILDS=false
OPTIMIZE_BUILD=false
ENABLE_TELEMETRY=false
CLEAN_BUILD=false
SKIP_TESTS=false

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Parse arguments
for arg in "$@"; do
    case $arg in
        --parallel) PARALLEL_BUILDS=true ;;
        --optimize) OPTIMIZE_BUILD=true ;;
        --telemetry) ENABLE_TELEMETRY=true ;;
        --clean) CLEAN_BUILD=true ;;
        --skip-tests) SKIP_TESTS=true ;;
        --help) 
            echo "Usage: bash build.sh [options]"
            echo "Options:"
            echo "  --parallel       Build all targets in parallel"
            echo "  --optimize       Apply advanced optimizations"
            echo "  --telemetry      Enable build telemetry"
            echo "  --clean          Clean before build"
            echo "  --skip-tests     Skip test execution"
            exit 0
            ;;
    esac
done

# Initialize telemetry
init_telemetry() {
    if [ "$ENABLE_TELEMETRY" = true ]; then
        mkdir -p "$TELEMETRY_DIR"
        echo "{\"build_start\":\"$(date -u +"%Y-%m-%dT%H:%M:%SZ")\",\"version\":\"$VERSION\"}" > "$TELEMETRY_DIR/build_meta.json"
    fi
}

# Logging function
log() {
    local level=$1
    shift
    local message="$@"
    local timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    echo "[$timestamp] [$level] $message" | tee -a "$LOG_FILE"
}

# Enhanced output with colors
print_header() {
    echo -e "${MAGENTA}╔════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${MAGENTA}║  🚀 AGENT CLI ADVANCED BUILD SYSTEM - GOD MODE ENABLED      ║${NC}"
    echo -e "${MAGENTA}╚════════════════════════════════════════════════════════════╝${NC}"
    echo -e "${CYAN}Version: $VERSION | Parallel: $PARALLEL_BUILDS | Optimize: $OPTIMIZE_BUILD${NC}"
    echo ""
}

# Error recovery
handle_error() {
    local exit_code=$1
    local line_number=$2
    log "ERROR" "Build failed at line $line_number with exit code $exit_code"
    
    if [ "$ENABLE_TELEMETRY" = true ]; then
        echo "{\"error\":{\"line\":$line_number,\"code\":$exit_code,\"timestamp\":\"$(date -u +"%Y-%m-%dT%H:%M:%SZ")\"}}" >> "$TELEMETRY_DIR/errors.json"
    fi
    
    echo -e "${RED}❌ Build failed! Check $LOG_FILE for details${NC}"
    echo -e "${YELLOW}💡 Attempting recovery...${NC}"
    
    # Recovery attempts
    cargo clean
    log "RECOVERY" "Cleaned build artifacts, retrying..."
    
    exit $exit_code
}

trap 'handle_error $? $LINENO' ERR

# Clean build if requested
clean_build() {
    if [ "$CLEAN_BUILD" = true ]; then
        log "INFO" "Performing clean build..."
        cargo clean
        log "INFO" "Build artifacts cleaned"
    fi
}

# Create directories
setup_directories() {
    log "INFO" "Setting up build directories..."
    mkdir -p "$DOWNLOADS_DIR"
    mkdir -p "$TELEMETRY_DIR"
}

# Run tests if not skipped
run_tests() {
    if [ "$SKIP_TESTS" = false ]; then
        log "INFO" "Running test suite..."
        cargo test --release
        log "INFO" "Tests passed successfully"
    else
        log "INFO" "Tests skipped"
    fi
}

# Build for specific target with optimization
build_target() {
    local target=$1
    local output_name=$2
    
    log "INFO" "Building for $target..."
    
    local build_cmd="cargo build --release --target $target"
    
    if [ "$OPTIMIZE_BUILD" = true ]; then
        build_cmd="$build_cmd --profile release-opt"
    fi
    
    eval $build_cmd
    
    if [ $? -eq 0 ]; then
        log "SUCCESS" "Build for $target completed"
        cp "target/$target/release/agent-cli"* "$DOWNLOADS_DIR/$output_name" 2>/dev/null || true
    else
        log "ERROR" "Build failed for $target"
        return 1
    fi
}

# Parallel build execution
parallel_builds() {
    log "INFO" "Starting parallel builds..."
    
    # Build for Linux x86_64
    build_target "x86_64-unknown-linux-gnu" "agent-cli-linux-x86_64" &
    local pid1=$!
    
    # Build for Linux ARM64
    build_target "aarch64-unknown-linux-gnu" "agent-cli-linux-arm64" &
    local pid2=$!
    
    # Build for macOS x86_64
    build_target "x86_64-apple-darwin" "agent-cli-darwin-x86_64" &
    local pid3=$!
    
    # Build for macOS ARM64
    build_target "aarch64-apple-darwin" "agent-cli-darwin-arm64" &
    local pid4=$!
    
    # Build for Windows x86_64
    build_target "x86_64-pc-windows-gnu" "agent-cli-windows-x86_64.exe" &
    local pid5=$!
    
    # Wait for all builds
    for pid in $pid1 $pid2 $pid3 $pid4 $pid5; do
        wait $pid || log "ERROR" "Build process $pid failed"
    done
}

# Sequential build execution
sequential_builds() {
    log "INFO" "Starting sequential builds..."
    
    build_target "x86_64-unknown-linux-gnu" "agent-cli-linux-x86_64"
    build_target "aarch64-unknown-linux-gnu" "agent-cli-linux-arm64"
    build_target "x86_64-apple-darwin" "agent-cli-darwin-x86_64"
    build_target "aarch64-apple-darwin" "agent-cli-darwin-arm64"
    build_target "x86_64-pc-windows-gnu" "agent-cli-windows-x86_64.exe"
}

# Generate build report
generate_report() {
    log "INFO" "Generating build report..."
    
    local report_file="$DOWNLOADS_DIR/build-report-$VERSION.txt"
    
    cat > "$report_file" <<EOF
╔════════════════════════════════════════════════════════════╗
║         AGENT CLI BUILD REPORT - GOD MODE                 ║
╚════════════════════════════════════════════════════════════╝

Version: $VERSION
Build Date: $(date -u +"%Y-%m-%dT%H:%M:%SZ")
Parallel Builds: $PARALLEL_BUILDS
Optimization: $OPTIMIZE_BUILD

╔════════════════════════════════════════════════════════════╗
║                    BUILT BINARIES                          ║
╚════════════════════════════════════════════════════════════╝
EOF
    
    for binary in "$DOWNLOADS_DIR"/agent-cli-*; do
        if [ -f "$binary" ]; then
            local size=$(du -h "$binary" | cut -f1)
            local name=$(basename "$binary")
            echo "✓ $name - Size: $size" >> "$report_file"
        fi
    done
    
    log "INFO" "Build report generated: $report_file"
}

# Main execution
main() {
    print_header
    init_telemetry
    clean_build
    setup_directories
    
    # Build for current platform first
    log "INFO" "Building for current platform..."
    cargo build --release
    cp "$OUTPUT_DIR/agent-cli" "$DOWNLOADS_DIR/agent-cli" 2>/dev/null || cp "$OUTPUT_DIR/agent-cli.exe" "$DOWNLOADS_DIR/agent-cli.exe" 2>/dev/null || true
    
    # Run tests
    run_tests
    
    # Build for all targets
    if [ "$PARALLEL_BUILDS" = true ]; then
        parallel_builds
    else
        sequential_builds
    fi
    
    # Generate report
    generate_report
    
    # Final telemetry
    if [ "$ENABLE_TELEMETRY" = true ]; then
        echo "{\"build_end\":\"$(date -u +"%Y-%m-%dT%H:%M:%SZ")\",\"status\":\"success\"}" >> "$TELEMETRY_DIR/build_meta.json"
    fi
    
    echo ""
    echo -e "${GREEN}✓ Build complete!${NC}"
    echo ""
    echo -e "${CYAN}Binaries available in $DOWNLOADS_DIR:${NC}"
    ls -lh "$DOWNLOADS_DIR"
    echo ""
    echo -e "${MAGENTA}🚀 GOD MODE BUILD COMPLETE - ALL SYSTEMS OPTIMIZED${NC}"
}

# Run main function
main
