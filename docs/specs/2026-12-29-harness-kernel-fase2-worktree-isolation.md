# Spec Técnica — Harness Kernel Fase 2: Aislamiento por `git worktree` + Merge vía `GitAgent`

- **Fecha**: 2026-12-29 (hora Uruguay, `America/Montevideo`, UTC-3)
- **Estado**: `draft` — núcleo implementado en `rust-autonomous-sidecar/src/worktree_isolation.rs`
- **Dependencia**: Fase 1 (`ticket_fsm.rs`, `context_packer.rs`)

## 1. Problema

En Fase 1, `nervio` evita colisiones de escritura rechazando `write_paths` simultáneos sobre el mismo working tree. Eso garantiza seguridad, pero limita el paralelismo real (a diferencia de DeepSeek Workers / Codex worktrees).

## 2. Solución determinista (sin LLM)

Cada `Ticket` mutante puede ejecutarse en un **git worktree aislado**:
- **Directorio**: `<worktree_root>/<sanitized_ticket_id>` (anti-traversal estricto).
- **Rama**: `ticket/<sanitized_ticket_id>` (creada desde `base_ref`, default `HEAD`).
- **Aislamiento**: el worker solo ve y modifica su propio worktree; el working tree principal queda intacto hasta que el ticket alcanza `TicketState::Completed`.
- **Merge gated**: solo se habilita el merge hacia la rama objetivo si:
  1. `ticket.state == TicketState::Completed` (todos los `done_when` requeridos pasaron).
  2. La operación de merge se delega explícitamente a `GitAgent` (`confirm = true`).
- **Limpieza**: `remove` borra el worktree y opcionalmente la rama efímera una vez mergeado o descartado.

## 3. Criterios de aceptación (`done_when`)

1. `cargo test -p rust-autonomous-sidecar --lib worktree_isolation` en verde:
   - sanitización anti-traversal de `ticket_id`
   - generación determinista de branch y args `git worktree add/remove`
   - gate fail-closed de merge (solo `TicketState::Completed` + `GitAgent`)
2. Sin LLM calls ni mutaciones directas de `git` fuera de `GitAgent`.
