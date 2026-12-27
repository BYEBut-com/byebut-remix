# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash

# Smoke Tests para Railway Producción - Post Fase 1 Deploy
# Ejecutar después de completar los pasos en RAILWAY_PHASE1_DEPLOY_STEPS.md

set -e

resolve_backend_url() {
    if [ -n "$RAILWAY_BACKEND_URL" ]; then
        echo "$RAILWAY_BACKEND_URL"
        return 0
    fi

    if command -v railway >/dev/null 2>&1; then
        local railway_domain
        railway_domain=$(railway domain --service backend 2>/dev/null || true)
        if [ -n "$railway_domain" ]; then
            echo "$railway_domain"
            return 0
        fi
    fi

    echo "https://byebut-remix-production.up.railway.app"
}

RAILWAY_URL="$(resolve_backend_url)"

echo "=========================================="
echo "Railway Production - Smoke Tests Post Fase 1"
echo "Backend service URL: $RAILWAY_URL"
echo "=========================================="
echo ""

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "📋 TEST 1: Health básico (/health)"
echo "-----------------------------------------"
response1=$(curl -s -w "\nHTTP_CODE:%{http_code}" "$RAILWAY_URL/health")
http_code1=$(echo "$response1" | grep "HTTP_CODE" | cut -d: -f2)
body1=$(echo "$response1" | grep -v "HTTP_CODE")

if [ "$http_code1" = "200" ]; then
    echo -e "${GREEN}✓ HTTP 200${NC}"
    echo "Response: $body1"
else
    echo -e "${RED}✗ HTTP $http_code1${NC}"
    echo "Response: $body1"
fi
echo ""

echo "📋 TEST 2: Health completo (/api/health)"
echo "-----------------------------------------"
response2=$(curl -s -w "\nHTTP_CODE:%{http_code}" "$RAILWAY_URL/api/health")
http_code2=$(echo "$response2" | grep "HTTP_CODE" | cut -d: -f2)
body2=$(echo "$response2" | grep -v "HTTP_CODE")

if [ "$http_code2" = "200" ]; then
    echo -e "${GREEN}✓ HTTP 200${NC}"
    echo "Response: $body2"
    
    # Parse services
    echo ""
    echo "🔍 Análisis de servicios:"
    echo "$body2" | jq -r '.services | to_entries[] | "  \(.key): \(.value.status // .value)"' 2>/dev/null || echo "  (no se pudo parsear JSON)"
else
    echo -e "${RED}✗ HTTP $http_code2${NC}"
    echo "Response: $body2"
fi
echo ""

echo "📋 TEST 3: Redis health específico (/api/health/redis) - CRÍTICO"
echo "-----------------------------------------"
response3=$(curl -s -w "\nHTTP_CODE:%{http_code}" "$RAILWAY_URL/api/health/redis")
http_code3=$(echo "$response3" | grep "HTTP_CODE" | cut -d: -f2)
body3=$(echo "$response3" | grep -v "HTTP_CODE")

if [ "$http_code3" = "200" ]; then
    echo -e "${GREEN}✓ HTTP 200 - Endpoint existe en el backend${NC}"
    echo "Response: $body3"
    
    # Parse Redis status
    echo ""
    echo "🔍 Análisis de Redis:"
    redis_status=$(echo "$body3" | jq -r '.status' 2>/dev/null)
    redis_configured=$(echo "$body3" | jq -r '.configured' 2>/dev/null)
    
    if [ "$redis_status" = "healthy" ] && [ "$redis_configured" = "true" ]; then
        echo -e "  ${GREEN}✓ Redis: HEALTHY y CONFIGURED${NC}"
    elif [ "$redis_status" = "not_configured" ] || [ "$redis_configured" = "false" ]; then
        echo -e "  ${YELLOW}⚠ Redis: NOT_CONFIGURED - Falta addon Redis${NC}"
    elif [ "$redis_status" = "degraded" ]; then
        echo -e "  ${YELLOW}⚠ Redis: DEGRADED - Redis existe pero con problemas${NC}"
    else
        echo -e "  ${YELLOW}⚠ Redis: $redis_status (configured: $redis_configured)${NC}"
    fi
elif [ "$http_code3" = "404" ]; then
    echo -e "${RED}✗ HTTP 404 - Backend antiguo o servicio equivocado${NC}"
    echo "Response: $body3"
    echo -e "${YELLOW}⚠ Acción requerida: verificar que el request vaya al servicio backend correcto${NC}"
else
    echo -e "${RED}✗ HTTP $http_code3${NC}"
    echo "Response: $body3"
fi
echo ""

echo "=========================================="
echo "📊 RESUMEN"
echo "=========================================="
echo ""
echo "Test 1 (/health): HTTP $http_code1"
echo "Test 2 (/api/health): HTTP $http_code2"
echo "Test 3 (/api/health/redis): HTTP $http_code3"
echo ""

if [ "$http_code3" = "200" ]; then
    echo -e "${GREEN}✅ El endpoint responde desde el backend correcto${NC}"
    if [ "$redis_configured" = "true" ]; then
        echo -e "${GREEN}✅ Redis está configurado${NC}"
        echo -e "${GREEN}🎯 FASE 1 COMPLETADA - Go para Fase 2${NC}"
    else
        echo -e "${YELLOW}⚠ Redis NO configurado - Crear addon Redis${NC}"
        echo -e "${YELLOW}🎯 FASE 1 PARCIAL - Completar Redis addon${NC}"
    fi
else
    echo -e "${RED}❌ El endpoint no está respondiendo desde el backend${NC}"
    echo -e "${RED}🎯 FASE 1 INCOMPLETA - corregir servicio o despliegue del backend${NC}"
fi
echo ""

echo "=========================================="
echo "📋 Copiar estos resultados para diagnóstico"
echo "=========================================="
