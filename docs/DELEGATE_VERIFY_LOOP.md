# DELEGATE-VERIFY-LOOP

> **Estado**: ❌ Parcial. El flujo tiene pruebas con sidecar simulado; la ejecución contra el sidecar real sigue sin verificarse.

## Propósito

Ejecutar CodeGenerationAgent con alcance de escritura explícito, verificar el resultado localmente y, si falla, volver a delegar una reparación acotada. El runner no usa el Duo Engine ni sustituye sus veredictos.

## Requisitos

- `rust-autonomous-sidecar` disponible en `BYEBUT_SIDECAR_URL` (por defecto `http://127.0.0.1:8084`).
- `SIDECAR_API_KEY` o `BYEBUT_SIDECAR_KEY`, y `BYEBUT_AGENT_VC` o `BYEBUT_AGENT_VC_INTERNAL`.
- El request debe conservar `required_capability=local_code_generation`.
- La tarea declara cada path autorizado. El runner no autoaprueba tareas que requieren aprobación.

El runner carga `.env` si existe. No imprime ni persiste los valores de credenciales. No usa el proxy Express ni un JWT de usuario.

## Uso

Crear un archivo de instrucción dentro del workspace (máximo 2048 bytes) y ejecutar:

```powershell
node scripts/strategy/delegate-verify-loop.mjs `
  --instruction-file reports\instruction.txt `
  --allowed reports\generated.mjs `
  --rounds 2 `
  --timeout 600
```

Opciones:

| Opción                          | Uso                                                   |
| ------------------------------- | ----------------------------------------------------- |
| `--instruction-file`            | Archivo de instrucción no vacío, dentro del workspace |
| `--allowed` / `--allowed-files` | Paths autorizados separados por coma                  |
| `--rounds` / `--max-rounds`     | De 1 a 3 rondas                                       |
| `--timeout`                     | Timeout por tarea, en segundos (default: 600)         |
| `--task-prefix`                 | Prefijo para identificar las tareas                   |
| `--mode`                        | `Create` o `Overwrite` (default: `Create`)            |
| `--help`                        | Muestra la sintaxis                                   |

## Flujo y verificación

1. Obtiene los contratos del sidecar y valida el `task_type`, el `write_scope`, los campos publicados y `allowed_files`.
2. Despacha CodeGenerationAgent con `local_code_generation` y paths autorizados.
3. Espera el resultado terminal. Si requiere aprobación explícita, se detiene sin aprobarla.
4. Comprueba que cada archivo informado existe dentro del workspace y del allowlist.
5. Verifica sintaxis JavaScript con `node --check`, sintaxis TS/TSX/JSX mediante `typescript.transpileModule`, JSON con `JSON.parse`; para otras extensiones solo confirma existencia.
6. Si la verificación falla, reintenta con el objetivo original y el error, limitado a 2048 bytes y hasta el máximo de rondas.
7. Registra el resultado con ImprovementDiscoveryAgent (`pattern_id=delegate_verify_loop`) y persiste un reporte JSON en `reports/`.

El exit code es 0 solo si la verificación pasa y `record_outcome` responde correctamente. Errores HTTP, timeouts, tareas fallidas, archivos fuera del alcance o fallas al registrar el outcome no se consideran éxito.

La comprobación TS/TSX/JSX es sintáctica, no un type-check completo. Para cambios que requieren tipos, hay que ejecutar además el type-check específico del paquete.

## Pruebas

```powershell
npm run test:delegate-verify
```

La suite usa un servidor HTTP local simulado; cubre contrato, rechazo de paths inseguros, reparación en segunda ronda, límites UTF-8 y rechazo de una tarea con estado `failed`. No demuestra conectividad, autorización ni convergencia del sidecar real.

## Estado de runtime

En la última verificación, `npm run session:check` terminó con exit 1: 0/9 sidecars disponibles, Express y Landing down, Postgres/Redis arriba. No se despachó una tarea real ni se reinició ningún servicio. Por lo tanto, el runner permanece validado localmente, pero no se presenta como integración live completada.

## Referencias

- `scripts/strategy/delegate-verify-loop.mjs`
- `scripts/strategy/delegate-verify-loop.test.mjs`
- `docs/STATE.md` (estado runtime y gaps vigentes)
- `rust-autonomous-sidecar/src/agent_contracts.rs`
- `rust-autonomous-sidecar/src/subagents/improvement_discovery_agent.rs`
