# Wiring Audit — 2026-11-17

## Resumen

| Métrica                                               | Valor   |
| ----------------------------------------------------- | ------- |
| Rutas Express relevadas                               | 2225    |
| Llamadas API desde frontend                           | 152     |
| **Frontend → backend FALTANTE**                       | **0**   |
| Rutas Express sin caller frontend                     | 1937    |
| **Env vars referenciadas sin definir**                | **266** |
| Env vars solo con default                             | 262     |
| Items Rust públicos huérfanos (no vistos en main/lib) | 7340    |

## 1. Frontend llama endpoints que NO existen en Express

_Ninguno._

## 2. Sidecars Rust ↔ proxies Express

### rust-sidecar (:8080)

- Rutas Rust: 507 | Proxied paths: 8
- **PROXY ROTO** (Express proxea path inexistente en Rust):
  - `/api/v1/ecosystem/fusion/result/${resultId}`
  - `/api/v1/ecosystem/fusion/impact/${targetUserId}`
  - `/api/v1/esg-onchain`
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/`
  - `/__nervio/handoff`
  - `/activate`
  - `/activation-report`
  - `/alerts`
  - `/analyze`
  - `/analyze-code`
  - `/analyze-molecular`
  - `/analyze-reference`
  - `/analyze-risk`
  - `/anomalies`
  - `/anomaly-detect`
  - `/anticipate`
  - `/api/capabilities`
  - `/api/command`

### rust-sidecar-core (:8091)

- Rutas Rust: 28 | Proxied paths: 4
- **PROXY ROTO** (Express proxea path inexistente en Rust):
  - `/api/v1/zkp/relay-auth`
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api/agent/chat`
  - `/api/agent/sentry/status`
  - `/api/v1/agent/chat`
  - `/api/v1/agent/sentry/status`
  - `/api/v1/drp/smoke-test`
  - `/api/v1/drp/status`
  - `/api/v1/subagents/logs/ws`
  - `/batch-process`
  - `/calculate-savings`
  - `/curfew/status`
  - `/demo`
  - `/live`
  - `/metrics`
  - `/opportunities`
  - `/ready`

### rust-autonomous-sidecar (:8084)

- Rutas Rust: 56 | Proxied paths: 24
- **PROXY ROTO** (Express proxea path inexistente en Rust):
  - `/api/v1/autonomous/engine/diana/execute`
  - `/api/v1/autonomous/engine/guardian/execute`
  - `/api/v1/autonomous/engine/omni-test/execute`
  - `/api/v1/subagents/engine/${encodeURIComponent(String(req.params.engine))}/execute`
  - `/api/v1/subagents/engine/${encodeURIComponent(String(req.params.engine))}/tasks`
  - `/api/v1/subagents/tasks/${encodeURIComponent(String(req.params.taskId))}`
  - `/api/v1/subagents/dataset/examples${qs}`
  - `/api/v1/subagents/repair-approvals${qs}`
  - `/api/v1/subagents/repair-approvals/${encodeURIComponent(String(req.params.id))}/decision`
  - `/executor/run-all-roadmaps`
  - `/executor/${req.params.taskId}/cancel`
  - `/state`
  - `/api/v1/subagents/tasks/${encodeURIComponent(String(req.params.taskId))}/stream`
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/`
  - `/api/agent/capabilities`
  - `/api/v1/autonomous/capabilities`
  - `/api/v1/autonomous/dataset`
  - `/api/v1/autonomous/dataset/examples`
  - `/api/v1/autonomous/engine/{engine}/execute`
  - `/api/v1/autonomous/engine/{engine}/tasks`
  - `/api/v1/autonomous/events`
  - `/api/v1/autonomous/reload-dataset`
  - `/api/v1/autonomous/tasks/{task_id}`
  - `/api/v1/autonomous/tasks/{task_id}/stream`
  - `/api/v1/subagents/agents`
  - `/api/v1/subagents/capabilities`
  - `/api/v1/subagents/engine/{engine}/execute`
  - `/api/v1/subagents/engine/{engine}/tasks`

### rust-media-sidecar (:8083)

- Rutas Rust: 27 | Proxied paths: 6
- **PROXY ROTO** (Express proxea path inexistente en Rust):
  - `/api/v1/market/brief`
  - `/api/v1/predictions/ollama-inference`
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api/v1/orchestrate-media`
  - `/batch-generate`
  - `/bnf/sample`
  - `/cache-status`
  - `/cag/generate`
  - `/clear-cache`
  - `/dpg-bsre/pipeline`
  - `/dpg/generate`
  - `/dqg/generate`
  - `/eps/evolve`
  - `/generate-video`
  - `/health/with-dependencies`
  - `/insights`
  - `/live`
  - `/metrics`

### rust-prediction-sidecar (:8087)

- Rutas Rust: 137 | Proxied paths: 61
- **PROXY ROTO** (Express proxea path inexistente en Rust):
  - `/api/v1/market/brief`
  - `/api/v1/media/generate-image`
  - `/api/v1/predictions/metrics/domain/${req.params.domain}`
  - `/api/v1/validation/metrics/${encodeURIComponent(String(req.params.name))}`
  - `/api/v1/validation/drift/${encodeURIComponent(String(req.params.name))}`
  - `/api/v1/validation/calibrate/${encodeURIComponent(String(req.params.name))}`
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/`
  - `/api/v1/battery/balance`
  - `/api/v1/battery/export`
  - `/api/v1/battery/export/sft`
  - `/api/v1/battery/finetune-progress`
  - `/api/v1/battery/legitimacy`
  - `/api/v1/battery/quality`
  - `/api/v1/battery/record`
  - `/api/v1/battery/stats`
  - `/api/v1/factcheck`
  - `/api/v1/factcheck/admin/keys`
  - `/api/v1/factcheck/admin/keys/{key}`
  - `/api/v1/factcheck/billing/checkout`
  - `/api/v1/factcheck/billing/plans`
  - `/api/v1/factcheck/billing/webhook`

### rust-game-dev-sidecar (:8090)

- Rutas Rust: 18 | Proxied paths: 0
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api/v1/game-dev/consistency`
  - `/api/v1/game-dev/design`
  - `/api/v1/game-dev/learning/insights`
  - `/api/v1/game-dev/learning/metrics`
  - `/api/v1/game-dev/learning/sync`
  - `/api/v1/game-dev/translate`
  - `/consistency/palette`
  - `/formats`
  - `/generate`
  - `/health`
  - `/history`
  - `/history/{entry_id}`
  - `/history/{entry_id}/restore`
  - `/manifest`
  - `/metrics`

### rust-dev-core-gateway (:4040)

- Rutas Rust: 14 | Proxied paths: 0
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/agents`
  - `/agents/heartbeat`
  - `/agents/register`
  - `/audit`
  - `/health`
  - `/live`
  - `/ready`
  - `/route`
  - `/status`
  - `/summary`
  - `/tasks/poll`
  - `/tasks/result`
  - `/upstreams`
  - `/ws`

## 3. Módulos/ítems Rust huérfanos (compilan pero no se wirean)

### rust-sidecar: 5527/8143 items no referenciados en main.rs/lib.rs

`AgentCommand` (rust-sidecar/src/agent_interface/agent_commands.rs), `CommandType` (rust-sidecar/src/agent_interface/agent_commands.rs), `CommandParameters` (rust-sidecar/src/agent_interface/agent_commands.rs), `CommandResponse` (rust-sidecar/src/agent_interface/agent_commands.rs), `process_command` (rust-sidecar/src/agent_interface/agent_commands.rs), `parse_command` (rust-sidecar/src/agent_interface/agent_commands.rs), `AgentHttpClientConfig` (rust-sidecar/src/agent_interface/agent_http_client.rs), `learn` (rust-sidecar/src/agent_interface/agent_http_client.rs), `SharedAgentHttpClient` (rust-sidecar/src/agent_interface/agent_http_client.rs), `PlanStatus` (rust-sidecar/src/agent_interface/agent_plan.rs), `ApprovalRequirement` (rust-sidecar/src/agent_interface/agent_plan.rs), `AgentAction` (rust-sidecar/src/agent_interface/agent_plan.rs), `requires_approval` (rust-sidecar/src/agent_interface/agent_plan.rs), `AgentPlan` (rust-sidecar/src/agent_interface/agent_plan.rs), `approve` (rust-sidecar/src/agent_interface/agent_plan.rs)

### rust-sidecar-core: 541/641 items no referenciados en main.rs/lib.rs

`get_blind_relay_status` (rust-sidecar-core/src/api/blind_relay.rs), `CalculateSavingsRequest` (rust-sidecar-core/src/api/co2.rs), `ValidateCreditRequest` (rust-sidecar-core/src/api/co2.rs), `BatchProcessRequest` (rust-sidecar-core/src/api/co2.rs), `calculate_savings` (rust-sidecar-core/src/api/co2.rs), `validate_credit` (rust-sidecar-core/src/api/co2.rs), `batch_process` (rust-sidecar-core/src/api/co2.rs), `get_esg_metrics` (rust-sidecar-core/src/api/co2.rs), `generate_report` (rust-sidecar-core/src/api/co2.rs), `TrackCo2Request` (rust-sidecar-core/src/api/co2.rs), `track_co2` (rust-sidecar-core/src/api/co2.rs), `EsgReportRequest` (rust-sidecar-core/src/api/esg_drp.rs), `SasbReportRequest` (rust-sidecar-core/src/api/esg_drp.rs), `generate_esg_report` (rust-sidecar-core/src/api/esg_drp.rs), `generate_sasb_report` (rust-sidecar-core/src/api/esg_drp.rs)

### rust-autonomous-sidecar: 610/1000 items no referenciados en main.rs/lib.rs

`AdaptivePlan` (rust-autonomous-sidecar/src/adaptive_planning.rs), `PlanStep` (rust-autonomous-sidecar/src/adaptive_planning.rs), `ResourceAllocation` (rust-autonomous-sidecar/src/adaptive_planning.rs), `ResourceRequirement` (rust-autonomous-sidecar/src/adaptive_planning.rs), `ResourceType` (rust-autonomous-sidecar/src/adaptive_planning.rs), `AlternativePlan` (rust-autonomous-sidecar/src/adaptive_planning.rs), `AdaptivePlanner` (rust-autonomous-sidecar/src/adaptive_planning.rs), `create_plan` (rust-autonomous-sidecar/src/adaptive_planning.rs), `adapt_plan` (rust-autonomous-sidecar/src/adaptive_planning.rs), `PlanFeedback` (rust-autonomous-sidecar/src/adaptive_planning.rs), `AdvancedCodePattern` (rust-autonomous-sidecar/src/advanced_patterns.rs), `PatternCategory` (rust-autonomous-sidecar/src/advanced_patterns.rs), `ComplexityLevel` (rust-autonomous-sidecar/src/advanced_patterns.rs), `PerformanceImpact` (rust-autonomous-sidecar/src/advanced_patterns.rs), `SecurityLevel` (rust-autonomous-sidecar/src/advanced_patterns.rs)

### rust-media-sidecar: 44/105 items no referenciados en main.rs/lib.rs

`FusionEngineService` (rust-media-sidecar/src/fusion_api.rs), `AdaptiveVideoConfig` (rust-media-sidecar/src/modules/adaptive_video.rs), `BSREBridge` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `update_metrics` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `update_prediction` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `compute_biological_loss` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `compute_biological_gradient` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `ParameterOptimizer` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `OptimizationStep` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `optimize_for_biological` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `get_optimized_parameters` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `get_optimization_history` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `Visualizer` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `visualize_as_grayscale` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `visualize_as_heatmap` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs)

### rust-prediction-sidecar: 462/571 items no referenciados en main.rs/lib.rs

`CryptoHealthStatusResponse` (rust-prediction-sidecar/src/api/crypto_health.rs), `ErrorResponse` (rust-prediction-sidecar/src/api/crypto_health.rs), `get_crypto_health_score` (rust-prediction-sidecar/src/api/crypto_health.rs), `crypto_health_check` (rust-prediction-sidecar/src/api/crypto_health.rs), `TimingRecordRequest` (rust-prediction-sidecar/src/api/domain_predictors.rs), `TimingActualizeRequest` (rust-prediction-sidecar/src/api/domain_predictors.rs), `FatigueIngestRequest` (rust-prediction-sidecar/src/api/domain_predictors.rs), `FatiguePredictRequest` (rust-prediction-sidecar/src/api/domain_predictors.rs), `FatigueActualizeRequest` (rust-prediction-sidecar/src/api/domain_predictors.rs), `BiologicalRequest` (rust-prediction-sidecar/src/api/domain_predictors.rs), `CalibrateRequest` (rust-prediction-sidecar/src/api/domain_predictors.rs), `ExportDatasetQuery` (rust-prediction-sidecar/src/api/domain_predictors.rs), `ScalarFeedbackRequest` (rust-prediction-sidecar/src/api/domain_predictors.rs), `UnifiedPredictRequest` (rust-prediction-sidecar/src/api/domain_predictors.rs), `MarketResearchRequest` (rust-prediction-sidecar/src/api/domain_predictors.rs)

### rust-game-dev-sidecar: 77/115 items no referenciados en main.rs/lib.rs

`AssetGenerationRequest` (rust-game-dev-sidecar/src/api/assets.rs), `AssetGenerationResponse` (rust-game-dev-sidecar/src/api/assets.rs), `AssetMetadata` (rust-game-dev-sidecar/src/api/assets.rs), `StoredAsset` (rust-game-dev-sidecar/src/api/assets.rs), `insert` (rust-game-dev-sidecar/src/api/assets.rs), `AssetManifestEntry` (rust-game-dev-sidecar/src/api/assets.rs), `record` (rust-game-dev-sidecar/src/api/assets.rs), `list` (rust-game-dev-sidecar/src/api/assets.rs), `generate_asset` (rust-game-dev-sidecar/src/api/assets.rs), `get_asset` (rust-game-dev-sidecar/src/api/assets.rs), `get_manifest` (rust-game-dev-sidecar/src/api/assets.rs), `get_asset_manifest` (rust-game-dev-sidecar/src/api/assets.rs), `configure_assets_routes` (rust-game-dev-sidecar/src/api/assets.rs), `GodotAssetRequest` (rust-game-dev-sidecar/src/api/godot.rs), `GodotAssetResponse` (rust-game-dev-sidecar/src/api/godot.rs)

### rust-dev-core-gateway: 79/110 items no referenciados en main.rs/lib.rs

`get_dashboard_summary` (rust-dev-core-gateway/src/api/dashboard.rs), `get_upstream_status` (rust-dev-core-gateway/src/api/dashboard.rs), `GatewayHealthResponse` (rust-dev-core-gateway/src/api/health.rs), `RouteTaskRequest` (rust-dev-core-gateway/src/api/nexus.rs), `RouteTaskResponse` (rust-dev-core-gateway/src/api/nexus.rs), `MeshStatusResponse` (rust-dev-core-gateway/src/api/nexus.rs), `AgentInfo` (rust-dev-core-gateway/src/api/nexus.rs), `AuditMeshRequest` (rust-dev-core-gateway/src/api/nexus.rs), `AuditMeshResponse` (rust-dev-core-gateway/src/api/nexus.rs), `get_mesh_status` (rust-dev-core-gateway/src/api/nexus.rs), `route_task` (rust-dev-core-gateway/src/api/nexus.rs), `audit_mesh` (rust-dev-core-gateway/src/api/nexus.rs), `list_agents` (rust-dev-core-gateway/src/api/nexus.rs), `RegisterAgentRequest` (rust-dev-core-gateway/src/api/nexus.rs), `register_agent` (rust-dev-core-gateway/src/api/nexus.rs)

## 4. Variables de entorno

### Referenciadas SIN definir y SIN default (266)

- `RUST_SIDECAR_UR` — node — server/config/sidecar.ts, server/index.ts, server/routes/agent_learning.ts
- `RECONCILIATION_SCHEDUL` — node — server/cron/paymentReconciliation.ts
- `STAKING_DISTRIBUTION_HOUR_UT` — node — server/cron/stakingApyCron.ts
- `STAKING_APY_CRON_ENABLED` — node — server/cron/stakingApyCron.ts
- `POR` — node — server/index.ts, server/scripts/validateConfig.ts, server/services/generatorEngine.ts
- `HOS` — node — server/index.ts
- `SUPABASE_UR` — node — server/index.ts, server/lib/supabase-server.ts, server/scripts/applyMigrationViaSupabaseAPI.ts
- `ALLOWED_ORIGIN` — node — server/index.ts
- `FRONTEND_UR` — node — server/index.ts, server/routes/auth.ts, server/routes/deviceEnrollment.ts
- `ADMIN_HEALTH_TOKEN` — node — server/index.ts
- `NODE_EN` — node — server/index.ts, server/routes/timeline-health.ts, server/scripts/backupCronJob.ts
- `REDIS_REQUIRED` — node — server/index.ts
- `ENABLE_BACKGROUND_JOBS` — node — server/index.ts
- `ENABLE_AUXILIARY_JOBS` — node — server/index.ts
- `WS_POR` — node — server/index.ts, server/scripts/validateConfig.ts
- `SENDGRID_API_KEY` — node — server/integration/initializeSecurity.ts, server/routes/consent.ts, server/services/notifications.ts
- `INTERNAL_QUEUE_TOKE` — node — server/jobs/queue-processor.ts, server/routes/publish-queue.ts
- `API_UR` — node — server/jobs/queue-processor.ts
- `ENABLE_MULTI_TENANT` — node — server/middleware/extractTenantId.ts
- `DISABLE_RATE_LIMITING` — node — server/middleware/rateLimiter.ts
- `RUST_MEDIA_SIDECAR_UR` — node — server/routes/adaptive_video.ts, server/routes/content-generation.ts, server/routes/neural_media.ts
- `BYEBUT_WORKSPACE_ROO` — node — server/routes/agent.ts
- `RUST_SIDECAR_POR` — node — server/routes/agent_learning.ts
- `RUST_SIDECAR_HOS` — node — server/routes/agent_learning.ts
- `DEEPSEEK_TIMEOUT_M` — node — server/routes/agent_learning.ts
- `ADMIN_EMAILS` — node — server/routes/auth.ts
- `RUST_AUTONOMOUS_SIDECAR_UR` — node — server/routes/autonomous-rust.ts, server/routes/training-feedback-loops.ts, server/routes/voice.ts
- `INTERNAL_BROADCAST_SECRET` — node/rust — server/routes/broadcast.test.ts, server/routes/broadcast.ts, server/services/rustBridge.ts
- `RUST_WS_UR` — node — server/routes/broadcast.ts
- `SENDGRID_FROM_EMAI` — node — server/routes/consent.ts, server/services/notifications.ts
- `RUST_PREDICTION_SIDECAR_UR` — node — server/routes/content-generation.ts, server/routes/marketplace_carbon.ts, server/routes/prediction-saas.ts
- `WS_SIDECAR_PORT` — node — server/routes/dashboard/marketplace.ts
- `HEARTBEAT_SYNC_IMMEDIATE` — node — server/routes/devices-unified.ts
- `DOWNLOAD_WIN_EXE_SHA25` — node — server/routes/downloads.ts
- `DOWNLOAD_WIN_MSI_SHA25` — node — server/routes/downloads.ts
- `DOWNLOAD_MAC_SHA25` — node — server/routes/downloads.ts
- `DOWNLOAD_LINUX_APPIMAGE_SHA25` — node — server/routes/downloads.ts
- `DOWNLOAD_LINUX_DEB_SHA25` — node — server/routes/downloads.ts
- `DOWNLOAD_WIN_EXE_UR` — node — server/routes/downloads.ts
- `DOWNLOAD_WIN_MSI_UR` — node — server/routes/downloads.ts
- `DOWNLOAD_MAC_DMG_UR` — node — server/routes/downloads.ts
- `DOWNLOAD_LINUX_APPIMAGE_UR` — node — server/routes/downloads.ts
- `DOWNLOAD_LINUX_DEB_UR` — node — server/routes/downloads.ts
- `REDIS_UR` — node — server/routes/ecosystem.ts, server/services/redisCheck.ts, server/utils/redis.ts
- `GAME_DEV_SIDECAR_UR` — node — server/routes/game_dev.ts
- `CLOUDFLARE_ZONE_I` — node — server/routes/geoRouting.ts
- `CLOUDFLARE_API_KE` — node — server/routes/geoRouting.ts
- `BYE_TOKEN_RATE_PER_US` — node — server/routes/layer2Wallet.ts
- `BYE_TREASURY_ADDRES` — node — server/routes/layer2Wallet.ts
- `MERCADOPAGO_APP_ID` — node — server/routes/oauth.ts, server/services/mercadoPago/auth.ts, server/services/mercadoPago/client.ts
- `MERCADOPAGO_APP_SECRET` — node — server/routes/oauth.ts, server/services/mercadoPago/auth.ts, server/services/mercadoPago/client.ts
- `USE_DYNAMIC_MERCADOPAGO_TOKEN` — node — server/routes/oauth.ts, server/services/mercadoPago/auth.ts, server/services/mercadoPago/client.ts
- `MERCADOPAGO_WEBHOOK_SECRE` — node — server/routes/payments.ts, server/services/mercadoPago/webhooks.ts, server/services/mercadoPago.ts
- `X_WEBHOOK_SECRE` — node — server/routes/platform-webhooks.ts
- `INSTAGRAM_APP_SECRE` — node — server/routes/platform-webhooks.ts
- `BATTERY_UR` — node — server/routes/studio.ts
- `OLLAMA_UR` — node — server/routes/studio.ts, server/services/llmRepairLoop.ts, server/services/promptInterpreter.ts
- `STUDIO_LLM_MODE` — node — server/routes/studio.ts, server/services/promptInterpreter.ts
- `STUDIO_REPAIR_MODE` — node — server/routes/studio.ts, server/services/llmRepairLoop.ts
- `RUST_AUTONOMOUS_SIDECAR_URL_2` — node — server/routes/subagents.ts
- `RUST_AUTONOMOUS_SIDECAR_URL_3` — node — server/routes/subagents.ts
- `SOLANA_TREASURY_MIN_BALANC` — node — server/routes/tokens.ts, server/services/stakingDistributionService.ts
- `SOLANA_TREASURY_CURRENT_BALANC` — node — server/routes/tokens.ts, server/services/stakingDistributionService.ts
- `RUST_SIDECAR_CORE_UR` — node — server/routes/zkp.ts
- `SUPABASE_SERVICE_ROLE_KE` — node — server/scripts/backupCronJob.ts, server/scripts/databaseBackup.ts, server/scripts/disasterRecoveryTest.ts
- `BACKUP_DI` — node — server/scripts/backupCronJob.ts, server/scripts/databaseBackup.ts, server/scripts/disasterRecoveryTest.ts
- `BACKUP_RETENTION_DAY` — node — server/scripts/backupCronJob.ts, server/scripts/databaseBackup.ts, server/scripts/disasterRecoveryTest.ts
- `BACKUP_COMPRESSION` — node — server/scripts/backupCronJob.ts, server/scripts/databaseBackup.ts, server/scripts/disasterRecoveryTest.ts
- `ALERT_EMAIL_TO` — node — server/scripts/backupCronJob.ts, server/services/alerting.ts, server/services/emailService.ts
- `BACKUP_SCHEDUL` — node — server/scripts/backupCronJob.ts
- `DB_HOS` — node — server/scripts/completeHealthCheck.ts, server/scripts/executeMigrationsDirectly.ts, server/scripts/executeSecurityMigrations.ts
- `DB_POR` — node — server/scripts/completeHealthCheck.ts, server/scripts/executeMigrationsDirectly.ts, server/scripts/executeSecurityMigrations.ts
- `DB_NAM` — node — server/scripts/completeHealthCheck.ts, server/scripts/executeMigrationsDirectly.ts, server/scripts/executeSecurityMigrations.ts
- `DB_USE` — node — server/scripts/completeHealthCheck.ts, server/scripts/executeMigrationsDirectly.ts, server/scripts/executeSecurityMigrations.ts
- `DB_PASSWOR` — node — server/scripts/completeHealthCheck.ts, server/scripts/executeMigrationsDirectly.ts, server/scripts/executeSecurityMigrations.ts
- `SUPABASE_DB_PASSWORD` — node — server/scripts/completeHealthCheck.ts, server/scripts/createAiMlTablesIndividually.ts, server/scripts/createAiMlTriggers.ts
- `REDIS_CLOUD_API_KEY` — node — server/scripts/configureRedisCloud.ts
- `REDIS_CLOUD_API_USER_KEY` — node — server/scripts/configureRedisCloud.ts
- `SUPABASE_PROJECT_RE` — node — server/scripts/createAiMlTablesIndividually.ts, server/scripts/createAiMlTriggers.ts, server/scripts/executePhase4MigrationsDirectly.ts
- `DUNNING_SCHEDUL` — node — server/scripts/dunningCronJob.ts

### Con default (informativo, 262)

- `RECONCILIATION_SCHEDULE` — server/cron/paymentReconciliation.ts
- `STAKING_DISTRIBUTION_HOUR_UTC` — server/cron/stakingApyCron.ts
- `WS_PORT` — server/index.ts, server/scripts/validateConfig.ts
- `MERCADOPAGO_PUBLIC_KEY` — server/index.ts, server/scripts/validate-environment.ts
- `RAILWAY_ENVIRONMENT` — server/index.ts, server/scripts/secure-config.ts
- `INTERNAL_QUEUE_TOKEN` — server/jobs/queue-processor.ts, server/routes/platform-webhooks.ts
- `API_URL` — server/jobs/queue-processor.ts, rust-autonomous-sidecar/src/subagents/wiring_audit_agent.rs
- `BYEBUT_WORKSPACE_ROOT` — server/routes/agent.ts, rust-sidecar/src/agent_interface/agent_commands.rs
- `RUST_SIDECAR_PORT` — server/routes/agent_learning.ts, rust-sidecar/src/main.rs
- `RUST_SIDECAR_HOST` — server/routes/agent_learning.ts
- `DEEPSEEK_TIMEOUT_MS` — server/routes/agent_learning.ts
- `SIDECAR_API_KEY` — server/routes/autonomous-rust.ts, server/routes/predictions-rust.ts
- `ENABLE_AUDIT` — server/routes/biological_healing.ts, server/services/biologicalAuditLogger.ts
- `RUST_WS_URL` — server/routes/broadcast.test.ts, server/routes/broadcast.ts
- `SENDGRID_FROM_EMAIL` — server/routes/consent.ts, server/services/notifications.ts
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
- `GAME_DEV_SIDECAR_URL` — server/routes/game_dev.ts
- `CLOUDFLARE_ZONE_ID` — server/routes/geoRouting.ts
- `CLOUDFLARE_API_KEY` — server/routes/geoRouting.ts
- `X_WEBHOOK_SECRET` — server/routes/platform-webhooks.ts
- `INSTAGRAM_APP_SECRET` — server/routes/platform-webhooks.ts
- `BATTERY_URL` — server/routes/studio.ts
- `OLLAMA_URL` — server/routes/studio.ts, server/services/llmRepairLoop.ts
- `STUDIO_LLM_MODEL` — server/routes/studio.ts, server/services/promptInterpreter.ts
- `STUDIO_REPAIR_MODEL` — server/routes/studio.ts, server/services/llmRepairLoop.ts
- `SOLANA_TREASURY_MIN_BALANCE` — server/routes/tokens.ts, server/services/stakingDistributionService.ts
- `SOLANA_TREASURY_CURRENT_BALANCE` — server/routes/tokens.ts, server/services/stakingDistributionService.ts
- `BACKUP_DIR` — server/scripts/backupCronJob.ts, server/scripts/databaseBackup.ts
- `BACKUP_RETENTION_DAYS` — server/scripts/backupCronJob.ts, server/scripts/databaseBackup.ts
- `BACKUP_SCHEDULE` — server/scripts/backupCronJob.ts
- `DB_HOST` — server/scripts/completeHealthCheck.ts, server/scripts/executeMigrationsDirectly.ts
