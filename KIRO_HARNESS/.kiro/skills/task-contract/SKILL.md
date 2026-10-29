---
name: task-contract
description: Crear o actualizar el contrato de una tarea de agente antes de escribir . Usar al empezar un feature, fix, refactor o cambio de copy. Incluye goal, non-goals, files in-scope, acceptance y benches.
---

# Task contract

Sin contract no hay writes de producto.

## Pasos

1. Generá un id `YYYYMMDD-HHMM-<slug>` (slug kebab, 3-5 palabras).
2. Escribí `.kiro/trace/contracts/<id>.md` con la plantilla de abajo.
3. Copiá el mismo contenido a `.kiro/trace/contracts/ACTIVE.md`.
4. Confirmá al humano el contract en 8 líneas. Esperá OK si el cambio toca claims, auth, agent o datos de menores.

## Plantilla

```markdown
# CONTRACT <id>

- created: <ISO>
- owner_agent: orchestrator|implementer
- reviewer: reviewer
- max_loops: 3
- status: active

## Goal

<una frase medible>

## Non-goals

- ...

## In-scope files

- path/a
- path/b

## Out-of-scope

- todo lo demás, en particular: Hospital, Ceibal, ESG-as-core, Rust-agent-as-prod, next-auth, Drizzle

## Acceptance

- [ ] ...
- [ ] ...

## Benches

- smoke
- <suite extra si aplica: claims | agent | web>

## Budget

- max_files: 12
- max_loops: 3

## Evidence required

- comando o test que prueba cada acceptance
```

## Reglas

- Goal medible. “Mejorar UX” no es goal. “Header de /familias muestra logo + avatar + link Blog y pasa claim-scan” sí.
- Non-goals explícitos evitan el 70% de los desvíos.
- Si el humano cambia el pedido a mitad de sesión, versioná el contract (`status: superseded`) y creá uno nuevo. No edites historia.
