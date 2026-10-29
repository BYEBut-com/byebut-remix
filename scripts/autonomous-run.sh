#!/bin/bash
# scripts/autonomous-run.sh

TARGET_PATH="${1:-src}"
PIPELINE="${2:-code_quality_loop}"
AUTO_APPLY_FIXES="${3:-false}"

echo "ByeBut Autonomous Execution Script"
echo "====================================="
echo ""

EXE_PATH="rust-autonomous-sidecar/target/release/rust-autonomous-sidecar"
if [ ! -f "$EXE_PATH" ]; then
    EXE_PATH="target/release/rust-autonomous-sidecar"
fi

STARTED_LOCALLY=false
if ! curl -s -f http://localhost:8084/health > /dev/null 2>&1; then
    echo "Starting rust-autonomous-sidecar ($EXE_PATH)..."
    $EXE_PATH &
    SIDECAR_PID=$!
    STARTED_LOCALLY=true
    sleep 3
    echo "Sidecar started on port 8084"
else
    echo "Sidecar already running on port 8084"
fi

echo ""
echo "Executing pipeline: $PIPELINE on $TARGET_PATH"

PAYLOAD=$(cat <<EOF
{
  "pipeline_id": "$(uuidgen 2>/dev/null || cat /proc/sys/kernel/random/uuid 2>/dev/null || echo "autonom-$(date +%s)")",
  "pipeline_name": "$PIPELINE",
  "target_path": "$TARGET_PATH",
  "auto_apply_fixes": $AUTO_APPLY_FIXES
}
EOF
)

RESPONSE=$(curl -s -X POST http://localhost:8084/api/v1/autonomous/pipeline \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD")

echo "Pipeline Results:"
echo "$RESPONSE"
echo ""

REPORT_PATH="autonomous-report-$(date +%Y%m%d-%H%M%S).json"
echo "$RESPONSE" > "$REPORT_PATH"
echo "Report saved to: $REPORT_PATH"

if [ "$STARTED_LOCALLY" = true ] && [ -n "$SIDECAR_PID" ]; then
    echo "Stopping sidecar..."
    kill "$SIDECAR_PID"
    echo "Sidecar stopped"
fi

echo "Autonomous execution completed!"
