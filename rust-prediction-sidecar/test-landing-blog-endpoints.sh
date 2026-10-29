#!/bin/bash
# Test script for Landing & Blog Prediction Endpoints
# Date: 2026-10-28
# Service: rust-prediction-sidecar (port 8087)

BASE_URL="http://localhost:8087"

echo "=========================================="
echo "Testing Landing & Blog Prediction Endpoints"
echo "=========================================="
echo ""

# Test 1: Landing Recommendations
echo "Test 1: POST /api/v1/predictions/landing/recommendations"
curl -X POST "$BASE_URL/api/v1/predictions/landing/recommendations" \
  -H "Content-Type: application/json" \
  -d '{
    "segment": "family",
    "page_context": {
      "scroll_depth": 0.5,
      "time_on_page": 30.0
    }
  }' | jq '.'
echo ""
echo ""

# Test 2: Landing Personalize
echo "Test 2: POST /api/v1/predictions/landing/personalize"
curl -X POST "$BASE_URL/api/v1/predictions/landing/personalize" \
  -H "Content-Type: application/json" \
  -d '{
    "segment": "enterprise",
    "current_section": "HeroInnovation",
    "scroll_depth": 0.6,
    "time_on_page": 20.0
  }' | jq '.'
echo ""
echo ""

# Test 3: Landing Metrics
echo "Test 3: GET /api/v1/predictions/landing/metrics"
curl -X GET "$BASE_URL/api/v1/predictions/landing/metrics" | jq '.'
echo ""
echo ""

# Test 4: Blog Recommendations
echo "Test 4: POST /api/v1/predictions/blog/recommendations"
curl -X POST "$BASE_URL/api/v1/predictions/blog/recommendations" \
  -H "Content-Type: application/json" \
  -d '{
    "current_post_id": "post_001",
    "user_interests": ["innovacion", "tecnologia"],
    "max_recommendations": 5
  }' | jq '.'
echo ""
echo ""

# Test 5: Blog Analyze
echo "Test 5: POST /api/v1/predictions/blog/analyze"
curl -X POST "$BASE_URL/api/v1/predictions/blog/analyze" \
  -H "Content-Type: application/json" \
  -d '{
    "post_content": "El bienestar digital es fundamental para mantener un equilibrio saludable en nuestras vidas. En este artículo exploramos cómo las nuevas tecnologías de predicción pueden ayudarnos a optimizar nuestro tiempo digital y mejorar nuestra calidad de vida.",
    "post_title": "¿Cómo el bienestar digital puede transformar tu vida?",
    "category": "innovacion"
  }' | jq '.'
echo ""
echo ""

# Test 6: Blog Trending
echo "Test 6: GET /api/v1/predictions/blog/trending"
curl -X GET "$BASE_URL/api/v1/predictions/blog/trending" | jq '.'
echo ""
echo ""

echo "=========================================="
echo "All tests completed"
echo "=========================================="
