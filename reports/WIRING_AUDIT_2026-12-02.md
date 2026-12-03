# Wiring Audit — 2026-12-02

## Resumen

| Métrica                                               | Valor |
| ----------------------------------------------------- | ----- |
| Rutas Express relevadas                               | 3387  |
| Llamadas API desde frontend                           | 287   |
| **Frontend → backend FALTANTE**                       | **0** |
| Rutas Express sin caller frontend                     | 1640  |
| Rutas Express sin caller en NINGÚN código             | 1558  |
| **Env vars referenciadas sin definir**                | **1** |
| Env vars solo con default                             | 133   |
| Items Rust públicos huérfanos (no vistos en main/lib) | 7743  |

## 1. Frontend llama endpoints que NO existen en Express

_Ninguno._

## 2. Sidecars Rust ↔ proxies Express

### rust-sidecar (:8080)

- Rutas Rust: 442 | Proxied paths: 12
- **PROXY ROTO** (Express proxea path inexistente en Rust):
  - `/api/agent/self-play/stats`
  - `/api/agent/self-play/config`
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/__nervio/handoff`
  - `/analyze`
  - `/api`
  - `/api/api/v1/blockchain-l1`
  - `/api/api/v1/training`
  - `/api/biological`
  - `/api/biological/audit-logs`
  - `/api/biological/immune/status`
  - `/api/biological/metrics/export`
  - `/api/biological/metrics/history`
  - `/api/biological/metrics/trending`
  - `/api/biological/mitochondrial/apoptosis`
  - `/api/biological/mitochondrial/checkpoint`
  - `/api/biological/octopus/distribute`
  - `/api/biological/octopus/status`

### rust-sidecar-core (:8091)

- Rutas Rust: 42 | Proxied paths: 0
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

- Rutas Rust: 81 | Proxied paths: 33
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api/agent/capabilities`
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
  - `/api/v1/autonomous/tasks/{task_id}/stream`
  - `/api/v1/power/ensure`
  - `/api/v1/power/sleep`

### rust-media-sidecar (:8083)

- Rutas Rust: 33 | Proxied paths: 1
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

- Rutas Rust: 183 | Proxied paths: 71
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api/v1/battery/act`
  - `/api/v1/battery/adaptive-memory`
  - `/api/v1/battery/balance`
  - `/api/v1/battery/export`
  - `/api/v1/battery/export/sft`
  - `/api/v1/battery/finetune-progress`
  - `/api/v1/battery/legitimacy`
  - `/api/v1/battery/quality`
  - `/api/v1/battery/sense`
  - `/api/v1/battery/stats`
  - `/api/v1/business`
  - `/api/v1/business/oracle/status`
  - `/api/v1/business/outcomes`
  - `/api/v1/business/predictions`
  - `/api/v1/factcheck`

### rust-game-dev-sidecar (:8090)

- Rutas Rust: 24 | Proxied paths: 0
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
  - `/api/v1/game-dev/casino/stats`
  - `/api/v1/game-dev/consistency`
  - `/api/v1/game-dev/consistency/palette`
  - `/api/v1/game-dev/design`
  - `/api/v1/game-dev/learning/insights`

### rust-dev-core-gateway (:4040)

- Rutas Rust: 4 | Proxied paths: 0
- Rutas Rust nunca proxied (inalcanzables vía Express) — top 15:
  - `/api`
  - `/health`
  - `/live`
  - `/ready`

## 3. Módulos/ítems Rust huérfanos (compilan pero no se wirean)

### rust-sidecar: 5456/8015 items no referenciados en main.rs/lib.rs

`AgentCommand` (rust-sidecar/src/agent_interface/agent_commands.rs), `CommandType` (rust-sidecar/src/agent_interface/agent_commands.rs), `CommandParameters` (rust-sidecar/src/agent_interface/agent_commands.rs), `CommandResponse` (rust-sidecar/src/agent_interface/agent_commands.rs), `process_command` (rust-sidecar/src/agent_interface/agent_commands.rs), `parse_command` (rust-sidecar/src/agent_interface/agent_commands.rs), `AgentHttpClientConfig` (rust-sidecar/src/agent_interface/agent_http_client.rs), `SharedAgentHttpClient` (rust-sidecar/src/agent_interface/agent_http_client.rs), `PlanStatus` (rust-sidecar/src/agent_interface/agent_plan.rs), `ApprovalRequirement` (rust-sidecar/src/agent_interface/agent_plan.rs), `AgentAction` (rust-sidecar/src/agent_interface/agent_plan.rs), `requires_approval` (rust-sidecar/src/agent_interface/agent_plan.rs), `AgentPlan` (rust-sidecar/src/agent_interface/agent_plan.rs), `approve` (rust-sidecar/src/agent_interface/agent_plan.rs), `begin_execution` (rust-sidecar/src/agent_interface/agent_plan.rs)

### rust-sidecar-core: 570/678 items no referenciados en main.rs/lib.rs

`get_blind_relay_status` (rust-sidecar-core/src/api/blind_relay.rs), `CalculateSavingsRequest` (rust-sidecar-core/src/api/co2.rs), `ValidateCreditRequest` (rust-sidecar-core/src/api/co2.rs), `BatchProcessRequest` (rust-sidecar-core/src/api/co2.rs), `calculate_savings` (rust-sidecar-core/src/api/co2.rs), `validate_credit` (rust-sidecar-core/src/api/co2.rs), `batch_process` (rust-sidecar-core/src/api/co2.rs), `get_esg_metrics` (rust-sidecar-core/src/api/co2.rs), `generate_report` (rust-sidecar-core/src/api/co2.rs), `TrackCo2Request` (rust-sidecar-core/src/api/co2.rs), `track_co2` (rust-sidecar-core/src/api/co2.rs), `EsgReportRequest` (rust-sidecar-core/src/api/esg_drp.rs), `SasbReportRequest` (rust-sidecar-core/src/api/esg_drp.rs), `generate_esg_report` (rust-sidecar-core/src/api/esg_drp.rs), `generate_sasb_report` (rust-sidecar-core/src/api/esg_drp.rs)

### rust-autonomous-sidecar: 721/1201 items no referenciados en main.rs/lib.rs

`AdaptivePlan` (rust-autonomous-sidecar/src/adaptive_planning.rs), `PlanStep` (rust-autonomous-sidecar/src/adaptive_planning.rs), `ResourceAllocation` (rust-autonomous-sidecar/src/adaptive_planning.rs), `ResourceRequirement` (rust-autonomous-sidecar/src/adaptive_planning.rs), `ResourceType` (rust-autonomous-sidecar/src/adaptive_planning.rs), `AlternativePlan` (rust-autonomous-sidecar/src/adaptive_planning.rs), `AdaptivePlanner` (rust-autonomous-sidecar/src/adaptive_planning.rs), `create_plan` (rust-autonomous-sidecar/src/adaptive_planning.rs), `adapt_plan` (rust-autonomous-sidecar/src/adaptive_planning.rs), `PlanFeedback` (rust-autonomous-sidecar/src/adaptive_planning.rs), `AdvancedCodePattern` (rust-autonomous-sidecar/src/advanced_patterns.rs), `PatternCategory` (rust-autonomous-sidecar/src/advanced_patterns.rs), `ComplexityLevel` (rust-autonomous-sidecar/src/advanced_patterns.rs), `PerformanceImpact` (rust-autonomous-sidecar/src/advanced_patterns.rs), `SecurityLevel` (rust-autonomous-sidecar/src/advanced_patterns.rs)

### rust-media-sidecar: 46/109 items no referenciados en main.rs/lib.rs

`FusionEngineService` (rust-media-sidecar/src/fusion_api.rs), `AdaptiveVideoConfig` (rust-media-sidecar/src/modules/adaptive_video.rs), `PostprocessRequest` (rust-media-sidecar/src/modules/asset_postprocess.rs), `PostOp` (rust-media-sidecar/src/modules/asset_postprocess.rs), `PostprocessResponse` (rust-media-sidecar/src/modules/asset_postprocess.rs), `CellMeta` (rust-media-sidecar/src/modules/asset_postprocess.rs), `BSREBridge` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `update_metrics` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `update_prediction` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `compute_biological_loss` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `compute_biological_gradient` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `ParameterOptimizer` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `OptimizationStep` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `optimize_for_biological` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs), `get_optimized_parameters` (rust-media-sidecar/src/modules/fusion/bsre_integration.rs)

### rust-prediction-sidecar: 660/809 items no referenciados en main.rs/lib.rs

`autopilot_enabled` (rust-prediction-sidecar/src/api/autopilot.rs), `promote_enabled` (rust-prediction-sidecar/src/api/autopilot.rs), `retire_enabled` (rust-prediction-sidecar/src/api/autopilot.rs), `run_cycle` (rust-prediction-sidecar/src/api/autopilot.rs), `PendingBusiness` (rust-prediction-sidecar/src/api/business_oracle.rs), `BusinessOutcome` (rust-prediction-sidecar/src/api/business_oracle.rs), `register_prediction` (rust-prediction-sidecar/src/api/business_oracle.rs), `report_outcome` (rust-prediction-sidecar/src/api/business_oracle.rs), `list_outcomes` (rust-prediction-sidecar/src/api/business_oracle.rs), `list_predictions` (rust-prediction-sidecar/src/api/business_oracle.rs), `CalibrationConfig` (rust-prediction-sidecar/src/api/calibration.rs), `CalibrationState` (rust-prediction-sidecar/src/api/calibration.rs), `with_config` (rust-prediction-sidecar/src/api/calibration.rs), `from_pairs` (rust-prediction-sidecar/src/api/calibration.rs), `snapshot` (rust-prediction-sidecar/src/api/calibration.rs)

### rust-game-dev-sidecar: 229/285 items no referenciados en main.rs/lib.rs

`AssetGenerationRequest` (rust-game-dev-sidecar/src/api/assets.rs), `AssetGenerationResponse` (rust-game-dev-sidecar/src/api/assets.rs), `AssetMetadata` (rust-game-dev-sidecar/src/api/assets.rs), `StoredAsset` (rust-game-dev-sidecar/src/api/assets.rs), `insert` (rust-game-dev-sidecar/src/api/assets.rs), `AssetManifestEntry` (rust-game-dev-sidecar/src/api/assets.rs), `record` (rust-game-dev-sidecar/src/api/assets.rs), `list` (rust-game-dev-sidecar/src/api/assets.rs), `generate_asset` (rust-game-dev-sidecar/src/api/assets.rs), `get_asset` (rust-game-dev-sidecar/src/api/assets.rs), `get_manifest` (rust-game-dev-sidecar/src/api/assets.rs), `get_asset_manifest` (rust-game-dev-sidecar/src/api/assets.rs), `configure_assets_routes` (rust-game-dev-sidecar/src/api/assets.rs), `CasinoPackage` (rust-game-dev-sidecar/src/api/casino.rs), `stored_pot` (rust-game-dev-sidecar/src/api/casino.rs)

### rust-dev-core-gateway: 61/90 items no referenciados en main.rs/lib.rs

`get_dashboard_summary` (rust-dev-core-gateway/src/api/dashboard.rs), `get_upstream_status` (rust-dev-core-gateway/src/api/dashboard.rs), `GatewayHealthResponse` (rust-dev-core-gateway/src/api/health.rs), `RouteTaskRequest` (rust-dev-core-gateway/src/api/nexus.rs), `RouteTaskResponse` (rust-dev-core-gateway/src/api/nexus.rs), `MeshStatusResponse` (rust-dev-core-gateway/src/api/nexus.rs), `AgentInfo` (rust-dev-core-gateway/src/api/nexus.rs), `AuditMeshRequest` (rust-dev-core-gateway/src/api/nexus.rs), `AuditMeshResponse` (rust-dev-core-gateway/src/api/nexus.rs), `get_mesh_status` (rust-dev-core-gateway/src/api/nexus.rs), `route_task` (rust-dev-core-gateway/src/api/nexus.rs), `audit_mesh` (rust-dev-core-gateway/src/api/nexus.rs), `list_agents` (rust-dev-core-gateway/src/api/nexus.rs), `RegisterAgentRequest` (rust-dev-core-gateway/src/api/nexus.rs), `register_agent` (rust-dev-core-gateway/src/api/nexus.rs)

## 4. Variables de entorno

### Referenciadas SIN definir y SIN default (1)

- `MERCADOLIBRE_ACCESS_TOKEN` — rust — rust-prediction-sidecar/src/api/market_data.rs

### Con default (informativo, 133)

- `RUST_WS_URL` — server/config/sidecar.ts, server/routes/broadcast.test.ts
- `RECONCILIATION_SCHEDULE` — server/cron/paymentReconciliation.ts
- `STAKING_DISTRIBUTION_HOUR_UTC` — server/cron/stakingApyCron.ts
- `DEEPSEEK_TIMEOUT_MS` — server/routes/agent_learning.ts
- `AVATAR_CODE_MODEL` — server/routes/avatarCode.ts
- `RUST_WS_UPSTREAM_URL` — server/routes/broadcast.test.ts, server/services/rustWsProxy.ts
- `SENDGRID_FROM_EMAIL` — server/routes/consent.ts, server/services/notifications.ts
- `CONTEXT_LLM_MODEL` — server/routes/context.ts
- `CONTEXT_LLM_TIMEOUT_MS` — server/routes/context.ts
- `BYEBUT_AGENT_DOWNLOAD_URL` — server/routes/dashboard/onboarding.ts, server/routes/deviceAgent.ts
- `BYEBUT_AGENT_RELEASE_DATE` — server/routes/deviceAgent.ts
- `BYEBUT_AGENT_CHECKSUM_SHA256` — server/routes/deviceAgent.ts
- `BYEBUT_AGENT_SIZE_BYTES` — server/routes/deviceAgent.ts
- `BYEBUT_AGENT_CHANGELOG` — server/routes/deviceAgent.ts
- `BYEBUT_AGENT_SIGNATURE` — server/routes/deviceAgent.ts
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
- `R2_PUBLIC_BASE_URL` — server/routes/image-generation.ts, server/services/storageR2.ts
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
