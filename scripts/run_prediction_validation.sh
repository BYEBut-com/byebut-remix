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

# AgentCredential VC para el gate agent_vc de :8084 (scope subagents:execute)
AGENT_VC="${BYEBUT_AGENT_VC:-}"
if [ -z "$AGENT_VC" ] && [ -f ../.env ]; then
  AGENT_VC=$(grep -E '^BYEBUT_AGENT_VC=' ../.env | head -1 | cut -d= -f2- | tr -d '\r')
fi
VC_HEADER=()
if [ -n "$AGENT_VC" ]; then VC_HEADER=(-H "x-agent-vc: $AGENT_VC"); fi

# Invocar al agente de validación
echo "Invocando PredictionValidationAgent..."
curl -X POST http://127.0.0.1:8084/api/v1/autonomous/execute \
  -H "Content-Type: application/json" \
  "${VC_HEADER[@]}" \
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
