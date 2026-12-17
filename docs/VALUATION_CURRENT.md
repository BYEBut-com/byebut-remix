# VALUATION_CURRENT — generado por ground-truth engine
> 2026-12-17T03:22:28.153Z · git `2386f8e2` · corrida `2026-12-17_ef127493`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline
| Métrica | USD |
|---|---|
| Piso (costo de replicación, LOC wired) | **$4,930,641** (rango $3,287,094–$6,574,188) |
| Valor realizable hoy (DCF wedges) | **$1,895,828** (rango $147,643–$7,339,769) |
| Escenario seed (piso + negocio si hay GTM) | **$6,826,469** |
| ARR real medido | **$0 — medido en cero** |

## Repo (verified, disco)
- **1,131,498 líneas** en 3,810 archivos de código
- LOC por área: rust-workspace=579,418 · server-express=216,984 · frontend-next=235,412 · packages=1,205 · scripts=73,536 · contracts-solidity=1,555 · specs=19,348 · generated-apps=4,040 · crates-extra=0
- Archivos de test: 248
- Wiring: `reports/wiring-audit-fresh-check.json`
- Runtime: 9/11 servicios UP (landing-next, express-server, rust-sidecar, rust-media-sidecar, rust-autonomous-sidecar, ws-server, rust-prediction-sidecar, rust-game-dev-sidecar, rust-llm-sidecar)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)
- **Frontend**: 210 páginas (58 dashboard en 42 verticales, 40 admin, 4 IDE) · 651 componentes · 38 hooks
- **Backend**: 289 route files · ~1514 endpoints Express · 1206 route defs Rust · 261 services
- **Datos**: 113 migraciones · ~298 CREATE TABLE · canonical battery 675MB / 75 archivos
- **Agentes**: 72 módulos subagentes · 10 skills · 11 sidecars
- **Tests/deps/docs**: 248 test files · 1148 docs · 601 scripts · 424 markers TODO/FIXME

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