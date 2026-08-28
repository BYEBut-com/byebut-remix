---
inclusion: always
---

# Contrato de trabajo del agente

## Regla 0

Sin ` .kiro/trace/contracts/ACTIVE.md ` no hay writes de código de producto. Solo se permiten writes al contract, al decision log, o a tests de harness.

## Forma del contract

Usá el skill `task-contract`. Campos mínimos: goal, non-goals, in-scope files, out-of-scope, acceptance, benches, max-loops=3, reviewer=otro agente.

## Feedback loop cuando te desviás

1. Detectar (sensor, bench fail, reviewer, o humano).
2. Escribir `.kiro/trace/deviations/<id>.md` con: dónde, qué hiciste, por qué era desvío, corrección propuesta.
3. Revertir o parchear solo lo desviado.
4. Re-correr benches del contract.
5. Si a la 3ra falla: STOP. Pedir humano. No “seguir intentando” inventando arquitectura.

## Decision log

Toda elección no obvia (lib, schema, copy, enforcement, claim) va a `.kiro/trace/decisions/`.
Formato: contexto, opciones, decisión, por qué, qué se descartó, cómo se revierte.

## Presupuesto de cambio

Default: ≤12 archivos de producto por contract. Si necesitás más, el contract lo justifica o se parte la tarea.
