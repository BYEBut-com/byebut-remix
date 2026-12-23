# VALUATION_CURRENT — generado por ground-truth engine
> 2026-12-23T23:31:57.723Z · git `ea8f46ff` · corrida `2026-12-23_2fe9e151`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline
| Métrica | USD |
|---|---|
| Piso (costo de replicación, LOC wired) | **$5,230,863** (rango $3,487,242–$6,974,484) |
| Valor realizable hoy (DCF wedges) | **$1,895,828** (rango $147,643–$7,339,769) |
| Escenario seed (piso + negocio si hay GTM) | **$7,126,691** |
| ARR real medido | **$0 — medido en cero** |

## Repo (verified, disco)
- **1,177,777 líneas** en 3,928 archivos de código
- LOC por área: rust-workspace=592,360 · server-express=227,126 · frontend-next=253,776 · packages=1,205 · scripts=78,367 · contracts-solidity=1,555 · specs=19,348 · generated-apps=4,040 · crates-extra=0
- Archivos de test: 256
- Wiring: `reports/wiring-audit-2026-12-23.json`
- Runtime: 8/11 servicios UP (express-server, rust-dev-core-gateway, rust-sidecar, rust-media-sidecar, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar, rust-sidecar-core)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)
- **Frontend**: 226 páginas (62 dashboard en 46 verticales, 44 admin, 5 IDE) · 667 componentes · 39 hooks
- **Backend**: 301 route files · ~1601 endpoints Express · 1217 route defs Rust · 278 services
- **Datos**: 125 migraciones · ~317 CREATE TABLE · canonical battery 588MB / 86 archivos
- **Agentes**: 81 módulos subagentes · 12 skills · 11 sidecars
- **Tests/deps/docs**: 256 test files · 1205 docs · 640 scripts · 427 markers TODO/FIXME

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