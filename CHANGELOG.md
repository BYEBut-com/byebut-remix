# Changelog — ByeBut Remix

Formato basado en [Keep a Changelog](https://keepachangelog.com/es/1.0.0/).
Versionado: [Semantic Versioning](https://semver.org/).

---

## [Unreleased]

### Changed
- **Product Vision:** Alineación completa de visión de producto y jerarquía de negocio (17 Aug 2026)
  - Creado `docs/PRODUCT_VISION.md` como fuente de verdad oficial
  - Jerarquía de negocio: Empresas/Oficinas → Familias → Escuelas/Colegios → Carbon/ESG (add-on)
  - Carbon/ESG reposicionado como módulo add-on de impacto, NO producto principal
  - Arquitectura: Cloud-first + Device Agent opcional (no Local-First como centro)
  - Añadida regla de oro: NO exponer tecnología interna en landing o interfaces públicas
- **Documentation:** Actualizado `docs/CURRENT_STATE.md` para reflejar visión oficial de producto
  - Eliminado framing de "solo familia" o "Local-First como centro"
  - Jerarquía de negocio explícita: Empresa → Familia → Escuela
  - Carbon/ESG documentado como add-on, no producto principal
  - Arquitectura híbrida Cloud-first + Device Agent opcional
  - Regla de comunicación: tecnología interna nunca visible en user-facing content

### En progreso
- Implementación Local-First Storage (IndexedDB / SQLite Wasm) — ETA Q1 2027
- E2E Encryption producción (clave dev → rotación a secrets) — ETA Q4 2026
- Publicación SDK en npm

### Added
- **Performance Monitoring:** Integración Vercel Speed Insights (19 Aug 2026)
  - Agregado `@vercel/speed-insights@^2.0.0` en `landing-next/package.json`
  - Importación y uso de `<SpeedInsights />` en `landing-next/src/app/layout.tsx`
  - Métricas RUM: FCP, LCP, CLS, TTFB, INP
  - Datos directamente a Vercel sin pasar por servidores propios
  - Compliance: GDPR, CCPA, COPPA garantizados
  - Documentación: `docs/INTEGRACION_SPEED_INSIGHTS.md`

### Fixed
- **Deploy URLs:** Corregidas referencias a URLs de Vercel (19 Aug 2026)
  - Proyecto correcto: `byebut-remix` (NO `landing-next`)
  - URL principal: `https://www.byebut.com`
  - URL Vercel: `https://byebut-remix.vercel.app`
  - Actualizado webhook Mercado Pago: `https://www.byebut.com/api/mercado-pago/webhook`
  - Documentación: `docs/URLS_CORRECTAS_DEPLOY.md`

- **COPPA/GDPR Compliance:** birthDate OBLIGATORIO en registro `/api/auth/register` (17 Aug 2026)
  - Validación de edad mínima 13 años (COPPA)
  - Detección automática de menores (13-17 años)
  - Cálculo preciso de edad (considera mes y día)
  - Requerimiento automático de consentimiento parental para menores
- **COPPA/GDPR Compliance:** Sistema de protección de datos de menores (17 Aug 2026)
  - Nuevo servicio `server/services/minorDataDeletionService.ts` (531 LOC)
  - Nuevas rutas `server/routes/minorDataProtection.ts` (389 LOC)
  - Migration `supabase/migrations/20260817000001_minor_data_compliance.sql` (275 LOC)
  - Soft delete con grace period de 7 días
  - Políticas de retención configurables (standard, minor_extended, parent_controlled, legal_hold)
  - Borrado permanente automatizado después de período de retención
- **COPPA/GDPR Compliance:** Endpoints de protección de datos de menores
  - `POST /api/minor-protection/deletion/request` - Solicitar borrado
  - `POST /api/minor-protection/deletion/request/:userId` - Padre solicita borrado
  - `GET /api/minor-protection/deletion/status` - Estado de borrado
  - `POST /api/minor-protection/deletion/cancel` - Cancelar borrado
  - `POST /api/minor-protection/retention/set` - Configurar retención
  - `GET /api/minor-protection/retention/policies` - Ver políticas (admin)
  - `POST /api/minor-protection/admin/process-deletions` - Procesar borrados (admin)
  - `GET /api/minor-protection/admin/compliance-status` - Status compliance (admin)
- **COPPA/GDPR Compliance:** Mejoras en tabla `profiles`
  - Campo `is_minor` (automático basado en birth_date)
  - Campo `data_retention_policy` (política de retención)
  - Campo `data_retention_until` (fecha de fin de retención)
  - Campo `deletion_requested_by` (quién solicitó borrado)
  - Campo `deletion_reason` (motivo del borrado)
  - Campo `soft_deleted` (borrado lógico)
  - Campo `soft_deleted_at` (timestamp de borrado lógico)
- **COPPA/GDPR Compliance:** Funciones SQL de compliance
  - `request_minor_data_deletion()` - Solicitar borrado con auditoría
  - `permanent_minor_data_deletion()` - Borrado permanente
  - `check_retention_policies()` - Verificar políticas de retención
  - Trigger `trigger_update_is_minor` - Actualizar flag is_minor automáticamente
- **COPPA/GDPR Compliance:** Tests de compliance
  - `server/services/minorDataDeletionService.test.ts` (388 LOC)
  - `server/routes/minorDataProtection.test.ts` (296 LOC)
- **COPPA/GDPR Compliance:** Documentación de compliance
  - `docs/MINOR_DATA_PROTECTION_POLICY.md` (383 LOC)
  - Política completa de protección de datos de menores
  - Procedimientos de retención y borrado
  - Guía de endpoints de compliance

### Changed
- **Governance:** Decisión arquitectónica oficial: Python Device Agent es el agente de producción (17 Aug 2026)
- **Governance:** `device-agent/` marcado como PRODUCTION en README
- **Governance:** `rust-device-agent/` marcado como FUTURE/EXPERIMENTAL en README nuevo
- **Governance:** `rust-sidecar/` clarificado como BACKEND SERVICE (no device agent)
- **Governance:** Creado `docs/AGENT_DEVELOPMENT_GUIDELINES.md` con reglas de desarrollo
- **Governance:** Actualizado `docs/CURRENT_STATE.md` con decisión de agentes
- **Security:** Eliminada clave hardcodeada en `rust-sidecar/agent/crypto.rs` (17 Aug 2026)
- **Security:** Removidos archivos `.env.railway`, `.env.railway.production`, `e2e/.env.e2e` del tracking git
- **Security:** Reforzado `.gitignore` con patrones Railway y E2E
- **Security:** Eliminada dependencia zombie `next-auth@^5.0.0-beta.25` (17 Aug 2026) - no se usaba en código, solo superficie de ataque
- **Refactor:** `server/index.ts` optimizado con rutas centralizadas en loader
- **Docs:** `docs/ARQUITECTURA_LOCALFIRST_TECNICA.md` marcado como ROADMAP
- **Docs:** `docs/E2E_ENCRYPTION_GUIDE.md` marcado como WIP/Q4 2026
- **Docs:** Creado `docs/CURRENT_STATE.md` con snapshot real del sistema
- **Docs:** Creado `docs/NEXTAUTH_RISK_EVALUATION.md` con auditoría de riesgo de next-auth beta (RESUELTO)

### Removed
- **Security:** `next-auth@^5.0.0-beta.25` eliminado de `landing-next/package.json` (17 Aug 2026)
  - Dependencia zombie: instalada pero no utilizada en código
  - Auditoría confirmó uso de Supabase Auth nativo en su lugar
  - 18 paquetes removidos del lockfile
  - Riesgo eliminado completamente

### Fixed
- Typo env var `ENABLE_CURFWD_ENGINE` → `ENABLE_CURFEW_ENGINE` en `.env.example`
- Comentario de puerto incorrecto en `server/index.ts` header (3001 → 3002)
- Scripts README sincronizados con package.json (eliminados scripts staging inexistentes)

---

## [0.8.0] — 2026-08-17 (Auditoría + Fixes)

### Added
- Auditoría técnica completa (`docs/audit_byebut_agosto2026.md`)
- `CHANGELOG.md` inicial con entradas retroactivas
- `docs/CURRENT_STATE.md` — snapshot real del sistema

### Fixed
- Typo env var `ENABLE_CURFWD_ENGINE` → `ENABLE_CURFEW_ENGINE` en `.env.example`
- Comentario de puerto incorrecto en `server/index.ts` header (3001 → 3002)
- Disclaimer ROADMAP agregado en `docs/ARQUITECTURA_LOCALFIRST_TECNICA.md`
- Disclaimer WIP/Alpha agregado en `docs/E2E_ENCRYPTION_GUIDE.md`

---

## [0.7.0] — 2026-08-12 (P0 Security Fixes)

### Added
- **P0 #1 — Email Verification (GDPR Art. 8):** Retry exponencial, crypto.timingSafeEqual(), rate limit 3 intentos + lockout 5 min, audit trail
- **P0 #2 — Device Agent Ed25519:** device-agent/verify_signature.py (300 LOC), PyNaCl completo
- **P0 #3 — SHA-256 Checksum:** server/routes/deviceUpdates.ts (250 LOC), timing-safe, Redis cache, audit log

---

## [0.6.0] — 2026-08-08 (Consolidación)

### Changed
- SQL migrations: 112 → 35 archivos (-68.8%)
- Componentes frontend: 79 → 62 (-21.5%)
- Playwright E2E tests: 0 → 11/11
- MercadoPago tests: 0 → 26/26
- Bundle main: -134 kB (-54%)

---

## [0.5.0] — 2026-08-04 (Deploy Producción)

### Added
- Deploy Railway (backend) + Vercel (frontend)
- Rust sidecar funcional en Railway
- secretManager.initialize() fail-fast guard
- Helmet CSP + CORS restrictivo + rate limiting diferenciado

---

## [0.4.0] — 2026-07 (FASE 4)

### Added
- Carbon Engine en Go (go-backend/) — ESG scoring, carbon credits
- 12 tablas nuevas en DB (FASE 4.1 + 4.3)
- OpenTelemetry + Sentry + PostHog + Loki/Grafana

---

## [0.3.0] — 2026-06 (FASE 3)

### Added
- Rust Sidecar completo: Swarm AI, Blind Relay, CO2 tracker
- Python Device Agent: Windows enforcement, screen time
- MercadoPago + Stripe integration completa

---

## [0.2.0] — 2026-05 (FASE 2)

### Added
- Migración React puro → Next.js 16 (landing-next/)
- GDPR compliance: data export, parental consent, RoPA, DPIA

---

## [0.1.0] — 2026-04 (FASE 1 — Setup)

### Added
- Monorepo inicial: Next.js + Express + Rust sidecar + Python agent
- Supabase / PostgreSQL
- Gamificación base: XP, coins, challenges, medallas
