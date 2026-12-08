#!/bin/bash

# ByeBut Remix - E2E Testing Script for Staging
# Runs E2E tests against the staging environment

set -e

echo "🧪 Starting E2E Tests for Staging Environment..."

# Load staging environment variables
if [ -f .env.staging ]; then
  echo "📝 Loading staging environment variables..."
  export $(cat .env.staging | grep -v '^#' | xargs)
else
  echo "⚠️  Warning: .env.staging not found. Using default values."
fi

# Set E2E-specific environment variables
export STAGING_FRONTEND_URL=${STAGING_FRONTEND_URL:-"http://localhost:3100"}
export STAGING_BACKEND_URL=${STAGING_BACKEND_URL:-"http://localhost:3001"}
export E2E_TEST_EMAIL=${E2E_TEST_EMAIL:-"e2e-staging-test@byebut.com"}
export E2E_TEST_PASSWORD=${E2E_TEST_PASSWORD:-"StagingTest123!"}
export STAGING_SUPABASE_URL=${SUPABASE_URL}
export STAGING_SUPABASE_SERVICE_ROLE_KEY=${SUPABASE_SERVICE_ROLE_KEY}

# Check if staging is running
echo "🔍 Checking if staging services are running..."
if ! curl -f http://localhost:3001/api/monitoring/health > /dev/null 2>&1; then
  echo "❌ Staging services are not running. Please deploy staging first:"
  echo "   ./scripts/deploy-staging.sh"
  exit 1
fi

echo "✅ Staging services are running"

# Install Playwright browsers if needed
echo "🔧 Installing Playwright browsers..."
npx playwright install --with-deps chromium

# Run E2E tests
echo "🚀 Running E2E tests against staging..."
npx playwright test --config=e2e/playwright.config.staging.ts

# Check test results
if [ $? -eq 0 ]; then
  echo "✅ E2E tests passed successfully!"
  echo "📊 View test report: npx playwright show-report playwright-report-staging"
else
  echo "❌ E2E tests failed. Check the report for details."
  echo "📊 View test report: npx playwright show-report playwright-report-staging"
  exit 1
fi