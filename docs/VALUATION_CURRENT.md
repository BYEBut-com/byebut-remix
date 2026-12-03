# VALUATION_CURRENT — generado por ground-truth engine

> 2026-12-03T11:22:32.312Z · git `8e9a79c5` · corrida `2026-12-03_e63ed4b7`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline

| Métrica                                    | USD                                          |
| ------------------------------------------ | -------------------------------------------- |
| Piso (costo de replicación, LOC wired)     | **$4,570,259** (rango $3,046,839–$6,093,678) |
| Valor realizable hoy (DCF wedges)          | **$1,895,828** (rango $147,643–$7,339,769)   |
| Escenario seed (piso + negocio si hay GTM) | **$6,466,087**                               |
| ARR real medido                            | **$0 — medido en cero**                      |

## Repo (verified, disco)

- **1,015,613 líneas** en 3,477 archivos de código
- LOC por área: rust-workspace=532,109 · server-express=192,754 · frontend-next=211,662 · packages=1,111 · scripts=53,138 · contracts-solidity=1,555 · specs=19,348 · generated-apps=3,936 · crates-extra=0
- Archivos de test: 220
- Wiring: `reports/wiring-audit-agent-clean.json`
- Runtime: 9/11 servicios UP (landing-next, express-server, rust-dev-core-gateway, rust-sidecar, rust-media-sidecar, ws-server, rust-prediction-sidecar, rust-game-dev-sidecar, rust-llm-sidecar)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)

- **Frontend**: 187 páginas (51 dashboard en 37 verticales, 33 admin, 4 IDE) · 614 componentes · 38 hooks
- **Backend**: 250 route files · ~1339 endpoints Express · 1089 route defs Rust · 221 services
- **Datos**: 92 migraciones · ~273 CREATE TABLE · canonical battery 677MB / 62 archivos
- **Agentes**: 57 módulos subagentes · 9 skills · 11 sidecars
- **Tests/deps/docs**: 220 test files · 1026 docs · 395 scripts · 397 markers TODO/FIXME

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
