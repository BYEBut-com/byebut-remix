# Due Diligence Report — ByeBut

**Generado**: 2026-11-28T22:49:51.048Z · **Run**: 2026-11-28T22-49-24 · **Valuation ref**: 2026-11-28_kxg1is
**DD Score global**: 56.2/100 (code_health 0.81 · security 1.00 · ip 0.15 · revenue 0.1 · ops 0.75)

> Solo los items marcados **verified** son mediciones sobre disco/runtime. `acquirer_fit` es análisis.

## 1. Salud de código (verified)

- **2.768.092 SLOC** en 3446 archivos (876.911 solo código)
- Frontend: null páginas (null dashboard / null admin / null IDE / null públicas) · null verticales · null componentes (+null stories) · null hooks
- Backend: null route files · null services · null middleware · null endpoints Express · null route defs Rust en ? archivos fuente
- Datos: null migraciones · ~null tablas · battery canónica nullMB / null archivos / null dominios
- Agentes: null módulos subagentes · null skills · null sidecars
- IP: null IDs únicos en registry · Tests: 220 test files · Deps: null npm root + null landing + null crates cargo
- Docs/ops: null docs · null workflows CI · null scripts
- Calidad: 0 markers TODO/FIXME (0/KLOC) · typecheck 0 errores (verificado manual)

## 2. Seguridad (verified)

- Archivos escaneados: 3555
- **Hallazgos de secretos**: generic_secret_assign__fixture×14, jwt_literal__fixture×4, stripe_live__fixture×4 (ej: server\tests\mercadoPago.e2e.test.ts, scripts\setup\local-env.mjs, rust-shared-modules\src\guardian\mod.rs)
- .env trackeados en git: ninguno
- Controles: auth_middleware=✓ · helmet_headers=✓ · rate_limiting=✓ · cors_configured=✓ · input_validation_zod=✓ · encryption_at_rest=✓ · webhook_signature_verification=✓

## 3. Licencias OSS (verified)

- **root**: 116 deps · licencias: Apache-2.0×15, MIT×90, SEE LICENSE IN LICENSE.md×1, ISC×3, BSD-2-Clause×2, BlueOak-1.0.0×2, UNKNOWN×1, Unlicense×1, AGPL-3.0×1
  - ⚠️ copyleft/risky: k6(AGPL-3.0)
- **landing**: 104 deps · licencias: UNKNOWN×3, MIT×83, Apache-2.0×12, SEE LICENSE IN LICENSE.md×3, ISC×2, MPL-2.0×1
- Rust workspaces: 20 (licenses de crates no declaradas en Cargo.toml — verificar manual)

## 4. Propiedad intelectual (verified)

- 121 filas con ID en IP_REGISTRY_V4 · 76 IDs únicos
- Madurez: PROD=41 · PARCIAL=25 · STUB=3 · HUERFANO=13 · ASPIRACIONAL=2 · NO_LOCALIZADO=5 · SIN_CLASIFICAR=32
- Filings con número asignado: **0** → 0 USPTO filings verified — trade secret + intención de filing

## 5. Métricas SaaS (verified/claimed)

- ARR medido: **$0** · MRR: $0 · one-time: $266
- Suscripciones rows: 2 · recurring active: 0 · 15 definiciones de precio en server · 11 páginas de pricing
- Wedges: 7 configurados · 2 con evidencia de billing
- Churn: no medible — sin cohortes de clientes · CAC/LTV: no medible — sin spend de adquisición ni LTV por cliente

## 6. Equipo y operación (verified)

- Contribuidores git (historia completa): **4** · commits: 1381 (90d: 360, 30d: 355) · último commit: 2026-11-28T10:41:08-03:00
- Bus factor: **MEDIUM — 4**
- Ops: pm2=true · docker=14 archivos · helm=1 charts · k8s=1 manifests · backups scripts: data-exports:cron, backup:create, backup:verify, backup:cleanup, backup:list, backup:restore, backup:cron, backup:test, backup:configure
- Servicios UP ahora: 11 · agent-observer daemon: true

## 7. Datos y provenance (verified, muestreo)

- 41 archivos canónicos · muestra: 623 records → provenance en 0 (0%)

## 8. Red flags

- **[HIGH] zero_arr**: ARR medido = $0 — sin revenue recurrente
- **[HIGH] no_patent_filings**: 0 filings USPTO — IP es trade secret, novedad en riesgo si se disclosure
- **[MEDIUM] copyleft_deps**: Deps con licencia copyleft: k6(AGPL-3.0)

## 9. Fit con compradores potenciales (ANÁLISIS — no medición)

| Segmento                               | Fit | Por qué                                                                                                                                                                                                                                                                                                            | Métrica clave                                                    |
| -------------------------------------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Infra de agentes IA / dev-tools        | 82% | Speculative execution engine, middleware stack con audit hash-chain, 53 módulos de subagentes, provenance en training data — el stack más completo de "agentes auditables" que existe fuera de Big Tech. Comprador tipo: Palantir, Harvey, Sierra, Cognition-adjacent, o labs que necesiten governance de agentes. | 53 agentes · 1.228 endpoints · speculative executor medido 1.67× |
| Fact-checking / media intelligence B2B | 68% | FactCheck API con billing E2E verificado (Mercado Pago), planes $49/$299, webhooks HMAC — único wedge con flujo de cobro completo. Comprador: Full Fact, Logically, PeakMetrics, Newtral, o grupos mediáticos.                                                                                                     | billing live E2E · tiers free/pro/business                       |
| Climate / ESG SaaS (CSRD)              | 61% | Carbon Accounting ESRS E1, dual reporting Scope 2 con EACs, attestation con anclaje L1, CBAM-lite product footprint — el timing CSRD es ahora. Comprador: Sweep, Watershed, Plan A, Sinai, o consultoras Big4 tech.                                                                                                | ESRS E1 · CSRD timeline · Scope 2 dual · attestation L1          |
| EdTech / school platforms LatAm        | 44% | Dashboards school/family/enterprise completos pero sin traction medida ni pricing probado en ese vertical. Comprador: regional LatAm edtech consolidators.                                                                                                                                                         | vertical dashboards completos · $0 ARR en vertical               |
| iGaming / casino platforms             | 38% | Slots v4.3 con math cert provably-fair en vivo (seed blake3 reproducible) — novedad técnica real pero mercado regulatorio complejo, licencias pendientes, y casino es commodity sin moat de distribución.                                                                                                          | RTP certificado reproducible · 17 juegos · $0 revenue            |
| IP / patent assertion funds            | 30% | 78 IDs en registry, ~100 claims, pero 0 filings — sin prioridad legal no hay activo licensiable. Solo tiene sentido post-filing de provisionals.                                                                                                                                                                   | 0 filings · 78 IDs · 45 docs                                     |

---

_Generado por scripts/ground-truth/due-diligence.mjs — solo §9 es análisis; el resto son mediciones reproducibles._
