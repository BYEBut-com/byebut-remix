# VALUATION_CURRENT — generado por ground-truth engine
> 2026-11-18T07:25:56.792Z · git `2b3628d6` · corrida `2026-11-18_vbpdxu`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline
| Métrica | USD |
|---|---|
| Piso (costo de replicación, LOC wired) | **$3,986,852** (rango $2,657,901–$5,315,802) |
| Valor realizable hoy (DCF wedges) | **$1,266,943** (rango $0–$5,677,876) |
| Escenario seed (piso + negocio si hay GTM) | **$5,253,795** |
| ARR real medido | **$0 — medido en cero** |

## Repo (verified, disco)
- **916,086 líneas** en 3,550 archivos de código
- LOC por área: rust-workspace=461,937 · server-express=175,125 · frontend-next=210,349 · packages=1,076 · scripts=43,777 · contracts-solidity=1,555 · specs=18,336 · generated-apps=3,931 · crates-extra=0
- Archivos de test: 224
- Wiring: `reports/wiring-audit-2026-11-18.json`
- Runtime: 8/8 servicios UP (express-server, rust-dev-core-gateway, rust-sidecar, rust-media-sidecar, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar, rust-sidecar-core)
- Billing live: undefined (sin detalle)

## Wedges (escenarios DCF — NO son forecasts)
| Wedge | Estado | DCF mid USD | Nota |
|---|---|---|---|
| factcheck-b2b-api | candidate | $259,778 | pipeline verificado + billing implementado; falta GTM |
| diana-spark-saas | candidate | $393,167 | detectar+reparar ya existe; falta wrapper SaaS y auth por repo |
| family-subscriptions | candidate | $526,556 | pricing SSOT listo; falta conversión real y retención medida |
| cca-license | live | $87,442 | checkout real por MercadoPago; escala limitada por audiencia |
| bye-token | blocked | $0 | launch gate: 4 bloqueos legales sin resolver — valor especulativo, no operativo |

## Confianza
- Código: 0.9 · Wiring: 0.8 · Runtime: 0.95 · Negocio: 0.5
- **Overall: 0.55**

## Qué NO entra a la cuenta
- "Patent Pending" sin filing receipt → claimed
- Token $BYE → blocked (launch gate legal)
- ~7.3K ítems Rust huérfanos + código en `_attic/` → excluidos del wired_loc
- Cualquier cifra de docs viejos ($1.09T, $12B, $440M–$910M) → SUPERSEDED

*Generado por `scripts/ground-truth/collect.mjs`. Regenerar: `npm run ground-truth`.*