# ByeBut - Workflow portable para agentes

Este archivo complementa `AGENTS.md`; no lo reemplaza ni establece una fuente de verdad paralela. Sirve como punto de entrada para Copilot, Kiro, Claude, Devin, Antigravity y cualquier agente que acepte instrucciones de proyecto.

## Inicio

1. Lee `AGENTS.md` y las instrucciones anidadas aplicables.
2. Confirma el estado actual en codigo, schema, manifests, tests y cambios locales. No uses un prompt, plan o fecha como prueba de que algo siga vigente.
3. Define goal, non-goals, archivos in-scope/out-of-scope, acceptance y rollback según el contrato de `AGENTS.md`.
4. Para trabajo de producto, usa `.harness/trace/contracts/ACTIVE.md` cuando corresponda. Los paths `.kiro/` dentro de `KIRO_HARNESS/` pertenecen solo a ese subproyecto.

## Ejecucion

- Corrige la causa con el cambio mínimo que cumple el pedido y preserva contratos, auth, schema y ownership.
- Usa las herramientas disponibles en la plataforma actual. Las instrucciones comunes no dependen de nombres de herramientas, slash commands, modelos o agentes específicos.
- No agregues ni reactives hooks. No asumas que un hook ejecutó una validación.
- Ejecuta el chequeo más específico disponible. Para el smoke del harness raíz: `python .harness/harness/sensors/bench.py --suite smoke`.
- No hagas commit, deploy, migraciones irreversibles ni operaciones destructivas sin autorización explícita.

## Cierre

Reporta qué quedó pendiente, qué cambió, qué validación se ejecutó y qué bloqueo sigue abierto. No declares done sin evidencia verificable.
