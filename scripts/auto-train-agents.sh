#!/bin/bash
# ============================================================================
# auto-train-agents.sh — Daily Training Loop for 12 Rust Agents
# ============================================================================
#
# Phase 1-2: Progressive Curriculum Learning
# Ejecutado diariamente (cron: 2 AM UTC)
#
# Flow:
# 1. Para cada uno de los 12 agentes registrados
# 2. Obtén curriculum batch (BEGINNER/INTERMEDIATE/ADVANCED/EXPERT)
# 3. Ejecuta agente contra corpus
# 4. Cross-valida (todos los 12 agentes procesan mismo ejemplo)
# 5. Mide accuracy
# 6. Si accuracy > 0.85 → auto-advance difficulty
# 7. Persiste resultados en Supabase
# 8. Emite eventos a Redis
#
# Requirements:
# - Express backend running (http://localhost:3100)
# - Rust sidecars running (http://localhost:8084)
# - Supabase connected
# - Redis connected (localhost:6380)
# - curl installed
#
# Exit Codes:
# 0 — Success (all agents trained)
# 1 — Network error
# 2 — Partial failures (some agents failed)
# 3 — Critical error (cannot reach backend)

set -e  # Exit on error

# ============================================================================
# CONFIGURATION
# ============================================================================

EXPRESS_URL="${EXPRESS_URL:-http://localhost:3100}"
RUST_SIDECAR_URL="${RUST_SIDECAR_URL:-http://localhost:8084}"
LOG_FILE="${LOG_FILE:-./logs/auto-train-agents.log}"
MAX_RETRIES=3
RETRY_DELAY=5

# 12 Agentes Registrados + Dominios Asignados
declare -a AGENTS=(
  "AutoDiscoveryAgent"
  "SecurityAgent"
  "TestExecutionAgent"
  "DocumentationAgent"
  "InsightsAgent"
  "TechnologyAgent"
  "NexusAgent"
  "DebtTrackerAgent"
  "AutoRepairAgent"
  "PlanningAgent"
  "PredictionValidationAgent"
  "ChronosAgent"
)

declare -a DOMAINS=(
  "repo:discovery"
  "security:scanning"
  "testing:omni-test"
  "docs:generation"
  "insights:patterns"
  "tech:recommendations"
  "ops:routing"
  "quality:debt"
  "repairs:fixes"
  "planning:tasks"
  "validation:predictions"
  "ops:builds"
)

# ============================================================================
# LOGGING
# ============================================================================

mkdir -p "$(dirname "$LOG_FILE")"

log() {
  local level=$1
  shift
  local msg="$@"
  local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
  echo "[$timestamp] [$level] $msg" | tee -a "$LOG_FILE"
}

log_info() { log "INFO" "$@"; }
log_warn() { log "WARN" "$@"; }
log_error() { log "ERROR" "$@"; }

# ============================================================================
# UTILITY FUNCTIONS
# ============================================================================

# Health check: verify endpoints are reachable
health_check() {
  log_info "Performing health checks..."
  
  # Check Express
  if ! curl -s -m 5 "$EXPRESS_URL/api/v1/training/coherence-metrics" > /dev/null; then
    log_error "Cannot reach Express backend at $EXPRESS_URL"
    exit 3
  fi
  
  # Check Rust sidecar
  if ! curl -s -m 5 "$RUST_SIDECAR_URL/health" > /dev/null; then
    log_warn "Cannot reach Rust sidecar at $RUST_SIDECAR_URL (non-fatal)"
  fi
  
  log_info "✓ Health checks passed"
}

# Train a single agent
train_agent() {
  local agent_name=$1
  local domain=$2
  local corpus_size=${3:-50}
  local retry_count=0
  
  log_info "Training $agent_name in domain $domain (corpus_size=$corpus_size)..."
  
  while [ $retry_count -lt $MAX_RETRIES ]; do
    response=$(curl -s -X POST "$EXPRESS_URL/api/v1/training/train-agent" \
      -H "Content-Type: application/json" \
      -d "{
        \"agent_name\": \"$agent_name\",
        \"domain\": \"$domain\",
        \"corpus_size\": $corpus_size,
        \"validation_enabled\": true,
        \"store_results\": true
      }" \
      -m 300)  # 5 min timeout per agent
    
    # Check if response is valid JSON
    if echo "$response" | jq . > /dev/null 2>&1; then
      pass_id=$(echo "$response" | jq -r '.pass_id // "unknown"')
      accuracy=$(echo "$response" | jq -r '.accuracy_avg // 0')
      
      if [ "$pass_id" != "unknown" ]; then
        log_info "✓ $agent_name: accuracy=$(printf '%.1f' $accuracy)% (pass_id=$pass_id)"
        return 0
      fi
    fi
    
    retry_count=$((retry_count + 1))
    if [ $retry_count -lt $MAX_RETRIES ]; then
      log_warn "Retry $retry_count/$MAX_RETRIES for $agent_name in ${RETRY_DELAY}s..."
      sleep $RETRY_DELAY
    fi
  done
  
  log_error "✗ Failed to train $agent_name after $MAX_RETRIES retries"
  return 1
}

# Cross-validate example (spot-check)
cross_validate_example() {
  local example_id=$1
  local domain=$2
  
  log_info "Cross-validating example $example_id (consensus check)..."
  
  response=$(curl -s -X POST "$EXPRESS_URL/api/v1/training/cross-validate-example" \
    -H "Content-Type: application/json" \
    -d "{
      \"example_id\": \"$example_id\",
      \"domain\": \"$domain\"
    }" \
    -m 600)  # 10 min timeout for all 12 agents
  
  if echo "$response" | jq . > /dev/null 2>&1; then
    consensus=$(echo "$response" | jq -r '.consensus_score // 0')
    log_info "  Consensus: $(printf '%.1f' $consensus)"
    return 0
  fi
  
  log_warn "Cross-validation returned invalid response"
  return 1
}

# Consolidate metrics
consolidate_metrics() {
  log_info "Consolidating metrics..."
  
  response=$(curl -s -X POST "$EXPRESS_URL/api/v1/training/consolidate-metrics" \
    -H "Content-Type: application/json" \
    -d '{}' \
    -m 120)  # 2 min timeout
  
  if echo "$response" | jq . > /dev/null 2>&1; then
    log_info "✓ Metrics consolidated"
    
    # Display current metrics
    metrics=$(curl -s -X GET "$EXPRESS_URL/api/v1/training/coherence-metrics")
    if echo "$metrics" | jq . > /dev/null 2>&1; then
      coherence=$(echo "$metrics" | jq -r '.dataset_coherence_score // 0')
      alignment=$(echo "$metrics" | jq -r '.cross_agent_alignment // 0')
      latency=$(echo "$metrics" | jq -r '.feedback_loop_latency_secs // 0')
      
      log_info "  Dataset Coherence: $(printf '%.2f' $coherence)"
      log_info "  Cross-Agent Alignment: $(printf '%.2f' $alignment)"
      log_info "  Feedback Loop Latency: $(printf '%.0f' $latency)s"
    fi
    
    return 0
  fi
  
  log_warn "Metrics consolidation returned invalid response"
  return 1
}

# ============================================================================
# MAIN EXECUTION
# ============================================================================

main() {
  local start_time=$(date +%s)
  local failed_agents=0
  local trained_agents=0
  
  log_info "======================================"
  log_info "AUTO-TRAIN AGENTS — $(date '+%Y-%m-%d %H:%M:%S')"
  log_info "======================================"
  
  # Health checks
  health_check
  
  # Train all 12 agents
  for i in "${!AGENTS[@]}"; do
    if train_agent "${AGENTS[$i]}" "${DOMAINS[$i]}" 50; then
      ((trained_agents++))
    else
      ((failed_agents++))
    fi
    
    # Avoid hammering the backend
    sleep 2
  done
  
  log_info "——————————————————————————————————————"
  
  # Spot-check: cross-validate random example
  log_info "Performing spot-check validation..."
  cross_validate_example "ex-spot-check-$(date +%s)" "repo:discovery" || true
  
  log_info "——————————————————————————————————————"
  
  # Consolidate metrics
  consolidate_metrics || true
  
  # Summary
  local end_time=$(date +%s)
  local duration=$((end_time - start_time))
  
  log_info "======================================"
  log_info "SUMMARY: $trained_agents/$((${#AGENTS[@]})) agents trained"
  log_info "Failed: $failed_agents"
  log_info "Duration: ${duration}s"
  log_info "======================================"
  
  # Exit code
  if [ $failed_agents -eq 0 ]; then
    log_info "✓ All agents trained successfully"
    return 0
  elif [ $trained_agents -gt 0 ]; then
    log_warn "⚠ Partial failures: $trained_agents/$((${#AGENTS[@]})) agents trained"
    return 2
  else
    log_error "✗ All agents failed"
    return 1
  fi
}

# ============================================================================
# RUN
# ============================================================================

main "$@"
exit $?
