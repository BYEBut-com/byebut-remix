# Kiro Harness ByeBut — Instalación

Copia este pack **dentro del repo** `ByeBut Remix` (raíz del git).

```powershell
# Desde C:\Users\byebu\Desktop\ByeBut Remix
# Si el pack está en Downloads o artifacts:
xcopy /E /I /Y KIRO_HARNESS\.kiro .kiro
copy /Y KIRO_HARNESS\AGENTS.md AGENTS.md
```

Si ya existe `.kiro/`, **no pises** specs/hooks viejos a ciegas. Mergea:

1. Steering nuevo → `.kiro/steering/`
2. Hooks nuevos → `.kiro/hooks/`
3. Agents nuevos → `.kiro/agents/`
4. Skills nuevas → `.kiro/skills/`
5. Harness/scripts → `.kiro/harness/`
6. `AGENTS.md` en la raíz

## Prerrequisitos

- Python 3.10+ en PATH (`python --version`)
- Git
- Kiro IDE o CLI actualizado (hooks v1 + custom agents markdown)

## Primera sesión

En Kiro:

```
Lee AGENTS.md y .kiro/steering/product.md.
Crea un task-contract para: <TU TAREA>.
No toques código hasta que el contract esté en .kiro/trace/contracts/.
```

O usa el agente `orchestrator`.

## Qué queda commiteado vs local

| Path                              | Git        |
| --------------------------------- | ---------- |
| `.kiro/steering/**`               | SÍ         |
| `.kiro/hooks/**`                  | SÍ         |
| `.kiro/agents/**`                 | SÍ         |
| `.kiro/skills/**`                 | SÍ         |
| `.kiro/harness/**`                | SÍ         |
| `AGENTS.md`                       | SÍ         |
| `.kiro/trace/contracts/**`        | SÍ         |
| `.kiro/trace/decisions/**`        | SÍ         |
| `.kiro/trace/deviations/**`       | SÍ         |
| `.kiro/trace/benches/latest.json` | SÍ         |
| `.kiro/trace/sessions/**`         | NO (ruido) |

Añadí al `.gitignore` del repo:

```
.kiro/trace/sessions/
.kiro/trace/tmp/
```

## Verificar que los sensores viven

```powershell
echo '{"hook_event_name":"sessionStart","cwd":".","session_id":"test"}' | python .kiro/harness/sensors/session_start.py
python .kiro/harness/sensors/bench.py --suite smoke
```

Si `session_start.py` imprime un bloque `HARNESS CONTEXT` a stdout, Kiro lo va a inyectar al agente. Eso es el sensor funcionando.
