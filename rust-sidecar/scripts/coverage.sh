#!/bin/bash
# ESG Reporting Engine Coverage Report Generation
# Purpose: Generate HTML coverage report using tarpaulin for CI/CD validation
# Usage: bash rust-sidecar/scripts/coverage.sh

set -e

# Color output
GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${GREEN}Starting ESG Reporting Engine coverage analysis...${NC}"

# Ensure tarpaulin is installed
if ! command -v cargo-tarpaulin &> /dev/null; then
    echo "Installing cargo-tarpaulin..."
    cargo install cargo-tarpaulin --locked
fi

# Create output directory
mkdir -p target/coverage/esg

# Run tarpaulin with HTML output
echo "Generating coverage report..."
cargo tarpaulin \
    --out Html \
    --output-dir target/coverage/esg \
    --packages byebut-sidecar \
    --lib esg_reporting_engine \
    --timeout 600 \
    --exclude-files "tests/*" \
    --skip-clean

echo -e "${GREEN}Coverage report generated at: target/coverage/esg/index.html${NC}"

# Extract coverage percentage from HTML
if [ -f "target/coverage/esg/index.html" ]; then
    coverage_pct=$(grep -o 'Coverage: [0-9.]*%' target/coverage/esg/index.html | grep -o '[0-9.]*' | head -1)
    echo "Coverage: ${coverage_pct}%"

    if [[ ! "$coverage_pct" =~ ^[0-9]+([.][0-9]+)?$ ]] || ! awk -v coverage="$coverage_pct" 'BEGIN { exit !(coverage >= 0 && coverage <= 100) }'; then
        echo -e "${RED}ERROR: Coverage percentage is missing or invalid${NC}"
        exit 1
    fi
    
    # Check if coverage meets 80% threshold
    if (( $(echo "$coverage_pct < 80" | bc -l) )); then
        echo -e "${RED}ERROR: Coverage ${coverage_pct}% is below 80% threshold${NC}"
        exit 1
    else
        echo -e "${GREEN}✓ Coverage ${coverage_pct}% meets 80% threshold${NC}"
    fi
else
    echo -e "${RED}ERROR: Coverage report not found${NC}"
    exit 1
fi

echo -e "${GREEN}Coverage validation complete!${NC}"
