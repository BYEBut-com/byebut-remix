#!/bin/bash
# Script para ejecutar el test E2E del loop crítico familiar
# Criterio de "hecho": Script Playwright que ejecuta loop completo + docker-compose staging

set -e

echo "🧪 Ejecutando test E2E del Loop Familiar Crítico..."
echo "================================================"

# Crear directorio de resultados si no existe
mkdir -p e2e-test-results

# Ejecutar el test específico del loop familiar
npx playwright test e2e/family-loop.spec.ts --headed

echo "✅ Test E2E completado. Revisa e2e-test-results/ para screenshots."
