# Architecture Decision Records (ADRs)

Decisiones de arquitectura de ByeBut, una por archivo, ~15 líneas cada una:
contexto → decisión → consecuencias. Sirven para que cualquier agente (o humano)
entienda el *por qué* antes de "optimizar" y deshacer una regla de negocio.

## Reglas

- Inmutables: si una decisión cambia, se crea un ADR nuevo que la supersede
  (`Supersedes: NNNN` en el header), no se edita el viejo.
- Numeración secuencial `NNNN-titulo-corto.md`, nunca se reutiliza un número.
- Si una sección de `AGENTS.md` o `docs/` contradice un ADR, gana el ADR más
  reciente y se corrige el doc que quedó viejo.

## Índice

| ADR | Decisión |
| --- | --- |
| [0001](0001-request-correlation-headers.md) | Headers de correlación unificados (`x-correlation-id` + `x-request-id`) |
| [0002](0002-public-vs-admin-internal-boundary.md) | Frontera `/dashboard/*` público vs `/admin/internal/*` |
