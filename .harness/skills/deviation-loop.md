---
name: deviation-loop
description: Procedimiento portable para diagnosticar y corregir fallos de validación o desvíos de alcance.
---

# Deviation loop

Sigue `AGENTS.md` y el contract activo. Este flujo organiza evidencia; no sustituye los criterios ni límites definidos allí.

## Registro

Cuando falle una aceptación, un test o una revisión, registra en `.harness/trace/deviations/`:

- archivo/acción y evidencia reproducible;
- causa raíz confirmada o hipótesis pendiente;
- alcance/contrato afectado;
- cambio mínimo y validación posterior.

## Resolución

1. Determina si falló el código, la prueba, el contract o una dependencia externa.
2. Aplica un cambio que pruebe la hipótesis; no apiles workarounds.
3. Ejecuta de nuevo la misma comprobación específica y cualquier gate requerido por el contract.
4. Respeta el máximo de intentos y la condición de escalamiento de `AGENTS.md`; si no se resuelve, detente y reporta el bloqueo.

No presupongas que un hook está activo o que bloqueó una acción. Los hooks del workspace están desactivados; usa evidencia del comando o del test ejecutado.
