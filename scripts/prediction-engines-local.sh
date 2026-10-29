#!/bin/bash
# Prediction Engines Local Runner
# Facilitates local execution of OMNI-TEST, CHRONOS, and GUARDIAN engines

set -e

PREDICTION_SIDECAR_PORT=8087
HOST="127.0.0.1"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_header() {
    echo -e "${BLUE}================================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}================================================${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

# Check if prediction-sidecar is running
check_sidecar() {
    if curl -s http://${HOST}:${PREDICTION_SIDECAR_PORT}/live > /dev/null 2>&1; then
        print_success "Prediction sidecar is running on port ${PREDICTION_SIDECAR_PORT}"
        return 0
    else
        print_error "Prediction sidecar is not running on port ${PREDICTION_SIDECAR_PORT}"
        echo "Start it with: cd rust-prediction-sidecar && cargo run"
        return 1
    fi
}

# OMNI-TEST: Smart Test Impact Analysis
run_omni_test() {
    print_header "OMNI-TEST - Smart Test Impact Analysis"

    if [ -z "$1" ]; then
        print_error "Usage: $0 omni-test <file1.ts,file2.rs,...>"
        exit 1
    fi

    MODIFIED_FILES=$1
    echo "Analyzing modified files: $MODIFIED_FILES"

    # Convert comma-separated to JSON array
    FILES_JSON=$(echo "$MODIFIED_FILES" | sed 's/,/","/g' | sed 's/^/"/' | sed 's/$/"/' | sed 's/","/","/g')

    RESPONSE=$(curl -s -X POST http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/omni-test/evaluate \
        -H "Content-Type: application/json" \
        -d "{\"modified_files\": [$(echo $FILES_JSON | sed 's/,/, /g')]}")

    echo "$RESPONSE" | jq '.'

    IMPACTED=$(echo "$RESPONSE" | jq -r '.impact.impacted_tests_count')
    REDUCTION=$(echo "$RESPONSE" | jq -r '.impact.execution_time_reduction_pct')
    SPEEDUP=$(echo "$RESPONSE" | jq -r '.execution_plan.speedup_factor')

    print_success "Impacted tests: $IMPACTED"
    print_success "Execution time reduction: ${REDUCTION}%"
    print_success "Speedup factor: ${SPEEDUP}x"
}

# CHRONOS: Build Orchestration
run_chronos() {
    print_header "CHRONOS + BICC - Build Orchestration"

    TARGET_TRIPLE=${1:-"x86_64-unknown-linux-gnu"}

    RESPONSE=$(curl -s -X POST http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/chronos/orchestrate \
        -H "Content-Type: application/json" \
        -d "{
            \"target_triple\": \"$TARGET_TRIPLE\",
            \"manifest_deps\": [
                [\"tokio\", \"^1.40\", \"cargo\"],
                [\"serde\", \"1.0\", \"cargo\"],
                [\"actix-web\", \"4.9\", \"cargo\"],
                [\"sqlx\", \"0.8\", \"cargo\"]
            ],
            \"conflict_pairs\": [],
            \"crates\": [\"rust-shared-modules\", \"rust-sidecar-core\", \"rust-prediction-sidecar\"],
            \"dag_deps\": {
                \"rust-sidecar-core\": [\"rust-shared-modules\"],
                \"rust-prediction-sidecar\": [\"rust-shared-modules\"]
            }
        }")

    echo "$RESPONSE" | jq '.'

    TOTAL_DEPS=$(echo "$RESPONSE" | jq -r '.resolution.total_dependencies')
    CONFLICTS=$(echo "$RESPONSE" | jq -r '.conflicts.conflicts_detected')
    REDUCTION=$(echo "$RESPONSE" | jq -r '.optimization.build_time_reduction_pct')
    STAGES=$(echo "$RESPONSE" | jq -r '.optimization.total_stages')

    print_success "Total dependencies: $TOTAL_DEPS"
    print_success "Conflicts detected: $CONFLICTS"
    print_success "Build time reduction: ${REDUCTION}%"
    print_success "Parallel stages: $STAGES"
}

# GUARDIAN: Security & Compliance Audit
run_guardian() {
    print_header "GUARDIAN - Security & Compliance Audit"

    if [ -z "$1" ]; then
        print_error "Usage: $0 guardian <file_path>"
        exit 1
    fi

    FILE_PATH=$1

    if [ ! -f "$FILE_PATH" ]; then
        print_error "File not found: $FILE_PATH"
        exit 1
    fi

    CODE_CONTENT=$(cat "$FILE_PATH")
    HAS_ENCRYPTION=${2:-"false"}
    HAS_AUDIT=${3:-"false"}
    HAS_GDPR=${4:-"false"}
    HAS_ESG=${5:-"false"}

    RESPONSE=$(curl -s -X POST http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/guardian/audit \
        -H "Content-Type: application/json" \
        -d "{
            \"file_path\": \"$FILE_PATH\",
            \"code_content\": $(echo "$CODE_CONTENT" | jq -Rs .),
            \"has_encryption\": $HAS_ENCRYPTION,
            \"has_audit\": $HAS_AUDIT,
            \"has_gdpr\": $HAS_GDPR,
            \"has_esg\": $HAS_ESG
        }")

    echo "$RESPONSE" | jq '.'

    TOTAL_VULNS=$(echo "$RESPONSE" | jq -r '.security_scan.total_vulnerabilities')
    CRITICAL=$(echo "$RESPONSE" | jq -r '.security_scan.critical_count')
    COMPLIANCE=$(echo "$RESPONSE" | jq -r '.compliance.overall_compliance_pct')
    SECURE=$(echo "$RESPONSE" | jq -r '.is_system_secure')

    print_success "Total vulnerabilities: $TOTAL_VULNS"
    print_success "Critical count: $CRITICAL"
    print_success "Compliance: ${COMPLIANCE}%"
    print_success "System secure: $SECURE"

    if [ "$CRITICAL" != "0" ]; then
        print_error "Critical vulnerabilities detected!"
        exit 1
    fi
}

# DIANA: Debt Intelligence Scan
run_diana() {
    print_header "DIANA - Debt Intelligence Scan"

    SCAN_PATH=${1:-"."}
    SCAN_DEPTH=${2:-3}

    RESPONSE=$(curl -s -X POST http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/diana/scan \
        -H "Content-Type: application/json" \
        -d "{\"scan_path\": \"$SCAN_PATH\", \"scan_depth\": $SCAN_DEPTH}")

    echo "$RESPONSE" | jq '.'

    TOTAL_ITEMS=$(echo "$RESPONSE" | jq -r '.total_scanned_items')
    CRITICAL=$(echo "$RESPONSE" | jq -r '.summary.critical_count')
    HIGH=$(echo "$RESPONSE" | jq -r '.summary.high_count')
    MEDIUM=$(echo "$RESPONSE" | jq -r '.summary.medium_count')
    PATCHES=$(echo "$RESPONSE" | jq -r '.available_auto_patches')

    print_success "Total items scanned: $TOTAL_ITEMS"
    print_success "Critical: $CRITICAL, High: $HIGH, Medium: $MEDIUM"
    print_success "Auto-patches available: $PATCHES"
}

# SPARK: Performance Analysis
run_spark() {
    print_header "SPARK - Performance Analysis"

    RESIDENT_BYTES=${1:-150000000}
    TOTAL_LIMIT_BYTES=${2:-1073741824}

    RESPONSE=$(curl -s -X POST http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/spark/analyze \
        -H "Content-Type: application/json" \
        -d "{\"resident_bytes\": $RESIDENT_BYTES, \"total_limit_bytes\": $TOTAL_LIMIT_BYTES}")

    echo "$RESPONSE" | jq '.'

    UTILIZATION=$(echo "$RESPONSE" | jq -r '.oom_prediction.memory_utilization_pct')
    RISK=$(echo "$RESPONSE" | jq -r '.oom_prediction.risk_level')
    LEAKING=$(echo "$RESPONSE" | jq -r '.leak_assessment.is_leaking')

    print_success "Memory utilization: ${UTILIZATION}%"
    print_success "OOM risk level: $RISK"
    print_success "Memory leaking: $LEAKING"
}

# NEXUS: Agent Mesh Analysis
run_nexus() {
    print_header "NEXUS - Agent Mesh Analysis"

    RESPONSE=$(curl -s http://${HOST}:${PREDICTION_SIDECAR_PORT}/api/v1/predictions/nexus/mesh)

    echo "$RESPONSE" | jq '.'

    TOTAL_AGENTS=$(echo "$RESPONSE" | jq -r '.total_agents')
    ACTIVE=$(echo "$RESPONSE" | jq -r '.load_summary.active_nodes')
    REBALANCE=$(echo "$RESPONSE" | jq -r '.load_summary.is_rebalance_recommended')

    print_success "Total agents: $TOTAL_AGENTS"
    print_success "Active nodes: $ACTIVE"
    print_success "Rebalance recommended: $REBALANCE"
}

# Run all engines
run_all() {
    print_header "Running All Prediction Engines"

    check_sidecar || exit 1

    echo ""
    run_diana "."
    echo ""
    run_spark
    echo ""
    run_omni_test "rust-sidecar-core/src/main.rs,server/index.ts"
    echo ""
    run_chronos
    echo ""
    run_guardian "rust-sidecar-core/src/main.rs" "true" "true" "false" "true"
    echo ""
    run_nexus

    print_header "All Engines Completed Successfully"
}

# Main script logic
case "$1" in
    omni-test)
        check_sidecar || exit 1
        run_omni_test "$2"
        ;;
    chronos)
        check_sidecar || exit 1
        run_chronos "$2"
        ;;
    guardian)
        check_sidecar || exit 1
        run_guardian "$2" "$3" "$4" "$5" "$6"
        ;;
    diana)
        check_sidecar || exit 1
        run_diana "$2" "$3"
        ;;
    spark)
        check_sidecar || exit 1
        run_spark "$2" "$3"
        ;;
    nexus)
        check_sidecar || exit 1
        run_nexus
        ;;
    all)
        run_all
        ;;
    *)
        echo "Prediction Engines Local Runner"
        echo ""
        echo "Usage: $0 <engine> [options]"
        echo ""
        echo "Engines:"
        echo "  omni-test    - Smart test impact analysis"
        echo "  chronos      - Build orchestration with BICC"
        echo "  guardian     - Security & compliance audit"
        echo "  diana        - Debt intelligence scan"
        echo "  spark        - Performance analysis"
        echo "  nexus        - Agent mesh analysis"
        echo "  all          - Run all engines"
        echo ""
        echo "Examples:"
        echo "  $0 omni-test rust-sidecar-core/src/main.rs,server/index.ts"
        echo "  $0 guardian rust-sidecar-core/src/main.rs true true false true"
        echo "  $0 diana . 3"
        echo "  $0 all"
        exit 1
        ;;
esac
