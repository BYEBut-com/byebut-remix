#!/bin/bash

# MercadoPago Test Runner Script
# Usage: bash scripts/test-mercadopago.sh [options]
#   --watch     Run in watch mode
#   --coverage  Generate coverage report
#   --grep      Filter tests by pattern

set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Parse arguments
WATCH_MODE=false
COVERAGE_MODE=false
GREP_PATTERN=""

while [[ $# -gt 0 ]]; do
  case $1 in
    --watch)
      WATCH_MODE=true
      shift
      ;;
    --coverage)
      COVERAGE_MODE=true
      shift
      ;;
    --grep)
      GREP_PATTERN="$2"
      shift 2
      ;;
    *)
      echo "Unknown option: $1"
      exit 1
      ;;
  esac
done

# Print header
echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo -e "${BLUE}  MercadoPago Test Suite Runner${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
echo ""

# Build command
CMD="npm run test:mercadopago"

if [ "$WATCH_MODE" = true ]; then
  echo -e "${YELLOW}📟 Running in WATCH mode${NC}"
  echo "Tests will re-run on file changes..."
  echo ""
  CMD="npm run test:mercadopago:watch"
fi

if [ "$COVERAGE_MODE" = true ]; then
  echo -e "${YELLOW}📊 Generating COVERAGE report${NC}"
  echo ""
  CMD="npm run test:coverage -- server/tests/mercadoPago.e2e.test.ts"
fi

if [ -n "$GREP_PATTERN" ]; then
  echo -e "${YELLOW}🔍 Filtering tests: $GREP_PATTERN${NC}"
  echo ""
  CMD="$CMD -- --grep '$GREP_PATTERN'"
fi

# Run tests
echo -e "${GREEN}▶ Running: $CMD${NC}"
echo ""
eval "$CMD"

EXIT_CODE=$?

echo ""
echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"

if [ $EXIT_CODE -eq 0 ]; then
  echo -e "${GREEN}✅ All tests passed!${NC}"
else
  echo -e "${RED}❌ Tests failed (exit code: $EXIT_CODE)${NC}"
fi

echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"

exit $EXIT_CODE
