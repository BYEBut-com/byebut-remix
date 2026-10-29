---
inclusion: always
---

# Tech stack vigente

Fuente de verdad: código + este archivo. Docs viejos mienten. Validá en repo antes de citar una lib.

## App / backend web

- Auth: Supabase nativo. next-auth NO existe. No lo reintroduzcas.
- Drizzle: ELIMINADO. No lo reintroduzcas.
- Frontend: el que esté en el repo (Next o el stack actual). No migres framework “de paso”.
- Arquitectura: híbrida cloud-first + Device Agent opcional.

## Swarm runtime (sidecar Rust)

6 agentes, no 7. Harness ≠ agente nuevo.

- Curfew, Sentiment, CO₂, Security, Learning, Relay
- Dispatch SIEMPRE pasa por `swarm-harness::SwarmHarness::before_dispatch`
- Default AutonomyLevel familias = Shadow. Full solo opt-in
- Relay/swarm nunca ve payload/ciphertext. Solo metadatos de sobre
- Learning clamp ±5%. Si se pasa: RevertLearning, no “confiar más”
- Pack: `artifacts/SWARM_HARNESS/`

## Device Agent

| Componente          | Estado                | Regla                                    |
| ------------------- | --------------------- | ---------------------------------------- |
| Python Device Agent | PRODUCTION            | Único agent que se trata como shipped    |
| Rust Device Agent   | FUTURE / EXPERIMENTAL | No lo vendás ni lo uses como default     |
| Rust Sidecar        | Backend service       | No confundir con el agent de dispositivo |

Principios del agent (cualquier lenguaje):

- Un binario/servicio principal
- Elevación solo en instalación
- Enforcement reversible / desinstalación limpia
- Estado local cifrado
- Comunicación autenticada y firmada
- Sin anti-tampering agresivo estilo malware en v1

## Privacidad / crypto en tránsito

- LocalFirst y E2E son **estados de implementación**, no slogans.
- Si tocás sync / crypto / datos de menores: skill `claim-guard` + steering `honesty-and-scope.md`.
- No loguear PII de menores. No mandar actividad de menores al cloud sin opt-in del titular.

## Cambios de infra

Prohibido “de paso”: nuevo ORM, nuevo auth, nuevo monorepo, nuevo agent runtime. Eso es un contract aparte, aprobado por humano.
