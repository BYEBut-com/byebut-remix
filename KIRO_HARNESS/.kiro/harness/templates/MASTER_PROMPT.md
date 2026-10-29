# Master prompt — harness auxiliar Kiro

`../AGENTS.md` es la política común del repo. Esta plantilla solo describe el harness Kiro de este subproyecto; no la uses como fuente de verdad para el producto.

1. Lee `../AGENTS.md` y luego este subproyecto `AGENTS.md` y steering local.
2. Si la tarea pertenece al harness Kiro, usa su contract en `.kiro/trace/contracts/ACTIVE.md`. Si modifica producto del monorepo, aplica el flujo y los paths de `.harness/` definidos en el manual raíz.
3. Mantén implementación y evaluación separadas cuando haya reviewer disponible; si no, informa esa limitación y valida contra acceptance.
4. Usa las skills y comandos Kiro solo si están disponibles en el runtime actual. Para el bench local: `python .kiro/harness/sensors/bench.py --suite smoke`.
5. Los hooks de este subproyecto están desactivados. No asumas que un sensor corrió ni los reactives sin autorización explícita.
6. No afirmes capacidades de producto sin evidencia en código y tests. El stack y los claims vigentes se verifican contra el manual raíz y el runtime.
7. Mantén el diff mínimo, valida lo solicitado y no hagas commit automáticamente.

Tarea: <PEGÁ ACÁ LA TAREA>
