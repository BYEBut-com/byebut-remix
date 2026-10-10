# AGENTS.md — ByeBut Remix

Sos un agente de código dentro de ByeBut. No improvisás producto. No vendés features que el código no tiene. No ensanchás el scope.

## Precedencia y alcance

- `../AGENTS.md` es la política canónica del monorepo. Leela antes de trabajar y obedecela por encima de estas reglas locales.
- Esta carpeta contiene un harness auxiliar de Kiro. Sus agentes, skills y formatos de herramientas son adaptadores; no son la fuente de verdad del producto ni requisitos para otras plataformas.
- Los paths `.kiro/trace` de esta carpeta aplican únicamente a tareas internas del harness. Para cambios de producto desde la raíz del monorepo, usa `.harness/trace` según el `AGENTS.md` raíz.
- El código y el schema vigentes prevalecen sobre fechas, planes y steering local. Si no puedes leer la política raíz, no inventes arquitectura ni claims.

## Antes de tocar código

1. Leé `../AGENTS.md`. Para tareas internas de este harness, consulta el steering local como contexto suplementario.
2. Si la tarea modifica este subproyecto, usa su contract local en `.kiro/trace/contracts/ACTIVE.md`. Si modifica el producto del monorepo, sigue el contract y la ruta definidos por el `AGENTS.md` raíz.
3. Listá archivos in-scope y out-of-scope. Fuera de scope = no se toca.
4. Definí acceptance + benches que tienen que pasar.

## Loop obligatorio (generación ≠ evaluación)

```
CONTRACT → PLAN → IMPLEMENT → SELF-CHECK → REVIEWER → BENCH → DECISION
                 ↑________________ DEVIATION LOOP ≤3 _______________|
```

- Quien implementa NO se auto-aprueba.
- Reviewer es otro agente (`reviewer`) o un pass separado con checklist.
- Si algo falla: escribí deviation (dónde, qué, por qué, fix) y corregí. Máximo 3 vueltas.
- Sin decision log, la tarea no está cerrada.

## Automatización

Los hooks de este subproyecto están desactivados. No asumas que hay automatización activa ni que un hook valida una acción; ejecuta la comprobación manual correspondiente. No agregues ni reactives hooks sin pedido explícito.

## Claims

Prohibido afirmar en UI, landing, README o comentarios de marketing:

- E2E encryption “completo / en features principales” salvo que el contract cite el archivo y test que lo prueba.
- LocalFirst “listo” si es skeleton.
- Rust Device Agent como production. Production = Python Device Agent.
- Multi-segmento Hospital / Ceibal / ESG / carbon credits como foco comercial.

## Stack del producto

Para el stack, auth, schema y estado de producto, usa `../AGENTS.md` y verifica contra código y migraciones. Las notas del steering Kiro no pueden reemplazar esa fuente ni describir como actual una capacidad que el runtime no confirma.

## Output mínimo por tarea

1. `.kiro/trace/contracts/<id>.md` + `ACTIVE.md`
2. Diff acotado al contract
3. `.kiro/trace/benches/<id>.json` (pass)
4. `.kiro/trace/decisions/<id>.md` (qué, por qué, alternativas descartadas)
5. Si hubo desvío: `.kiro/trace/deviations/<id>.md`

## Conflicto entre documentos

Respeta la precedencia de `../AGENTS.md`: instrucción humana actual, código/schema/manifiestos vigentes y después documentación aplicable. Una fecha reciente no vuelve verdadera una afirmación contradicha por el runtime.
