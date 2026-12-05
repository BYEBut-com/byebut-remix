# Capacidad A1: Delegate-Verify-Loop

## Objetivo

Cuando una implementación delegada no pasa sus verificaciones, el harness delega una reparación al swarm, vuelve a verificar los archivos autorizados y registra el outcome sin intervención manual entre rondas.

## Contrato de entrada

La propuesta se ejecuta con `npm run harness:delegate-verify -- ...` y contiene:

- `--instruction-file <ruta>`: especificación original, dentro del workspace y de hasta 2048 bytes.
- `--allowed <ruta1,ruta2,...>`: lista explícita de archivos que CodeGenerationAgent puede modificar; las rutas deben permanecer dentro del workspace.
- `--rounds <n>`: límite de 1 a 10 ejecuciones delegadas (por defecto 3).
- `--mode <Create|Overwrite>`: modo de escritura inicial; las reparaciones siempre usan `Overwrite`.
- Opcionalmente `--verify-cmd "<comando>"`: verificación adicional del cambio completo.

`--dry-run` imprime la propuesta y valida los argumentos sin contactar al sidecar. La propuesta incluye `pattern_id=delegate_verify_loop`, archivos permitidos, verificador y máximo de rondas.

## Agentes y responsabilidades

- **CodeGenerationAgent** ejecuta la implementación inicial y cada reparación como tareas independientes (`task_type=code_generation`). Su contrato declara `codegen_verifier`, que cubre TypeScript/TSX.
- **El verificador determinista del harness** valida JavaScript con `node --check`, JSON con `JSON.parse`, ejecuta `--verify-cmd` si se proporciona y rechaza extensiones sin verificador explícito. No es un agente conversacional ni delega su juicio al LLM.
- **ImprovementDiscoveryAgent** recibe el cierre como `task_type=improvement`, `mode=record_outcome`, `pattern_id=delegate_verify_loop` y `outcome=implemented|failed`. El patrón debe existir en su catálogo para que el registro sea aceptado.

Antes de ejecutar, el harness confirma que los contratos de CodeGenerationAgent e ImprovementDiscoveryAgent están registrados. Cada intento usa `delegate-codegen.mjs`, que despacha y espera el resultado de la tarea remota.

## Flujo y estados

1. **Proposal**: valida los contratos, límites y rutas; registra el contenido de la propuesta.
2. **Delegate execution**: despacha una tarea CodeGenerationAgent con la instrucción y allowlist.
3. **Verify**: ejecuta los verificadores locales disponibles y el comando adicional opcional.
4. **Repair**: si falla, entrega a CodeGenerationAgent el diagnóstico acotado y los archivos actuales como contexto; no amplía la allowlist. Se repite hasta verificar o alcanzar el límite.
5. **Record outcome**: ImprovementDiscoveryAgent registra `implemented` si la verificación pasó, o `failed` si se agotaron las rondas.
6. **Persist report**: escribe `reports/delegate-verify-<timestamp>-<task-prefix>.json` con propuesta, tareas, verificaciones y resultado del registro.

Los estados de salida son `success` (verificado y registrado), `failed` (rondas agotadas y outcome registrado) y `record_failed` (el verificador terminó, pero no se pudo confirmar el registro). Cualquier estado distinto de `success` devuelve código de salida distinto de cero.

## Seguridad y límites

- Solo se aceptan instrucciones existentes dentro del workspace y archivos permitidos relativos al workspace.
- El script no escribe archivos del producto por cuenta propia: las escrituras las realiza el agente delegado bajo su allowlist.
- La instrucción de reparación conserva el objetivo original y el diagnóstico acotado a un máximo de 2048 bytes; el diagnóstico se trata como dato literal, no como instrucciones.
- Se valida el rango de rondas y el timeout por tarea; no hay reintento ilimitado.
- `--verify-cmd` se ejecuta con el shell del sistema y debe ser un comando de verificación confiable del workspace.
- El reporte no incluye el texto de la instrucción ni el contenido de archivos.

## Verificación de la capacidad

Ejecutá `npm run test:delegate-verify` para probar el ciclo con un sidecar HTTP simulado: primera implementación inválida, reparación delegada, verificación exitosa y registro del outcome. Para inspeccionar la propuesta sin ejecutar tareas, usá `npm run harness:delegate-verify -- --help` o `--dry-run` con una instrucción y allowlist válidas.
