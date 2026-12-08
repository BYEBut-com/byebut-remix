# VALUATION_CURRENT — generado por ground-truth engine

> 2026-12-08T18:26:06.857Z · git `74a850d9` · corrida `2026-12-08_c293d977`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline

| Métrica                                    | USD                                          |
| ------------------------------------------ | -------------------------------------------- |
| Piso (costo de replicación, LOC wired)     | **$4,615,034** (rango $3,076,689–$6,153,378) |
| Valor realizable hoy (DCF wedges)          | **$1,895,828** (rango $147,643–$7,339,769)   |
| Escenario seed (piso + negocio si hay GTM) | **$6,510,862**                               |
| ARR real medido                            | **$0 — medido en cero**                      |

## Repo (verified, disco)

- **1,059,072 líneas** en 3,602 archivos de código
- LOC por área: rust-workspace=547,925 · server-express=201,926 · frontend-next=218,273 · packages=1,205 · scripts=64,800 · contracts-solidity=1,555 · specs=19,348 · generated-apps=4,040 · crates-extra=0
- Archivos de test: 233
- Wiring: `reports/wiring-audit-fresh-check.json`
- Runtime: 11/11 servicios UP (landing-next, express-server, rust-dev-core-gateway, rust-sidecar, rust-media-sidecar, rust-autonomous-sidecar, ws-server, rust-prediction-sidecar, rust-game-dev-sidecar, rust-sidecar-core, rust-llm-sidecar)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)

- **Frontend**: 196 páginas (56 dashboard en 40 verticales, 35 admin, 4 IDE) · 619 componentes · 38 hooks
- **Backend**: 268 route files · ~1423 endpoints Express · 1129 route defs Rust · 234 services
- **Datos**: 101 migraciones · ~281 CREATE TABLE · canonical battery 453MB / 72 archivos
- **Agentes**: 61 módulos subagentes · 9 skills · 11 sidecars
- **Tests/deps/docs**: 233 test files · 1063 docs · 531 scripts · 402 markers TODO/FIXME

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
