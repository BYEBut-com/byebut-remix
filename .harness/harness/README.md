# Harness de ByeBut

`AGENTS.md` es la política común del monorepo. Este directorio contiene sensores y plantillas auxiliares; no define un segundo stack ni activa hooks por sí mismo.

## Estructura actual

- `.harness/steering/`: orientación de stack y producto, subordinada al código y a `AGENTS.md`.
- `.harness/skills/`: workflows Markdown de apoyo; no asumas que el runtime de una plataforma los descubre automáticamente.
- `.harness/harness/sensors/`: scripts de validación y contexto.
- `.harness/harness/templates/`: plantillas de contract, decision, deviation y prompt portable.
- `.harness/trace/`: contracts, decisions, deviations y estado local del harness.
- `.harness/hooks/`: configuraciones históricas, explícitamente desactivadas.

`KIRO_HARNESS/.kiro/` es un subproyecto aislado. Sus agentes, skills, hooks y trace solo aplican al abrir esa carpeta como workspace; no son rutas de la raíz.

## Validación

Ejecuta el smoke desde la raíz del repo:

```powershell
python .harness/harness/sensors/bench.py --suite smoke
```

El smoke verifica Git, sensores, hooks desactivados y estructura de trace. No requiere ni instala un runner de hooks.

## Contrato de tarea

Cuando `AGENTS.md` requiera un contract para la tarea, copia la plantilla:

```powershell
Copy-Item .harness\harness\templates\CONTRACT.md .harness\trace\contracts\ACTIVE.md
```

Al cerrar, sigue el workflow de `AGENTS.md` y registra evidencia. No hagas commit automáticamente.

## Hooks y herramientas globales

No agregues ni reactives hooks por defecto. Para usarlos hace falta un runtime que los cargue, una necesidad concreta y autorización explícita. Las configuraciones MCP, extensiones y permisos del perfil de usuario están fuera del alcance del harness del repo.
