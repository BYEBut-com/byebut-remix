# VALUATION_CURRENT — generado por ground-truth engine
> 2026-12-25T01:41:49.874Z · git `9a96d809` · corrida `2026-12-25_0d2a572b`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline
| Métrica | USD |
|---|---|
| Piso (costo de replicación, LOC wired) | **$5,287,217** (rango $3,524,811–$7,049,622) |
| Valor realizable hoy (DCF wedges) | **$1,895,828** (rango $147,643–$7,339,769) |
| Escenario seed (piso + negocio si hay GTM) | **$7,183,045** |
| ARR real medido | **$0 — medido en cero** |

## Repo (verified, disco)
- **1,190,150 líneas** en 3,979 archivos de código
- LOC por área: rust-workspace=594,128 · server-express=230,920 · frontend-next=255,391 · packages=1,205 · scripts=83,563 · contracts-solidity=1,555 · specs=19,348 · generated-apps=4,040 · crates-extra=0
- Archivos de test: 258
- Wiring: `reports/wiring-audit-2026-12-25.json`
- Runtime: 11/11 servicios UP (landing-next, express-server, rust-dev-core-gateway, rust-sidecar, rust-media-sidecar, rust-autonomous-sidecar, ws-server, rust-prediction-sidecar, rust-game-dev-sidecar, rust-sidecar-core, rust-llm-sidecar)
- Billing live: undefined (sin detalle)

## Censo de superficie (S12 — todo conteo verified)
- **Frontend**: 228 páginas (63 dashboard en 47 verticales, 45 admin, 5 IDE) · 673 componentes · 39 hooks
- **Backend**: 306 route files · ~1614 endpoints Express · 1219 route defs Rust · 291 services
- **Datos**: 127 migraciones · ~319 CREATE TABLE · canonical battery 625MB / 86 archivos
- **Agentes**: 82 módulos subagentes · 12 skills · 11 sidecars
- **Tests/deps/docs**: 258 test files · 1212 docs · 682 scripts · 436 markers TODO/FIXME

## Deuda Técnica y Riesgo (S13)
- **Score agregado**: 45/100 (severity: high)
- **DIANA score**: unavailable (http_404)
- **Debt markers**: 2522 total (TODO: 216, FIXME: 5, XXX: 4, HACK: 2)
- **SPOF risk**: 0 single points of failure — críticos: 1
- **Bus factor**: N/A — contributors en top files: N/A
- **Attack surface**: N/A/100 — endpoints públicos: 4016, external deps: 0

## Auditoría de Claims (S14)
- **Total claims**: 1447 detectados en docs/
- **Verificados**: 0 (con evidencia en <5min)
- **Claimed**: 655 (sin evidencia inmediata)
- **Superseded**: 792 (reemplazados por datos nuevos)
- **Blocked**: 0 (bloqueados por dependencias)
- **Por tipo**: revenue=792, patent=85, accuracy=12, uniqueness=0, future_feature=558

## Readiness de Verticales (S15)
- **Total verticales**: 17 evaluados
- **Score promedio**: 52/100
- **Por readiness**: production=1, beta=7, alpha=5, prototype=2, concept=2
- **Top 5**: enterprise (80pts, production) · esg (70pts, beta) · family (65pts, beta) · healthcare (65pts, beta) · government (65pts, beta)
- **Bottom 5**: real-estate (55pts, alpha) · schools (35pts, prototype) · studio (35pts, prototype) · food-service (0pts, concept) · web3 (0pts, concept)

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