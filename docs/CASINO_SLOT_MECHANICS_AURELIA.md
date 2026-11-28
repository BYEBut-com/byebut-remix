# Slot Engine — análisis destilado de Aurelia XR Casino (AI Studio)

> Fuente analizada: `~/Downloads/aurelia-xr-casino` (export de
> `ai.studio/apps/08231005-a794-460e-9165-232f83e5caab`, 2026-11-28).
> ~8.300 líneas TS vanilla + Vite + **xrblocks** (framework XR de AI Studio:
> Three.js + `@pmndrs/uikit` para UI espacial WebXR).

## Qué es Aurelia

Demo de casino 3D/XR con 4 tragamonedas. **No es producción**: sin backend,
sin persistencia, sin dinero real, RTP declarado pero no verificado por
simulación, "provably fair" cosmético (hash client-side sin server seed).

### Arquitectura (patrón a copiar)

| Capa         | Archivo                    | Rol                                                                                                                                                                                                                                   |
| ------------ | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine puro  | `src/engine/`              | `types.ts` contratos, `machines.ts` las 4 máquinas **como datos** (`MachineConfig`), `rng.ts` Mulberry32 + hash, `evaluator.ts` despacho por `mechanic`, `casinoStore.ts` store observer, `slotEngine.test.ts` tests con `forcedGrid` |
| Render       | `src/three/`               | Todo procedural: lounge (650 ln), gabinete (1.220 ln), mascotas por primitivas (520 ln), texturas canvas (1.038 ln)                                                                                                                   |
| Orquestación | `src/casino/CasinoApp.ts`  | `xb.Script`: un store → 3 renderers (HUD DOM, UICard XR world-space, gabinete 3D)                                                                                                                                                     |
| Audio        | `src/audio/CasinoAudio.ts` | SFX 100% WebAudio sintetizado, cero samples                                                                                                                                                                                           |

### Las 4 mecánicas (enum `EngineMechanic`)

1. `paylines-20` — 20 líneas fijas, wild x2, gamble red/black (solo Drácula).
2. `ways-243-cascade` — 243 formas adyacentes + cascadas con multiplicador por tabla `[1,2,3,5,5]`.
3. `cluster-4x4-cascade` — clusters 4+ por flood-fill (wild puentea), "meteoritos" precargan multiplicadores x2/x3 en celdas, jackpot por cluster gigante.
4. `classic-3x3-hold-wheel` — hold de máx. 2 rodillos (estado cross-spin) + rueda 3D de bonus.

Detalles de diseño notables:

- `forcedGrid` en `evaluateSpin` → tests deterministas sin depender del RNG.
- `computeFairHash(clientSeed, nonce, machineId)` por spin, visible en historial.
- Personajes dominio público (Drácula, Cleopatra) + 2 IPs originales — `metadata.json` lo declara: "sin derechos de imagen".
- Detección de WebGL por software (SwiftShader) → desactiva AA/sombras + `fenceSync` pacing para no arrastrar el preview.
- `.aistudio/artifacts/brain/<id>/.tempmediaStorage/` — ~35 screenshots de diagnóstico del loop del agente de AI Studio (debuggea por render, no por logs).

### Trampas detectadas (no copiar)

- Deps infladas del template xrblocks (`@google/genai`, `openai`, `mediapipe`, `spark`, `rapier3d`, `three-pathfinding`…) — ninguna se importa.
- `theoreticalRtp` (96.2–96.8%) es etiqueta: pesos/payouts nunca se simularon.
- Fair hash no prueba nada sin server-seed reveal.
- Jackpot de Dinos hardcodea `symbolId === 'trex'` dentro del evaluator genérico.
- `holdCols` requiere estado cross-spin — el engine de Aurelia lo resuelve en el store, no en el evaluator.

## Estado del engine ByeBut (`rust-game-dev-sidecar/src/modules/casino/`)

El engine propio **ya supera a Aurelia en fundamentos**:

- **Provably-fair real**: commit-reveal blake3 (`rng.rs`) — server_seed + client_seed + nonce, verificable por `/verify`. Aurelia no tiene backend.
- **Matemática entera u64**: sin floats en payouts (Aurelia usa floats).
- **RNG determinista**: `ChaCha20Rng` por resultado, orden de consumo fijo y documentado → verify reproduce todo (cascadas incluidas).
- **Config-driven**: `SlotsConfig` + `SlotsMechanic` implícito (paylines), `reels`/`rows` configurables (3..=6 / 1..=4), cascada con multiplicador, free spins, jackpot progresivo (`pot_before` declarado por spin — engine sigue siendo función pura).
- **4 factories**: olympus, classic, megaways-lite (6×4 + 26 líneas + cascada), fruity (reskin = solo config nueva).
- **Tests**: determinismo por seed, clamp de bets, RTP por simulación 50k spins con bounds sanos, verify-safe con pot.

### Brecha vs Aurelia (lo portado en esta iteración)

| Mecánica Aurelia                                  | Estado ByeBut | Acción                                                  |
| ------------------------------------------------- | ------------- | ------------------------------------------------------- |
| paylines                                          | ✅ nativo     | —                                                       |
| ways-243-cascade                                  | ❌            | **Portado**: `mechanic = "ways"`                        |
| cluster-4x4-cascade (+ multiplicadores en celdas) | ❌            | **Portado**: `mechanic = "cluster"`                     |
| hold-wheel (estado cross-spin)                    | ❌            | Pendiente — requiere estado; documentado abajo          |
| bonus wheel 3D                                    | ❌            | Pendiente — es feature de render + engine, no solo math |
| gamble red/black                                  | ❌            | Posible como mini-juego aparte (ya hay `dice`/`mines`)  |
| fair hash client-side                             | ✅ superado   | blake3 commit-reveal real                               |

## Implementación (engine Rust)

`SlotsConfig` gana dos campos serde-default (backward compatible):

```rust
pub enum SlotMechanic { Paylines, Ways, Cluster }  // default: Paylines

pub struct WaysConfig {
    pub bet_divisor: u64,        // unit bet = bet / divisor (default 20)
    pub mult_divisor: u64,       // divisor extra del win final (default 1)
}

pub struct ClusterConfig {
    pub min_size: usize,                     // default 4
    pub bet_divisor: u64,                    // default 5
    pub size_pays: Vec<(u32, u64)>,          // (min_count, mult) ordenado
    pub cell_multipliers: bool,              // "meteoritos" x2/x3
    pub mult_divisor: u64,                   // divisor extra (default 1)
}
```

`mult_divisor` es la mejora clave sobre Aurelia: sus payouts son floats
(`1.6`, `3.5`); acá todo es `u64`, así que el ajuste finito del RTP se hace
dividiendo el monto final — payouts fraccionarios sin floats.

- `Ways`: por cada símbolo regular (no wild/scatter), cuenta matches por
  rodillo consecutivo desde la izquierda (wild sustituye); `ways` = producto
  de matches por rodillo; paga `unit_bet × pays[len] × ways × cascade_mult`.
- `Cluster`: BFS 4-dir por símbolo regular con wild puenteando; componentes
  ≥ `min_size` pagan por `size_pays`; `cell_multipliers` sortea 1–2 celdas
  x2/x3 del MISMO stream RNG antes del eval (determinista).
- Ambos producen `MechanicWin` (kind, symbol, count, ways, cells) en
  `SlotsSpin.wins` / `CascadeRound.wins` — `line_wins` queda vacío.
- Cascada unificada: las celdas ganadoras (coords de `MechanicWin`) caen y
  se rellenan del mismo stream; multiplicador por `CascadeConfig.mult_step`
  (misma semántica que paylines).
- Scatters, free spins y jackpot siguen siendo ortogonales al mechanic
  (se evalúan sobre el grid inicial, como en Aurelia).
- `mult_table` en `CascadeConfig` reproduce la tabla Aurelia `[1,2,3,5,5]`
  (usada en `default_ways`).

### RTP medido (simulación 50k spins, seed fija — `rtp_simulation_v3_mechanics`)

| Factory           | Mechanic                         | RTP simulado         |
| ----------------- | -------------------------------- | -------------------- |
| `default_olympus` | paylines                         | ~1.00 (test v1, 50k) |
| `default_classic` | paylines                         | ~1.00 (test v1, 50k) |
| `default_ways`    | ways 5×3 + cascada `[1,2,3,5,5]` | **0.944**            |
| `default_cluster` | cluster 6×4 + meteoritos         | **0.981**            |

Ojo: olympus/classic simulan ~1.00 (generosos, plays-money). Los factories
v3 quedaron calibrados a ~0.95-0.98 — primero que el engine tiene RTP
**verificado por simulación**, no declarado como en Aurelia.

### Mejoras sobre Aurelia aplicadas

1. **Wild/scatter weight configurable** (`wild_weight`, `scatter_weight` en
   `SlotsConfig`, default 3/2 como antes) — Aurelia los hardcodea.
2. **`mult_table` opcional en `CascadeConfig`** — permite la tabla Aurelia
   `[1,2,3,5,5]` además del linear `k*mult_step`.
3. **`size_pays` declarativo** para cluster — nada de `symbolId === 'trex'`
   hardcodeado; cualquier símbolo puede tener jackpot por tamaño vía config.
4. **Sin floats**: todos los payouts son `u64` (Aurelia usa `Record<number,number>` float) — `mult_divisor` permite fracciones.
5. **RTP verificado**: `rtp_simulation_v3_mechanics` corre 50k spins por
   factory v3 y reporta el RTP real (Aurelia declara 96.4% sin simular).
6. **Verify-safe**: mecánica nueva consume el mismo stream RNG en orden fijo;
   `spin_with_pot` sigue siendo función pura de `(config, rng, bet, pot)`.

### Pendiente (próximas iteraciones)

- **Hold-wheel**: requiere `held_cols` como input del spin (estado
  cross-spin del cliente). API: `spin_with_hold(config, rng, bet, pot, held)`.
- **Bonus wheel**: tabla de segmentos + resultado en `SpinResult` (como
  `WheelSegment` de Aurelia) — mecánica `classic` completa.
- **Gamble**: reusar patrón de `mines`/`dice` como sub-juego post-win.
- **Más spins de simulación** para cluster (alta varianza por clusters
  raros grandes) antes de producción real.

### Estado de integración

- `default_ways()` y `default_cluster()` registradas como builtins
  `byebut-slots-ways` ("Ways 243") y `byebut-slots-cluster`
  ("Cluster Royale") en `api/casino.rs` — jugables vía `/play` igual
  que olympus/classic.
- Backward compatible: configs viejas sin `mechanics` deserializan como
  `Paylines`; `SlotsSpin.wins`/`CascadeRound.wins`/`BonusSpin.wins` tienen
  `#[serde(default)]` → verify de resultados viejos intacto.
