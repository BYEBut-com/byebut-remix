# VALUATION_CURRENT — generado por ground-truth engine
> 2026-12-16T05:40:24.147Z · git `945bf3b5` · corrida `2026-12-16_be4a9890`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline
| Métrica | USD |
|---|---|
| Piso (costo de replicación, LOC wired) | **$4,888,665** (rango $3,259,110–$6,518,220) |
| Valor realizable hoy (DCF wedges) | **$1,895,828** (rango $147,643–$7,339,769) |
| Escenario seed (piso + negocio si hay GTM) | **$6,784,493** |
| ARR real medido | **$0 — medido en cero** |

## Repo (verified, disco)
- **1,121,865 líneas** en 3,785 archivos de código
- LOC por área: rust-workspace=574,446 · server-express=215,220 · frontend-next=233,900 · packages=1,205 · scripts=72,151 · contracts-solidity=1,555 · specs=19,348 · generated-apps=4,040 · crates-extra=0
- Archivos de test: 247
- Wiring: `reports/wiring-audit-fresh-check.json`
- Runtime: 6/11 servicios UP (landing-next, express-server, rust-sidecar, rust-autonomous-sidecar, ws-server, rust-prediction-sidecar)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)
- **Frontend**: 209 páginas (58 dashboard en 42 verticales, 39 admin, 4 IDE) · 647 componentes · 38 hooks
- **Backend**: 288 route files · ~1507 endpoints Express · 1191 route defs Rust · 256 services
- **Datos**: 112 migraciones · ~298 CREATE TABLE · canonical battery 653MB / 75 archivos
- **Agentes**: 71 módulos subagentes · 9 skills · 11 sidecars
- **Tests/deps/docs**: 247 test files · 1146 docs · 587 scripts · 419 markers TODO/FIXME

## Wedges (escenarios DCF — NO son forecasts)
| Wedge | Estado | DCF mid USD | Nota |
|---|---|---|---|
| motor-tasacion-api | candidate | $259,778 | API B2B live: /api/v1/tasacion (4 endpoints allowlist :8087) + landing /tasacion + keys self-service /tasacion-keys + accuracy medido publicado; pipeline verificado E2E, falta GTM |
| factcheck-b2b-api | candidate | $259,778 | pipeline verificado + billing implementado; falta GTM |
| diana-spark-saas | candidate | $393,167 | detectar+reparar ya existe; falta wrapper SaaS y auth por repo |
| family-subscriptions | candidate | $526,556 | pricing SSOT listo; falta conversión real y retención medida |
| cca-license | live | $87,442 | checkout real por MercadoPago; escala limitada por audiencia |
| bye-token | blocked | $0 | launch gate: 4 bloqueos legales sin resolver — valor especulativo, no operativo |
| usage-based-api | candidate | $100,774 | auto: API usage-based billing — pricing SSOT + endpoints Express verificados |
| data-licensing | candidate | $268,333 | auto: licenciamiento de datos/IP — novelty_delta del patent-forge como evidencia |

## Confianza
- Código: 0.9 · Wiring: 0.8 · Runtime: 0.95 · Negocio: 0.5
- **Overall: 0.55**

## Qué NO entra a la cuenta
- "Patent Pending" sin filing receipt → claimed
- Token $BYE → blocked (launch gate legal)
- ~7.3K ítems Rust huérfanos + código en `_attic/` → excluidos del wired_loc
- Cualquier cifra de docs viejos ($1.09T, $12B, $440M–$910M) → SUPERSEDED

*Generado por `scripts/ground-truth/collect.mjs`. Regenerar: `npm run ground-truth`.*