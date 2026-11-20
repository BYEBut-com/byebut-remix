# VALUATION_CURRENT — generado por ground-truth engine

## Headline
| Métrica                                    | USD                                          |
| ------------------------------------------ | -------------------------------------------- |
| Piso (costo de replicación, LOC wired)     | **$4,125,110** (rango $2,750,073–$5,500,146) |
| Valor realizable hoy (DCF wedges)          | **$1,266,943** (rango $0–$5,677,876)         |
| Escenario seed (piso + negocio si hay GTM) | **$5,392,053**                               |
| ARR real medido                            | **$0 — medido en cero**                      |

## Repo (verified, disco)
- Wiring: `reports/wiring-audit-agent-clean.json`

## Wedges (escenarios DCF — NO son forecasts)
| Wedge                | Estado    | DCF mid USD | Nota                                                                            |
| -------------------- | --------- | ----------- | ------------------------------------------------------------------------------- |
| factcheck-b2b-api    | candidate | $259,778    | pipeline verificado + billing implementado; falta GTM                           |
| diana-spark-saas     | candidate | $393,167    | detectar+reparar ya existe; falta wrapper SaaS y auth por repo                  |
| family-subscriptions | candidate | $526,556    | pricing SSOT listo; falta conversión real y retención medida