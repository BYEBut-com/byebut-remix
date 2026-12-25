# Programa de Completitud — Motor de Estado de Programa

> Creado: 2026-12-25. Spec del sistema que responde *"¿qué % de la
> aplicación funciona de punta a punta y qué falta?"* — distinto del
> Compass (dirección estratégica) y la Escuadra (conformidad
> código↔contratos↔docs). Acá se mide **cobertura de producto contra
> evidencia viva**: journeys/verticales × probes.

## Principio

**El modelo es canónico, la evidencia es viva.** `.harness/program.json`
declara qué tiene que funcionar (items + probes); el engine evalúa cada
probe contra disco/red en cada sweep y produce scores 0-100. Read-only:
mide y reporta, no actúa (las acciones son territorio del Compass).

Regla de honestidad (heredada Compass/Square): probe que no puede
evaluarse (timeout, archivo de config ausente) → `status:'unknown'`,
excluido del score — nunca se penaliza ni se inventa.

## Modelo (`.harness/program.json`)

```text
sections[]  → { id, label, weight, items[] }
items[]     → { id, label, probes[], meta? }
probes[]    → { type, ... }
```

Tipos de probe (v1):

| type   | params                        | pass si                                  |
| ------ | ----------------------------- | ---------------------------------------- |
| `http` | `url`, `expect` (default 200) | GET responde ese status en ≤5s           |
| `file` | `path`                        | el archivo existe relativo al repo root  |
| `legal`| `vertical`                    | status del vertical en legal-gate.json ∈ {covered, exempt} |

Score: item = probes_ok / probes_evaluados · sección = media ponderada
por `weight` de items · programa = media ponderada de secciones.

Secciones v1: `platform` (0.30: 11 sidecars + web + docs),
`public` (0.15: landing/pricing/auth), `verticals` (0.55: 21 verticales
de legal-gate con dashboard page + legal gate).

## Engine (patrón compass/square)

```text
server/services/program/
  types.ts   → contratos (ProgramState, SectionResult, ProbeResult)
  engine.ts  → runSweep: carga program.json → evalúa probes → scores
               → persiste .agents/data/program/state-latest.json + history.jsonl
server/routes/program.ts → GET /api/v1/program/state · /model
                             (auth dual: admin JWT o x-sidecar-key)
```

Endpoints:

```
GET /api/v1/program/state  → ProgramState completo (o sweep si >60s stale)
GET /api/v1/program/model  → program.json crudo (para debugging/UI)
```

## Roadmap

- v1: coverage matrix platform+public+verticals (este spec).
- v2: journeys por vertical (pasos con evidencia funcional, no solo
  existencia de página) — requiere probes de flujo autenticado.
- v3: panel en `/ide` o `admin/internal` con gráficos live (el sweep
  corre on-demand; el panel pollea /state cada N s).
