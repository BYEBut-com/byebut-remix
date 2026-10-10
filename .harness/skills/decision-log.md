---
name: decision-log
description: Registrar decisiones y evidencia al cerrar un contract o documentar un bloqueo.
---

# Decision log

Sigue `AGENTS.md` y el contract aplicable. Usa `.harness/trace/decisions/` para decisiones del monorepo y `.harness/trace/contracts/` para contracts; no mezcles esos registros con el harness aislado de Kiro.

## Contenido

Incluye fecha, contract relacionado, estado, decisión, alternativas relevantes, motivo, acceptance con evidencia, validaciones ejecutadas, alcance respetado y pendientes reales. Para bloqueos, identifica la acción humana o dependencia necesaria.

Registra hechos verificables; no afirmes PASS si una prueba falló o no se ejecutó. No incluyas secretos ni PII.

No hagas commit automáticamente. Si el usuario pidió un commit, sigue el procedimiento de `AGENTS.md` y confirma que el diff no incluye cambios ajenos.
