# Nervio

Sistema nervioso portable para trabajo multi-agente.

No es un framework de chat. Es un **cuerpo en disco** + una **médula determinista** + **eventos tipados**. Corre en un repo, en un dispositivo, en un pendrive, en CI. Cero red. Cero LLM adentro del reflexo.

Los modelos (Claude, Codex, un sidecar Rust, un script en el firmware) son células desechables. El estado no.

## Qué resuelve

- Un agente solo no escala cuando el trabajo se parte.
- N agentes en el mismo árbol se pisan y retrabajan.
- El chat no es un compromiso.

Nervio obliga tres cosas antes de que alguien escriba:

1. **Ownership** — la célula tiene contrato de paths.
2. **Commitment** — si otra célula ya prometió esos paths, se rechaza.
3. **Coupling** — si el grafo está acoplado, se serializa. Si no, se paraleliza.

Misma entrada → mismo reflexo. Replayable.

## Instalar

```bash
cd nervio
cargo install --path .
```

Binario único. Sin daemon.

## Usar en cualquier lado

```bash
# repo, carpeta de dispositivo, workspace de firmware
cd /donde/sea
nervio init --name mi-cosa --kind generic

nervio pulse
nervio status
```

Queda esto:

```
.nervio/
  nervio.toml          # contratos, unidades, pesos
  reflexes.toml        # copia humana de las reglas
  body.json            # vitales
  graph.json           # trabajo vivo
  events.jsonl         # nervio
  commitments.jsonl    # promesas
  decisions.jsonl      # reflexos
  decisions.md
  handoff.md           # lo que lee una célula que acaba de despertar
  cells/<id>.md
  hooks/post-change.sh
```

## Loop

```bash
# 1. declarar trabajo
nervio task --title "arreglar parser" --path src/parse.rs --owner implementer

# 2. preflight (exit 2 = REJECT)
nervio intent --from implementer --path src/parse.rs

# 3. comprometer
nervio promise --cell implementer --path src/parse.rs --invariant "no unwrap en hot path"

# 4. publicar lo que pasó (no un párrafo)
nervio event --from implementer --kind implement --path src/parse.rs --task T2 --tick

# 5. el gate de verify es TUYO (cargo test, pytest, west, robot)...
nervio done T2 --verify-ok
nervio handoff
```

Una célula nueva no pregunta “en qué estábamos”. Lee `.nervio/handoff.md`.

## Células por defecto

| id          | rol     | escribe          |
| ----------- | ------- | ---------------- |
| brain       | plan    | nada             |
| implementer | write   | `.` (estrechálo) |
| tester      | verify  | nada             |
| reviewer    | review  | nada             |
| growth      | predict | `.nervio/`       |
| sentry      | guard   | nada             |

Renombrá, agregá, partí paths por crate / paquete / partición de firmware en `nervio.toml`. El binario no sabe qué es Rust. Las unidades las declarás vos.

```toml
[[units]]
name = "core"
path = "crates/core"

[[units]]
name = "ui"
path = "apps/web"
```

Dos tareas en el mismo `unit` se tratan como acopladas.

## Médula

`nervio tick` mira el último evento (o `--id`) y emite uno o más reflexos:

- `admit` / `reject`
- `serialize` / `parallelize`
- `consensus` / `escalate` / `hold`
- `predict` — ranking determinista del grafo restante

No llama modelos. No “opina”.

## Dispositivos

El mismo binario:

- no necesita git (si no hay repo, `revision` queda vacío)
- no necesita red
- el hook `.nervio/hooks/post-change.sh` se puede colgar de un udev, de un cron, de un flash de firmware, de un file watcher

```bash
.nervio/hooks/post-change.sh device adjust firmware/app.bin
```

Cualquier runtime que pueda ejecutar un proceso o appendar una línea JSON a `events.jsonl` es una célula.

## Como librería

```rust
use nervio::{load, Event, EventKind, TickInput, tick};

let mut sys = load(".")?;
let ev = Event::new("implementer", EventKind::WriteIntent)
    .with_paths(vec!["src/lib.rs".into()]);
let out = tick(TickInput {
    cfg: &sys.config,
    graph: &sys.graph,
    commitments: &sys.commitments,
    event: &ev,
});
```

## Qué no es

- No es CrewAI / OpenAI Swarm / un group chat.
- No escribe código.
- No reemplaza el compilador ni los tests. El verify gate lo corrés vos y le decís `--verify-ok`.
- No promete que N agentes sean más rápidos en trabajo acoplado. En ese caso la médula **obliga serie**.

## Licencia

MIT. Copiá el crate a cualquier proyecto.
