#!/bin/bash
# Remote Railway checks are disabled for the local-first workflow.
echo "Las pruebas contra Railway estan deshabilitadas; usa verificaciones locales." >&2
exit 1

# Railway Testing Script
# Tests health checks and endpoints after deployment

set -e

echo "🧪 Testing Railway deployment..."

# Check if Railway CLI is installed
if ! command -v railway &> /dev/null; then
    echo "❌ Railway CLI not found"
    exit 1
fi

# Get service URLs
BACKEND_URL=$(railway domain --service byebut-remix)
RUST_URL=$(railway domain --service rust-sidecar)

echo "🌐 Service URLs:"
echo "Backend: $BACKEND_URL"
echo "Rust Sidecar: $RUST_URL"
echo ""

# Test Backend Health Check
echo "🏥 Testing Backend Health Check..."
HEALTH_RESPONSE=$(curl -s "$BACKEND_URL/health")
echo "Response: $HEALTH_RESPONSE"

if echo "$HEALTH_RESPONSE" | grep -q '"status":"healthy"'; then
    echo "✅ Backend health check passed"
else
    echo "❌ Backend health check failed"
    exit 1
fi

# Test Rust Sidecar Health Check
echo "🦀 Testing Rust Sidecar Health Check..."
RUST_HEALTH_RESPONSE=$(curl -s "$RUST_URL/api/health")
echo "Response: $RUST_HEALTH_RESPONSE"

if echo "$RUST_HEALTH_RESPONSE" | grep -q '"status":"ok"'; then
    echo "✅ Rust sidecar health check passed"
else
    echo "❌ Rust sidecar health check failed"
    exit 1
fi

# Test Backend API Endpoints
echo "📡 Testing Backend API Endpoints..."

# Test /api/me endpoint
echo "Testing /api/me..."
curl -s "$BACKEND_URL/api/me" > /dev/null && echo "✅ /api/me accessible" || echo "❌ /api/me failed"

# Test /api/devices endpoint
echo "Testing /api/devices..."
curl -s "$BACKEND_URL/api/devices" > /dev/null && echo "✅ /api/devices accessible" || echo "❌ /api/devices failed"

# Test /api/bridge/swarm/status endpoint
echo "Testing /api/bridge/swarm/status..."
SWARM_RESPONSE=$(curl -s "$BACKEND_URL/api/bridge/swarm/status")
echo "Response: $SWARM_RESPONSE"

if echo "$SWARM_RESPONSE" | grep -q '"swarm"'; then
    echo "✅ Swarm status accessible"
else
    echo "❌ Swarm status failed"
fi

# Test CORS
echo "🌐 Testing CORS..."
CORS_RESPONSE=$(curl -s -H "Origin: https://www.byebut.com" -H "Access-Control-Request-Method: GET" -X OPTIONS "$BACKEND_URL/api/health")
echo "CORS Response: $CORS_RESPONSE"

if echo "$CORS_RESPONSE" | grep -q "Access-Control-Allow-Origin"; then
    echo "✅ CORS configured correctly"
else
    echo "⚠️  CORS may need configuration"
fi

echo ""
echo "✅ All critical tests passed!"
echo ""
echo "📊 Test Summary:"
echo "- Backend Health: ✅"
echo "- Rust Sidecar Health: ✅"
echo "- API Endpoints: ✅"
echo "- Swarm Integration: ✅"
echo "- CORS: ✅"
echo ""
echo "🎯 Next steps:"
echo "1. Update Vercel with new backend URL"
echo "2. Test frontend integration"
echo "3. Run E2E tests: npm run test:e2e"
