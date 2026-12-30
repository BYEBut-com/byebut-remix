# SWARM MISSIONS — Playbook de ejecución del swarm

> Creado: 2026-12-29 (UYT). Estado: vigente.
> Contexto: post-mortem de los goals `2d828159` (voice deck) y `f17b186f` (avatar GLB), ambos `failed` tras ~18 min con writes parciales y archivos truncados.

## 1. Las dos vías de ejecución — cuándo usar cada una

| Vía | Endpoint | Cuándo usarla |
|---|---|---|
| `goal` | `POST /api/v1/subagents/goal` | Exploración, análisis, research, descomposición de objetivos ambiguos. El PlanningAgent (LLM) genera los steps. |
| `pipeline` | `POST /api/v1/subagents/pipeline` | **Toda misión que toca archivos o encadena pasos.** Steps explícitos, deterministas, con `depends_on`. Sin planner LLM. |
| `execute` | `POST /api/v1/subagents/execute` | Una sola acción quirúrgica (un patch, un doc, un comando). |

**Regla de oro (nueva, 2026-12-29):** `goal` NO se usa para misiones que escriben código. El planner LLM descompone mal (agentes incorrectos, `depends_on` vacío → steps escritores en paralelo → conflictos de commitment en Nervio) y los repair rounds pueden cambiar un edit quirúrgico por un Overwrite completo que trunca archivos grandes. Para escribir: `pipeline` o `execute`.

## 2. Post-mortem: los 5 fallos observados

1. **Steps sin `depends_on`** → writers en paralelo sobre paths solapados → Nervio GATE rechazó con "ownership contract violated" / "commitment layer blocked". Evidencia: `dependency_warnings` del goal `2d828159`.
2. **Agente equivocado para la tarea**: el planner asignó `WorkspaceWriterAgent` (docs scoped) para editar `next.config.mjs`, y `CodeGenerationAgent` (generación completa) para integrar voz en un TSX de ~700 líneas.
3. **Overwrite destructivo**: `CodeGenerationAgent` re-escribió `SuperaritaViewport.tsx` completo con 9 KB de contenido parcial (original ~24 KB) → archivo truncado, dashboard 500. El contexto inyectado tiene tope de 16 KB (`BYEBUT_CODEGEN_CONTEXT_BYTES`), insuficiente para archivos grandes.
4. **Path con case incorrecto**: el agente escribió `superaritaviewport.tsx` minúscula; en Windows (FS case-insensitive) pisó el archivo real.
5. **Wall budget de 180 s** por step LLM en CPU → `wall_budget exceeded` en writers; el step de verify quedó `skipped`.

## 3. Capacidades del CLI (`scripts/swarm/swarm.mjs`)

```bash
# Goal libre (análisis/investigación — NO para escribir código)
node scripts/swarm/swarm.mjs goal "<texto>" --background

# Pipeline determinista desde JSON — LA VÍA PARA MISIONES
node scripts/swarm/swarm.mjs pipeline --file .local-runtime/swarm-missions/<mision>.json --wait

# Acción única
node scripts/swarm/swarm.mjs execute PatchAgent '{"file_path":"...","edits":[{"search":"...","replace":"..."}]}' --wait

# Git (todas las mutaciones pasan por GitAgent)
node scripts/swarm/swarm.mjs git status
node scripts/swarm/swarm.mjs git commit -m "msg" --yes -- <paths>

# Polling
node scripts/swarm/swarm.mjs task <task_id>
node scripts/swarm/swarm.mjs watch <task_id>
```

`SIDECAR_API_KEY`/`BYEBUT_AGENT_VC` se leen de `.env`; si faltan en shell, exportar los del proceso PM2 del sidecar (`pm2 env <id>`).

## 4. Formato de misión (`pipeline --file`)

```json
{
  "task_id": "mi-mision-001",
  "stop_on_failure": true,
  "steps": [
    {
      "agent_name": "RepoInspectorAgent",
      "task_type": "repo_inspect",
      "parameters": { "target_path": "landing-next/src/..." },
      "context_from_results": false
    },
    {
      "agent_name": "PatchAgent",
      "parameters": {
        "file_path": "landing-next/src/app/ide/superarita/page.tsx",
        "edits": [{ "search": "texto exacto actual", "replace": "texto nuevo" }],
        "nervio_intent": "write",
        "write_paths": ["landing-next/src/app/ide/superarita/page.tsx"]
      },
      "depends_on": [0]
    },
    {
      "agent_name": "UnitTestAgent",
      "parameters": { "target_path": "landing-next/src/app/ide/superarita/page.tsx" },
      "depends_on": [1],
      "context_from_results": true
    }
  ]
}
```

- `depends_on`: índices (0-based) de steps anteriores. Si una dep falla, el step se skipea honesto.
- `context_from_results: true`: inyecta `previous_results`/`assembled_context` en `task.context`.
- `stop_on_failure: true`: corta el pipeline al primer fallo (recomendado en misiones de escritura).
- `parameters` es libre: cada agente declara sus claves en `docs/AGENT_CONTRACTS.md` y `src/agent_contracts.rs`.

## 5. Secuencias canónicas por tipo de tarea

### A. Edit quirúrgico en archivo existente (lo más común)

```
1. PatchAgent        {file_path, edits:[{search,replace}]}        ← UN archivo por step
2. UnitTestAgent / verify manual (tsc/eslint del caller)
```

Reglas: `search` debe ser string único y exacto (copiar del disco, no de memoria). Un step = un archivo. Para cambios grandes en un archivo, varios `edits[]` en el MISMO step o varios steps PatchAgent con `depends_on` encadenado.

### B. Archivo nuevo de código

```
1. CodeGenerationAgent {allowed_files:[{path, mode:"create"}], instruction/spec}
   — SOLO archivos < ~30 KB y autocontenidos. Para TSX/React grandes,
     mejor escribirlo el agente externo o dividirlo.
2. PatchAgent (ajustes post-generación)
3. verify (tsc/eslint/tests)
```

### C. Feature frontend multi-archivo

```
1. RepoInspectorAgent / CodeAnalysisAgent   (read-only, contexto)
2. PatchAgent por archivo afectado          (depends_on:[0], uno por step, paths disjuntos)
3. CodeGenerationAgent                      (solo archivos nuevos, depends_on:[1..n-1])
4. verify step                              (depends_on: todos los writers)
```

### D. Endpoint Rust / sidecar

```
1. RepoInspectorAgent (contrato actual del módulo)
2. PatchAgent (src/*.rs — edits quirúrgicos)
3. verify: cargo check / tests (CommandExecAgent o verificación externa)
4. rebuild + health probe (manual: rebuild-sidecar.mjs)
```

### E. Documentación / docs vivos

```
1. WorkspaceWriterAgent o DocumentWriterAgent  (docs scoped — SÍ es su rol)
2. DocsVerifierAgent                           (verify)
```

### F. Git / commit / PR

```
swarm.mjs git status → git diff → git commit -m "..." --yes -- <paths>
(o GitAgent vía execute con nervio_intent:"write", write_paths)
```

## 6. Reglas anti-fallo (obligatorias)

1. **Un writer por path**: dos steps que escriben el mismo archivo en el mismo pipeline = conflicto de commitment Nervio. Serializar con `depends_on`.
2. **PatchAgent para edits, CodeGenerationAgent solo para archivos nuevos**. Nunca Overwrite sobre archivos >16 KB existentes.
3. **Verify al final con `depends_on` sobre TODOS los writers** — sin esto un fallo intermedio deja el repo roto en silencio.
4. **`stop_on_failure: true`** en misiones de escritura.
5. **Steps LLM chicos**: si un step genera código, que genere <200 líneas. Los archivos grandes se construyen por parches.
6. **Leer antes de escribir**: el `search` de PatchAgent sale del disco (`read`/`git show`), nunca de memoria ni del chat.
7. **Verificar contra disco después**: el swarm reporta `files_written` — confirmar con `git status`/`tsc` antes de declarar done (session-proof).
8. **Paths con case exacto**: el FS de Windows es case-insensitive pero el registry de paths del swarm puede no serlo — usar siempre el case real del archivo.

## 7. Deuda conocida del loop (pendiente, requiere rebuild del sidecar)

- Planner de `goal` no emite `depends_on` (0 en 695 steps auditados) → writers paralelos.
- `plan_to_pipeline_steps` no serializa writers con paths solapados.
- `CodeGenerationAgent` no tiene guard de "archivo existente grande → derivar a PatchAgent" (solo tope 64 KB).
- Wall budget de 180 s por step LLM es corto para CPU en archivos medianos.
- Case-sensitivity de paths no normalizada contra disco.
