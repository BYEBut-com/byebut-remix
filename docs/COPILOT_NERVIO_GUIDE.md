# Guía Nervio para Copilot/GPT/Luna — Coordinación de writes sin tocar código

> **Propósito**: Permitir que Copilot, GPT, Luna u otros agentes en BC Code monitoreen y coordinen escrituras concurrentes del swarm ByeBut sin editar código fuente. Solo consultan estado y envían eventos.

## Qué es Nervio

Nervio es el **sistema nervioso central** del repo. Enforcea ownership, commitments y verify-gate de forma determinista (sin LLM). Todo se guarda en `.nervio/` y es replayable desde disco.

**Problema que resuelve**: múltiples agentes intentando escribir el mismo archivo al mismo tiempo → conflictos, race conditions, writes corruptos.

**Solución Nervio**:

- Cada agente declara `write_intent` antes de tocar disco
- La médula (`medulla::tick`) reserva el path como commitment
- Si otro agente intenta el mismo path → reject
- Cuando el agente termina → emite `implement` → commitment liberado

## Estado actual: Hook ya activo

**Buenas noticias**: el hook de Nervio ya está wired en `rust-autonomous-sidecar` (`subagents/nervio_hook.rs`). Todos los agentes que escriben pasan automáticamente por:

- `maybe_intent` (pre-ejecución): declara paths de escritura → gate bloqueante si la médula rechaza
- `maybe_report` (post-ejecución): emite `agent:execute` + `implement` si fue write exitosa

**Config actual** (en `.env` o ecosystem):

- `BYEBUT_NERVIO_HOOK=on` (default: activo)
- `BYEBUT_NERVIO_GATE=on` (default: gate bloqueante)
- `BYEBUT_NERVIO_URL=http://127.0.0.1:8080` (rust-sidecar endpoint)

## Cómo monitorear Nervio desde BC Code

### Opción 1: Script wrapper (recomendado)

El script `scripts/nervio/monitor-nervio.mjs` (creado en esta sesión) muestra estado de eventos, tasks y conflicts.

```bash
node scripts/nervio/monitor-nervio.mjs status
node scripts/nervio/monitor-nervio.mjs events --tail 20
node scripts/nervio/monitor-nervio.mjs commitments
node scripts/nervio/monitor-nervio.mjs handoff
```

### Opción 2: CLI binario directo

```bash
# Desde la raíz del repo
cd rust-sidecar/crates/nervio
cargo run --bin nervio -- status
cargo run --bin nervio -- events --tail 20
cargo run --bin nervio -- commitments
cargo run --bin nervio -- handoff
```

### Opción 3: HTTP via rust-sidecar

```bash
# Estado general de Nervio
curl http://127.0.0.1:8080/api/swarm/nervio/status \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY"

# Events recientes
curl http://127.0.0.1:8080/api/swarm/nervio/events?tail=20 \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY"

# Commitments activos
curl http://127.0.0.1:8080/api/swarm/nervio/commitments \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY"
```

## Interpretar el estado

### `status` output

```json
{
  "events": 1423,
  "tasks_open": 2,
  "kill_switch": false,
  "last_tick": "2026-12-04T10:30:00Z"
}
```

- `events`: total de eventos procesados por la médula
- `tasks_open`: tasks con commitments pendientes (write intents sin implement)
- `kill_switch`: si true, Nervio rechaza todos los nuevos intents (manual reset)

### `events` output

```json
[
  {
    "id": "c1423",
    "from": "swarm",
    "kind": "write_intent",
    "task": "codegen-duo-123",
    "paths": ["src/components/Button.tsx"],
    "timestamp": "2026-12-04T10:29:45Z"
  },
  {
    "id": "c1424",
    "from": "swarm",
    "kind": "implement",
    "task": "codegen-duo-123",
    "paths": ["src/components/Button.tsx"],
    "timestamp": "2026-12-04T10:30:12Z"
  }
]
```

**Tipos de eventos**:

- `write_intent`: agente pide permiso para escribir
- `implement`: agente terminó write exitoso
- `custom:agent:execute`: telemetría de ejecución (siempre fire-and-forget)
- `custom:agent:handoff`: transferencia de control entre agentes
- `custom:agent:read_intent`: lectura (no ownership, solo observabilidad)

### `commitments` output

```json
{
  "pending": [
    {
      "id": "c1423",
      "from": "swarm",
      "task": "codegen-duo-123",
      "paths": ["src/components/Button.tsx"],
      "held_since": "2026-12-04T10:29:45Z"
    }
  ]
}
```

Si `pending` no está vacío, hay agentes que emitieron `write_intent` pero aún no emitieron `implement`. Posibles causas:

- El agente está tardando mucho
- El agente falló (timeout/panic)
- El agente fue cancelado

### `handoff` output

```json
{
  "handoffs": [
    {
      "from_agent": "CodeGenerationAgent",
      "to_agent": "DiffReviewAgent",
      "task": "codegen-duo-123",
      "paths": ["src/components/Button.tsx"]
    }
  ]
}
```

Muestra transferencias de control entre agentes (útil para debug de chains/duos).

## Cómo emitir eventos desde BC Code

Si Copilot necesita coordinar sus propias writes con el swarm:

### Emitir write_intent

```bash
curl -X POST http://127.0.0.1:8080/api/swarm/nervio/event \
  -H "Content-Type: application/json" \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY" \
  -d '{
    "from": "human",
    "kind": "write_intent",
    "task": "manual-edit-001",
    "paths": ["src/components/Button.tsx"],
    "note": "Edición manual de Copilot"
  }'
```

**Response exitosa**:

```json
{
  "decisions": [
    {
      "kind": "admit",
      "reasons": []
    }
  ]
}
```

**Response reject**:

```json
{
  "decisions": [
    {
      "kind": "reject",
      "reasons": ["path reservado por task codegen-duo-123"]
    }
  ]
}
```

### Emitir implement (cuando terminaste)

```bash
curl -X POST http://127.0.0.1:8080/api/swarm/nervio/event \
  -H "Content-Type: application/json" \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY" \
  -d '{
    "from": "human",
    "kind": "implement",
    "task": "manual-edit-001",
    "paths": ["src/components/Button.tsx"],
    "note": "Edición completada"
  }'
```

### Emitir handoff (transferencia de control)

```bash
curl -X POST http://127.0.0.1:8080/api/swarm/nervio/event \
  -H "Content-Type: application/json" \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY" \
  -d '{
    "from": "hook:autonomous",
    "kind": "custom:agent:handoff",
    "task": "manual-edit-001",
    "paths": ["src/components/Button.tsx"],
    "note": "from_agent:human;to_agent:CodeGenerationAgent"
  }'
```

## Células y ownership

Nervio divide el repo en **células** (definidas en `.nervio/nervio.toml`). Cada célula tiene ownership sobre paths específicos:

| Célula            | Paths de escritura                    | Observe                                            |
| ----------------- | ------------------------------------- | -------------------------------------------------- |
| `rust-sidecar`    | `rust-sidecar/`                       | `rust-sidecar/`, `rust-shared-modules/`            |
| `rust-autonomous` | `rust-autonomous-sidecar/`            | `rust-autonomous-sidecar/`, `rust-shared-modules/` |
| `web`             | `landing-next/`, `server/`, `client/` | `landing-next/`, `server/`, `supabase/migrations/` |
| `docs`            | `docs/`, `AGENTS.md`, `README.md`     | `docs/`                                            |
| `skills`          | `.agents/`, `.devin/`                 | `.agents/`                                         |
| `scripts`         | `scripts/`, `.github/`                | `scripts/`, `.github/`                             |

**Regla**: un write_intent desde célula `rust-sidecar` sobre paths de `web` → reject (ownership conflict).

**Bypass**: `from="human"` o `from="hook:*"` bypassea ownership (pero NO el chequeo de conflictos de commitments).

## Debugging de conflictos

### Si un write_intent es reject

1. **Ver commitments activos**:

   ```bash
   node scripts/nervio/monitor-nervio.mjs commitments
   ```

2. **Ver qué task reserva el path**:

   ```bash
   # Si el path es src/components/Button.tsx
   # Buscar en events el write_intent correspondiente
   node scripts/nervio/monitor-nervio.mjs events --tail 50 | grep Button
   ```

3. **Esperar o cancelar**:
   - Si el task está en progreso, esperar a que termine (implement)
   - Si el task está estancado, cancelarlo:
     ```bash
     cargo run --bin nervio -- kill trip --by task_id --reason "manual cleanup"
     ```

### Si un agent nunca emite implement

1. **Verificar que el hook está activo**:

   ```bash
   # En el sidecar, verificar env
   echo $BYEBUT_NERVIO_HOOK  # debe ser "on" o vacío
   echo $BYEBUT_NERVIO_GATE  # debe ser "on" o vacío
   ```

2. **Ver logs del sidecar**:

   ```bash
   pm2 logs rust-autonomous-sidecar --lines 50
   # Buscar "nervio hook" o "implement event"
   ```

3. **Verificar que el agente declaró paths**:
   - El hook extrae paths de `parameters.files`, `parameters.allowed_files`, `parameters.file_path`, etc.
   - Si el agente no declara paths, el hook no emite implement.

## Kill switch

Si algo salió mal y necesitás frenar todos los nuevos writes:

```bash
cargo run --bin nervio -- kill status --reason "emergency stop"
```

Luego, para reanudar:

```bash
cargo run --bin nervio -- kill reset --from human --confirm
```

## Flujo recomendado para Copilot

Si Copilot va a editar un archivo:

1. **Emitir write_intent** con los paths que va a tocar
2. **Verificar response** → si reject, ver quién reserva el path
3. **Editar el archivo** (si admit)
4. **Emitir implement** cuando termine
5. **Emitir handoff** si va a pasar control a otro agente

## Ejemplo completo en BC Code

```python
# Pseudo-código que Copilot podría ejecutar
import subprocess
import json
import time

def emit_nervio_event(kind, task, paths, note):
    payload = {
        "from": "human",
        "kind": kind,
        "task": task,
        "paths": paths,
        "note": note
    }
    result = subprocess.run([
        "curl", "-X", "POST",
        "http://127.0.0.1:8080/api/swarm/nervio/event",
        "-H", "Content-Type: application/json",
        "-H", f"X-Sidecar-Key: {os.environ['SIDECAR_API_KEY']}",
        "-d", json.dumps(payload)
    ], capture_output=True, text=True)

    return json.loads(result.stdout)

# Pedir permiso para editar
response = emit_nervio_event(
    "write_intent",
    "copilot-edit-001",
    ["src/components/Button.tsx"],
    "Edición manual de Copilot"
)

if any(d["kind"] == "reject" for d in response["decisions"]):
    print("❌ Path reservado, no puedo editar")
    print("Reasons:", [d["reasons"] for d in response["decisions"] if d["kind"] == "reject"])
    exit(1)

# Editar el archivo
print("✓ Admitido, editando archivo...")
# ... código de edición ...

# Cuando termine, emitir implement
emit_nervio_event(
    "implement",
    "copilot-edit-001",
    ["src/components/Button.tsx"],
    "Edición completada"
)
print("✓ Implement emitido")
```

## Referencias

- Doc completa Nervio: `.agents/skills/byebut-nervio/SKILL.md`
- Config de células: `.nervio/nervio.toml`
- Hook implementation: `rust-autonomous-sidecar/src/subagents/nervio_hook.rs`
- CLI binario: `rust-sidecar/crates/nervio/src/bin/nervio.rs`
