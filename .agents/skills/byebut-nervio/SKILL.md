---
name: byebut-nervio
description: USE WHEN coordinating multi-agent writes, declaring file ownership, emitting Nervio events, running the nervio CLI (intent/promise/done/verify/handoff), checking .nervio/ state, or debugging medulla rejects/conflicts. NOT for general chat or single-file edits by the primary agent.
last_sync: 2026-12-27
sync_status: current
version: 1.0.1
---

# ByeBut Nervio — Sistema Nervioso Central

Nervio es la capa de coordinación determinista del repo (crate
`rust-sidecar/crates/nervio`, estado en `.nervio/`). La médula
(`medulla::tick`) enforcea ownership, commitments y verify-gate **sin LLM**.
Todo es replayable desde disco.

## Reglas de emisión

- `from` = id de célula de `.nervio/nervio.toml` (`brain`, `swarm`,
  `rust-sidecar`, `rust-autonomous`, `rust-media`, `rust-game-dev`,
  `rust-prediction`, `rust-shared`, `web`, `docs`, `skills`, `nervio`,
  `scripts`, `growth`, `tester`, `reviewer`, `sentry`).
- `human` y `hook:*` bypassean ownership (pero NO el chequeo de
  conflictos de commitments).
- Células sin `paths` en config no pueden emitir `write_intent`/`implement`
  con paths → reject "does not own".

## CLI (binario `nervio`, en `rust-sidecar/crates/nervio/src/bin/nervio.rs`)

```sh
cargo run --manifest-path rust-sidecar/crates/nervio/Cargo.toml --bin nervio -- <cmd>
# o el binario ya compilado: ./target/debug/nervio.exe <cmd>

nervio status                     # eventos, tareas abiertas, kill switch
nervio intent  --from CELL --path P... [--task T]   # declarar escritura
nervio promise --from CELL --path P... [--task T]   # commitment formal
nervio release --id cXXX                            # liberar commitment
nervio commitments                                 # ledger completo
nervio task --title T --owner CELL [--path P]...    # nodo en graph.json
nervio done --task ID --verify-ok|--verify-fail     # verify-gate
nervio event --from C --type KIND [--path P]...     # evento arbitrario
nervio verify                                     # corre verify.commands
nervio kill status|trip --by X --reason R|reset --from X --confirm
nervio events --tail N [--kind K] | handoff | pulse
```

## Gate del enjambre

`rust-autonomous-sidecar` emite telemetría vía `subagents/nervio_hook.rs`
→ `POST :8080/api/swarm/nervio/event`. Env:

- `BYEBUT_NERVIO_HOOK=off` desactiva.
- El gate bloqueante está activo por defecto. `BYEBUT_NERVIO_GATE=off`
  degrada explícitamente a advisory; no usarlo para coordinación del swarm.
- Un fallo al contactar Nervio bloquea escrituras (fail-closed).
- Todo contrato `workspace_write` debe declarar sus paths antes de tocar
  disco: `file_path`, `proposal.files`, `allowed_files[].path`,
  `write_paths`, `files` o `targets`. Sin paths, el writer se bloquea.
- La médula reserva cada intent admitido como commitment temporal. Un intent
  solapado se rechaza hasta `implement` o `custom:agent:execute`; luego el
  agente puede reintentar. Ante un proceso caído, revisar reservas con
  `node scripts/nervio/activate-nervio-writes.mjs` y liberar solo después
  de confirmar que el writer terminó.
- Chains y dúos emiten `custom:agent:handoff` con origen/destino antes de
  transferir el control.
- `parameters.nervio_cell` define la célula cuando el path no permite
  inferir ownership; `hook:autonomous` conserva el chequeo de conflictos,
  pero bypassa ownership.

## Anti-patrones

- NO emitir eventos con `from` inventado — la médula rechaza celdas
  desconocidas.
- NO usar Nervio como bus de chat — es coordinación, no mensajería.
- NO asumir que un `reject` de la médula es bug: es el gate funcionando.
