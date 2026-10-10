---
inclusion: always
---

# Honestidad de claims + anti scope-creep

La auditoría 6 Ago 2026 marcó honestidad 2/10 por claims que el código no respalda. Eso no se repite.

## Claims bloqueadas salvo evidencia en contract

| Claim                                               | Solo permitido si                               |
| --------------------------------------------------- | ----------------------------------------------- |
| E2E encryption “completo / en features principales” | Test + archivo citados, feature flag ON en prod |
| LocalFirst “listo / shipped”                        | Flujo core funciona offline con test            |
| Device Agent Rust production                        | Decisión humana explícita + binario shipped     |
| “Usado por N familias / empresas”                   | Número real, fuente                             |
| Compliance GDPR/LPDP “certificado”                  | Documento legal vigente, no un markdown interno |
| Token / miner / $BYE “rendimiento / ganancia”       | Disclaimers legales publicados                  |

Si no hay evidencia, el copy dice el estado real: “en desarrollo”, “experimental”, “parcial”.

## Scope archivado (no implementar “de paso”)

Hospital, Ceibal, Escuela-como-core-histórico, Gobierno, ESG/carbon-as-core, multi-segmento pre-2026-08-06.

Excepción: el humano lo pide en el contract, con non-goals explícitos.

## Sensor

La skill `claim-guard` y `claim_scan.py` permiten revisar manualmente landings/README/T&C con keywords de claim. El hook PreToolUse está desactivado en este workspace, así que estos archivos no garantizan un aviso automático antes de un write. El agente debe bajar el claim o citar evidencia en el contract.
