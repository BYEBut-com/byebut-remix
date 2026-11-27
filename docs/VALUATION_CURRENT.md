# VALUATION_CURRENT — generado por ground-truth engine

> 2026-11-27T03:05:37.433Z · git `3cc2e4a3` · corrida `2026-11-27_v3cjms`
> **Regla**: solo métricas `verified` entran a las fórmulas. Todo lo demás está etiquetado.

## Headline

| Métrica                                    | USD                                          |
| ------------------------------------------ | -------------------------------------------- |
| Piso (costo de replicación, LOC wired)     | **$4,495,608** (rango $2,997,072–$5,994,144) |
| Valor realizable hoy (DCF wedges)          | **$1,636,050** (rango $147,643–$6,342,269)   |
| Escenario seed (piso + negocio si hay GTM) | **$6,131,658**                               |
| ARR real medido                            | **$0 — medido en cero**                      |

## Repo (verified, disco)

- **999,024 líneas** en 3,631 archivos de código
- LOC por área: rust-workspace=501,341 · server-express=195,669 · frontend-next=228,312 · packages=1,076 · scripts=47,806 · contracts-solidity=1,555 · specs=19,334 · generated-apps=3,931 · crates-extra=0
- Archivos de test: 224
- Wiring: `reports/wiring-audit-agent-clean.json`
- Runtime: 6/8 servicios UP (rust-dev-core-gateway, rust-sidecar, rust-media-sidecar, rust-autonomous-sidecar, rust-prediction-sidecar, rust-game-dev-sidecar)
- Billing live: undefined (sin detalle)

## Wedges (escenarios DCF — NO son forecasts)

| Wedge                | Estado    | DCF mid USD | Nota                                                                             |
| -------------------- | --------- | ----------- | -------------------------------------------------------------------------------- |
| factcheck-b2b-api    | candidate | $259,778    | pipeline verificado + billing implementado; falta GTM                            |
| diana-spark-saas     | candidate | $393,167    | detectar+reparar ya existe; falta wrapper SaaS y auth por repo                   |
| family-subscriptions | candidate | $526,556    | pricing SSOT listo; falta conversión real y retención medida                     |
| cca-license          | live      | $87,442     | checkout real por MercadoPago; escala limitada por audiencia                     |
| bye-token            | blocked   | $0          | launch gate: 4 bloqueos legales sin resolver — valor especulativo, no operativo  |
| usage-based-api      | candidate | $100,774    | auto: API usage-based billing — pricing SSOT + endpoints Express verificados     |
| data-licensing       | candidate | $268,333    | auto: licenciamiento de datos/IP — novelty_delta del patent-forge como evidencia |

## Confianza

- Código: 0.9 · Wiring: 0.8 · Runtime: 0.95 · Negocio: 0.5
- **Overall: 0.55**

## Qué NO entra a la cuenta

- "Patent Pending" sin filing receipt → claimed
- Token $BYE → blocked (launch gate legal)
- ~7.3K ítems Rust huérfanos + código en `_attic/` → excluidos del wired_loc
- Cualquier cifra de docs viejos ($1.09T, $12B, $440M–$910M) → SUPERSEDED

_Generado por `scripts/ground-truth/collect.mjs`. Regenerar: `npm run ground-truth`._
