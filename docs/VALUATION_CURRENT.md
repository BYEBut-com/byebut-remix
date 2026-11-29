# VALUATION_CURRENT — generado por ground-truth engine

> 2026-11-28T22:50:25.610Z · git `f8572f89` · corrida `2026-11-28_ks1mjv`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline

| Métrica                                    | USD                                          |
| ------------------------------------------ | -------------------------------------------- |
| Piso (costo de replicación, LOC wired)     | **$4,500,500** (rango $3,000,333–$6,000,666) |
| Valor realizable hoy (DCF wedges)          | **$1,636,050** (rango $147,643–$6,342,269)   |
| Escenario seed (piso + negocio si hay GTM) | **$6,136,550**                               |
| ARR real medido                            | **$0 — medido en cero**                      |

## Repo (verified, disco)

- **1,000,111 líneas** en 3,457 archivos de código
- LOC por área: rust-workspace=525,357 · server-express=190,997 · frontend-next=207,946 · packages=1,111 · scripts=49,866 · contracts-solidity=1,555 · specs=19,348 · generated-apps=3,931 · crates-extra=0
- Archivos de test: 220
- Wiring: `reports/wiring-audit-agent-clean.json`
- Runtime: 9/11 servicios UP (landing-next, express-server, rust-dev-core-gateway, rust-sidecar, rust-media-sidecar, ws-server, rust-prediction-sidecar, rust-game-dev-sidecar, rust-llm-sidecar)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)

- **Frontend**: 169 páginas (35 dashboard en 22 verticales, 26 admin, 15 IDE) · 612 componentes · 41 hooks
- **Backend**: 226 route files · ~1239 endpoints Express · 1070 route defs Rust · 228 services
- **Datos**: 77 migraciones · ~260 CREATE TABLE · canonical battery 414MB / 62 archivos
- **Agentes**: 56 módulos subagentes · 9 skills · 11 sidecars
- **Tests/deps/docs**: 220 test files · 1011 docs · 369 scripts · 424 markers TODO/FIXME

## Wedges (escenarios DCF — NO son forecasts)

| Wedge                | Estado    | DCF mid USD | Nota                                                                             |
| -------------------- | --------- | ----------- | -------------------------------------------------------------------------------- |
| factcheck-b2b-api    | candidate | $259,778    | pipeline verificado + billing implementado; falta GTM                            |
| diana-spark-saas     | candidate | $393,167    | detectar+reparar ya existe; falta wrapper SaaS y auth por repo                   |
| family-subscriptions | candidate | $526,556    | pricing SSOT listo; falta conversión real y retención medida                     |
| cca-license          | live      | $87,442     | checkout real por MercadoPago; escala limitada por audiencia                     |
| bye-token            | blocked   | $0          | launch gate: 4 bloqueos legales sin resolver — valor especulativo, no operativo  |
| usage-based-api      | candidate | $100,774    | auto: API usage-based billing — pricing SSOT + endpoints Express verificados     |
| data-licensing       | candidate | $268,333    | auto: licenciamiento de datos/IP — novelty_delta del patent-forge como evidencia |

## Confianza

- Código: 0.9 · Wiring: 0.8 · Runtime: 0.95 · Negocio: 0.5
- **Overall: 0.55**

## Qué NO entra a la cuenta

- "Patent Pending" sin filing receipt → claimed
- Token $BYE → blocked (launch gate legal)
- ~7.3K ítems Rust huérfanos + código en `_attic/` → excluidos del wired_loc
- Cualquier cifra de docs viejos ($1.09T, $12B, $440M–$910M) → SUPERSEDED

_Generado por `scripts/ground-truth/collect.mjs`. Regenerar: `npm run ground-truth`._
