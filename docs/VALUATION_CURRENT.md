# VALUATION_CURRENT — generado por ground-truth engine
> 2026-12-11T10:08:45.383Z · git `127c01d5` · corrida `2026-12-11_e8529894`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline
| Métrica | USD |
|---|---|
| Piso (costo de replicación, LOC wired) | **$4,810,487** (rango $3,206,991–$6,413,982) |
| Valor realizable hoy (DCF wedges) | **$1,895,828** (rango $147,643–$7,339,769) |
| Escenario seed (piso + negocio si hay GTM) | **$6,706,315** |
| ARR real medido | **$0 — medido en cero** |

## Repo (verified, disco)
- **1,103,925 líneas** en 3,730 archivos de código
- LOC por área: rust-workspace=561,633 · server-express=213,157 · frontend-next=233,159 · packages=1,205 · scripts=69,828 · contracts-solidity=1,555 · specs=19,348 · generated-apps=4,040 · crates-extra=0
- Archivos de test: 242
- Wiring: `reports/wiring-audit-fresh-check.json`
- Runtime: 11/11 servicios UP (landing-next, express-server, rust-dev-core-gateway, rust-sidecar, rust-media-sidecar, rust-autonomous-sidecar, ws-server, rust-prediction-sidecar, rust-game-dev-sidecar, rust-sidecar-core, rust-llm-sidecar)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)
- **Frontend**: 204 páginas (57 dashboard en 41 verticales, 37 admin, 4 IDE) · 644 componentes · 38 hooks
- **Backend**: 284 route files · ~1488 endpoints Express · 1147 route defs Rust · 254 services
- **Datos**: 110 migraciones · ~297 CREATE TABLE · canonical battery 583MB / 75 archivos
- **Agentes**: 66 módulos subagentes · 9 skills · 11 sidecars
- **Tests/deps/docs**: 242 test files · 1121 docs · 569 scripts · 415 markers TODO/FIXME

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