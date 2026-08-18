#!/bin/bash

set -e

resolve_backend_url() {
    if [ -n "$RAILWAY_BACKEND_URL" ]; then
        echo "$RAILWAY_BACKEND_URL"
        return 0
    fi

    if command -v railway >/dev/null 2>&1; then
        local railway_domain
        railway_domain=$(railway domain --service byebut-remix 2>/dev/null || true)
        if [ -n "$railway_domain" ]; then
            echo "$railway_domain"
            return 0
        fi
    fi

    echo "https://byebut-remix-production.up.railway.app"
}

BACKEND_URL="$(resolve_backend_url)"
WEBHOOK_URL="${MERCADOPAGO_WEBHOOK_URL:-https://www.byebut.com/api/mercado-pago/webhook}"
AUTH_HEADER=""

if [ -n "$MP_SMOKE_AUTH_TOKEN" ]; then
    AUTH_HEADER="Authorization: Bearer ${MP_SMOKE_AUTH_TOKEN}"
fi

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo "=========================================="
echo "Mercado Pago Production Smoke"
echo "Backend: $BACKEND_URL"
echo "Webhook: $WEBHOOK_URL"
echo "=========================================="
echo ""

run_get() {
    local label="$1"
    local url="$2"
    local extra_headers="${3:-}"

    echo "$label"
    echo "-----------------------------------------"

    local response
    if [ -n "$extra_headers" ]; then
        response=$(curl -s -w "\nHTTP_CODE:%{http_code}" -H "Content-Type: application/json" -H "$extra_headers" "$url")
    else
        response=$(curl -s -w "\nHTTP_CODE:%{http_code}" -H "Content-Type: application/json" "$url")
    fi

    local http_code
    http_code=$(echo "$response" | awk -F: '/HTTP_CODE/ {print $2}')
    local body
    body=$(echo "$response" | sed '/HTTP_CODE:/d')

    if [ "$http_code" = "200" ]; then
        echo -e "${GREEN}✓ HTTP 200${NC}"
        echo "$body"
    else
        echo -e "${RED}✗ HTTP $http_code${NC}"
        echo "$body"
    fi
    echo ""
    __last_http_code="$http_code"
}

run_get "TEST 1: /api/payments/config" "$BACKEND_URL/api/payments/config"
code1="$__last_http_code"
run_get "TEST 2: /api/payments/subscription/status (dummy ref)" "$BACKEND_URL/api/payments/subscription/status?external_reference=SMOKE-REFERENCE-001"
code2="$__last_http_code"
run_get "TEST 3: /api/payments/metrics/approval-rate" "$BACKEND_URL/api/payments/metrics/approval-rate?startDate=2026-08-01&endDate=2026-08-14"
code3="$__last_http_code"

if [ -n "$MP_SMOKE_AUTH_TOKEN" ]; then
    run_get "TEST 4: /api/payments/search (auth)" "$BACKEND_URL/api/payments/search?beginDate=2026-08-01&endDate=2026-08-14&limit=5" "$AUTH_HEADER"
    code4="$__last_http_code"
    run_get "TEST 5: /api/reports/financial/export/account-money (auth)" "$BACKEND_URL/api/reports/financial/export/account-money?beginDate=2026-08-01&endDate=2026-08-14" "$AUTH_HEADER"
    code5="$__last_http_code"
else
    code4="SKIPPED"
    code5="SKIPPED"
    echo -e "${YELLOW}AUTH SKIP${NC} MP_SMOKE_AUTH_TOKEN not set, admin endpoints skipped."
    echo ""
fi

echo "TEST 6: Webhook proxy GET"
echo "-----------------------------------------"
webhook_response=$(curl -s -w "\nHTTP_CODE:%{http_code}" "$WEBHOOK_URL")
webhook_code=$(echo "$webhook_response" | awk -F: '/HTTP_CODE/ {print $2}')
webhook_body=$(echo "$webhook_response" | sed '/HTTP_CODE:/d')

if [ "$webhook_code" = "200" ]; then
    echo -e "${GREEN}✓ HTTP 200${NC}"
    echo "$webhook_body"
else
    echo -e "${RED}✗ HTTP $webhook_code${NC}"
    echo "$webhook_body"
fi
echo ""

echo "=========================================="
echo "Resumen"
echo "=========================================="
echo "config: $code1"
echo "subscription/status: $code2"
echo "approval-rate: $code3"
echo "search: $code4"
echo "reports export: $code5"
echo "webhook proxy: $webhook_code"
