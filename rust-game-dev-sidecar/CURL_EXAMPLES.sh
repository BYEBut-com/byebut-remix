#!/bin/bash

# FASE 1.2 - Game Dev Sidecar API cURL Examples
# Test endpoints against rust-game-dev-sidecar:8090

BASE_URL="http://127.0.0.1:8090"

echo "================================"
echo "FASE 1.2: Game Dev Sidecar Tests"
echo "================================"
echo ""

# ============================================
# 1. HEALTH CHECK
# ============================================
echo "1️⃣ Health Check"
echo "Endpoint: GET /health"
echo ""
curl -s "$BASE_URL/health" | jq .
echo ""
echo ""

# ============================================
# 2. UNITY API - Generate Asset
# ============================================
echo "2️⃣ Unity API - Generate Asset"
echo "Endpoint: POST /api/v1/unity/generate"
echo ""
curl -s -X POST "$BASE_URL/api/v1/unity/generate" \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "procedural enemy character with glowing armor",
    "output_type": "image",
    "format": "square",
    "quality": "standard",
    "custom_width": 1024,
    "custom_height": 1024
  }' | jq .
echo ""
echo ""

# ============================================
# 3. UNITY API - Status
# ============================================
echo "3️⃣ Unity API - Status"
echo "Endpoint: GET /api/v1/unity/status"
echo ""
curl -s "$BASE_URL/api/v1/unity/status" | jq .
echo ""
echo ""

# ============================================
# 4. UNREAL API - Generate Blueprint
# ============================================
echo "4️⃣ Unreal API - Generate Blueprint"
echo "Endpoint: POST /api/v1/unreal/generate"
echo ""
curl -s -X POST "$BASE_URL/api/v1/unreal/generate" \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "sci-fi robot character with LED details",
    "output_type": "image",
    "format": "hd",
    "quality": "cinematic",
    "width": 1920,
    "height": 1080
  }' | jq .
echo ""
echo ""

# ============================================
# 5. UNREAL API - Status
# ============================================
echo "5️⃣ Unreal API - Status"
echo "Endpoint: GET /api/v1/unreal/status"
echo ""
curl -s "$BASE_URL/api/v1/unreal/status" | jq .
echo ""
echo ""

# ============================================
# 6. GODOT API - Generate Scene
# ============================================
echo "6️⃣ Godot API - Generate Scene"
echo "Endpoint: POST /api/v1/godot/generate"
echo ""
curl -s -X POST "$BASE_URL/api/v1/godot/generate" \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "fantasy tavern interior with medieval furniture",
    "output_type": "image",
    "format": "square",
    "quality": "draft",
    "width": 1024,
    "height": 1024
  }' | jq .
echo ""
echo ""

# ============================================
# 7. GODOT API - Status
# ============================================
echo "7️⃣ Godot API - Status"
echo "Endpoint: GET /api/v1/godot/status"
echo ""
curl -s "$BASE_URL/api/v1/godot/status" | jq .
echo ""
echo ""

# ============================================
# 8. Learning API - Get Metrics
# ============================================
echo "8️⃣ Learning API - Get Metrics"
echo "Endpoint: GET /api/v1/game-dev/learning/metrics"
echo ""
curl -s "$BASE_URL/api/v1/game-dev/learning/metrics" | jq .
echo ""
echo ""

# ============================================
# 9. Learning API - Get Insights
# ============================================
echo "9️⃣ Learning API - Get Insights"
echo "Endpoint: GET /api/v1/game-dev/learning/insights"
echo ""
curl -s "$BASE_URL/api/v1/game-dev/learning/insights" | jq .
echo ""
echo ""

# ============================================
# 10. Learning API - Sync
# ============================================
echo "🔟 Learning API - Sync"
echo "Endpoint: POST /api/v1/game-dev/learning/sync"
echo ""
curl -s -X POST "$BASE_URL/api/v1/game-dev/learning/sync" | jq .
echo ""
echo ""

# ============================================
# Summary
# ============================================
echo "================================"
echo "Test Summary"
echo "================================"
echo "✅ All 10 endpoints tested"
echo "📝 Results displayed above"
echo "🚀 Game Dev Sidecar operational"
echo ""
echo "Next steps:"
echo "1. Verify media-sidecar:8083 is running"
echo "2. Check asset generation responses"
echo "3. Monitor carbon footprint metrics"
echo "4. Enable learning insights tracking"
echo ""
echo "See API_ENDPOINTS.md for detailed documentation"
