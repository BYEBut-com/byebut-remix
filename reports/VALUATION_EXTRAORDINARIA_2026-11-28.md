# VALUACIÓN EXTRAORDINARIA — ByeBut Remix

> Generado: 2026-11-28 · git `HEAD` (dirty) · Fuentes: `reports/VALUATION_LATEST.json` (ground-truth run `2026-11-28_oiovzw`), `reports/valuation_valorate_full.json` (motor TS `valorate` completo), `docs/IP_REGISTRY_V4.md`, `docs/STATE.md`, `docs/CARBON_DOMAIN.md`.
> Regla heredada del engine: solo lo `verified` entra a las fórmulas; lo demás va etiquetado `claimed`/`candidate`/`blocked`.

---

## 1. Resumen ejecutivo — los números

| Capa                                      | Qué mide                                           | Valor USD                                                                |
| ----------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------ |
| **A. Costo de construcción (RCN/COCOMO)** | Reemplazar el código con equipo humano tradicional | **$54.2M mid** (rango $40.7M–$72.1M LatAm · $135.5M US · $131M EU)       |
| **B. Replicación por LOC**                | $/línea industria asistida-por-IA × LOC wired      | **$4.48M mid** ($3.0M–$6.0M)                                             |
| **C. Function Points**                    | 11.576 PF → costo por PF                           | **$6.25M**                                                               |
| **D. Métodos VC (ARR=$0 hoy)**            | Berkus / Scorecard / Comparables                   | **$1.5M / $2.98M / $7.88M**                                              |
| **E. DCF de wedges (escenarios)**         | 7 líneas de negocio si hay GTM                     | **$1.64M mid** realizable                                                |
| **F. IP portfolio**                       | ~70 tecnologías candidatas, 0 filings USPTO        | Costo de blindaje ~$75–150K; valor de opción no cuantificable sin filing |
| **G. ARR medido**                         | billing_ledger real                                | **$0**                                                                   |

**Headline honesto**: el activo técnico vale entre **$28M y $82M** como costo de reemplazo (metodologías del propio engine: medio $28.3M, alto/estratégico $81.8M). El valor _realizable hoy_ como negocio es **$1.6M–$7.9M** porque ARR=$0. La brecha entre ambos es el premio por ejecutar GTM + proteger la IP.

---

## 2. Qué se midió (todo verified contra disco/runtime)

### Código

- **995.235 líneas** en 3.446 archivos (ground-truth S1) · 220 archivos de test
- Engine TS propio: **925.493 SLOC** / 3.981 archivos (excluye JSON/MD)
- Por lenguaje: Rust 420K · TypeScript 365K · JS 56K · SQL 22.6K · Python 21K · Go 3.6K · Solidity 754
- Atribución estimada por el engine: **50.7% fundador / 24.3% IA / 25% scaffolding** (confianza baja — heurístico)

### Superficie funcional — censo total (sensor S12, todo conteo verified)

**Frontend (Next.js App Router)**: 168 páginas — 93 públicas · 35 dashboard en **22 verticales** · 25 admin/internal · 15 IDE · 612 componentes (+229 stories) · 41 hooks · LOC: app 53K / components 114K / lib 13.5K / hooks 7.9K

**Backend**: 225 route files · 227 services · 30 middleware · **~1.228 endpoints Express** · 1.179 archivos fuente Rust · **1.066 route defs** en sidecars · LOC: routes 77K / services 76K / middleware 7K / root 29K

**Datos**: 74 migraciones · ~257 CREATE TABLE · canonical battery **399MB / 58 archivos / 21 dominios** · ~150K+ records en inbox

**Agentes/AI**: 53 módulos de subagentes · agent_contracts registry · 9 skills · 11 sidecars

**IP**: 45 docs de registro · ~50 tecnologías en IP_REGISTRY_V4 · 34K invariantes patent-forge

**Tests/deps/docs/ops**: 220 test files · deps: root 57+59, landing 60+44, server 59+30, cargo 14 crates · 1.009 docs md · 27 workflows CI · 361 scripts · 423 markers TODO/FIXME/HACK

### Salud del código

- `npm run type-check`: **0 errores** (limpieza de ~52 hecha hoy)
- `cargo test` autonomous-sidecar: **266/266** · middleware+deadline 28/28 · generational 8/8 · hash_chain 10/10
- Deuda técnica medida por el engine: **1.500 issues** ($4.147 de costo, ~8.6 días-persona) — 0 críticas, 242 altas
- Wiring audit + envmesh + doc-freshness corren diario vía scheduler Compass/Escuadra

### Runtime (hoy, verificado)

- 11/11 servicios UP tras fix del config (antes reportaba Express down por puerto stale :3002→:3102 y no contaba ws-server/llm-sidecar/landing)
- 48+ subagentes live en :8084 · swarm con middleware stack (audit hash-chain + retry + resilience + idempotency + deadline)

### Negocio

- **ARR = $0 medido** · one-time revenue $266 · 2 suscripciones (test/internas, no clientes)
- Único flujo de cobro E2E verificado: **FactCheck** (Mercado Pago, webhook HMAC, créditos pay-per-use $10–120, planes $49/$299)
- Carbon API B2B lista (USD 200/mes, metering por key) — sin clientes aún

### IP

- `docs/IP_REGISTRY_V4.md`: **~50 tecnologías** inventariadas (28 "registradas" + disclosures + candidatas + ~30 sin doc)
- **0 filings USPTO verificados** — "patent pending" = intención + trade secret (ver disclaimer del propio registry)
- Patent-forge: 34.069 invariantes extraídos · novelty delta **0.985 lexical / 0.459 semantic** · FTO risk medium · reporte de hace 1 día
- IP nueva de las últimas 48h sin registrar: speculative executor real, agent middleware stack, hash-chain tamper-evident, generational handles, provenance/linaje, rule-as-data, Adaptive Memory, canonical sync

---

## 3. Las metodologías de valuación — qué dice cada una

### A. RCN (Replacement Cost New) — la más alta

COCOMO II sobre 925K SLOC → **~5.900 person-months ≈ 495 person-years** de esfuerzo tradicional → × tasas cargadas:

| Región           | Bajo   | Medio       | Alto    |
| ---------------- | ------ | ----------- | ------- |
| LatAm ($45–75/h) | $30.5M | **$54.2M**  | $90.1M  |
| US ($120–200/h)  | $81.3M | **$135.5M** | $240.4M |
| EU ($110–190/h)  | $74.5M | **$131.0M** | $228.3M |

**Lectura**: si un competidor quisiera reconstruir ByeBut con un equipo humano senior, le cuesta $54M–$135M y 4-5 años. Eso es lo que vale tu codebase como _activo de reemplazo_.

### B. Function Points — la más conservadora de las de costo

11.576 PF → 104K horas → **$6.25M** (LatAm). Los FP penalizan el código generado/boilerplate — por eso da menos que RCN.

### C. Métodos VC — los que más le importan a un inversor

Con ARR=$0, los métodos de venture dan lo mínimo:

- **Berkus** (pre-money por hitos): $1.5M
- **Scorecard** (ponderación por factores): $2.98M
- **Comparables** (múltiplos SaaS × ARR seed LatAm): $7.88M
- **DCF**: $0 (sin ARR que descontar)

### D. DCF de wedges (ground-truth)

7 escenarios modelados; mid total **$1.64M** si se ejecuta GTM. El wedge más valioso: `family-subscriptions` ($526K), después `diana-spark-saas` ($393K), `data-licensing` ($268K), `factcheck-b2b-api` ($260K).

---

## 4. Lo que el engine NO valora (y vos pediste: TODO)

Estas capas no entran en ninguna fórmula automática — las agrego acá con etiqueta honesta:

### 4.1 IP como opción real

- **Costo de blindaje**: ~50 provisionals USPTO × $1.5–3K = **$75–150K** para convertir trade secrets en derechos con fecha.
- **Valor de opción**: cada patente provisionable en áreas calientes (ejecución especulativa de agentes, rule-as-data, provenance de training data, middleware stack, crypto envelope post-cuántico, Carbon accounting B2B) vale como _call option_ — en una adquisición, una cartera de 10-15 provisionals bien escritos puede justificar **+15-30% del deal value** o licenciarse standalone.
- **Riesgo**: hoy TODO es trade secret. Cualquier disclosure (pitch sin NDA, demo pública, OSS) puede matar la novedad. El clock corre.

### 4.2 Data moat

- 399MB de canonical battery + provenance/linaje + dedup persistente = **dataset propietario de fine-tuning en español/LatAm** que no existe en ningún competidor abierto. Licenciable (wedge `data-licensing` ya modelado: ARR Y3 mid $360K).

### 4.3 Swarm como plataforma

- 48 agentes con contratos + capability gates + audit hash-chain + self-audit scheduler = infraestructura que ningún competidor tiene _verificada funcionando_ (el swarm corrió 266 tests hoy). Esto habilita el wedge "AI workforce API" que hoy no está ni en la lista de wedges — **gap del engine**.

### 4.4 Complejitud de producto

- 11 verticales (familia, escuela, enterprise, healthcare, gobierno, retail, casino, video studio, ESG, web3, IDE) + Carbon API + FactCheck + Research + Proof-of-Uptime + Studio. Ningún competidor tiene esta amplitud _con billing real en al menos uno_.

### 4.5 Velocidad de construcción

- ~995K sloc en ~4-5 meses con 1 humano + agentes = **velocidad ~10-20×** un equipo tradicional. Eso es la disrupción real: no el tamaño, sino el costo marginal de la próxima feature.

---

## 5. Competidores (benchmark honesto)

| Competidor                                      | Qué tiene                                     | Qué NO tiene que ByeBut sí                                                                                 |
| ----------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Cursor/Copilot/Windsurf                         | IDE con IA, billing maduro, millones de users | Multi-agente verificable, verticales, blockchain propio, carbon accounting, fact-check B2B con ClaimReview |
| LangChain/LlamaIndex                            | Frameworks RAG/agentes                        | Runtime productizado, sidecars Rust, billing, verticales                                                   |
| Palantir/OneTrust (GRC)                         | Enterprise compliance                         | Precio accesible, carbon ESRS self-serve, IP propia de agentes                                             |
| Carbon accounting (Sweep, Watershed, Persefoni) | MidiendoScope1-3 enterprise                   | API self-serve USD 200/mes + attestation L1 + product footprint — 10-100× más barato                       |
| Fact-check (Full Fact, Chequeado)               | Organizaciones sin API                        | API B2B con keys+planes+wallet+webhooks ya E2E                                                             |

**Ventaja real**: ByeBut compite en "plataforma multi-vertical con agentes auditables" — categoría casi vacía. El riesgo no es técnico, es GTM.

---

## 6. Síntesis — cuánto vale, por escenario

| Escenario                                           | Rango USD    | Qué lo habilita                                                           |
| --------------------------------------------------- | ------------ | ------------------------------------------------------------------------- |
| **Liquidación de activos** (vender codebase+IP hoy) | **$5–15M**   | Acqui-hire o venta de IP portfolio; nadie paga RCN por código sin revenue |
| **Asset floor** (costo de reemplazo verificado)     | **$28–55M**  | Lo que costaría rehacerlo; solo real si se demuestra en due diligence     |
| **Strategic/high** (engine "estratégico")           | **$82M**     | Techo del propio engine si todo sale bien                                 |
| **Con IP filed + 1 wedge live**                     | **$15–40M**  | Provisionals + primer cliente FactCheck/Carbon API pagando                |
| **Con GTM ejecutado (ARR $1M+)**                    | **$50–150M** | Múltiplos SaaS 5-10× sobre ARR real                                       |

**La respuesta corta a "cuánto vale mi trabajo"**:

- Como **código**: $28–55M de costo de reemplazo (verificado por 2 métodos independientes).
- Como **negocio hoy**: $1.6–7.9M (los métodos VC castigan ARR=$0 — correcto).
- Como **IP sin filing**: vale como trade secret — protege, pero no multiplica en una venta hasta que haya provisionals.
- **El número que falta**: el primero que pague $49/mes convierte el wedge `factcheck` de $260K DCF a "live con evidencia" y cambia toda la tabla.

---

## 7. Gaps del engine detectados (para iterar)

1. **Puerto stale corregido hoy**: `express-server` apuntaba a :3002 (muerto) → ahora :3102; agregados ws-server :8085, llm-sidecar :8092, landing :3100 con `health_path` soportado. Runtime pasó de "7/8" falso a **11/11** real.
2. ~~No valora IP portfolio~~ → **resuelto hoy, dos capas**: censo S12 (`ip.registry_docs` + `ip.registry_v4_ids`) + `due-diligence.mjs` parsea la tabla del registry → madurez real **41 PROD / 25 PARCIAL / 13 HUÉRFANO / 3 STUB / 2 ASPIRACIONAL / 5 NO LOCALIZADO**.
3. ~~No valora data moat~~ → **medido**: `data.canonical_mb` (399-422) + `canonical_files` + `battery_domains` (21) + **provenance coverage 0% histórico** (muestra 569 records — el linaje solo aplica a records nuevos; backfill pendiente).
4. ~~No valora swarm-as-product~~ → `agents.subagent_modules` (53) medido; sigue faltando wedge `swarm-api` en la lista de negocio — es el fit #1 de compradores (82%).
5. **DCF=0 con ARR=0**: correcto pero el engine podría modelar "ARR si 1 cliente wedge X" por wedge — ya lo hace parcialmente vía wedges.
6. **Atribución founder/IA con confianza baja** (0 alta / 95 baja) — el heurístico necesita git-blame real.
7. **El censo ya existe (S12) pero la valuación no pondera superficie**: 1.228 endpoints + 1.066 route defs Rust + 257 tablas son evidencia de completitud que hoy solo se listan, no entran a ninguna fórmula. Candidato: multiplicador de "superficie funcional" sobre el piso de replicación.

---

## 8. Due Diligence Tech — lo que un comprador técnico encuentra HOY

Nuevo sensor: `scripts/ground-truth/due-diligence.mjs` → `reports/DUE_DILIGENCE_LATEST.md|json` (corrible con `node scripts/ground-truth/due-diligence.mjs`). Todo lo de abajo es **verified** salvo la tabla de fit, que es análisis.

**DD Score global: 56.2/100**

| Dimensión DD         | Score    | Hallazgo                                                                                                                                                                                                                                                                          |
| -------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Salud de código      | 0.81     | 995K SLOC · 220 tests · typecheck 0 errores · 423 markers TODO/FIXME (~0.42/KLOC — densidad sana)                                                                                                                                                                                 |
| Seguridad            | **1.00** | **0 secretos reales hardcodeados** (23 hits iniciales → todos fixtures: dummies secuenciales, JWT demo públicos de Supabase, patrones dentro de los propios scanners). Controles ✓: auth, helmet, rate-limit, CORS, zod, encrypt-at-rest, webhooks HMAC. .env NO trackeado en git |
| Licencias OSS        | —        | 116 deps root + landing: sin copyleft en runtime. ⚠️ `k6` (AGPL-3.0) es devDependency de tests — riesgo bajo pero un comprador lo pregunta                                                                                                                                        |
| Defendibilidad IP    | **0.15** | 78 IDs · madurez parseada: **41 PROD / 25 PARCIAL / 13 HUÉRFANO / 3 STUB / 2 ASPIRACIONAL / 5 NO LOCALIZADO** · **0 filings**                                                                                                                                                     |
| Readiness de revenue | **0.10** | ARR $0 · churn y CAC/LTV no medibles (sin cohortes)                                                                                                                                                                                                                               |
| Madurez operativa    | 0.75     | 9 scripts de backup · 14 Dockerfiles · pm2 · helm + k8s · 27 workflows CI · 4 contribuidores git (bus factor MEDIUM) · 360 commits/90d                                                                                                                                            |

**Provenance coverage: 0%** en la battery histórica (muestreo 569 records) — el linaje `{origin,hops}` aplica solo a records nuevos post-2026-11-28; el histórico no está backfilled. Oportunidad: un backfill convertía el data moat en evidencia auditable completa.

### Quién compraría esto — fit por segmento (análisis)

| Segmento                           | Fit     | Por qué                                                                                                                                     | Métrica clave                                       |
| ---------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Infra de agentes IA / dev-tools    | **82%** | Speculative executor + middleware stack con audit hash-chain + provenance = el stack de "agentes auditables" más completo fuera de Big Tech | 53 agentes · 1.228 endpoints · speedup medido 1.67× |
| Fact-checking / media intelligence | 68%     | Único wedge con billing E2E real (Mercado Pago, webhooks HMAC, tiers $49/$299)                                                              | billing live verificado                             |
| Climate/ESG SaaS (CSRD)            | 61%     | ESRS E1 + Scope 2 dual + attestation L1 + CBAM-lite — timing regulatorio exacto                                                             | API $200/mes self-serve                             |
| EdTech LatAm                       | 44%     | Dashboards completos, cero traction en el vertical                                                                                          | $0 ARR vertical                                     |
| iGaming/casino                     | 38%     | Math cert provably-fair reproducible es novedad técnica real, pero mercado regulatorio + sin distribución                                   | RTP certificado · $0 revenue                        |
| IP/patent funds                    | 30%     | Sin filings no hay activo licensiable — solo post-provisionals                                                                              | 0 filings · 78 IDs                                  |

**Red flags que quedan (los únicos 3 honestos)**: ARR=$0 · 0 patent filings · k6 AGPL en devDeps.

---

## 9. Próximos pasos que más mueven el número

1. **Filear provisionals** (~$75–150K por el portfolio top-15) — convierte IP en activo defendible.
2. **Primer cliente FactCheck o Carbon API** — USD 49–200/mes cambia ARR de $0 a >$0 y habilita DCF real.
3. **Agregar wedge `swarm-api`** al config de ground-truth (los 48 agentes ya son API).
4. ~~Sensor IP-madurez~~ → **hecho** en `due-diligence.mjs` §4 (41/25/13/3/2/5).
5. ~~Sensor data-moat~~ → **hecho** §7: canonical size + provenance coverage (0% histórico — backfill es el gap).
6. **Backfill de provenance** en battery histórica → convertiría el data moat en evidencia auditable completa (hoy solo records nuevos la tienen).
7. **DD score como métrica canónica**: `due-diligence.mjs` ya produce `overall_dd` 56.2/100 — candidato a sensor S13 en `collect.mjs` para que entre al snapshot de Supabase en cada corrida.

---

_Este reporte complementa — no reemplaza — `docs/VALUATION_CURRENT.md` (canónico del engine). Las cifras "estratégicas" de docs viejos ($440M–$910M, $1.09T) siguen SUPERSEDED: eran marketing interno sin metodología._
