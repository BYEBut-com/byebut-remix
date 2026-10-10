---
name: contract-workflow
description: Referencia portable para definir, validar y cerrar contracts del monorepo según AGENTS.md.
---

# Workflow de contract

`AGENTS.md` es la norma. Este documento solo resume dónde registrar un contract y cómo cerrarlo; no añade gates propios de una plataforma.

## Inicio

Para cambios de producto, aplica RAM-0 de `AGENTS.md`. El contract activo del monorepo, cuando la tarea lo requiere, vive en `.harness/trace/contracts/ACTIVE.md`. La plantilla es `.harness/harness/templates/CONTRACT.md`.

Define goal observable, non-goals, archivos in-scope/out-of-scope, acceptance verificable, validaciones y rollback. Pide aclaración solo bajo los criterios de interrupción de `AGENTS.md`; no esperes aprobación rutinaria para ejecutar un pedido claro.

## Trabajo y cierre

- Trabaja dentro del alcance acordado y valida contra código, schema y tests actuales.
- Si hay FAIL, registra causa, evidencia, fix y revalidación en `.harness/trace/deviations/`.
- Al cerrar una tarea con contract, registra decisión y evidencia en `.harness/trace/decisions/`; archiva el contract bajo `.harness/trace/contracts/archive/` según el procedimiento de `AGENTS.md`.
- No hagas commits automáticamente. No declares PASS si falta una validación requerida.

Los contratos bajo `KIRO_HARNESS/.kiro/trace/` pertenecen únicamente al subproyecto Kiro y no reemplazan los del monorepo.
