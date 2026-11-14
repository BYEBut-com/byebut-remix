# PLAN — Code Mirror (Espejo de Código) + Fixes de CodeImprovementAgent

> **Fecha**: 2026-11-12
> **Estado**: Fases 0–4 implementadas y verificadas (2026-11-12). **Fase 2**: `POST /api/v1/mirror/apply` → `CodeImprovementRequest` al agente (respuesta honesta con autonomía). **Fase 3**: `MirrorAutonomyTask` en `TickScheduler` grupo `Automation`, ciclo cada `MIRROR_INTERVAL_SECS` (default 6h): snapshot → options → dispatch top-3 solo si autonomía `Assisted`/`Full`. **Fase 4 CERRADA**: espejo recursivo + sellos tamper-evident — `mirror/seal.rs` cadena hash-encadenada (`seals.jsonl`, `seal_hash = sha256(prev|kind|ref_id|payload_hash|ts|seq)`) sellada en cada snapshot, `/apply` y ciclo autónomo; snapshot reporta `self_files`/`self_findings` (el mirror se audita a sí mismo); endpoints `GET /mirror/seals` + `/mirror/seals/verify`. NOTA honesta: es un log de evidencia local verificable, NO anclaje on-chain — el `head` de la cadena está listo para anclarse al L1 cuando exista un endpoint genérico de attestación (los actuales son específicos: bug bounty, ESG/CO2).
>
> **Enriquecimiento LLM (2026-11-13)**: `MirrorService::enrich_options` enriquece `suggested_fix` de las top-N opciones con el `AdvancedLLMClient` compartido de `main.rs` (el mismo del `CodeImprovementAgent`). Best-effort: sin cliente o si la generación falla queda el fix heurístico. API: `GET /mirror/options?enrich=true&enrich_limit=N` (default 5, máx 20). El ciclo autónomo (Fase 3) también enriquece antes de despachar. `OPENAI_BASE_URL` permite apuntar el provider OpenAI a proxies/LLM locales compatibles. Tests: 3 nuevos con mockito (reemplazo, fallback, no-op). Verificado en vivo contra mock OpenAI-compatible: `suggested_fix` reemplazado por salida del LLM en ~1.9s para 3 opciones. **Precisión (2026-11-13)**: `mirror/precision.rs` — LLM-as-judge con sampleo estratificado por categoría (determinista por `id`), contexto de ±6 líneas leído del archivo (resuelve prefix `ByeBut Remix/`), veredictos TP/FP/UNCERTAIN agregados por categoría y por regla. `GET /mirror/precision?sample=N` (N por categoría, default 5, máx 50) + `GET /mirror/precision/history`. Persiste en `data/mirror/precision.jsonl`. Primera medición real (Groq, sample=2): precision global 0.0 en muestra chica — los jueces detectaron FP reales (`unwrap()` tras `is_some()`, loops en archivos de test). Sirve para auto-calibrar pesos de reglas (pendiente). **Auto-calibración IMPLEMENTADA (2026-11-13)**: `ImprovementOption.rule_precision` + `options::calibrate_options` — `latest_options` agrega verdicts deduplicados por `finding_id` de todo `precision.jsonl` (`precision::rule_precisions`, suavizado Beta(1,1), solo reglas con ≥1 decisivo), multiplica `priority_score` por `0.5+precision` ∈ [0.5,1.5] y reordena. Reglas no medidas quedan neutras. Verificado en vivo sobre snapshot de `src/mirror`: 23/30 opciones calibradas (SQLInjection 117→78, CommandInjection→97.5). **Precision programada (2026-11-13)**: `maybe_run_precision` dentro de `run_cycle` — corre `measure_precision` si pasaron `MIRROR_PRECISION_INTERVAL_SECS` (default 24h) desde el último reporte; sample `MIRROR_PRECISION_SAMPLE` (default 3/categoría). Best-effort: sin LLM solo loguea; sella la corrida como `precision` en la cadena.
> **Metáfora guía**: el código se mira a sí mismo → entiende qué mejorar → propone opciones → (con autonomía graduada) actúa → aprende

---

## Contexto verificado (auditoría 2026-11-12)

| Pieza                                                                                            | Estado                                                                                                                         |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `code_evolution/` (10 engines: AST, bugs, seguridad, perf, refactor, generación, tests, sandbox) | ✅ Existe y compilado                                                                                                          |
| `CodeInspector` + `POST /api/agent/inspect`                                                      | ✅ Cableado (`api/agent.rs:907`, ruta en `agent_routes()` scope `/agent`)                                                      |
| `AgentCommands` (analyze/improve/fix_bugs/generate/refactor)                                     | ✅ Cableado vía `ChatInterface` con approval gating                                                                            |
| `CodeImprovementAgent` (swarm)                                                                   | ⚠️ Compila y tiene tests, pero **huérfano**: no se registra en `main.rs`, nadie emite `CodeImprovementRequest`, y tiene 4 bugs |
| `SelfReflectionSystem` (`autonomous/self_reflection.rs`)                                         | ✅ Existe — refleja sobre acciones del agente, no sobre código                                                                 |
| `SwarmOrchestrator::dispatch` + approval por tenant                                              | ✅ Infra lista para el loop cerrado                                                                                            |
| Deps disponibles en `rust-sidecar`                                                               | `walkdir`, `sha2`, `uuid`, `chrono`, `sqlx` (sqlite+pg)                                                                        |

---

## FASE 0 — Fixes de `CodeImprovementAgent`

Archivo: `rust-sidecar/src/swarm/agents/code_improvement_agent.rs`

### Fix 0.1 — El espejo está ciego: truncado a 1500 chars

**Problema**: `execute_improvement_cycle` corta cada archivo a 1500 chars (~5% de un archivo típico). El agente "ve" casi nada.

**Solución**: chunking por líneas con presupuesto de caracteres.

```rust
const MAX_CHUNK_CHARS: usize = 6000; // ~1500 tokens, seguro para rate limits de Groq

fn chunk_content(content: &str) -> Vec<String> {
    if content.len() <= MAX_CHUNK_CHARS {
        return vec![content.to_string()];
    }
    let mut chunks = Vec::new();
    let mut current = String::new();
    for line in content.lines() {
        if !current.is_empty() && current.len() + line.len() + 1 > MAX_CHUNK_CHARS {
            chunks.push(std::mem::take(&mut current));
        }
        current.push_str(line);
        current.push('\n');
    }
    if !current.is_empty() {
        chunks.push(current);
    }
    chunks
}
```

En `execute_improvement_cycle`: iterar chunks, llamar `analyze_and_propose` por chunk (file_path sufijado `path (part i/N)`), concatenar `proposed_content` de cada chunk en orden → un solo `CodeChangeProposal` para el archivo completo. Confidence = promedio. En `simulation_mode` los chunks devuelven el original → la concatenación reproduce el archivo intacto (invariante testeable).

**Tests**: archivo de 20K chars → N chunks que concatenados == original; archivo chico → 1 chunk.

### Fix 0.2 — Rollback es un stub que no restaura nada

**Problema**: `rollback_data: HashMap<String, Vec<String>>` guarda contenidos pero **pierde las rutas**; `rollback()` solo loguea.

**Solución**: cambiar a `HashMap<String, Vec<(String, String)>>` (task_id → [(file_path, original_content)]). `create_rollback_point` pushea `(file_path, content)`; `rollback()` itera y hace `tokio::fs::write(path, content)` real, con log por archivo restaurado y cleanup del entry.

### Fix 0.3 — `parse_test_output` siempre devuelve passed == total

**Problema**: parsea mal y devuelve `(passed, passed)` — los tests "pasan" por construcción.

**Solución**: iterar todas las líneas `test result: ...` (cargo emite una por binario + doctests), parsear segmentos `N passed` / `N failed` / `N ignored`, sumar. Retornar `(passed_total, passed_total + failed_total)`. Sin líneas → `(0,0)` (igual que antes).

### Fix 0.4 — Agente desconectado + simulation_mode incorrecto

**Problema**: (a) nadie lo registra ni le envía mensajes; (b) `simulation_mode` se activa con `api_key` vacío, lo cual es incorrecto para `LLMProvider::LocalDeepSeek` (api_key vacía por diseño) → el agente nunca usaría el modelo local.

**Solución**:

- Nuevo constructor `CodeImprovementAgent::with_llm_client(client: Arc<AdvancedLLMClient>, project_root: String)` que inyecta el cliente ya configurado y fija `simulation_mode = false`.
- En `new()`: `simulation_mode = api_key vacío && provider != LocalDeepSeek`.
- En `main.rs`, dentro del bloque `experimental_enabled` (~línea 1372, después de WebFilterAgent): registrar con `llm_clients.first()` si existe y `project_root = env::current_dir()` (rust-sidecar/ — donde `cargo check`/`cargo test` funcionan). Autonomía default = `Shadow` (solo propone, no aplica) — seguro por defecto; se sube vía `api/swarm.rs` agent_overrides.

**Fuera de scope (Fase 2)**: endpoint `/mirror/apply` que emita `SwarmMessagePayload::CodeImprovementRequest` vía `SwarmOrchestrator::dispatch`.

---

## FASE 1 — MirrorService (espejo pasivo)

### Archivos nuevos

```
rust-sidecar/src/mirror/
├── mod.rs          — exports + MirrorService struct
├── snapshot.rs     — MirrorSnapshot, MirrorScores, generación y persistencia
├── diff.rs         — DriftReport (diff temporal entre snapshots)
└── options.rs      — ImprovementOption[] priorizadas desde findings
rust-sidecar/src/api/mirror.rs — handlers + configure_mirror_routes()
```

Declarar `pub mod mirror;` en `lib.rs` (junto a los demás mods, orden alfabético ~línea 35).

### Estructuras

```rust
pub struct MirrorSnapshot {
    pub snapshot_id: String,          // uuid v4
    pub created_at: String,           // RFC3339 (chrono)
    pub repo_commit: Option<String>,  // git rev-parse HEAD (best-effort)
    pub files_scanned: usize,
    pub files_skipped: usize,
    pub content_hash: String,         // sha256 sobre paths+contents ordenados
    pub findings: Vec<InspectionFinding>,  // reusa agent_interface::code_inspector
    pub scores: MirrorScores,
}

pub struct MirrorScores {
    pub security_score: f64,      // 100 - penalización por findings críticos
    pub bug_risk_score: f64,
    pub performance_score: f64,
    pub overall_score: f64,
}

pub struct DriftReport {
    pub from_snapshot_id: String,
    pub to_snapshot_id: String,
    pub score_deltas: MirrorScores,
    pub new_findings: Vec<InspectionFinding>,      // por (file_path, line_start, title)
    pub resolved_findings: Vec<InspectionFinding>,
    pub persistent_findings: usize,
}

pub struct ImprovementOption {
    pub option_id: String,
    pub finding: InspectionFinding,
    pub priority_score: f64,       // severity_weight × confidence × category_weight
    pub estimated_effort: Effort,  // Small | Medium | Large (heurística por categoría)
    pub status: OptionStatus,      // Proposed | Approved | Applied | Rejected
}
```

### Recolección de archivos (`snapshot.rs`)

- `walkdir` desde paths configurables (default: `rust-sidecar/src`, `server/src`, `landing-next/src` — configurables por env `MIRROR_PATHS` separados por `;` o por request).
- Skip dirs: `target`, `node_modules`, `.git`, `dist`, `.next`, `_attic`, `recovery`.
- Extensiones: `.rs .ts .tsx .js .jsx .py .sol .html .css` (lang detect via `detect_language` existente en code_inspector).
- Máx por archivo: 512KB (skip + contador `files_skipped`).
- `content_hash`: sha256 incremental sobre `path\0content` ordenado por path.

### Persistencia (local-first, consistente con Blind Relay)

- JSONL append-only en `data/mirror/snapshots.jsonl` (path configurable `MIRROR_DATA_DIR`, default `./data/mirror/`).
- Cada línea = un `MirrorSnapshot` serializado. Lectura: parsear líneas, indexar por `snapshot_id`.
- Retención: últimos 500 snapshots (rotación simple al escribir).

### Scoring

```
security_score   = 100 - min(100, 25×crit + 10×warn + 2×info)   // solo categoría Security
bug_risk_score   = idem con BugRisk
performance_score= idem con Performance
overall_score    = promedio ponderado (security 0.4, bug 0.4, perf 0.2)
```

### Options (`options.rs`)

```
priority_score = severity_w × confidence × category_w
  severity_w: Critical=100, Warning=50, Info=10
  category_w: Security=1.3, BugRisk=1.2, Performance=1.0, SEO=0.6, A11y=0.6, Quality=0.8
estimated_effort (heurística):
  Security/BugRisk con suggested_fix → Small
  Performance → Medium
  SEO/A11y → Small
  CodeQuality/refactor → Large
Ordenar desc por priority_score. Top-N default 20.
```

### API (`api/mirror.rs`)

Scope `/api/v1/mirror` montado en `main.rs` junto a los otros `.service(...)`:

| Método | Ruta              | Descripción                                                                                                 |
| ------ | ----------------- | ----------------------------------------------------------------------------------------------------------- |
| POST   | `/snapshot`       | Corre inspección sobre paths (body: `{paths?, categories?}`), persiste y devuelve `MirrorSnapshot` + scores |
| GET    | `/snapshots`      | Lista snapshots (id, fecha, scores) — últimos N                                                             |
| GET    | `/snapshots/{id}` | Snapshot completo                                                                                           |
| GET    | `/diff?from=&to=` | `DriftReport` entre dos snapshots (default: últimos dos)                                                    |
| GET    | `/options?limit=` | `ImprovementOption[]` del último snapshot                                                                   |
| POST   | `/scan-status`    | (Fase 1.5) dispara snapshot en background — opcional, puede quedar fuera                                    |

`MirrorService` se instancia en `main.rs` (~línea 583, junto a `code_inspector`), compartido como `web::Data<Arc<MirrorService>>`, y reutiliza el `CodeInspector` existente (`Arc<Mutex<CodeInspector>>` ya está en main).

### Tests

- `chunk_content`: concat == original; respeta MAX_CHUNK_CHARS; archivo vacío.
- `parse_test_output`: fixture con 2 líneas `test result` (lib + doctests) → suma correcta.
- `rollback`: archivo temporal modificado → rollback → contenido original restaurado.
- `diff`: dos snapshots sintéticos → new/resolved correctos.
- `options`: ordering por priority_score.

### Orden de implementación

1. Fixes Fase 0 (este plan, archivo único + 3 líneas en main.rs)
2. `mirror/` module + tests unitarios
3. `api/mirror.rs` + mount en main.rs
4. `cargo check` + `cargo test -p byebut-sidecar mirror` + tests del agente
5. Actualizar `AGENTS.md` §0.1 con el nuevo módulo

### Criterio de éxito Fase 1

`POST /api/v1/mirror/snapshot` devuelve un snapshot real del repo; `GET /diff` muestra drift entre dos corridas; `GET /options` devuelve mejoras priorizadas. Sin tocar código de terceros.
