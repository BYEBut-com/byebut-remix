---
name: byebut-nervio
description: USE WHEN coordinating multi-agent writes, declaring file ownership, emitting Nervio events, running the nervio CLI (intent/promise/done/verify/handoff), checking .nervio/ state, or debugging medulla rejects/conflicts. NOT for general chat or single-file edits by the primary agent.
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
- `BYEBUT_NERVIO_GATE=on` convierte `write_intent` en gate bloqueante
  (default off = advisory, fail-open si :8080 cae).
- Tasks con `parameters.paths`/`files` declaran paths; `parameters.nervio_cell`
  elige la célula (default `hook:autonomous`).

## Anti-patrones

- NO emitir eventos con `from` inventado — la médula rechaza celdas
  desconocidas.
- NO usar Nervio como bus de chat — es coordinación, no mensajería.
- NO asumir que un `reject` de la médula es bug: es el gate funcionando.
