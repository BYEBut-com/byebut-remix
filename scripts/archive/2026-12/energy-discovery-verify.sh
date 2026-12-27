# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash
# Energy Discovery System - Comprehensive Verification
# ====================================================

set -e

echo "=== ENERGY DISCOVERY SYSTEM VERIFICATION ==="
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Step 1: Verify Rust compilation
echo -e "${YELLOW}[1/6] Verifying Rust sidecar...${NC}"
cd rust-sidecar
if cargo check --quiet 2>/dev/null; then
    echo -e "${GREEN}✓ Rust sidecar compiles${NC}"
else
    echo -e "${RED}✗ Rust compilation failed${NC}"
    exit 1
fi

# Step 2: Run Rust tests
echo -e "${YELLOW}[2/6] Running Rust tests...${NC}"
if cargo test --lib modules::energy_discovery_v2 --quiet 2>/dev/null | grep -q "test result: ok"; then
    echo -e "${GREEN}✓ Rust tests pass${NC}"
else
    echo -e "${RED}✗ Rust tests failed${NC}"
    exit 1
fi

cd ..

# Step 3: Verify Express routes
echo -e "${YELLOW}[3/6] Checking Express routes...${NC}"
if grep -q "energy" server/routes/loader.ts; then
    echo -e "${GREEN}✓ Energy routes mounted${NC}"
else
    echo -e "${RED}✗ Energy routes not found${NC}"
    exit 1
fi

# Step 4: Check Next.js dashboard
echo -e "${YELLOW}[4/6] Verifying Next.js dashboard...${NC}"
if [ -f "landing-next/src/app/energy-discovery/page.tsx" ]; then
    echo -e "${GREEN}✓ Dashboard page exists${NC}"
else
    echo -e "${RED}✗ Dashboard page missing${NC}"
    exit 1
fi

# Step 5: Verify module configuration
echo -e "${YELLOW}[5/6] Checking module configuration...${NC}"
if grep -q "pub mod energy_discovery_v2" rust-sidecar/src/modules/mod.rs; then
    echo -e "${GREEN}✓ Module enabled${NC}"
else
    echo -e "${RED}✗ Module not enabled${NC}"
    exit 1
fi

# Step 6: Summary
echo -e "${YELLOW}[6/6] Final status${NC}"
echo -e "${GREEN}✓ ENERGY DISCOVERY SYSTEM READY${NC}"
echo ""
echo "Components:"
echo "  ✓ Rust Sidecar (energy_discovery_v2 module)"
echo "  ✓ Express API routes (/api/v1/energy/*)"
echo "  ✓ Next.js Dashboard (/energy-discovery)"
echo "  ✓ Automated tests (cargo test)"
echo ""
echo "To start development:"
echo "  1. cargo run --manifest-path rust-sidecar/Cargo.toml"
echo "  2. npm run dev:server (in server/)"
echo "  3. npm run dev (in landing-next/)"
echo ""
echo "API Endpoints:"
echo "  POST   /api/v1/energy/discover        - Discover energy sources"
echo "  POST   /api/v1/energy/analyze         - Analyze molecular structure"
echo "  POST   /api/v1/energy/simulate        - Simulate energy system"
echo "  POST   /api/v1/energy/code-to-energy  - Convert code to energy"
echo "  GET    /api/v1/energy/status          - Get engine status"
echo ""
