# KIRO_HARNESS - uso aislado

`KIRO_HARNESS/` es un subproyecto auxiliar. No copies su `AGENTS.md` ni su carpeta `.kiro/` sobre la raiz de ByeBut: la raiz tiene su propio `AGENTS.md`, `.harness/` y contratos.

## Como usarlo

Abre `KIRO_HARNESS/` como workspace separado solo si necesitas probar sus agentes, skills o sensores Kiro. Las rutas `.kiro/` de este directorio son relativas a ese workspace y no aplican al producto desde la raiz.

Antes de una tarea, sigue `KIRO_HARNESS/AGENTS.md`, que hereda la politica de `../AGENTS.md`. Si el trabajo afecta producto fuera de este subproyecto, trabaja desde la raiz y usa `.harness/trace/`.

## Hooks

Los archivos de `.kiro/hooks/` se conservan como configuracion local del subproyecto, pero estan explicitamente desactivados. No los actives ni instales hooks globales sin una solicitud expresa y una validacion del runtime.

## Validacion manual

Desde la carpeta `KIRO_HARNESS/`, puedes ejecutar el bench propio del subproyecto:

```powershell
python .kiro/harness/sensors/bench.py --suite smoke
```

Este comando valida el harness local; no demuestra que sus hooks esten instalados ni activos. Para la raiz del monorepo, consulta `../.harness/harness/README.md`.
