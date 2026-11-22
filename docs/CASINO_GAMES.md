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
            ├─ modules/casino/games/      → slots / roulette / crash / dice / baccarat / mines / plinko (Rust puro)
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

| Juego             | Archivo                               | Matemática                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Slots 5×3         | `games/slots.rs`                      | Simbolos ponderados, 5 paylines, wild+scatter, paytable entera. Configs: `default_olympus` (RTP sim ~0.952) y `default_classic` (~0.936) — calibradas por simulación 50k spins. **Free spins**: ≥`trigger_scatters` scatters → `spins` giros gratis al mismo line_bet (mismo stream RNG → verify los reproduce). **Pozo progresivo**: `jackpot{contribution, trigger_scatters, seed_amount}` — el API declara `pot_before` al engine, que paga `pot_before` si el grid llega al umbral de scatters. **v2**: `reels`/`rows` (3..=6 × 1..=4), `cascade{max_cascades, mult_step}` — ver §Slots v2 abajo |
| Slots 6×4 cascada | `games/slots.rs` (`default_megaways`) | v2: 6 rodillos × 4 filas, 26 paylines arbitrarias, cascada hasta 8 refills con multiplicador ×(k·mult_step). Builtin `byebut-slots-megaways`                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Slots reskin      | `games/slots.rs` (`default_fruity`)   | v1 puro (5×3, sin cascada) con set de símbolos frutal/coins/7s — demuestra que un reskin es solo config+manifest. Builtin `byebut-slots-fruity`                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Ruleta europea    | `games/roulette.rs`                   | 37 pockets, orden WHEEL_ORDER real, straight/red/black/even/odd/low/high/dozen/column                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Crash             | `games/crash.rs`                      | `crash = max(1.00, (1-edge)/u)` con u∈(0,1]; centi-multipliers u64, house edge 1% default                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Dice Under/Over   | `games/dice.rs`                       | Roll 0-9999 desde el stream seeded; `pick{kind:under\|over, target:2..=98}`. Payout `99/t` (under) / `99/(100-t)` (over) en centi-mult entero → house edge ~1% real. Builtin `byebut-dice` ("Provably Dice")                                                                                                                                                                                                                                                                                                                                                                                         |
| Baccarat          | `games/baccarat.rs`                   | Shoe de 8 mazos (416 cartas) barajado Fisher-Yates sobre el stream seeded. Reparto P/B x2 + reglas oficiales de 3ra carta completas (player saca 0-5; banker tabla completa). Natural 8-9. `baccarat_bets:[{kind,amount}]` - player 1:1, banker 0.95:1 (math entera), tie 8:1, side pairs 11:1. Player/banker bets hacen push (stake back) en tie. Builtin `byebut-baccarat` ("Baccarat Pro", RTP ~0.989)                                                                                                                                                                                            |
| Mines             | `games/mines.rs`                      | Grid 5×5, `mines` ∈ [1,24]. **Multi-paso**: cada destape/cashout es un `/play` con el MISMO nonce (minefield nonce) — el layout se re-deriva por Fisher-Yates parcial del stream seeded. `mines:{mines, revealed[], action:"reveal"\|"cashout", tile}` → `MinesRound` con `multiplier_centimult` vivo (mult = 0.99/chance, chance = C(25-m,k)/C(25,k)). Builtin `byebut-mines` ("Mines Classic", RTP ~0.97)                                                                                                                                                                                          |
| Plinko            | `games/plinko.rs`                     | 12 filas de pegs → 13 slots, path binario (1 u64/fila). 3 perfiles `risk:low\|medium\|high` con tablas de multiplicadores calibradas a EV ≈ 0.965 (test lo garantiza: falla si alguien regala RTP). `plinko:{risk}` → `PlinkoSpin` con `path[]` completo verificable jugada a jugada. Builtin `byebut-plinko` ("Plinko Neon")                                                                                                                                                                                                                                                                        |

### Hold&Win — diferido a fase 2b

Hold&Win (respin con rods "held" tras trigger) NO entró en esta fase:
el engine de slots v2 ya tiene `cascade` + `free_spins`, pero hold&win
requiere estado de "reels congelados" por posición dentro del bonus
loop — no es una variante de config limpia todavía. Queda documentado
como fase 2b: implementar como `HoldAndWinConfig` dentro de
`slots.rs` (bonus type separado de free_spins) o engine propio. NO hay
código roto ni stub — simplemente no existe todavía.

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

### Bonus y pozo (v1.2)

- **Free spins** (`SlotsConfig.free_spins`): al gatillar, `spin_with_pot`
  consume el mismo stream RNG para los giros gratis en orden fijo →
  `/verify` reproduce el `BonusRound` completo. Los bonus spins NO
  re-disparan bonus ni pozo (v1).
- **Pozo progresivo** (`SlotsConfig.jackpot`): estado server-side en
  `CasinoCatalog.pots` persistido en `casino-pots.json` (junto al
  catálogo). Aporte = `contribution × bet` por spin; al pagarse resetea
  a `seed_amount + aporte`. El engine es puro: recibe `pot_before` y
  devuelve `jackpot_win`/`pot_before` en `SlotsSpin` — `/verify` acepta
  `pot_before` en el body (es dato público, no secreto).
- **Nonce persistente**: cada `/play` con nonce automático appenda el
  paquete actualizado al JSONL — antes un restart volvía `next_nonce` a
  0 y repetía resultados ya jugados (agujero de auditoría cerrado).
- Builtins persistidos antes del jackpot reciben la config por
  `ensure_builtin_jackpots()` (migración en memoria, sin reescribir JSONL).

### Slots v2 (2026-11-19) — grids configurables + cascada

`SlotsConfig` se extendió con campos `Option` + `#[serde(default)]`:
manifests/configs viejos (JSONL persistido) deserializan sin cambios —
`None` = comportamiento v1 exacto.

| Campo JSON             | Tipo             | Default | Descripción                                                         |
| ---------------------- | ---------------- | ------- | ------------------------------------------------------------------- |
| `reels`                | `u32?`           | 5       | Rodillos, clampeado a 3..=6. Paylines deben tener `reels` entradas. |
| `rows`                 | `u32?`           | 3       | Filas por rodillo, clampeado a 1..=4. Máx 6×4 = 24 celdas.          |
| `cascade`              | `CascadeConfig?` | null    | Activa el evento cascada.                                           |
| `cascade.max_cascades` | `u32`            | —       | Máx refills por spin (0 = apagado).                                 |
| `cascade.mult_step`    | `u64`            | —       | Multiplicador de la cascada k = `k * mult_step` (k arranca en 1).   |

**Cascada**: las celdas que forman parte de líneas ganadoras (incluye
wilds que completaron la línea) desaparecen; cada rodillo se rellena
por arriba con picks ponderados del MISMO `ChaCha20Rng` (orden fijo:
rodillo izq→der, fila arriba→abajo). Se re-evalúa y repite hasta
`max_cascades` o hasta un refill sin wins (ronda vacía no se registra).
El refill consume RNG ANTES de los free spins — orden fijo → `/verify`
reproduce `SlotsSpin.cascades` completo sin cambios de API.

`SlotsSpin` nuevo campo: `cascades: Vec<CascadeRound>` donde cada ronda
expone `{grid, line_wins, multiplier, total_win}` (total_win ya incluye
el multiplicador). `total_win` del spin = inicial + cascadas + scatter +
jackpot + bonus.

**Alcance**: scatters, free spins y jackpot se evalúan SOLO sobre el
grid inicial — las cascadas no re-disparan bonus ni pozo. Los bonus
spins tampoco cascadean (v1). Paytable `pays[3]` indexa counts 3/4/5;
un count=6 (posible con `reels:6`) paga el multiplicador de 5.

**Builtins nuevos**: `byebut-slots-megaways` ("Megaways Lite", 6×4,
26 líneas, cascada×8, free spins 4 scatters→8 giros, pozo 1%/6 scatters)
y `byebut-slots-fruity` ("Fruity Classic", reskin v1 de `default_classic`
con símbolos frutales — mismo engine, otro `slots_config`).

Compatibilidad: configs persistidas viejas cargan igual (`None` en los
campos nuevos); spins v1 devuelven `cascades: []`. Frontend: leer
`result.cascades[]` para animar refills y `config.slots_config.reels/rows/
paylines/cascade` vía `GET /games/{id}?config=1`.

## API (vía :8090 directo o :3002 proxy)

```
GET  /api/v1/game-dev/casino/games
GET  /api/v1/game-dev/casino/stats          → plays/wins/volume por game_id + pots
POST /api/v1/game-dev/casino/games/generate   {prompt, game_type?, with_assets?}
GET  /api/v1/game-dev/casino/games/{id}       ?reveal=true → server_seed_hex
POST /api/v1/game-dev/casino/games/{id}/play  {bet, client_seed?, nonce?, bets?, cashout?, pick?, baccarat_bets?, mines?, plinko?}
POST /api/v1/game-dev/casino/games/{id}/verify {nonce, client_seed, bet, bets?, cashout?, pick?, baccarat_bets?, mines?, plinko?}
```

- `play` en slots: `{bet}` → `{result: SlotsSpin}` (grid, line_wins,
  total_win, `bonus?`, `jackpot_win`, `pot_before`, `cascades[]` en v2).
- `play` en roulette: `{bet, bets:[{bet:{kind,...}, amount}]}`.
- `play` en crash: `{bet, cashout?}` (cashout en centi-mult: 200 = 2.00x).
- `play` en dice: `{bet, pick:{kind:"under"|"over", target:2..=98}}` →
  `{result:{roll:0-9999, target, kind, valid, win, bet}}`. `win` es el
  total retornado (incluye stake) si gana; 0 si pierde o pick inválido
  (`valid:false`, fail-soft determinista — el roll se consume igual).
  Payouts: under t → `bet*99/t` aprox (centi-mult `9900/t`); over t →
  `bet*99/(100-t)`. RTP teórico ~0.99.
- `verify` en dice: mismo body con `pick` → reproduce `DiceRound`.
- `play` en baccarat: `{bet, baccarat_bets:[{kind,amount}]}` donde
  `kind` ∈ `player|banker|tie|player_pair|banker_pair` →
  `{result:{player_cards:["AS",..], banker_cards:[..], player_total,
banker_total, natural, winner:"player"|"banker"|"tie",
bets:[{kind,amount,won,push,payout}], total_bet, total_return}}`.
  Cartas se serializan como strings `"AS"/"10H"/"KC"` (rank A,2-9,10,J,Q,K
  - suit S,H,D,C). `payout` incluye stake; en `push` = amount (player/
    banker bets empatan → stake devuelto). Banker paga `amount +
floor(amount*95/100)`. Requiere `baccarat_bets` no vacío y cada
    `amount` dentro de `[min_bet,max_bet]` del manifest (si no → 400).
    `bet` del request no se usa para el juego — las stats toman
    `total_bet`/`total_return` del resultado.
- `verify` en baccarat: mismo body con `baccarat_bets` → reproduce
  `BaccaratRound` completo (shoe, cartas, winner, payouts).
- `play` en mines: `{bet, mines:{mines, revealed, action, tile}}` —
  MULTI-PASO: primer play con nonce automático, luego reenviar el
  nonce devuelto para reveal/cashout de la misma ronda. `verify`
  reproduce la acción exacta (mismo pick + nonce → mismo layout).
- `play` en plinko: `{bet, plinko:{risk:"low"|"medium"|"high"}}` →
  `PlinkoSpin` con `path[]` (decisión por fila) + `slot` + win.
- `verify` en slots con pozo: incluir `pot_before` del resultado original.
- `GET /games/{id}` expone `pot` cuando el juego tiene jackpot config.
- `GET /stats` → `{games: {<id>: {plays, wins, volume, returned}},
pots: {<id>: amount}}`. Se alimenta de `reports/casino-stats.jsonl`
  (env `BYEBUT_CASINO_STATS_PATH`): un append por play en el handler
  (fire-and-forget, nunca bloquea). `wins` cuenta plays con payout>0.
- Builtins pre-cargados: `byebut-slots-olympus`, `byebut-slots-classic`,
  `byebut-slots-megaways`, `byebut-slots-fruity`,
  `byebut-roulette-eu`, `byebut-roulette-neon`, `byebut-roulette-crypto`,
  `byebut-crash`, `byebut-dice`, `byebut-baccarat`,
  `byebut-mines`, `byebut-plinko`.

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

| parameters.action | Endpoint                | Notas                                                                                                                                                                                                                                             |
| ----------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generate`        | POST /games/generate    | requiere `prompt`; `game_type` opcional (auto-infer: ruleta/roulette→roulette, crash/avalanche/rocket→crash, dice/dado/under-over→dice, baccarat/banca/punto y banca→baccarat, mines/minas/buscaminas→mines, plinko/pachinko→plinko, resto→slots) |
| `list`            | GET /games              | default si no hay prompt ni game_id                                                                                                                                                                                                               |
| `get`             | GET /games/{id}         | `reveal:true` expone server_seed                                                                                                                                                                                                                  |
| `play`            | POST /games/{id}/play   | `game_id` + `bet` (+bets/cashout/pick/client_seed/nonce)                                                                                                                                                                                          |
| `verify`          | POST /games/{id}/verify | reproduce un round por seeds                                                                                                                                                                                                                      |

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

## Persistencia del catálogo (v1.1)

- `api/casino_store.rs` — JSONL append-only: una línea `StoredPackage`
  por juego (manifest + configs + `server_seed` en hex + `next_nonce`).
  El `commit` NO se persiste: se recomputa con `server_seed_commit`.
- Path: env `BYEBUT_CASINO_CATALOG_PATH`, default
  `reports/casino-catalog.jsonl` (relativo al CWD del sidecar).
- `CasinoCatalog::new()` → `load_persisted()` → `seed_builtins()`.
  Los seeds persistidos ganan: builtins existentes se saltan, no se
  regeneran → **commits estables entre reinicios** (requisito fairness
  B2B). Líneas corruptas se skipean con warn, nunca abortan el boot.
- Los builtins también se persisten en el primer boot (insert() único
  punto de escritura) — una sola línea por juego, sin duplicados.
- UI play-money v1.2: `/ide/casino` en landing-next —
  `components/ide/casino/` con `CasinoPanel` (orquestador: catálogo,
  créditos, verify) + `SlotsMachine` (rodillos animados con strip
  scroll, auto-play de free spins con banner "GIRO GRATIS i/n",
  celebración de jackpot, highlight de líneas ganadoras vía paylines
  del `?config=1`, ticker de pozo) + `CrashGame` (curva SVG animada del
  multiplicador, marcador de cashout) + `RouletteTable` (bolilla con
  color + historial de últimos 12) + `DiceGame` (display LCD) +
  `BaccaratTable` (mesa verde con cartas) + `MinesGame` (grid 5×5
  multi-paso: destapes con multiplicador vivo, cashout, verify por
  nonce — el componente hace sus propios `/play` porque mines es
  inherentemente multi-acción) + `PlinkoGame` (bola animada fila a
  fila siguiendo `path[]` del engine hasta el slot multiplicador).
  Lobby con búsqueda/filtros/favoritos/orden + `GameEmblem` (identidad
  SVG por tipo) + `CasinoAvatar` (host procedural con blink, mirada
  al cursor y emotes) + celebration tiers de audio (winTier/duck).
  Auto-play (AUTO) encadena spins al
  terminar la animación. Iconos de símbolos: SVG propios en
  `symbols.tsx` (set Olympus/Classic + fallback tipográfico). Badge
  "Play-money — sin apuestas reales" + verificación de rounds.
  Fix verify: se compara `recomputed` (verify) contra `result` (play)
  — antes comparaba `resp.result` que en verify es undefined → falso
  "differs".

## Verificación

- `cargo test -p rust-game-dev-sidecar casino` → 73 tests (incluye
  roundtrip JSONL, append/load, hex, seed estable, cascada v2:
  determinismo, multiplicador, verify con pot; dice: determinismo,
  verify-reproducible, targets 2/98, inválidos fail-soft; baccarat:
  determinismo, verify-reproducible, shoe 416×8, tabla completa de
  tercera carta, natural, payouts banker 0.95/push en tie; stats:
  roundtrip + agregado por game_id).
- Persistencia E2E verificada: generate → línea en JSONL → restart →
  mismo `server_seed_commit` (olympus `3a88d8de…`, vintage
  `1d05796a…`), sin líneas duplicadas.
- `npx tsc --noEmit` en landing-next → sin errores en archivos casino.
- `cargo test -p rust-game-dev-sidecar` → 40 tests (casino: 22,
  incluidos determinismo por seed, distribución de crash, RTP sim).
- `cargo check -p rust-autonomous-sidecar` → limpio.
- Smoke: `GET :8090/health`, `GET :8090/api/v1/game-dev/casino/games`,
  `POST .../byebut-roulette-eu/play {"bet":10,"bets":[{"bet":{"kind":"red"},"amount":10}]}`
  (requiere `x-sidecar-key` si `SIDECAR_API_KEY` está seteada).

## Export de paquetes B2B

- `GET /api/v1/game-dev/casino/games/{id}?config=1` → incluye
  `config.slots_config`/`config.crash_config` (paytable, símbolos,
  crash params) además del manifest. `?reveal=true` sigue siendo el
  único camino que expone `server_seed_hex`.
- `scripts/export_casino_package.mjs` — genera el paquete vendible:

  ```
  node scripts/export_casino_package.mjs --all            # los 5 juegos
  node scripts/export_casino_package.mjs --game byebut-crash
  node scripts/export_casino_package.mjs --all --reveal   # auditoría interna
  ```

  Salida en `packages/byebut-games/<game_id>/`:
  - `package.json` — ficha comercial (commit, licencia, nonce inicial)
  - `manifest.json` — GameManifest completo (tema, math, assets)
  - `math.json` — config ejecutable + spec de fairness
    (`blake3(server_seed|client_seed|nonce)` → ChaCha20Rng)
  - `INTEGRATION.md` — guía de integración + disclaimer play-money/B2B

  `--reveal` escribe `server_seed_hex` en math.json con flag
  `AUDIT_ONLY` — nunca distribuir seeds a clientes.

## Limitaciones honestas (v1)

- Slots usa picks ponderados por celda (no reel strips con stops) —
  matemática equivalente para paytable pero sin "near-miss" visual real.
- `generate` no produce assets automáticamente (`with_assets` no
  cableado); el LLM solo define nombre/paleta/symbol_set.
- Persistencia = JSONL local del sidecar (single-writer). Multi-instancia
  o multi-tenant requiere store externo — fuera de scope v1.
- `server_seed` queda en el JSONL en hex: el archivo es material sensible
  (quien lo lea puede "revelar" seeds pasados). Protegido por permisos de
  filesystem; no exponer el path por HTTP.
- UI play-money: créditos solo en memoria del browser (localStorage no
  usado — se resetean al recargar; "Recargar" = reset manual).
- RTP de slots calibrado por simulación (±1%); no hay certificado de
  auditoría externa — declarado en manifest como `rtp_target` estimado.
