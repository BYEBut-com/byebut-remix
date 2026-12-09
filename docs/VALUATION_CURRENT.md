# VALUATION_CURRENT — generado por ground-truth engine
> 2026-12-09T19:55:59.524Z · git `f1d47a5b` · corrida `2026-12-09_fdc03da3`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline
| Métrica | USD |
|---|---|
| Piso (costo de replicación, LOC wired) | **$4,749,296** (rango $3,166,197–$6,332,394) |
| Valor realizable hoy (DCF wedges) | **$1,895,828** (rango $147,643–$7,339,769) |
| Escenario seed (piso + negocio si hay GTM) | **$6,645,124** |
| ARR real medido | **$0 — medido en cero** |

## Repo (verified, disco)
- **1,089,882 líneas** en 3,676 archivos de código
- LOC por área: rust-workspace=558,230 · server-express=207,352 · frontend-next=230,244 · packages=1,205 · scripts=67,908 · contracts-solidity=1,555 · specs=19,348 · generated-apps=4,040 · crates-extra=0
- Archivos de test: 237
- Wiring: `reports/wiring-audit-fresh-check.json`
- Runtime: 9/11 servicios UP (landing-next, express-server, rust-sidecar, rust-media-sidecar, rust-autonomous-sidecar, ws-server, rust-prediction-sidecar, rust-game-dev-sidecar, rust-sidecar-core)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)
- **Frontend**: 198 páginas (57 dashboard en 41 verticales, 35 admin, 4 IDE) · 634 componentes · 38 hooks
- **Backend**: 277 route files · ~1462 endpoints Express · 1141 route defs Rust · 245 services
- **Datos**: 108 migraciones · ~290 CREATE TABLE · canonical battery 505MB / 75 archivos
- **Agentes**: 65 módulos subagentes · 9 skills · 11 sidecars
- **Tests/deps/docs**: 237 test files · 1094 docs · 551 scripts · 409 markers TODO/FIXME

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