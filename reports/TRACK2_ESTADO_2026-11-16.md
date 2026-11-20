# Track 2 — Ítems del roadmap independientes del wiring: estado real

> **Fecha**: 2026-11-16 · Verificación contra disco + git log.

## 2a. Peso muerto (ROADMAP 1.3) — ✅ mayormente ya resuelto

- `Candle/`, `vcpkg/`, `mobile/`, `byebut-pwa/`, `byebut_app/`, `src-tauri/`, `bin/*.exe`: **no existen** en raíz ni trackeados.
- `**/target/` está en `.gitignore` — no hay builds commiteados.
- Apps satélite (ROADMAP 1.5): **ya archivadas** en `_attic/` (`byebut-pwa`, `byebut_app`, `mobile`, `go-backend`) — `_attic/` está gitignored (`.gitignore:380`). Solo falta nota documental.
- Binarios trackeados restantes (~48MB, la mayoría artifacts de release intencionales):
  - `rust-sidecar/deploy/rust-sidecar-release-20261002/` — 22MB, snapshot de release viejo (3 .exe). Candidato a remover o mover a backups/ — **decisión del usuario** (es un artefacto de release, no basura obvia).
  - `landing-next/public/installers/ByeButAgent-v1.0.0.exe` — 21MB, installer publicado para downloads. **Mantener** (es el binario que descargan los usuarios).
  - `generated_apps/code_clone_army/release/*.exe` — 3.5MB, release de CCA. Revisar si se regenera en build.
  - `device-agent/installer/output/*` — 835KB, installers del agente.
  - `rust-sidecar/{execute_code_evolution,predict_code_future,scripts/rustup-init}.exe` — ejecutables sueltos en raíz del crate; `rustup-init.exe` es probablemente descargado por error. **Candidatos seguros a borrar** (no son release artifacts, son residuo de build local).
- Limpieza trivial pendiente: `landing-next/package-lock.json.backup` y `package.json.backup` están trackeados.

## 2b. Auto-patches DIANA (ROADMAP 1.4) — ✅ YA APLICADO

- Commit `f31af219` (2026-11-16 01:07): "DIANA auto_patches unwrap→expect en 4 crates" — 64 parches netos aplicados byte-level en rust-sidecar-core (30), rust-prediction-sidecar (29), rust-media-sidecar (4), rust-game-dev-sidecar (1). 5 parches en string literals revertidos (bug systemic de DIANA documentado en el commit).
- Verificado con `tmp_apply_diana.cjs` (dry-run propio): de los 158 auto_patches en `tmp_debt_*.json`, **112 stale** (ya aplicados), **36 ambiguos** (múltiples ocurrencias), **6 "aplicables" que son falsos positivos** — parches sobre string literals de tests/fixtures (ej: `code: Some("...unwrap()...")`, `c.matches(".unwrap()")`), aplicarlos corrompería datos de test. **No aplicar**.
- Script quedó en `tmp_apply_diana.cjs` por si se reusa.

## 2c. Agentes no registrados (ROADMAP 2.4) — ✅ YA RESUELTO

El ROADMAP_END_TO_END (2026-11-10) está desactualizado. Verificado en `rust-autonomous-sidecar/src/subagents/mod.rs`:

- `PredictionsAgent` → registrado línea 643 (`predictions::PredictionsAgent::new()`)
- `WorkflowAgent` → línea 644 (`PanelRagAgent::workflow()`)
- `CreativityAgent` → línea 645 (`PanelRagAgent::creativity()`)
- `MarketAgent` → línea 669 (`PanelRagAgent::market()`)

Los 4 ya son ejecutables vía `POST /api/v1/subagents/execute`. Además están en el keyword-router (lines 206-223) y en `next_steps` (lines 553-557).

## Pendientes reales que quedan de este track

| #   | Ítem                                                                                                | Acción                                        | Prioridad                        |
| --- | --------------------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------- |
| T1  | `rust-sidecar/*.exe` sueltos + `rustup-init.exe`                                                    | Borrar (residuo de build)                     | Baja — requiere OK del usuario   |
| T2  | `rust-sidecar/deploy/rust-sidecar-release-20261002/` (22MB)                                         | Decidir: borrar, mover a backups/, o mantener | Baja — decisión usuario          |
| T3  | `landing-next/*.backup` trackeados                                                                  | Borrar del repo                               | Baja                             |
| T4  | Documentar los 3 CLIs (device-agent, intelligent-cache, patent-forge) + apps en _attic en AGENTS.md | Doc                                           | Baja                             |
| T5  | Rescan DIANA post-patches para medir nuevo crash_risk_count (target roadmap: <10)                   | Correr DebtTrackerAgent                       | Media — requiere sidecars arriba |
| T6  | Testing agents [SIMULATED] en `testing.rs` — evaluar cuáles siguen mock                             | Auditoría                                     | Media                            |
