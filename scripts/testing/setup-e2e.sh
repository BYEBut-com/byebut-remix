#!/usr/bin/env bash
#
# setup-e2e.sh
# ByeBut Remix – E2E Test Environment Setup
#
# This script installs Playwright and its dependencies,
# creates the .env.e2e file, and verifies the setup.
#
# Usage: bash scripts/setup-e2e.sh
#

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "======================================="
echo " ByeBut E2E Test Environment Setup"
echo "======================================="

# 1. Verify Node.js is available
echo ""
echo "[1/5] Checking Node.js..."
if ! command -v node &> /dev/null; then
  echo "ERROR: Node.js is not installed. Please install Node.js 20+ first."
  exit 1
fi
echo "  Node.js $(node -v) ✓"

# 2. Check npm dependencies
echo ""
echo "[2/5] Checking npm dependencies..."
if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
  echo "  Running npm install..."
  cd "$PROJECT_ROOT" && npm install
fi
echo "  Dependencies installed ✓"

# 3. Install Playwright browsers
echo ""
echo "[3/5] Installing Playwright browsers..."
cd "$PROJECT_ROOT"
npx playwright install --with-deps chromium 2>&1 | tail -5
echo "  Playwright browsers installed ✓"

# 4. Create .env.e2e if not exists
echo ""
echo "[4/5] Creating .env.e2e file..."
if [ ! -f "$PROJECT_ROOT/e2e/.env.e2e" ]; then
  cat > "$PROJECT_ROOT/e2e/.env.e2e" << 'EOF'
# E2E Test Environment
E2E_FRONTEND_URL=http://localhost:3100
E2E_BACKEND_URL=http://localhost:3001
E2E_TEST_EMAIL=e2e-test-user@byebut-test.com
E2E_TEST_PASSWORD=TestPassword123!
EOF
  echo "  Created .env.e2e with defaults ✓"
else
  echo "  .env.e2e already exists ✓"
fi

# 5. Verify setup
echo ""
echo "[5/5] Verifying Playwright installation..."
npx playwright --version 2>&1 | head -1
echo ""
echo "======================================="
echo " Setup complete!"
echo ""
echo " Next steps:"
echo "   1. Start backend:  npm run dev:server"
echo "   2. Start frontend: npm run dev"
echo "   3. Run tests:      npx playwright test --config=e2e/playwright.config.ts"
echo "======================================="

