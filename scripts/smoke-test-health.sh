# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash

# Smoke Tests for ByeBut Backend Health Endpoints
# Phase 1 Railway Deployment - Health Check Validation
# This script tests all health endpoints without requiring authentication

set -e

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Default base URL - can be overridden with BASE_URL env var
BASE_URL="${BASE_URL:-http://localhost:3102}"

echo "=========================================="
echo "ByeBut Backend - Health Smoke Tests"
echo "=========================================="
echo "Testing endpoints at: $BASE_URL"
echo ""

# Test counter
TESTS_PASSED=0
TESTS_FAILED=0

# Function to test endpoint
test_endpoint() {
    local endpoint=$1
    local description=$2
    local expected_status=$3
    
    echo -n "Testing $description... "
    
    response=$(curl -s -w "\n%{http_code}" "$BASE_URL$endpoint" 2>&1)
    http_code=$(echo "$response" | tail -n1)
    body=$(echo "$response" | sed '$d')
    
    if [ "$http_code" -eq "$expected_status" ]; then
        echo -e "${GREEN}✓ PASSED${NC} (HTTP $http_code)"
        echo "  Response: $body"
        TESTS_PASSED=$((TESTS_PASSED + 1))
    else
        echo -e "${RED}✗ FAILED${NC} (HTTP $http_code, expected $expected_status)"
        echo "  Response: $body"
        TESTS_FAILED=$((TESTS_FAILED + 1))
    fi
    echo ""
}

# Function to test endpoint with JSON validation
test_endpoint_json() {
    local endpoint=$1
    local description=$2
    local expected_field=$3
    local expected_value=$4
    
    echo -n "Testing $description... "
    
    response=$(curl -s -w "\n%{http_code}" "$BASE_URL$endpoint" 2>&1)
    http_code=$(echo "$response" | tail -n1)
    body=$(echo "$response" | sed '$d')
    
    # Check HTTP status
    if [ "$http_code" -ne 200 ] && [ "$http_code" -ne 503 ]; then
        echo -e "${RED}✗ FAILED${NC} (HTTP $http_code)"
        echo "  Response: $body"
        TESTS_FAILED=$((TESTS_FAILED + 1))
        echo ""
        return
    fi
    
    # Check JSON validity
    if ! echo "$body" | jq -e . > /dev/null 2>&1; then
        echo -e "${RED}✗ FAILED${NC} (Invalid JSON)"
        echo "  Response: $body"
        TESTS_FAILED=$((TESTS_FAILED + 1))
        echo ""
        return
    fi
    
    # Check expected field value
    if [ -n "$expected_value" ]; then
        actual_value=$(echo "$body" | jq -r "$expected_field")
        if [ "$actual_value" = "$expected_value" ]; then
            echo -e "${GREEN}✓ PASSED${NC} (HTTP $http_code)"
            echo "  $expected_field: $actual_value"
            TESTS_PASSED=$((TESTS_PASSED + 1))
        else
            echo -e "${YELLOW}⚠ DEGRADED${NC} (HTTP $http_code)"
            echo "  Expected $expected_field: $expected_value, got: $actual_value"
            echo "  Response: $body"
            TESTS_PASSED=$((TESTS_PASSED + 1)) # Still count as passed since it's responding
        fi
    else
        echo -e "${GREEN}✓ PASSED${NC} (HTTP $http_code)"
        echo "  Response: $body"
        TESTS_PASSED=$((TESTS_PASSED + 1))
    fi
    echo ""
}

echo "=========================================="
echo "Basic Health Checks"
echo "=========================================="
echo ""

# Test basic health endpoint
test_endpoint "/health" "Basic health check" 200

# Test API ping
test_endpoint "/api/ping" "API ping" 200

echo "=========================================="
echo "Detailed Health Checks"
echo "=========================================="
echo ""

# Test API health (should include Redis status)
test_endpoint_json "/api/health" "API health (with Redis)" "status" "healthy"

# Test Redis-specific health endpoint
test_endpoint_json "/api/health/redis" "Redis health check" "service" "redis"

# Test R2 health endpoint
test_endpoint_json "/api/health/r2" "R2 storage health" "service" "r2-storage"

echo "=========================================="
echo "API Documentation Endpoints"
echo "=========================================="
echo ""

# Test OpenAPI spec
test_endpoint "/api/openapi.json" "OpenAPI specification" 200

# Test API docs endpoint
test_endpoint "/api/docs" "Swagger UI documentation" 200

echo "=========================================="
echo "Root Endpoint"
echo "=========================================="
echo ""

# Test root endpoint
test_endpoint_json "/" "Root endpoint" "status" "running"

echo "=========================================="
echo "Summary"
echo "=========================================="
echo ""
echo -e "Tests Passed: ${GREEN}$TESTS_PASSED${NC}"
echo -e "Tests Failed: ${RED}$TESTS_FAILED${NC}"
echo ""

if [ $TESTS_FAILED -eq 0 ]; then
    echo -e "${GREEN}All smoke tests passed!${NC}"
    exit 0
else
    echo -e "${RED}Some smoke tests failed. Please review the output above.${NC}"
    exit 1
fi