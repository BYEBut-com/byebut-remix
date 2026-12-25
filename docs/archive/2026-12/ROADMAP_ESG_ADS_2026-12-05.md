> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ROADMAP ESG + Publicidad Compliance — 2026-12-05

> **Fecha**: 2026-12-05
> **Alcance**: Ataque a 12 verticales estratégicas, priorizando ESG/Carbon Tracking + Publicidad Compliance para Fase 1 (5 semanas)
> **Wedge comercial**: ESG Unified Platform + Ad Network Compliance
> **Método**: End-to-end full stack delegando a swarm a escala cuántica, midiendo métricas, velocidad, impacto

## Resumen ejecutivo

**Fase 1** prioriza ESG/Carbon Tracking + Publicidad Compliance como wedge comercial (5 semanas). El avance de software de esta iteración endureció autorización y validación de las APIs, conectó ambos dashboards a la organización activa y agregó la API ESG en Rust. Los tests focalizados pasan; todavía no hay verificación end-to-end contra datos/servicios reales ni cuotas ESG/Ads configuradas.

**Verticales estratégicas identificadas**:

1. ESG/Carbon Tracking ✅ código creado
2. Publicidad/Ad Network Compliance ✅ código creado
3. Neural Media Studio
4. LLM Infraestructura
5. IDE (interno)
6. Blockchain L1
7. Smart TV (BEDS-2026)
8. Game Dev
9. Facturación/Billing
10. Certificación
11. Publicidad/Marketing
12. Prediction/Analytics

**Estado actual Fase 1**:

- ✅ API Rust ESG registrada y cubierta por 5 tests focalizados (`rust-sidecar-core/src/api/esg_unified.rs`).
- ✅ Express ESG/Ads montado; fuera del bypass explícito de desarrollo, las rutas exigen autenticación y membresía aceptada para la organización.
- ✅ Dashboards conectados a la organización activa; ESG muestra el resultado de la solicitud y no simula historial persistido.
- ✅ 11 tests focalizados de rutas Express pasan; ESLint de las rutas y del dashboard ESG pasa.
- ⚠️ La migración de hardening de impresiones está creada en `supabase/migrations/20261205082925_secure_ad_impression_authorization.sql` y **no fue aplicada**. El estado remoto no se consultó en esta iteración.
- ⚠️ Los typechecks siguen bloqueados por errores en archivos existentes fuera de esta superficie; el build completo y el smoke test con DB/servicios reales no se revalidaron.
- ⚠️ Un test del módulo de dominio ESG (`test_gri_output_structure`) falla por una expectativa de gap de Scope 3. El archivo fue modificado concurrentemente y no se cambió como parte de esta iteración.
- ⛔ No hay cuotas de reportes ESG ni impresiones Ads definidas por plan. `server/services/planCatalog.ts` no contiene esos límites y el middleware genérico `usageLimits.ts` no es un contador transaccional para ellos. No se inventan tiers ni límites comerciales.

---

## Fase 1 — ESG + Publicidad Compliance (5 semanas)

### Objetivo

Validar ESG Unified Platform + Ad Network Compliance como wedge comercial, con primer cliente pagando, métricas de uso registradas, precisión medida.

### Semana 1-2: Verificación y Smoke Tests

#### Tareas completadas ✅

1. **ESG Unified Platform Rust Module**
   - [x] Crear `rust-sidecar-core/src/modules/esg_unified_platform.rs` (316 líneas)
   - [x] FrameworkMap: GRI↔SASB↔ISSB↔CDP↔EU Taxonomy↔CSRD↔SFDR
   - [x] UnifiedESGEngine con endpoints
   - [x] Cargo build OK (1m 36s)

2. **Ad Network SQL Migration**
   - [x] Crear `supabase/migrations/20261204_ad_network_tables.sql`
   - [x] Tablas: ad_campaigns, ad_creatives, ad_impressions
   - [x] RLS y proof-of-play
   - [ ] Confirmar estado aplicado en remote DB (no revalidado en esta iteración)
   - [x] Preparar hardening de proof-of-play en `supabase/migrations/20261205082925_secure_ad_impression_authorization.sql` (pendiente de aplicar)

3. **Express Routes**
   - [x] Crear `server/routes/esg_unified.ts`
   - [x] Crear `server/routes/ads.ts`
   - [x] Montar en `server/routes/loader.ts`

4. **Frontend Dashboards**
   - [x] Crear `landing-next/src/app/dashboard/esg/unified/page.tsx`
   - [x] Crear `landing-next/src/app/dashboard/ads/page.tsx`

#### Tareas pendientes

1. **Verificación de rutas ESG**
   - [x] Tests de autorización, validación, ingestión y reporte individual pasan.
   - [x] `GET /api/v1/esg/unified/frameworks` mantiene catálogo público.
   - [x] `POST /api/v1/esg/unified/ingest` y `POST /api/v1/esg/unified/report/:framework` requieren auth (salvo bypass explícito de desarrollo) y membresía aceptada.
   - [x] `GET /api/v1/esg/unified/report/:framework` devuelve 405: no existe almacenamiento de historial.
   - [ ] Smoke test con sesión real, sidecar y DB (no ejecutado).

2. **Verificación de rutas Ad Network**
   - [x] Tests focalizados cubren auth, membresía aceptada, lectura y validación de campañas.
   - [x] El dashboard toma la organización seleccionada desde `OrgContext`.
   - [ ] Verificar escrituras de campaña e impresiones contra DB real.
   - [ ] Aplicar y verificar la migración de hardening; no aplicar remotamente sin ventana/autorización operativa.

3. **Typecheck específico**
   - [ ] Typecheck de Express: falla por errores preexistentes en `externalData.ts` y `verticalPricing.ts`.
   - [ ] Typecheck de frontend: falla por errores preexistentes en páginas de casino, marketplace y pricing; el dashboard ESG no aparece entre ellos.
   - [x] ESLint focalizado de rutas Express y dashboard ESG pasa.

4. **Smoke test del stack completo**
   - [ ] Revalidar Express, rust-sidecar-core, Postgres y flujo landing → Express → Rust → DB. No ejecutado en esta iteración.

5. **Billing y monetización**
   - [ ] Definir pricing ESG Unified Platform (tiers)
   - [ ] Definir pricing Ad Network Compliance (tiers)
   - [ ] Integrar Mercado Pago checkout
   - [ ] Webhook verification
   - [ ] Definir límites de reportes ESG e impresiones Ads por plan
   - [ ] Implementar metering y enforcement atómico de esas cuotas después de aprobar los límites

### Semana 3-4: Pilotos y Métricas

#### Tareas

1. **Pilotos con 3-5 clientes**
   - [ ] Seleccionar empresas ESG regionales
   - [ ] Seleccionar agencias de publicidad/compliance
   - [ ] Onboarding asistido
   - [ ] Feedback semanal

2. **Instrumentación**
   - [ ] Activación: primer request exitoso
   - [ ] Conversión: free → pro/business
   - [ ] Retención: uso mensual
   - [ ] Latencia p50/p95/p99 por endpoint
   - [ ] Costo por verificación ESG
   - [ ] Costo por impression ad
   - [ ] Precisión por framework GRI/SASB/ISSB

3. **Publicar metodología**
   - [ ] Coverage por país/sector
   - [ ] Límites de precisión
   - [ ] Latencia esperada
   - [ ] Evidence limits

### Semana 5: Decisión y Gate

#### Gate G1

- [ ] Primer cliente ESG paga
- [ ] Primer cliente Ad Network paga
- [ ] Métricas de uso registradas
- [ ] Precisión medida

**Decisión**:

- Si conversión < esperado: revisar pricing/onboarding
- Si retención < esperado: revisar valor entregado
- Si precisión < umbral: mejorar fuentes/algoritmos

---

## Fase 2 — Expansión a 10 verticales restantes (continuo)

### Verticales restantes (orden prioridad)

3. **Neural Media Studio**
   - Generación imagen/video
   - Postprocess con rust-media-sidecar
   - Marketplace de assets

4. **LLM Infraestructura**
   - ByeBut Engine (:8092)
   - Billing por token
   - Fusion providers remotos
   - Docs: `docs/LLM_ROUTING.md`

5. **Smart TV (BEDS-2026)**
   - Eficiencia energética dispositivos
   - Docs: `docs/TV_ENGINE_STRATEGY.md`

6. **Game Dev**
   - Casino B2B provably-fair
   - Asset generation
   - Plugins Godot/Unity
   - Docs: `docs/GAME_DEV_SIDECAR.md`

7. **Facturación/Billing**
   - Mercado Pago integration
   - Multi-tenant billing
   - Invoice generation

8. **Certificación**
   - ESG certificates
   - Merkle roots on-chain
   - Dashboard `/dashboard/esg-certificates`

9. **Publicidad/Marketing**
   - Ad targeting
   - Analytics dashboard
   - Campaign management

10. **Prediction/Analytics**
    - 7 motores de predicción
    - Battery learning
    - Tech Radar

11. **Blockchain L1**
    - Monolito rust-sidecar (~34.9K líneas)
    - UDLP, HSM/MPC
    - ESG on-chain

12. **IDE (interno)**
    - Monaco editor
    - Terminal Rust
    - Paneles de agentes
    - NO exponer a usuarios finales

### Patrón de implementación por vertical

Para cada vertical restante:

1. **Backend Rust** (si aplica)
   - [ ] Crear módulo en sidecar apropiado
   - [ ] Definir endpoints
   - [ ] Implementar lógica de dominio
   - [ ] Cargo build OK

2. **SQL Schema** (si aplica)
   - [ ] Crear migration en `supabase/migrations/`
   - [ ] Definir tablas
   - [ ] Configurar RLS
   - [ ] Aplicar a remote DB

3. **Express Routes**
   - [ ] Crear route file en `server/routes/`
   - [ ] Implementar endpoints
   - [ ] Montar en loader.ts
   - [ ] Auth middleware

4. **Frontend Dashboard**
   - [ ] Crear page en `landing-next/src/app/dashboard/`
   - [ ] Implementar UI
   - [ ] Wire API calls
   - [ ] Auth check

5. **Verificación**
   - [ ] Typecheck específico
   - [ ] Smoke test endpoints
   - [ ] Dashboard renderiza
   - [ ] E2E flow

6. **Métricas**
   - [ ] Activación
   - [ ] Conversión
   - [ ] Retención
   - [ ] Latencia
   - [ ] Costo

---

## Métricas de éxito

### Métricas técnicas

| Métrica           | Target Fase 1 | Target Fase 2 |
| ----------------- | ------------- | ------------- |
| Sidecars healthy  | 9/9           | 9/9           |
| Build time Rust   | <2m           | <2m           |
| Typecheck errors  | 0 (nuevo)     | 0             |
| API latency p95   | <200ms        | <100ms        |
| DB query time p95 | <50ms         | <30ms         |

### Métricas de negocio

| Métrica          | Target Fase 1 | Target Fase 2 |
| ---------------- | ------------- | ------------- |
| Clientes pagando | 2             | 10            |
| ARR              | $1K/mes       | $10K/mes      |
| Activación       | >80%          | >80%          |
| Retención mes 1  | >70%          | >75%          |
| NPS              | >40           | >50           |

### Métricas de velocidad

| Métrica               | Target |
| --------------------- | ------ |
| Vertical implementada | 3 días |
| Verificación E2E      | 1 día  |
| Smoke test            | 30 min |
| Dashboard completo    | 2 días |

---

## Dependencias críticas

| Dependencia       | Si cae                                 |
| ----------------- | -------------------------------------- |
| Supabase Postgres | Todo auth y persistencia falla         |
| Redis             | Sync funciona pero sin tiempo real     |
| Sidecars Rust     | Funcionalidades específicas fallan 502 |
| Mercado Pago      | No se puede cobrar                     |
| Ollama local      | Studio/game-dev pierden calidad        |

---

## Decisiones pendientes (humanas)

1. **Pricing ESG Unified Platform**
   - Free: X reports/mes
   - Pro: USD $Y/mes
   - Enterprise: USD $Z/mes

2. **Pricing Ad Network Compliance**
   - Free: X impressions/mes
   - Pro: USD $Y/mes
   - Enterprise: USD $Z/mes

3. **Orden de verticales restantes**
   - ¿Cuál es la prioridad después de ESG + Ads?

4. **Deploy cloud**
   - Railway vs Vercel+Render vs Hetzner+Coolify
   - Ver `docs/DEPLOYMENT.md`

---

## Verificación

- [x] Roadmap creado
- [x] Contratos de rutas ESG/Ads verificados con tests focalizados (no equivale a smoke test live)
- [ ] Typecheck específico corregido
- [ ] Smoke test completo pasado
- [ ] Primer cliente pagando
- [ ] Métricas registradas

### Resultado de verificación de esta iteración

- `npm --prefix server test -- server/routes/ads.authorization.test.ts server/routes/esg_unified.authorization.test.ts` — 11 tests pasan.
- `cargo test -p rust-sidecar-core --lib api::esg_unified::tests -- --nocapture` — 5 tests pasan.
- `cargo test -p rust-sidecar-core --lib api::esg_unified::esg_unified_platform::tests::test_gri_output_structure -- --nocapture` — falla en `assertion failed: !output.gaps.is_empty()`; no se modificó el módulo, que ya tenía cambios concurrentes.
- `npm run keep:honest` — 14 checks OK, 0 drift, 0 errors.
- El lint focalizado pasa. Los typechecks del repo siguen fallando en archivos ajenos enumerados arriba.

---

_Este roadmap es vivo y se actualiza semanalmente. Precedencia: disco > este doc > docs/STATE.md._
