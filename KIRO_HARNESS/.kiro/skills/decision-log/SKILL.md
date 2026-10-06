---
name: decision-log
description: Registrar decisiones tecnicas o de producto con contexto, opciones, por que, y como revertir. Usar al elegir lib, schema, copy, claim, enforcement o al cerrar una tarea.
---

# Decision log

Escribí `.kiro/trace/decisions/<contract-id>.md`. Una decisión no obvia por archivo, o un archivo por contract si fueron pocas y cohesivas.

## Plantilla

```markdown
# DECISION <id>

- date: <ISO>
- contract: <id>
- status: accepted

## Context

Qué problema había. Qué constraint (tech.md, honesty, tiempo).

## Options

1. ...
2. ...
3. ...

## Decision

La opción elegida, en una frase.

## Why

Criterio (riesgo, tiempo, honestidad de claim, reversibilidad). No “porque sí”.

## Discarded

Qué no se eligió y por qué. Esto evita que el próximo agente reabra el debate.

## Revert

Cómo se deshace (archivos, flag, migrate).
```

Sin este archivo la tarea no se cierra. El sensor de Stop lo va a gritar.
