# CASINO_GAMES — Vertical de juegos de casino (play-money / B2B)

> Estado: implementado 2026-11-19. Motor Rust determinista + RNG
> provably-fair + agente orquestador + API HTTP.
>
> **ALCANCE LEGAL — leer primero**: este módulo es **play-money y
> licencia de contenido B2B**. NO procesa apuestas con dinero real, NO
> tiene wallets canjeables, NO es un casino operado. Vender los juegos a
> operadores licenciados es el modelo; operar uno propio requiere licencia
> (DGI/Lotería UY, Curazao, Malta, etc.) — fuera del scope de este código.

## Arquitectura

```
Cliente (UI / casino tercero)
  └─ Express :3002  /api/v1/game-dev/casino/*   (proxy autenticado)
       └─ rust-game-dev-sidecar :8090  /api/v1/game-dev/casino/*
            ├─ modules/casino/rng.rs      → ChaCha20Rng + commit-reveal blake3
            ├─ modules/casino/games/      → slots / roulette / crash (Rust puro)
            ├─ modules/casino/manifest.rs → GameManifest (paquete vendible)
            └─ api/casino.rs              → CasinoCatalog + endpoints

Orquestación (opcional, vía swarm):
  POST :8084/api/v1/subagents/execute
    {"task_type":"casino_game","agent_name":"CasinoGameAgent",
     "parameters":{"action":"generate","prompt":"slot egipcio"}}
```

El `SubagentOrchestrator` rutea automáticamente task_types que contengan
`casino|slot|roulette|crash_game|game_creator|slot_machine` a
`CasinoGameAgent` (registrado en `subagents/mod.rs`).

## Juegos implementados

| Juego          | Archivo             | Matemática                                                                                                                                                                     |
| -------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Slots 5×3      | `games/slots.rs`    | Simbolos ponderados, 5 paylines, wild+scatter, paytable entera. Configs: `default_olympus` (RTP sim ~0.952) y `default_classic` (~0.936) — calibradas por simulación 50k spins |
| Ruleta europea | `games/roulette.rs` | 37 pockets, orden WHEEL_ORDER real, straight/red/black/even/odd/low/high/dozen/column                                                                                          |
| Crash          | `games/crash.rs`    | `crash = max(1.00, (1-edge)/u)` con u∈(0,1]; centi-multipliers u64, house edge 1% default                                                                                      |

## Provably-fair (commit-reveal)

1. Al crear un paquete (`generate` o builtin): `server_seed` = 32 bytes
   aleatorios del SO; se publica `server_seed_commit = blake3(server_seed)`.
2. Cada play: `ChaCha20Rng::from_seed(blake3(server_seed|client_seed|nonce))`.
   Nonce monótono por paquete (o explícito del cliente para reproducir).
3. Verificación: `POST /games/{id}/verify {nonce, client_seed, bet, ...}`
   reproduce el resultado sin mutar estado. `GET /games/{id}?reveal=true`
   expone `server_seed_hex` para auditoría completa.

NUNCA usar `thread_rng()` para resultados — solo para generar el
server_seed inicial.

## API (vía :8090 directo o :3002 proxy)

```
GET  /api/v1/game-dev/casino/games
POST /api/v1/game-dev/casino/games/generate   {prompt, game_type?, with_assets?}
GET  /api/v1/game-dev/casino/games/{id}       ?reveal=true → server_seed_hex
POST /api/v1/game-dev/casino/games/{id}/play  {bet, client_seed?, nonce?, bets?, cashout?}
POST /api/v1/game-dev/casino/games/{id}/verify {nonce, client_seed, bet, bets?, cashout?}
```

- `play` en slots: `{bet}` → `{result: SlotsSpin}` (grid, line_wins, total_win).
- `play` en roulette: `{bet, bets:[{bet:{kind,...}, amount}]}`.
- `play` en crash: `{bet, cashout?}` (cashout en centi-mult: 200 = 2.00x).
- Builtins pre-cargados: `byebut-slots-olympus`, `byebut-slots-classic`,
  `byebut-roulette-eu`, `byebut-crash`.

## GameManifest — el paquete vendible

`manifest.rs` define el schema: `game_id`, `name`, `type`, `theme`
(palette/symbol_set/background_asset_id), `math` (rtp_target,
volatility, max_win_x, min/max bet), `assets[]` (asset_id + path +
ops_applied), `provably_fair`, `license` (`byebut-games-playmoney-v1`).

Los assets se generan por el pipeline existente
`POST /api/v1/assets/generate` con `genre:"casino"` (playbook:
chroma_key magenta + trim; symbol sheets con `slice_grid` explícito —
ver `docs/GAME_GENRE_PLAYBOOKS.md` §Casino) y se referencian en
`manifest.assets`. `with_assets` en generate está declarado pero NO
cableado en v1 — integración manual por ahora.

## CasinoGameAgent (swarm :8084)

`rust-autonomous-sidecar/src/subagents/casino_game_agent.rs`:

| parameters.action | Endpoint                | Notas                                                                                                                     |
| ----------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `generate`        | POST /games/generate    | requiere `prompt`; `game_type` opcional (auto-infer: ruleta/roulette→roulette, crash/avalanche/rocket→crash, resto→slots) |
| `list`            | GET /games              | default si no hay prompt ni game_id                                                                                       |
| `get`             | GET /games/{id}         | `reveal:true` expone server_seed                                                                                          |
| `play`            | POST /games/{id}/play   | `game_id` + `bet` (+bets/cashout/client_seed/nonce)                                                                       |
| `verify`          | POST /games/{id}/verify | reproduce un round por seeds                                                                                              |

ChainOrchestrator: un goal "creame un slot de temática X" puede encadenar
`PlanningAgent → CasinoGameAgent(generate) → UnitTestAgent →
SemanticReviewAgent` vía `parameters.chain`.

## Go-to-market (B2B)

| Segmento                   | Producto                                                              |
| -------------------------- | --------------------------------------------------------------------- |
| Operadores licenciados     | Juegos white-label: engine API + manifest + assets reskineables       |
| Streamers / casinos crypto | Minijuegos con marca propia — provably-fair es requisito del segmento |
| Social apps play-money     | Catálogo de juegos (sin fricción legal)                               |
| Agregadores                | Contenido vía API de catálogo                                         |

El demo play-money propio (futura UI) es el escaparate; el paquete
manifest+engine es el SKU.

## Verificación

- `cargo test -p rust-game-dev-sidecar` → 40 tests (casino: 22,
  incluidos determinismo por seed, distribución de crash, RTP sim).
- `cargo check -p rust-autonomous-sidecar` → limpio.
- Smoke: `GET :8090/health`, `GET :8090/api/v1/game-dev/casino/games`,
  `POST .../byebut-roulette-eu/play {"bet":10,"bets":[{"bet":{"kind":"red"},"amount":10}]}`
  (requiere `x-sidecar-key` si `SIDECAR_API_KEY` está seteada).

## Limitaciones honestas (v1)

- Slots usa picks ponderados por celda (no reel strips con stops) —
  matemática equivalente para paytable pero sin "near-miss" visual real.
- `generate` no produce assets automáticamente (`with_assets` no
  cableado); el LLM solo define nombre/paleta/symbol_set.
- El catálogo es en memoria: los paquetes generados se pierden al
  reiniciar el sidecar (los builtins se re-arman; seeds nuevos → commits
  nuevos). Persistencia JSONL = TODO si se vuelve producto.
- RTP de slots calibrado por simulación (±1%); no hay certificado de
  auditoría externa — declarado en manifest como `rtp_target` estimado.
