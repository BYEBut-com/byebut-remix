#!/usr/bin/env bash
# ==============================================================================
# ByeBut Rust Sidecar - Smoke Test Script
# ==============================================================================
# Smoke tests para validar endpoints básicos del Rust Sidecar.
#
# Uso:
#   chmod +x rust-sidecar/scripts/smoke_test.sh
#   ./rust-sidecar/scripts/smoke_test.sh [URL_BASE]
# ==============================================================================

set -euo pipefail

BASE_URL="${1:-http://localhost:8080}"
FAILED=0

echo "🔍 Iniciando Smoke Test del Rust Sidecar en: ${BASE_URL}"
echo "--------------------------------------------------------"

# 1. Health Check
echo -n "1. Testing GET /api/health ... "
HTTP_CODE=$(curl -s -o /tmp/health_resp.json -w "%{http_code}" "${BASE_URL}/api/health" || echo "000")

if [ "$HTTP_CODE" -eq 200 ]; then
    echo "✅ OK (200)"
else
    echo "❌ FAILED (HTTP ${HTTP_CODE})"
    FAILED=$((FAILED + 1))
fi

# 2. Curfew Check Endpoint (si aplica)
echo -n "2. Testing POST /api/curfew/check ... "
CURFEW_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/curfew/check" \
    -H "Content-Type: application/json" \
    -d '{"timestamp": "2026-07-24T22:00:00Z", "timezone": "America/Montevideo"}' || echo "000")

if [ "$CURFEW_CODE" -eq 200 ] || [ "$CURFEW_CODE" -eq 401 ]; then
    echo "✅ OK (Respuesta estructurada: ${CURFEW_CODE})"
else
    echo "❌ FAILED (HTTP ${CURFEW_CODE})"
    FAILED=$((FAILED + 1))
fi

# 3. CO2 Calculation Endpoint
echo -n "3. Testing POST /api/co2/calculate ... "
CO2_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${BASE_URL}/api/co2/calculate" \
    -H "Content-Type: application/json" \
    -d '{"device_count": 5, "screen_hours": 10.5}' || echo "000")

if [ "$CO2_CODE" -eq 200 ] || [ "$CO2_CODE" -eq 401 ]; then
    echo "✅ OK (Respuesta estructurada: ${CO2_CODE})"
else
    echo "❌ FAILED (HTTP ${CO2_CODE})"
    FAILED=$((FAILED + 1))
fi

echo "--------------------------------------------------------"
if [ "$FAILED" -eq 0 ]; then
    echo "🎉 TODOS LOS SMOKE TESTS PASARON CORRECTAMENTE"
    exit 0
else
    echo "🚨 SMOKE TESTS FALLARON (${FAILED} errores)"
    exit 1
fi
