# Wiring Audit — 2026-12-09

## Resumen

| Métrica | Valor |
|---|---|
| Rutas Express relevadas | 3676 |
| Llamadas API desde frontend | 423 |
| **Frontend → backend FALTANTE** | **0** |
| Rutas Express sin caller frontend | 14 |
| Rutas Express sin caller en NINGÚN código | 12 |
| ↳ de esas: infra conocida (health/metrics/mounts) | 9 |
| ↳ candidatas a revisión (posible dead code) | 3 |
| **Env vars referenciadas sin definir** | **4** |
| Env vars solo con default | 160 |
| Items Rust públicos huérfanos (no vistos en main/lib) | 734 |

## 1. Frontend llama endpoints que NO existen en Express

_Ninguno._

## 2. Sidecars Rust ↔ proxies Express

### rust-sidecar (:8080)
- Rutas Rust: 661 | Proxied paths: 12
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/__nervio/handoff`
  - `/analyze`
  - `/api`
  - `/api/agent`
  - `/api/agent/capabilities`
  - `/api/agent/chat`
  - `/api/agent/chat-build`
  - `/api/agent/chat/history`
  - `/api/agent/cohesion/status`
  - `/api/agent/cohesion/test`
  - `/api/agent/cohesion/test-full-stack`
  - `/api/agent/command`
  - `/api/agent/control-plane`
  - `/api/agent/devices/register`
  - `/api/agent/dialogue/mode`

### rust-sidecar-core (:8091)
- Rutas Rust: 63 | Proxied paths: 0
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api/agent/chat`
  - `/api/agent/sentry/status`
  - `/api/imperial-intelligence`
  - `/api/imperial-intelligence/opportunities`
  - `/api/imperial-intelligence/scan`
  - `/api/imperial-intelligence/vulnerabilities`
  - `/api/v1/agent/chat`
  - `/api/v1/agent/sentry/status`
  - `/api/v1/blind-relay`
  - `/api/v1/blind-relay/session`
  - `/api/v1/blind-relay/session/{id}/stats`
  - `/api/v1/blind-relay/status`
  - `/api/v1/co2`
  - `/api/v1/co2/batch-process`
  - `/api/v1/co2/calculate-savings`

### rust-autonomous-sidecar (:8084)
- Rutas Rust: 98 | Proxied paths: 33
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api/agent/capabilities`
  - `/api/v1/acp`
  - `/api/v1/architecture/patterns`
  - `/api/v1/architecture/patterns/{id}`
  - `/api/v1/autonomous/capabilities`
  - `/api/v1/autonomous/dataset`
  - `/api/v1/autonomous/dataset/examples`
  - `/api/v1/autonomous/engine/{engine}/execute`
  - `/api/v1/autonomous/engine/{engine}/tasks`
  - `/api/v1/autonomous/events`
  - `/api/v1/autonomous/rag/pull`
  - `/api/v1/autonomous/reload-dataset`
  - `/api/v1/autonomous/tasks/{task_id}`
  - `/api/v1/autonomous/tasks/{task_id}/cancel`
  - `/api/v1/autonomous/tasks/{task_id}/stream`

### rust-media-sidecar (:8083)
- Rutas Rust: 34 | Proxied paths: 1
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/adaptive/generate`
  - `/api/v1/fusion`
  - `/api/v1/fusion/bnf/sample`
  - `/api/v1/fusion/cag/generate`
  - `/api/v1/fusion/dpg-bsre/pipeline`
  - `/api/v1/fusion/dpg/generate`
  - `/api/v1/fusion/dqg/generate`
  - `/api/v1/fusion/eps/evolve`
  - `/api/v1/fusion/qsp/optimize`
  - `/api/v1/fusion/quantum/simulate`
  - `/api/v1/fusion/rdf/generate`
  - `/api/v1/media`
  - `/api/v1/media/adaptive/generate`
  - `/api/v1/media/adaptive/health`
  - `/api/v1/media/adaptive/jobs`

### rust-prediction-sidecar (:8087)
- Rutas Rust: 188 | Proxied paths: 75
- **PROXY ROTO** (Express proxea path inexistente en Rust):
  - `/api/v1/business${path}`
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api/v1/battery/act`
  - `/api/v1/battery/adaptive-memory`
  - `/api/v1/battery/balance`
  - `/api/v1/battery/export`
  - `/api/v1/battery/export/sft`
  - `/api/v1/battery/finetune-progress`
  - `/api/v1/battery/legitimacy`
  - `/api/v1/battery/sense`
  - `/api/v1/battery/stats`
  - `/api/v1/code-archive/file`
  - `/api/v1/code-archive/ping`
  - `/api/v1/code-archive/resolve`
  - `/api/v1/code-archive/tree`
  - `/api/v1/factcheck`
  - `/api/v1/factcheck/admin/billing-events`

### rust-game-dev-sidecar (:8090)
- Rutas Rust: 30 | Proxied paths: 0
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api/v1/assets`
  - `/api/v1/game-dev`
  - `/api/v1/game-dev/casino`
  - `/api/v1/game-dev/casino/export/{game}`
  - `/api/v1/game-dev/casino/games`
  - `/api/v1/game-dev/casino/games/generate`
  - `/api/v1/game-dev/casino/games/{id}`
  - `/api/v1/game-dev/casino/games/{id}/cert`
  - `/api/v1/game-dev/casino/games/{id}/play`
  - `/api/v1/game-dev/casino/games/{id}/verify`
  - `/api/v1/game-dev/casino/self-play`
  - `/api/v1/game-dev/casino/self-play/learn`
  - `/api/v1/game-dev/casino/self-play/policy`
  - `/api/v1/game-dev/casino/stats`
  - `/api/v1/game-dev/consistency`

### rust-dev-core-gateway (:4040)
- Rutas Rust: 4 | Proxied paths: 0
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api`
  - `/health`
  - `/live`
  - `/ready`

## 3. Módulos/ítems Rust huérfanos (compilan pero no se wirean)

### rust-sidecar: 498/7982 items no referenciados en main.rs/lib.rs
`learn_stream` (rust-sidecar/src/agent_interface/agent_websocket.rs), `with_agent` (rust-sidecar/src/agent_interface/chat_interface.rs), `get_current_session_history` (rust-sidecar/src/agent_interface/chat_interface.rs), `clear_session_history` (rust-sidecar/src/agent_interface/chat_interface.rs), `set_context` (rust-sidecar/src/agent_interface/chat_interface.rs), `get_context` (rust-sidecar/src/agent_interface/chat_interface.rs), `ApproveExecutionRequest` (rust-sidecar/src/api/biological_healing.rs), `log_request` (rust-sidecar/src/api/common/middleware.rs), `validate_enum` (rust-sidecar/src/api/common/validation.rs), `DrpStatusResponse` (rust-sidecar/src/api/esg_drp.rs), `GenerateActivationReportResponse` (rust-sidecar/src/api/imperial_intelligence.rs), `configure_` (rust-sidecar/src/api/integrity_audit.rs), `AudioGenerationResponse` (rust-sidecar/src/api/neural_media.rs), `configure_predictions` (rust-sidecar/src/api/predictions.rs), `AutonomyLevelResponse` (rust-sidecar/src/api/swarm.rs)

### rust-sidecar-core: 84/719 items no referenciados en main.rs/lib.rs
`is_retryable` (rust-sidecar-core/src/error.rs), `habit_tracker` (rust-sidecar-core/src/error.rs), `rate_limit` (rust-sidecar-core/src/error.rs), `initiate_password_reset` (rust-sidecar-core/src/modules/auth.rs), `confirm_password_reset` (rust-sidecar-core/src/modules/auth.rs), `setup_mfa` (rust-sidecar-core/src/modules/auth.rs), `verify_mfa_setup` (rust-sidecar-core/src/modules/auth.rs), `sso_authenticate` (rust-sidecar-core/src/modules/auth.rs), `logout` (rust-sidecar-core/src/modules/auth.rs), `validate_password_strength_detailed` (rust-sidecar-core/src/modules/auth.rs), `validate_email_format` (rust-sidecar-core/src/modules/auth.rs), `validate_token` (rust-sidecar-core/src/modules/auth.rs), `set_swarm_orchestrator` (rust-sidecar-core/src/modules/blind_relay.rs), `ws_connect` (rust-sidecar-core/src/modules/blind_relay.rs), `Co2BatchResult` (rust-sidecar-core/src/modules/co2_tracker.rs)

### rust-autonomous-sidecar: 80/1299 items no referenciados en main.rs/lib.rs
`adapt_plan` (rust-autonomous-sidecar/src/adaptive_planning.rs), `create_router` (rust-autonomous-sidecar/src/advanced_patterns.rs), `create_pool` (rust-autonomous-sidecar/src/advanced_patterns.rs), `invalidate` (rust-autonomous-sidecar/src/advanced_patterns.rs), `generate_token` (rust-autonomous-sidecar/src/advanced_patterns.rs), `authorize` (rust-autonomous-sidecar/src/advanced_patterns.rs), `get_techniques_by_language` (rust-autonomous-sidecar/src/advanced_techniques.rs), `record_reasoning` (rust-autonomous-sidecar/src/agentic_reasoning.rs), `get_capabilities_by_category` (rust-autonomous-sidecar/src/agent_capabilities.rs), `get_capabilities_by_framework` (rust-autonomous-sidecar/src/agent_capabilities.rs), `contract_json` (rust-autonomous-sidecar/src/agent_contracts.rs), `evaluate_policy` (rust-autonomous-sidecar/src/agent_vc.rs), `get_algorithms_by_category` (rust-autonomous-sidecar/src/algorithms.rs), `get_designs_by_category` (rust-autonomous-sidecar/src/api_design.rs), `evaluate_decision` (rust-autonomous-sidecar/src/autonomous_decision.rs)

### rust-media-sidecar: 4/109 items no referenciados en main.rs/lib.rs
`get_optimization_history` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `save_as_png` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `initialize` (rust-media-sidecar/src/modules/fusion/quantum_simulator.rs), `get_state` (rust-media-sidecar/src/modules/fusion/quantum_simulator.rs)

### rust-prediction-sidecar: 65/847 items no referenciados en main.rs/lib.rs
`key_plan` (rust-prediction-sidecar/src/api/factcheck_store.rs), `subscriptions_for_key` (rust-prediction-sidecar/src/api/factcheck_store.rs), `recent_requests` (rust-prediction-sidecar/src/api/factcheck_store.rs), `legacy_delay_secs` (rust-prediction-sidecar/src/api/oracles/binance.rs), `primary_agents` (rust-prediction-sidecar/src/prediction_modules/domain_type.rs), `routing_task_types` (rust-prediction-sidecar/src/prediction_modules/domain_type.rs), `with_eta` (rust-prediction-sidecar/src/prediction_modules/ensemble_forecaster.rs), `weights_snapshot` (rust-prediction-sidecar/src/prediction_modules/ensemble_forecaster.rs), `FactCheckReport` (rust-prediction-sidecar/src/prediction_modules/factcheck.rs), `calculate_acceleration_rate` (rust-prediction-sidecar/src/prediction_modules/fatigue.rs), `current_usage_rate` (rust-prediction-sidecar/src/prediction_modules/fatigue.rs), `get_unprocessed_opportunities` (rust-prediction-sidecar/src/prediction_modules/imperial_intelligence_engine.rs), `mark_opportunity_processed` (rust-prediction-sidecar/src/prediction_modules/imperial_intelligence_engine.rs), `generate_frontend_opportunities` (rust-prediction-sidecar/src/prediction_modules/imperial_intelligence_engine.rs), `validate_calibration` (rust-prediction-sidecar/src/prediction_modules/learning_engine.rs)

### rust-game-dev-sidecar: 0/307 items no referenciados en main.rs/lib.rs

### rust-dev-core-gateway: 3/90 items no referenciados en main.rs/lib.rs
`inspect_transit` (rust-dev-core-gateway/src/auditor/mod.rs), `check_upstream_health` (rust-dev-core-gateway/src/health_monitor.rs), `record` (rust-dev-core-gateway/src/proxy/route_map.rs)

## 4. Variables de entorno

### Referenciadas SIN definir y SIN default (4)

- `BYEBUT_REBUILD_LEASE` — node — scripts/setup/rebuild-sidecar.mjs
- `BYEBUT_BG_LIVE` — node — scripts/setup/rebuild-sidecar.mjs
- `BYEBUT_BG_LIVE_SERVICES` — node — scripts/setup/rebuild-sidecar.mjs
- `BYEBUT_SIDECAR_WATCH` — node — scripts/setup/sidecar-watch.mjs

### Con default (informativo, 160)

- `RUST_WS_URL` — server/config/sidecar.ts, server/routes/broadcast.test.ts
- `RECONCILIATION_SCHEDULE` — server/cron/paymentReconciliation.ts
- `STAKING_DISTRIBUTION_HOUR_UTC` — server/cron/stakingApyCron.ts
- `DEEPSEEK_TIMEOUT_MS` — server/routes/agent_learning.ts
- `AVATAR_CODE_MODEL` — server/routes/avatarCode.ts
- `RUST_WS_UPSTREAM_URL` — server/routes/broadcast.test.ts, server/services/rustWsProxy.ts
- `SENDGRID_FROM_EMAIL` — server/routes/consent.ts, server/services/notifications.ts
- `CONTEXT_LLM_MODEL` — server/routes/context.ts
- `CONTEXT_LLM_TIMEOUT_MS` — server/routes/context.ts
- `DOWNLOAD_WIN_EXE_SHA256` — server/routes/downloads.ts
- `DOWNLOAD_WIN_MSI_SHA256` — server/routes/downloads.ts
- `DOWNLOAD_MAC_SHA256` — server/routes/downloads.ts
- `DOWNLOAD_LINUX_APPIMAGE_SHA256` — server/routes/downloads.ts
- `DOWNLOAD_LINUX_DEB_SHA256` — server/routes/downloads.ts
- `DOWNLOAD_WIN_EXE_URL` — server/routes/downloads.ts
- `DOWNLOAD_WIN_MSI_URL` — server/routes/downloads.ts
- `DOWNLOAD_MAC_DMG_URL` — server/routes/downloads.ts
- `DOWNLOAD_LINUX_APPIMAGE_URL` — server/routes/downloads.ts
- `DOWNLOAD_LINUX_DEB_URL` — server/routes/downloads.ts
- `CLOUDFLARE_ZONE_ID` — server/routes/geoRouting.ts
- `CLOUDFLARE_API_KEY` — server/routes/geoRouting.ts
- `READINESS_SIDECARS` — server/routes/health.ts
- `BYEBUT_LLM_SIDECAR_URL` — server/routes/i18nLive.ts
- `I18N_LIVE_MODEL` — server/routes/i18nLive.ts
- `GENERATED_MEDIA_DIR` — server/routes/image-generation.ts, server/routes/mediaForge.test.ts
- `PUBLIC_API_URL` — server/routes/image-generation.ts
- `COOKIE_DOMAIN` — server/routes/mfa.ts
- `X_WEBHOOK_SECRET` — server/routes/platform-webhooks.ts
- `INSTAGRAM_APP_SECRET` — server/routes/platform-webhooks.ts
- `BATTERY_URL` — server/routes/studio.ts, server/routes/system.ts
- `STUDIO_LLM_MODEL` — server/routes/studio.ts, server/services/promptInterpreter.ts
- `STUDIO_REPAIR_MODEL` — server/routes/studio.ts, server/services/llmRepairLoop.ts
- `SOLANA_TREASURY_MIN_BALANCE` — server/routes/tokens.ts, server/services/stakingDistributionService.ts
- `SOLANA_TREASURY_CURRENT_BALANCE` — server/routes/tokens.ts, server/services/stakingDistributionService.ts
- `UPTIME_PUBLIC_KEY` — server/routes/uptime.ts
- `BACKUP_DIR` — server/scripts/backupCronJob.ts, server/scripts/databaseBackup.ts
- `BACKUP_RETENTION_DAYS` — server/scripts/backupCronJob.ts, server/scripts/databaseBackup.ts
- `BACKUP_SCHEDULE` — server/scripts/backupCronJob.ts
- `DB_HOST` — server/scripts/completeHealthCheck.ts, server/scripts/executeMigrationsDirectly.ts
- `DB_PORT` — server/scripts/completeHealthCheck.ts, server/scripts/executeMigrationsDirectly.ts
