> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Current State - ByeBut Remix

**Snapshot Date:** 17 August 2026
**Health Score:** 58/100 (according to audit)

## System Overview

**Architecture Model:** Cloud-First + Device Agent Opcional (Híbrida)

- **Default Path:** Cloud-first via Supabase + Backend. Low friction onboarding (Google/email).
- **Optional Device Agent:** Users can install Python Device Agent for local enforcement when context requires it.
- **NOT Local-First Pure:** Local-first storage, E2E sync, P2P are roadmap features, not current implementation.
- **See:** `ARQUITECTURA_LOCALFIRST_TECNICA.md` for detailed hybrid architecture.

**Business Hierarchy:**

1. **Empresas/Oficinas** - Motor principal de monetización
2. **Familias** - Segundo frente
3. **Escuelas/Colegios** - Tercer frente (incluido)
4. **Carbon/ESG** - Módulo add-on de impacto (NO producto principal)

**See:** `docs/PRODUCT_VISION.md` for complete product vision and segment strategy.

**Communication Rule:**

- **NO exponer tecnología interna** en landing o interfaces públicas
- Explicar con ejemplos de uso, no con tecnicismos
- Regla de oro: tecnología interna nunca visible en user-facing content

**Stack Real:**

- Frontend: Next.js 16 + React 19 + TypeScript + Tailwind CSS
- Backend: Node.js + Express (port 3002)
- Sidecar: Rust + Actix-web (port 8080)
- Carbon Engine: Go Carbon Engine (port 8081) - Módulo add-on ESG
- Device Agent: Python (Windows enforcement) - Opcional por segmento
- Database: PostgreSQL (Supabase)
- Storage: Cloudflare R2
- Payments: Mercado Pago

## Implementation Status

### ✅ Actually Implemented

- Next.js 16 App Router with React 19
- Express backend with route loading system
- Rust sidecar with LLM integration
- Go Carbon Engine for ESG tracking
- **Python device agent (OFFICIAL PRODUCTION)** for Windows enforcement
- Supabase authentication and database
- Mercado Pago payment integration
- Railway deployment infrastructure
- E2E testing with Playwright
- Comprehensive backend services (retention, dunning, upsell, A/B testing)

### 📋 Agent Architecture Decision (17 Aug 2026)

**Official Decision:** Python Device Agent is the production endpoint agent.

**Component Status:**

- `device-agent/` (Python) = **PRODUCTION** - Official Windows enforcement agent
- `rust-device-agent/` (Rust) = **FUTURE/EXPERIMENTAL** - Research project only
- `rust-sidecar/` (Rust) = **BACKEND SERVICE** - Computational microservice, not an agent

**Documentation:**

- Decision documented in `docs/AGENT_DECISION.md`
- Governance rules in `docs/AGENT_DEVELOPMENT_GUIDELINES.md`
- All READMEs updated with clear status blocks

### 🚧 Roadmap (Not Implemented)

- **Local-First Storage:** System is cloud-first with Supabase. No local storage (IndexedDB, SQLite, CRDT) implemented. ByeBut is a hybrid cloud-first + local enforcement platform, NOT a pure Local-First system. See `ARQUITECTURA_LOCALFIRST_TECNICA.md` for details.
- **E2E Encryption:** Infrastructure exists but not production-ready. Development key hardcode eliminated (17 Aug 2026), but full implementation pending Q4 2026.
- **Swarm Intelligence:** Core infrastructure implemented, autonomy levels defined, but full autonomous operation not deployed.

## Security Status (17 Aug 2026)

### ✅ Recently Resolved

- **Hardcoded crypto key eliminated** in `rust-sidecar/agent/crypto.rs`
- **Environment files protected:** `.env.railway`, `.env.railway.production`, `e2e/.env.e2e` removed from git tracking
- **.gitignore reinforced** with Railway and E2E patterns
- **Documentation honesty:** Local-First and E2E docs marked as ROADMAP/WIP

### ⚠️ Still Open

- Historical secrets in git repository (private repo, but cleanup recommended)
- Production secrets rotation recommended (Supabase, Mercado Pago, Cloudflare, Twilio)
- Pre-commit hooks for secret detection not implemented

## Technical Debt Summary

### ✅ Resolved This Session

- Refactored `server/index.ts` - reduced and centralized routes in loader
- Eliminated hardcoded development key in crypto service
- Protected sensitive .env files from git tracking
- Updated documentation to reflect actual implementation status
- Fixed typo: `ENABLE_CURFWD_ENGINE` → `ENABLE_CURFEW_ENGINE`

- Git history cleanup (BFG or git filter-repo recommended)
- Railway documentation consolidation (9 docs → 1 master)
- Frontend architecture documentation update for Next.js 16
- Comprehensive testing coverage improvement
- Performance optimization and monitoring
- Full E2E encryption implementation
- Local-First storage implementation

## Valuation

**Technical Valuation:** $430,000 - $650,000 USD (codebase value according to audit)

## Key Metrics

- **Implementation:** ~85% completed (FASE 1-4 completed)
- **Database:** 12+ tables created
- **Services:** 10+ backend services implemented
- **Testing:** E2E tests with Playwright, unit tests with Vitest
- **Deployment:** Production on Vercel, Railway-ready infrastructure

## Next Priorities

1. **Product:** Implementar funcionalidades core por segmento (Empresas → Familias → Escuelas)
2. **Security:** Rotate exposed secrets, clean git history
3. **Documentation:** Consolidate Railway docs, update architecture docs aligned with PRODUCT_VISION.md
4. **Testing:** Improve test coverage, add more E2E scenarios
5. **Performance:** Optimize bundle sizes, implement caching
6. **Features:** Complete E2E encryption, implement Local-First storage (ROADMAP, no core)

---

**Last Updated:** 17 August 2026
**Audit Reference:** docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md
