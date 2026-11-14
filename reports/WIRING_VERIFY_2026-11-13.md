# Wiring Verify — 2026-11-13

## Resumen

| Área                  | Total | Resultado                                                                |
| --------------------- | ----- | ------------------------------------------------------------------------ |
| Endpoints "faltantes" | 21    | 21 confirmados faltantes · 0 existen en otro lado · 0 sin resolver       |
| Env vars              | 229   | 28 definidas · 141 usadas sin definición · 0 sin match · 60 sin resolver |

## Endpoints

- `/api/v1/apps/metrics/list` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/app/dashboard/5apps/metrics/page.tsx
- `/api/v1/apps/profiler/metrics` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/app/dashboard/5apps/profiler/page.tsx
- `/api/v1/apps/documents/status` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/app/dashboard/5apps/documents/page.tsx
- `/api/v1/apps/health` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/app/5apps/page.tsx, C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/app/dashboard/5apps/page.tsx
- `/api/v1/apps/cache/metrics` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/app/5apps/cache/page.tsx, C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/app/dashboard/5apps/cache/page.tsx
- `/api/v1/apps/tasks/list` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/app/dashboard/5apps/tasks/page.tsx
- `/api/v1/quantum/speculative/simulation` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/ide/QuantumSpeculativePanel.tsx
- `/api/v1/quantum/speculative/timeline-branch` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/ide/QuantumSpeculativePanel.tsx
- `/api/v1/biological/health/` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/app/mobile/page.tsx
- `/api/v1/analyze/image` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/agent/ByeButAgentConsole.tsx
- `/api/v1/energy/simulate` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/app/energy-discovery/page.tsx, C:/Users/byebu/Desktop/ByeBut Remix/scripts/wiring-audit/dispatch-verify.mjs
- `/api/organizations/:id/billing` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/dashboard/dashboard/EnterpriseDashboard.tsx
- `/api/v1/organizations/demo/bulk-import/template` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/onboarding/EnterpriseOnboardingWizard.tsx
- `/api/v1/organizations/demo/bulk-import` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/onboarding/EnterpriseOnboardingWizard.tsx
- `/api/v1/quantum/speculative/collapse` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/ide/QuantumSpeculativePanel.tsx
- `/api/v1/organizations/demo/sso/config` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/onboarding/EnterpriseOnboardingWizard.tsx
- `/api/v1/compliance/wizard/submit` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/security/ComplianceConfigWizard.tsx
- `/api/v1/compliance/levels?org=` → **confirmed_missing** (2 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/security/DownloadSecurityReport.tsx, C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/security/SecurityCompliancePanel.tsx, C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/security/SecurityDashboard.tsx
- `/api/v1/compliance/download-report` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/security/DownloadSecurityReport.tsx, C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/security/SecurityCompliancePanel.tsx
- `/api/v1/compliance/download-report?organization_id=` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/security/DownloadSecurityReport.tsx, C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/security/SecurityCompliancePanel.tsx
- `/api/v1/audit/logs/` → **confirmed_missing** (1 intento/s) — C:/Users/byebu/Desktop/ByeBut Remix/landing-next/src/components/security/SecurityCompliancePanel.tsx

## Env vars usadas sin definición (top 60)

- `RUST_SIDECAR_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `RECONCILIATION_SCHEDUL` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `STAKING_DISTRIBUTION_HOUR_UT` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `STAKING_APY_CRON_ENABLED` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `HOS` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `SUPABASE_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `ALLOWED_ORIGIN` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `FRONTEND_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `ADMIN_HEALTH_TOKEN` — C:/Users/byebu/Desktop/ByeBut Remix/./backups/phase3-consolidation-2026-11-13/docs_root_railway/RAILWAY_GUIDE.md, C:/Users/byebu/Desktop/ByeBut Remix/./docs/MONITORING_SECURITY.md
- `NODE_EN` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `REDIS_REQUIRED` — C:/Users/byebu/Desktop/ByeBut Remix/./docs/archive/DEPLOYMENT_READY_SUMMARY.md, C:/Users/byebu/Desktop/ByeBut Remix/./docs/archive/STAGING_DEPLOYMENT_STATUS.md
- `ENABLE_BACKGROUND_JOBS` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `ENABLE_AUXILIARY_JOBS` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `WS_POR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `INTERNAL_QUEUE_TOKE` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `API_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `RUST_MEDIA_SIDECAR_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `BYEBUT_WORKSPACE_ROO` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `RUST_SIDECAR_POR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `RUST_SIDECAR_HOS` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DEEPSEEK_TIMEOUT_M` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `RUST_AUTONOMOUS_SIDECAR_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `RUST_WS_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `SENDGRID_FROM_EMAI` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `RUST_PREDICTION_SIDECAR_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `WS_SIDECAR_PORT` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `HEARTBEAT_SYNC_IMMEDIATE` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DOWNLOAD_WIN_EXE_SHA25` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DOWNLOAD_WIN_MSI_SHA25` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DOWNLOAD_MAC_SHA25` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DOWNLOAD_LINUX_APPIMAGE_SHA25` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DOWNLOAD_LINUX_DEB_SHA25` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DOWNLOAD_WIN_EXE_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DOWNLOAD_WIN_MSI_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DOWNLOAD_MAC_DMG_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DOWNLOAD_LINUX_APPIMAGE_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DOWNLOAD_LINUX_DEB_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `REDIS_UR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `CLOUDFLARE_ZONE_I` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `BACKUP_DI` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `BACKUP_RETENTION_DAY` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `ALERT_EMAIL_TO` — C:/Users/byebu/Desktop/ByeBut Remix/./.harness/trace/DESBLOQUEO_COMPLETADO_2026_08_31.md, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json
- `BACKUP_SCHEDUL` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DB_HOS` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DB_POR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DB_NAM` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DB_USE` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DB_PASSWOR` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `REDIS_CLOUD_API_KEY` — C:/Users/byebu/Desktop/ByeBut Remix/./docs/REDIS_CLOUD_SETUP.md, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json
- `REDIS_CLOUD_API_USER_KEY` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `SUPABASE_PROJECT_RE` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DUNNING_SCHEDUL` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `RETENTION_SCHEDUL` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `LOG_LEVE` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `ALERT_EMAIL_FRO` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `APP_SECRETS_MASTER_KEY` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `B2B_DATA_PACKAGE_BASE_PRICE_US` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `GOLD_STANDARD_API_KEY` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `CLIMATETRADE_API_KEY` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
- `DB_MAX_CONNECTION` — C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-audit-2026-11-13.json, C:/Users/byebu/Desktop/ByeBut Remix/./reports/wiring-verify-2026-11-13.json
