# Guía Duo para Copilot/GPT/Luna — Ejecución sin tocar código

> **Propósito**: Permitir que Copilot, GPT, Luna u otros agentes en BC Code deleguen ejecución al swarm ByeBut sin editar código fuente. Solo invocan endpoints HTTP.

## Qué es Duo

Duo es el modo **proposer↔verifier** del swarm ByeBut. Cuando un agente (proposer) genera código, uno o más verificadores lo auditan con herramientas reales (tests, cargo check, grep) antes de aprobar.

**Sin Duo**: el agente solo ejecuta una vez. Rápido, pero sin verificación cruzada.
**Con Duo**: múltiples rondas de debate hasta convergencia. Más lento, pero calidad garantizada.

## Pares disponibles

El par canónico para codegen es `codegen-verify`:

- **Proposer**: `CodeGenerationAgent` (genera código)
- **Verifiers**: `DiffReviewAgent` (review diffs), `UnitTestAgent` (corre tests), `CompilerFixAgent` (verifica compilación)
- **Task types**: `duo_codegen`, `debate_codegen`, `duo_code_verification`
- **Max rounds**: 3 (default, puede bajar a 1 en el request)

Otros pares: `analysis-duo`, `docs-duo`, `facts-duo`, `patch-verify`, `plan-verify`, `security-duo`.

## Cómo invocar Duo desde BC Code

### Opción 1: Script wrapper (recomendado)

El script `scripts/strategy/codegen-with-duo.mjs` maneja dispatch + polling + verificación de approve.

```bash
node scripts/strategy/codegen-with-duo.mjs \
  --instruction-file path/to/instruction.txt \
  --allowed src/components/Button.tsx,src/utils/helper.ts \
  --mode Create \
  --timeout 1800
```

**Parámetros**:

- `--instruction-file`: path relativo al workspace con la instrucción para CodeGenerationAgent (max 2048B)
- `--allowed`: CSV de paths que el agente puede tocar (modo Create|Overwrite)
- `--mode`: `Create` (nuevo archivo) o `Overwrite` (editar existente)
- `--task`: ID custom de task (default: `codegen-duo-{timestamp}`)
- `--timeout`: segundos máximos de espera (default: 1800, rango 1-86400)

**Salida exitosa**:

```
dispatched task=codegen-duo-1234567890 task_type=duo_code_verification http=200
status=running
status=completed
final status=completed converged=true final_verdict=approve
trace_path=.agents/data/duo/codegen-duo-1234567890.json
```

**Salida error** (exit code 1):

```
final status=completed converged=false final_verdict=revise_exhausted
Duo no aprobado: verifier rechazó después de 3 rondas
```

### Opción 2: HTTP directo

Si Copilot prefiere HTTP raw:

```bash
curl -X POST http://127.0.0.1:8084/api/v1/subagents/duo \
  -H "Content-Type: application/json" \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY" \
  -H "x-agent-vc: $BYEBUT_AGENT_VC" \
  -d '{
    "task_id": "codegen-duo-test",
    "task_type": "duo_code_verification",
    "required_capability": "local_code_generation",
    "background": true,
    "parameters": {
      "instruction": "Crear un componente Button React con props variant y size",
      "allowed_files": [
        {"path": "src/components/Button.tsx", "mode": "Create"}
      ],
      "language": "javascript",
      "natural_language": "es"
    }
  }'
```

**Response inicial**:

```json
{
  "task_id": "codegen-duo-test",
  "status": "running",
  "background": true
}
```

**Poll del resultado**:

```bash
curl http://127.0.0.1:8084/api/v1/subagents/tasks/codegen-duo-test \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY"
```

**Response final**:

```json
{
  "status": "completed",
  "success": true,
  "result": {
    "converged": true,
    "final_verdict": "approve",
    "rounds": 2,
    "trace_path": ".agents/data/duo/codegen-duo-test.json"
  }
}
```

## Cómo leer la traza del dúo

```bash
# Ver traza completa
cat .agents/data/duo/codegen-duo-test.json

# Ver traza via HTTP
curl http://127.0.0.1:8084/api/v1/subagents/duo/trace/codegen-duo-test \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY"
```

**Estructura de la traza**:

```json
{
  "task_id": "codegen-duo-test",
  "pair_name": "codegen-verify",
  "rounds": [
    {
      "round": 1,
      "proposer_result": { ... },
      "verifiers": [
        {
          "agent": "DiffReviewAgent",
          "verdict": "approve",
          "issues": []
        },
        {
          "agent": "UnitTestAgent",
          "verdict": "revise",
          "issues": ["missing test for onClick handler"]
        }
      ],
      "feedback": "UnitTestAgent encontró test faltante"
    }
  ],
  "final_verdict": "approve"
}
```

## Endpoints de diagnóstico

```bash
# Lista todos los pares disponibles
curl http://127.0.0.1:8084/api/v1/subagents/duo/pairs \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY"

# Stats de convergencia agregados
curl http://127.0.0.1:8084/api/v1/subagents/duo/stats \
  -H "X-Sidecar-Key: $SIDECAR_API_KEY"
```

## Reglas duras

- **Verifiers jamás mutan**: si un verifier tiene `write_scope=workspace_write`, el dúo falla con `DUO_SPEC: verifier mutante no permitido`.
- **BYEBUT_DUO=off**: mata el engine (error `DUO_DISABLED`).
- **max_rounds clamp 1..=5**: el request puede bajar/subir hasta 5, default del par.
- **Convergencia**: requiere approve de **todos** los verifiers en la misma ronda.
- **Timeout**: `BYEBUT_DUO_TIMEOUT_MS` (default 10min) es el presupuesto total del dúo.

## Flujo recomendado para Copilot

1. **Preparar instrucción**: Escribir la instrucción en un archivo temporal (≤2048B).
2. **Invocar script**: `node scripts/strategy/codegen-with-duo.mjs --instruction-file ...`
3. **Verificar approve**: El script exit=0 solo si `converged=true && final_verdict=approve`.
4. **Leer traza**: Si falló, ver `.agents/data/duo/{task_id}.json` para entender qué objetó el verifier.
5. **Reintentar**: Ajustar la instrucción o agregar más context (evidence_files) y repetir.

## Ejemplo completo en BC Code

Supongamos que Copilot necesita crear un componente Button con Duo:

```python
# Pseudo-código que Copilot podría ejecutar
import subprocess
import json

instruction = """Crear un componente Button React con:
- props: variant (primary|secondary|ghost), size (sm|md|lg)
- className forwards al button
- onClick handler
- Storybook stories"""

# Escribir instrucción a archivo
with open(".tmp/button-instruction.txt", "w") as f:
    f.write(instruction)

# Invocar Duo
result = subprocess.run([
    "node", "scripts/strategy/codegen-with-duo.mjs",
    "--instruction-file", ".tmp/button-instruction.txt",
    "--allowed", "src/components/Button.tsx,src/components/Button.stories.tsx",
    "--mode", "Create",
    "--timeout", "1800"
], capture_output=True, text=True)

if result.returncode == 0:
    print("✓ Duo aprobó el código generado")
    # El código ya está en disco, verificable por Copilot
else:
    print("✗ Duo rechazó:", result.stderr)
    # Leer traza para entender el rechazo
```

## Referencias

- Doc completa Duo Engine: `docs/DUO_ENGINE.md`
- Contratos de agentes: `docs/AGENT_CONTRACTS.md`
- Registry de subagentes: `docs/SUBAGENT_REGISTRY.md`
- Skill byebut-duo: `.agents/skills/byebut-duo/SKILL.md`
