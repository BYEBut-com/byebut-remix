# VALUATION_CURRENT — generado por ground-truth engine

> 2026-12-09T12:31:55.907Z · git `b45c9a1a` · corrida `2026-12-09_545c3385`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline

| Métrica                                    | USD                                          |
| ------------------------------------------ | -------------------------------------------- |
| Piso (costo de replicación, LOC wired)     | **$4,723,340** (rango $3,148,893–$6,297,786) |
| Valor realizable hoy (DCF wedges)          | **$1,895,828** (rango $147,643–$7,339,769)   |
| Escenario seed (piso + negocio si hay GTM) | **$6,619,168**                               |
| ARR real medido                            | **$0 — medido en cero**                      |

## Repo (verified, disco)

- **1,083,926 líneas** en 3,662 archivos de código
- LOC por área: rust-workspace=557,206 · server-express=206,436 · frontend-next=227,752 · packages=1,205 · scripts=66,384 · contracts-solidity=1,555 · specs=19,348 · generated-apps=4,040 · crates-extra=0
- Archivos de test: 237
- Wiring: `reports/wiring-audit-fresh-check.json`
- Runtime: 10/11 servicios UP (landing-next, express-server, rust-dev-core-gateway, rust-sidecar, rust-media-sidecar, ws-server, rust-prediction-sidecar, rust-game-dev-sidecar, rust-sidecar-core, rust-llm-sidecar)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)

- **Frontend**: 198 páginas (57 dashboard en 41 verticales, 35 admin, 4 IDE) · 633 componentes · 38 hooks
- **Backend**: 274 route files · ~1450 endpoints Express · 1140 route defs Rust · 245 services
- **Datos**: 105 migraciones · ~286 CREATE TABLE · canonical battery 497MB / 75 archivos
- **Agentes**: 65 módulos subagentes · 9 skills · 11 sidecars
- **Tests/deps/docs**: 237 test files · 1090 docs · 537 scripts · 409 markers TODO/FIXME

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
