# docs/specs — Specs de implementación

> Creado: 2026-12-25. Specs generadas por **SpecAgent** (DaVinci,
> `rust-autonomous-sidecar/src/subagents/spec_agent.rs`) o escritas a mano
> con el mismo formato.

Una spec es el plano que se implementa después — sin criterio de
verificación ejecutable, no es implementable.

## Formato

```markdown
# <título>

- **Estado**: draft | propuesta-a-verificar | aprobada
- **Modo**: spec | invent | review
- **Autor**: SpecAgent (DaVinci) — task <id> · <fecha>

## Objetivo
## Contexto y evidencia
## Diseño            ← contratos: endpoints, tablas, env vars, sidecars
## Archivos a tocar
## Criterio de verificación   ← comando/test concreto, obligatorio
## Riesgos
## Lentes            ← wiring / freshness / claims
## Fuera de alcance
## Próximos pasos
```

## Invocar al agente

```json
POST /api/v1/subagents/execute
{
  "agent_name": "SpecAgent",
  "parameters": {
    "brief": "spec para geo-sidecar PostGIS",
    "mode": "spec",
    "read_paths": ["docs/MANUALES/DATOS.md"],
    "write_paths": ["docs/specs/"],
    "write": true
  }
}
```

- `mode:"invent"` → propone capacidad nueva; exige sección "Evidencia de
  ausencia" (keywords buscadas en `.harness/facts.json`) antes de afirmar
  novedad. Estado resultante: `propuesta-a-verificar` — la novedad la
  confirma un humano, no el LLM.
- `mode:"review"` + `spec_path` → escribe la crítica en `reviews/`.
- `write:false` o `write_paths` que no cubren `docs/specs/` → devuelve el
  markdown en `result.spec_markdown` sin persistir.
- Sin LLM (:8092 caído) el documento sale como **BORRADOR** marcado —
  nunca se fabrica contenido que parezca verificado.

## Convenciones

- Nombre de archivo: `YYYY-MM-DD-<slug>.md` (reviews: `reviews/` subdir).
- Specs aprobadas que se implementan → mover a `docs/archive/` o marcar
  `Estado: implementada` con link al PR/commit.
- `mode:"invent"` con claim de novedad → verificar a mano antes de
  comprometer roadmap (el LLM puede equivocarse sobre qué existe).
