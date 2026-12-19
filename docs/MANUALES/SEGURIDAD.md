# Manual de Seguridad — ByeBut

> **Qué es**: el perímetro de seguridad — auth, secretos, gates, datos sensibles, respuesta a incidentes.
> **Regla madre**: en paths críticos (auth, billing, PII, crypto, integridad) las decisiones son deterministas — nunca un LLM como único guardián (AGENTS.md §4.8).
> **Invalidan este manual**: nuevo flujo de auth, cambio de pasarela de pago, nuevo tipo de dato sensible, incidente de seguridad real.

## 1. Autenticación (contrato — AGENTS.md §4.2)

- **Usuario final**: Supabase Auth JWT estándar.
- **Dispositivo** (`device-agent` en el dispositivo del menor): JWT custom firmado con `DEVICE_JWT_SECRET` (32+ bytes hex).
- Flujo: `POST /devices/register` (User JWT) → `POST /auth/device-token` → `POST /devices/heartbeat` (Device JWT). Ownership = `devices_unified.owner_id` (el claim `user_id` del JWT no es la columna).
- **Prohibido**: mock auth bypass fuera de tests, `user-123` hardcodeado (solo fixtures con `// Test fixture`), Drizzle/Prisma/TypeORM (se usa `pg` + Zod).

## 2. Gates de acceso

- `/admin/internal/*` — `checkAdminAccess` (no visible para usuarios finales).
- `/ide` y herramientas IDE — `ENABLE_INTERNAL_IDE` + interno por diseño.
- Bench API — `X-Bench-Key` / `X-API-Key` / Bearer, keys `bb_*` revocables, rate limit 6 runs/h.
- Sidecar API — `X-Sidecar-Key` o `?key=$SIDECAR_API_KEY`.
- Containment reset — solo `by:"human"|"sentry"` + `confirm:true`.
- Migraciones remotas — `migrate:remote` dry-run antes de `:apply`; `BYEBUT_MIGRATION_APPLY=on` para apply de MigrationEngineerAgent.

## 3. Secretos e higiene

- `.env` nunca se commitea; `.env.example` declara nombres sin valores (775 vars — fuente: `npm run docs:gen` facts).
- Nunca imprimir valores de secretos en logs/reportes — reportar nombres con valores redactados (AGENTS.md §15).
- `agent_state.json`, state local, backups → no commitear (AGENTS.md §8.1).

## 4. Datos sensibles

- **PII de menores** (control parental): el device-agent corre en el dispositivo del menor — telemetry va a `device_telemetry*` tables; acceso parental vía `owner_id`.
- **Pagos**: Mercado Pago + $BYE (UY) — webhook secret `MERCADOPAGO_WEBHOOK_SECRET`; PCI-DSS aplica (SAQ-A típico para redirect/tokenize — `docs/PCI_DSS_SAQ_GUIDE.md`).
- **Compliance**: `docs/GDPR_LGPD_COMPLIANCE_GUIDE.md`, `docs/ISO_27001_SECURITY_GUIDE.md`, `docs/E2E_ENCRYPTION_GUIDE.md`, `docs/ZKP_RELAY_AUTH.md` (cifrado/enrutamiento ZK).

## 5. Agentes de seguridad del swarm

- **ArgosAgent** — guardia anti-engineering-social (`read_only`).
- **SecurityAgent / SecurityTestAgent / GuardianBriefingAgent / SecuritySentry** — assessment, scans, briefings.
- **Guards de escritura**: NERVIO medulla (leases), silicon binning (grades), containment (failure_streak), circuit breakers — la seguridad del propio swarm es determinista.

## 6. Incidentes

- `docs/SECURITY_INCIDENT_RESPONSE_GUIDE.md` — procedimiento.
- `docs/INCIDENT.md` — formato/reporte.
- Post-incidente: knowledge-distill del root cause + fix del loop que lo permitió (no solo del bug).
