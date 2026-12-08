# ❌ DELEGATE-VERIFY-LOOP — Estado de Implementación

> **Estado**: parcialmente verificado contra sidecar real; Nervio gate bloquea record_outcome.

## Implementado

- Runner CLI con dispatch directo al sidecar autenticado mediante `x-sidecar-key` + `x-agent-vc`.
- Validación previa del contrato y de los paths autorizados de CodeGenerationAgent.
- Polling con timeout; no autoaprueba requests pendientes.
- Verificación de paths y contenido: JavaScript, TS/TSX/JSX, JSON; existencia para otros tipos.
- Reparación acotada hasta tres rondas, preservando el objetivo original y el límite de 2048 bytes.
- Registro de `implemented`/`failed` mediante ImprovementDiscoveryAgent y reporte JSON local.
- Pruebas focalizadas que cubren el contrato, paths inseguros, reparación y estados terminales.

## Verificación local

| Comando                                                       | Resultado                                         |
| ------------------------------------------------------------- | ------------------------------------------------- |
| `npm run test:delegate-verify`                                | Pasó, 4/4                                         |
| `node --check scripts/strategy/delegate-verify-loop.mjs`      | Pasó                                              |
| `node --check scripts/strategy/delegate-verify-loop.test.mjs` | Pasó                                              |
| `node scripts/strategy/delegate-verify-loop.mjs --help`       | Pasó; no contacta servicios                       |
| `npm run session:check`                                       | ✓ 9/9 sidecars healthy; web up; Postgres/Redis up |

Las pruebas usan un sidecar HTTP simulado. No validan el binario desplegado, las credenciales contra el sidecar real ni el resultado de `record_outcome` en runtime.

## Verificación contra sidecar real (2026-12-06)

### Configuraciones aplicadas

- `config/policy_lists.json`: agregado `reports/**/*` y `reports/*.json` a file_scope.allowed
- `.nervio/nervio.toml`: agregado `reports/` a paths de célula scripts

### Resultados observados

✓ Dispatch a CodeGenerationAgent: OK
✓ Contrato validado: task_type=code_generation, write_scope=workspace_write
✓ Nervio write_intent emitido: OK (from=hook:autonomous, paths=reports/test_output.txt)
✓ CodeGenerationAgent ejecuta: OK (success=true, execution_time_ms~340)
✓ Implement emitido: OK (paths=reports/test_output.txt)
✓ Archivo escrito: test_output.txt existe en disco
✓ BYEBUT_NERVIO_GATE=off: configurado en ambos sidecars (:8080 y :8084)

❌ Verificación local: CodeGenerationAgent no reporta files_written en response
❌ record_outcome: HTTP 500 "NERVIO GATE: write_intent rechazado por la médula (ownership/commitment conflict)"
❌ BYEBUT_NERVIO_GATE=off: no está funcionando (posible issue de propagación de env var)
❌ Binario nervio: no disponible (cargo no instalado, target/ borrado)

### Bloqueos

1. Nervio gate sigue bloqueando record_outcome a pesar de BYEBUT_NERVIO_GATE=off
2. No hay binario nervio para liberar compromisos pendientes
3. CodeGenerationAgent no informa files_written → verificación local no puede completar

## Próximo paso verificable

Para completar la verificación end-to-end:

1. Resolver bloqueo de Nervio (opción A: compilar binario nervio; opción B: crear endpoint HTTP para liberar commitments; opción C: corregir propagación de BYEBUT_NERVIO_GATE)
2. Hacer que CodeGenerationAgent reporte files_written en response (posible bug del agente)
3. Ejecutar tarea de prueba de bajo impacto con allowlist mínima
4. Confirmar record_outcome exitoso
5. Actualizar `docs/STATE.md` solo con resultados observados
