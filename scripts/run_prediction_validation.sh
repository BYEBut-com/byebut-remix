#!/bin/bash
# Script para ejecutar validación de predictores via autonomous sidecar

cd "C:\Users\byebu\Desktop\ByeBut Remix"

# Iniciar autonomous sidecar en background
cd rust-autonomous-sidecar
cargo run &
SIDEcar_PID=$!

# Esperar a que el servicio inicie
echo "Esperando a que rust-autonomous-sidecar inicie..."
sleep 10

# Invocar al agente de validación
echo "Invocando PredictionValidationAgent..."
curl -X POST http://127.0.0.1:8084/api/v1/autonomous/execute \
  -H "Content-Type: application/json" \
  -d '{
    "task_id": "validate-predictors-2026-11-06",
    "task_type": "validate_predictors",
    "parameters": {
      "predictor_files": [
        "rust-sidecar/src/modules/unified_prediction_engine.rs",
        "rust-sidecar/src/modules/market_research_engine.rs",
        "rust-sidecar/src/modules/technology_fusion_engine.rs",
        "rust-sidecar/src/modules/prediction_learning.rs"
      ]
    }
  }'

# Matar el sidecar
kill $SIDEcar_PID
