#!/usr/bin/env bash
# Batch PatentForge scans — 12 candidatos IP de los días 10-13 dic 2026.
# Uso: bash scripts/patent-scan-batch.sh
set -u
cd "$(dirname "$0")/.."
PF=target/debug/patent-forge.exe
ROOT="C:\\Users\\byebu\\Desktop\\ByeBut Remix"

scan() {
  local slug="$1"; local focus="$2"
  echo ""
  echo "=================== SCAN: $slug ==================="
  echo "focus: $focus"
  "$PF" scan "$ROOT" --focus "$focus" --offline --registration-doc --battery \
    --out ".patent-forge/$slug" 2>&1 | tail -15
  echo "--- done: $slug ---"
}

scan universe-sim            "rust-sim-engine,simulations.rs,sim_backend,sim_scenario_agent"
scan metrology-suite         "metrology,issuer_store"
scan oracle-ensemble-v2      "ensemble_forecaster,cross_insights,correlation_miner,contrafactual,math_backends,viability_oracle,calibration.rs"
scan math-primitives-engine  "rust-math-engine"
scan containment-v2          "containment.rs,retumbar"
scan power-governor-v2       "power.rs,powerGovernor,powerWakePatch"
scan bye-spend-atomic        "byeSpend,bye_spend"
scan custody-scan-chain      "custody"
scan market-reports-verifiable "marketReport,market-report,marketReports"
scan argos-social-guard      "argos,social-guard,social_guard"
scan dojo-agent-gym          "dojo,distill-antibodies"
scan acp-terminal-v2         "acp"

echo ""
echo "=================== BATCH COMPLETE ==================="
ls .patent-forge/
