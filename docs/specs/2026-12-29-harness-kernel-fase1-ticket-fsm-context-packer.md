# Spec Técnica — Harness Kernel Fase 1: Ticket FSM + Context Packer determinista (sin LLM)

- **Fecha**: 2026-12-29 (hora Uruguay, `America/Montevideo`, UTC-3)
- **Estado**: `draft` — lista para revisión/ejecución swarm-first
- **Alcance**: `rust-autonomous-sidecar/` (núcleo determinista), integración con `rust-prediction-sidecar/` y `rust-sidecar/crates/nervio/`
- **Principio rector**: **el harness es 100% Rust determinista, sin LLM en el loop de control.** El LLM (si una tarea lo necesita) es solo un *worker* reemplazable detrás de contratos verificables.

---

## 1. Objetivo

Unificar las piezas ya existentes de ByeBut en un único contrato de ejecución end-to-end para cada unidad de trabajo (**Ticket**):

- **Router / Reactividad**: `rust-autonomous-sidecar/src/event_reactor.rs` + `event_hub.rs`
- **Contención / Permisos**: `rust-autonomous-sidecar/src/containment.rs` + `repair_policy.rs`
- **Routing por reputación**: `rust-autonomous-sidecar/src/silicon.rs` (escala 2D `A–F` por `(agente, familia)`)
- **Coordinación de escritura**: `rust-sidecar/crates/nervio/` (`write_paths` default-deny)
- **Aprendizaje calibrado**: `rust-prediction-sidecar/` (Brier descontaminado + battery canónica)
- **Auditoría**: hash-chain BLAKE3 (`rust-dev-core-gateway` / JSONL append-only)

Esta Fase 1 cierra dos brechas concretas:
1. **Ticket FSM explícita** con criterios verificables de cierre (`done_when`).
2. **Context Packer determinista en 3 capas** (compactación sin LLM) para evitar degradación de contexto (*attention decay*) en tareas largas.

---

## 2. Ticket FSM (Máquina de Estados Finita)

### 2.1 Estructura propuesta (`rust-autonomous-sidecar/src/ticket_fsm.rs`)

```rust
pub enum TicketState {
    Queued,          // Creado por evento (event_reactor) o invocación explícita
    Gated,           // Evaluado por containment.rs + repair_policy.rs + nervio
    ContextPacked,   // Context Packer armó el paquete determinista (3 capas)
    Dispatched,      // Asignado al agente según grado 2D en silicon.rs
    Verifying,       // Ejecutando criterios verificables de done_when
    Completed,       // Todos los done_when pasaron + outcome enviado a prediction-sidecar
    Failed,          // Error o done_when fallido (elegible para retry acotado)
    Escalated,       // Requiere aprobación humana (mutación sensible o racha de fallos)
    Halted,          // Cortado por containment.rs (kill-switch global o par suspendido)
}

pub struct DoneWhen {
    pub id: String,
    pub kind: DoneWhenKind, // CargoTest | TypeCheck | DocsVerify | FileExists | DiffNonEmpty | CustomCommand
    pub target: String,
    pub required: bool,
}

pub struct Ticket {
    pub id: String,
    pub source: String,          // e.g. "event_reactor:spec.candidate", "api:execute", "cron:debate-dispatch"
    pub domain: String,          // familia para silicon.rs (code | workflow | docs | security | ...)
    pub write_paths: Vec<String>,
    pub required_grade: char,    // 'A'..'F'
    pub state: TicketState,
    pub attempt: u8,
    pub max_attempts: u8,
    pub done_when: Vec<DoneWhen>,
    pub context_hash: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}
```

### 2.2 Transiciones permitidas (fail-closed)

| Desde | Hacia | Condición determinista |
|---|---|---|
| `Queued` | `Gated` | Schema válido + `write_paths` declarados si la op es mutante. |
| `Gated` | `ContextPacked` | `containment::check()` OK + `repair_policy` permite + lease de `nervio` si hay `write_paths`. |
| `Gated` | `Escalated` | Operación mutante sin aprobación o `required_grade` no alcanzable. |
| `Gated` | `Halted` | Kill-switch activo o par `(agente, familia)` suspendido. |
| `ContextPacked` | `Dispatched` | Agente seleccionado por `silicon.rs` cumple `grade >= required_grade`. |
| `Dispatched` | `Verifying` | Worker retornó salida estructurada (exit code, diff, artifacts). |
| `Verifying` | `Completed` | Todos los `done_when` con `required = true` pasaron. |
| `Verifying` | `Failed` | Algún `done_when` requerido falló y `attempt >= max_attempts`. |
| `Verifying` | `ContextPacked` | Retry acotado (`attempt < max_attempts`), re-empaquetando el error clasificado. |

### 2.3 Persistencia append-only

- Cada transición se registra en `.agents/data/tickets_audit.jsonl` con `ticket_id`, `from`, `to`, `reason`, `context_hash`, `timestamp`.
- Al pasar a `Completed` o `Failed`, se emite un outcome estructurado a `rust-prediction-sidecar` (sin circularidad: `source = "ticket_fsm"`).

---

## 3. Context Packer determinista (3 capas, sin LLM)

### 3.1 Módulo propuesto (`rust-autonomous-sidecar/src/context_packer.rs`)

Reemplaza el volcado crudo de historial de chat por un paquete acotado, reproducible y hasheado (`blake3` / `sha256` según crate disponible):

| Capa | Presupuesto sugerido | Contenido exacto | Fuente de verdad |
|---|---|---|---|
| **Capa 1 — Invariantes y contrato** | ~20% del budget | `ticket.id`, `domain`, `write_paths`, `done_when`, restricciones de `repair_policy`. | `Ticket` + `agent_contracts.rs` |
| **Capa 2 — Estado externalizado vivo** | ~50% del budget | Diff relevante, últimos errores clasificados (del intento previo si es retry), extracto mínimo de archivos en `write_paths` / `.harness/facts.json`. | Disco + git + `Verifying` output |
| **Capa 3 — Memoria experiencial (top-k)** | ~30% del budget | Top-k entradas de la battery canónica / learnings destilados filtrados por `domain`. | `.agents/training/canonical/` / `rust-prediction-sidecar` |

### 3.2 Reglas duras

- **Cero LLM** para resumir o comprimir en el packer. Todo es truncado determinista por prioridad, deduplicación y hash.
- **Trazabilidad**: `ticket.context_hash` se calcula sobre el paquete serializado antes de despachar; si un retry produce el mismo `context_hash`, se escala (`Escalated`) en lugar de repetir en loop el mismo fallo.
- **Compatibilidad**: si `rust-prediction-sidecar` está caído, Capa 3 degrada a vacío (`degraded: true`) sin bloquear Capa 1 y Capa 2.

---

## 4. Superficie HTTP interna (mínima)

Montada en `rust-autonomous-sidecar` (y proxeada con `requireAdmin` desde `server/routes/subagents.ts`):

- `POST /api/v1/tickets` — crea un `Ticket` en `Queued` (y opcionalmente corre hasta `Dispatched`).
- `GET /api/v1/tickets/:id` — estado actual + historial de transiciones.
- `GET /api/v1/tickets` — lista filtrable por `state` / `domain`.
- `POST /api/v1/tickets/:id/approve` — desbloquea un ticket en `Escalated` (exige confirm humano).

---

## 5. Criterios de aceptación (`done_when` de esta spec)

1. `cargo test -p rust-autonomous-sidecar --lib ticket_fsm` en verde:
   - transiciones válidas e inválidas (fail-closed)
   - detección de retry con mismo `context_hash` → `Escalated`
   - `Halted` bloquea cualquier avance cuando `containment` está tripped
2. `cargo test -p rust-autonomous-sidecar --lib context_packer` en verde:
   - respeto estricto de presupuesto por capa
   - degradación limpia sin `rust-prediction-sidecar`
   - determinismo (mismos inputs → mismo `context_hash`)
3. `npm run docs:verify` sin errores nuevos.
4. No introducir ningún LLM call en `ticket_fsm.rs` ni en `context_packer.rs`.

---

## 6. Siguientes fases (fuera del alcance de Fase 1)

- **Fase 2**: aislamiento de workers por `git worktree` temporal por ticket + merge gated vía `GitAgent`.
- **Fase 3**: registro único de capacidades (unificar `agent_contracts.rs`, `.agents/skills/`, `.agents/forge-specs/` y MCP).
- **Fase 4**: UI interna en `/lab/chatbot-ia` (o IDE chat-first) para ver tickets, transiciones y aprobaciones en vivo.
