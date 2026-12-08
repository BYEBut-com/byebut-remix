# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash

# Simple curl-based smoke tests for ByeBut Backend Health Endpoints
# Phase 1 Railway Deployment - Quick validation commands
# Can be run individually or as a complete set

BASE_URL="${BASE_URL:-http://localhost:3102}"

echo "ByeBut Backend - Quick Health Smoke Tests"
echo "Base URL: $BASE_URL"
echo ""

echo "1. Basic health check:"
curl -s -w "\nHTTP Status: %{http_code}\n" "$BASE_URL/health"
echo ""

echo "2. API ping:"
curl -s -w "\nHTTP Status: %{http_code}\n" "$BASE_URL/api/ping"
echo ""

echo "3. API health (with Redis status):"
curl -s -w "\nHTTP Status: %{http_code}\n" "$BASE_URL/api/health"
echo ""

echo "4. Redis-specific health check:"
curl -s -w "\nHTTP Status: %{http_code}\n" "$BASE_URL/api/health/redis"
echo ""

echo "5. R2 storage health check:"
curl -s -w "\nHTTP Status: %{http_code}\n" "$BASE_URL/api/health/r2"
echo ""

echo "6. Root endpoint:"
curl -s -w "\nHTTP Status: %{http_code}\n" "$BASE_URL/"
echo ""

echo "=========================================="
echo "All smoke tests completed"
echo "=========================================="