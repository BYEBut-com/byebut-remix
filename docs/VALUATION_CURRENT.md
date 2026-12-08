# VALUATION_CURRENT — generado por ground-truth engine

> 2026-12-08T09:55:32.909Z · git `f42f0ebb` · corrida `2026-12-08_09d59ec6`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline

| Métrica                                    | USD                                          |
| ------------------------------------------ | -------------------------------------------- |
| Piso (costo de replicación, LOC wired)     | **$4,589,933** (rango $3,059,955–$6,119,910) |
| Valor realizable hoy (DCF wedges)          | **$1,895,828** (rango $147,643–$7,339,769)   |
| Escenario seed (piso + negocio si hay GTM) | **$6,485,761**                               |
| ARR real medido                            | **$0 — medido en cero**                      |

## Repo (verified, disco)

- **1,053,311 líneas** en 3,596 archivos de código
- LOC por área: rust-workspace=547,583 · server-express=199,516 · frontend-next=215,911 · packages=1,205 · scripts=64,153 · contracts-solidity=1,555 · specs=19,348 · generated-apps=4,040 · crates-extra=0
- Archivos de test: 231
- Wiring: `reports/wiring-audit-fresh-check.json`
- Runtime: 11/11 servicios UP (landing-next, express-server, rust-dev-core-gateway, rust-sidecar, rust-media-sidecar, rust-autonomous-sidecar, ws-server, rust-prediction-sidecar, rust-game-dev-sidecar, rust-sidecar-core, rust-llm-sidecar)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)

- **Frontend**: 196 páginas (56 dashboard en 40 verticales, 35 admin, 4 IDE) · 617 componentes · 38 hooks
- **Backend**: 267 route files · ~1403 endpoints Express · 1128 route defs Rust · 231 services
- **Datos**: 100 migraciones · ~278 CREATE TABLE · canonical battery 1070MB / 68 archivos
- **Agentes**: 61 módulos subagentes · 9 skills · 11 sidecars
- **Tests/deps/docs**: 231 test files · 1062 docs · 527 scripts · 402 markers TODO/FIXME

## Wedges (escenarios DCF — NO son forecasts)

| Wedge                | Estado    | DCF mid USD | Nota                                                                                                                                                                                |
| -------------------- | --------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| motor-tasacion-api   | candidate | $259,778    | API B2B live: /api/v1/tasacion (4 endpoints allowlist :8087) + landing /tasacion + keys self-service /tasacion-keys + accuracy medido publicado; pipeline verificado E2E, falta GTM |
| factcheck-b2b-api    | candidate | $259,778    | pipeline verificado + billing implementado; falta GTM                                                                                                                               |
| diana-spark-saas     | candidate | $393,167    | detectar+reparar ya existe; falta wrapper SaaS y auth por repo                                                                                                                      |
| family-subscriptions | candidate | $526,556    | pricing SSOT listo; falta conversión real y retención medida                                                                                                                        |
| cca-license          | live      | $87,442     | checkout real por MercadoPago; escala limitada por audiencia                                                                                                                        |
| bye-token            | blocked   | $0          | launch gate: 4 bloqueos legales sin resolver — valor especulativo, no operativo                                                                                                     |
| usage-based-api      | candidate | $100,774    | auto: API usage-based billing — pricing SSOT + endpoints Express verificados                                                                                                        |
| data-licensing       | candidate | $268,333    | auto: licenciamiento de datos/IP — novelty_delta del patent-forge como evidencia                                                                                                    |

## Confianza

- Código: 0.9 · Wiring: 0.8 · Runtime: 0.95 · Negocio: 0.5
- **Overall: 0.55**

## Qué NO entra a la cuenta

- "Patent Pending" sin filing receipt → claimed
- Token $BYE → blocked (launch gate legal)
- ~7.3K ítems Rust huérfanos + código en `_attic/` → excluidos del wired_loc
- Cualquier cifra de docs viejos ($1.09T, $12B, $440M–$910M) → SUPERSEDED

_Generado por `scripts/ground-truth/collect.mjs`. Regenerar: `npm run ground-truth`._
