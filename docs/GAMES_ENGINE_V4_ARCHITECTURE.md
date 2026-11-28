# ByeBut Games Engine — arquitectura enterprise y mecánicas disruptivas

> Objetivo: elevar el motor de casino de "demo jugable" a **plataforma de
> juegos licenciable** (Producto B). Fusiona lo mejor de los engines tier-1
> (Pragmatic, Hacksaw, PG Soft, Big Time) con lo que ningún competidor
> exporta: **matemática verificable, engine-as-data y telemetría RTP real**.
>
> Estado base (2026-11-28): `slots.rs` v3 con paylines/ways/cluster,
> cascadas, free spins, jackpot progresivo, provably-fair blake3
> commit-reveal, RTP simulado. Este doc define el salto a v4.

## 1. Qué ofrece un engine "enterprise" hoy (el checklist del mercado)

Los operadores/licenciadores exigen antes de firmar:

| Capacidad                                   | Quién la tiene                                                        | Nosotros                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Provably-fair verificable                   | Solo los crypto-native (Stake, Rollbit) — y ninguno lo exporta limpio | ✅ Ya lo tenemos, es el diferencial #1                                    |
| RTP/volatilidad declarados **y auditables** | Todos declaran; nadie publica simulación reproducible                 | 🟡 Declaramos `rtp_target`, simulamos en tests — falta cert auto-generado |
| Multi-mecánica en un engine                 | Pragmatic/PG: sí (cada juego es un build aparte)                      | ✅ Ways/cluster/paylines en UN engine config-driven                       |
| Bonus features ricas                        | Hold&Win, pick, wheel, gamble, feature-buy, ante-bet                  | ❌ Solo free spins + jackpot + cascada                                    |
| Jackpots de red                             | Progresivos compartidos entre operadores                              | ❌ Solo pozo local por paquete                                            |
| Torneos/ligas                               | Todos los grandes                                                     | ❌ No existe la capa                                                      |
| Math certification por jurisdicción         | Reguladores piden RTP bands (96% EU, 92-95% LatAm…)                   | ✅ Config-driven lo permite — falta exponerlo                             |
| Mobile/WebGL liviano                        | HTML5 std                                                             | ✅ Ya somos livianos; falta formalizar "engine weight"                    |

## 2. Catálogo de mecánicas enterprise (qué falta y cómo entra)

Ordenadas por (valor comercial × costo de implementación en nuestro engine).
Todas respetan la invariante del engine: **función pura del stream RNG,
orden de consumo fijo y documentado → verify reproduce todo**.

### Tier S — firmamos con esto

1. **Hold & Win / Respins** (la mecánica más licenciada del mundo post-2020).
   Grid de solo-premios: símbolos especiales se "pegan", respins con
   contador, premio final por suma de valores. Encaja perfecto: es una
   `FeatureTrigger` sobre el grid + estado `sticky_cells` + contador de
   respins. RNG-order: se sortea entrada, luego valores, luego reset/spin-out.
   _Implementación estimada: ~200 líneas en `games/slots.rs` o módulo
   `features/hold_win.rs`._

2. **Feature Buy / Bonus Buy** (el jugador paga X× bet para comprar el
   bonus directo). Es la mecánica que más revenue genera en slots modernos.
   Trivial en nuestro modelo: `spin_with_feature(config, rng, bet, feature)`
   — el API cobra `bet × feature_cost` y fuerza el trigger (grid sorteado
   con condición o flag `force_feature`). _~80 líneas + flag en API._

3. **Ante Bet** (apostar 25-50% extra por más scatters/features). Mismo
   mecanismo: modificador de probabilidades declarado en config.
   _~60 líneas._

4. **Mult multiplicadores persistentes en cascada** — ya tenemos
   `mult_step`/`mult_table`; extender a "multiplicador que persiste y
   crece entre cascadas dentro del spin" (estilo Sweet Bonanza/Gates).
   _~40 líneas._

5. **Pick bonus** (elegir cofres/pelotas → premio oculto). El engine sortea
   un `Vec<Premio>` barajado determinista; el cliente elige índices y el
   engine revela. La elección del jugador es input, el resultado ya está
   comprometido por RNG → **verificable igual**. _~120 líneas._

### Tier A — segundo release

1. **Gamble / Double-or-nothing** (ya existe en Aurelia solo en Drácula):
   red/black, mayor/menor, escaleras. Reusar `mines`/`dice` como sub-juego.
   _Bajo costo, alto engagement._

2. **Hold columns** (Aurelia classic): hold de rodillos entre spins —
   requiere `held_cols` como input del spin (estado cross-spin del
   cliente). _Cambio de firma de `spin()`, ~100 líneas + API._

3. **Bonus wheel** (rueda de multiplicadores): tabla de segmentos +
   resultado en `SpinResult` — mecánica `classic` completa de Aurelia.
   _~100 líneas._

4. **Jackpots de red**: pozo compartido entre paquetes/operadores.
   El engine ya soporta `pot_before` externo — falta el servicio que
   consolida pozos por `jackpot_group` y liquida. _Backend, no engine._

5. **Wild features**: expanding wilds (wild que ocupa rodillo entero),
   walking/sticky wilds con contador, wild con multiplicador propio.
   _Cada uno ~30-60 líneas como `WildBehavior` en config._

### Tier B — lo que nadie más tiene

1. **Mecánica híbrida composable** (NUESTRO diferencial): hoy
   `mechanic` es un enum excluyente. v4 lo convierte en **pipeline**:
   `ways → cluster-conversión → cascade → hold&win` en un mismo spin.
   Ejemplo real: "cluster que al explotar deja símbolos especiales que
   disparan Hold&Win". Ningún competidor exporta composición — cada juego
   suyo es un binario cerrado. Nosotros: una config JSON.

2. **Volatility dial certificado**: el mismo manifest declara bandas de
   volatilidad (low/med/high) y el engine las certifica por simulación.
   Un operador pide "este juego en versión 96% RTP / volatilidad media
   para mercado LatAm" → regeneramos la paytable objetivo y emitimos el
   cert. _Requiere el math-report del punto 3._

3. **Skill-layer declarativo**: mecánicas con decisiones del jugador
   (hold cols, pick, gamble) que el engine evalúa como input — engagement
   tipo "casi skill-based" sin violar jurisdicciones de juego puro porque
   la decisión no cambia el RTP (el resultado ya está sorteado).

## 3. Arquitectura v4 propuesta — "engine as composable math"

El salto conceptual: pasar de `mechanic: enum` a **tres capas de datos**:

```text
SlotsConfig v4
├── topology      GridTopology { reels, rows, cell_kinds? }
├── evaluators    Vec<WinEvaluator>        // paylines | ways | cluster | hybrid
├── features      Vec<FeatureDef>          // free_spins | hold_win | pick | wheel | gamble
├── modifiers     Vec<ModifierDef>         // wild_expanding | cell_mult | sticky | tumble
├── jackpot       (ya existe)
└── math_cert     { rtp_target, sim_spins, cert_hash? }
```

### Invariantes que NO se negocian (son el producto)

1. **Determinismo total**: todo consume UN `ChaCha20Rng` en orden fijo
   documentado por sección (grid → modifiers → eval → features → bonus).
   Verify replaya bit-exact.
2. **Cero floats en payouts**: `u64` + `mult_divisor` (ya implementado).
3. **Engine sin estado**: pozos, holds y sesiones son inputs declarados
   (`pot_before`, `held_cols`) — el API es dueño del estado.
4. **Config = juego**: un título nuevo es JSON, no Rust. Los features se
   validan contra un schema y se simulan antes de publicar.

### Piezas nuevas del engine

```rust
// features/hold_win.rs
pub struct HoldWinConfig {
    pub trigger_symbols: Vec<String>,   // qué símbolos se pegan
    pub respins: u32,                   // ej. 3
    pub value_field: String,            // símbolo → valor en paytable
    pub fill_symbols: Vec<String>,      // qué rellena celdas vacías
}

// features/bonus_buy.rs — no es engine, es flag de API:
// POST /play { bet, feature_buy: "hold_win" } → cobra bet×cost, fuerza trigger.

// math_report.rs — certificación automática:
// corre N spins seeded, devuelve {rtp, volatility, hit_freq, max_win, cert}
// y lo guarda en el manifest → el operador descarga el cert.
```

### El "Math Cert" — el killer feature comercial

Hoy decimos "provably-fair" (verificás cada spin) — eso ya es único.
El paso enterprise: **certificado de matemática por juego**:

```text
GET /games/{id}/math-cert
→ { rtp_simulated: 0.9443, spins: 500000, seed: "…", cert_hash: blake3(config+result) }
```

El cert es **reproducible por cualquiera**: mismo config + mismo seed →
mismo reporte. Un regulador o auditor de un operador lo verifica sin
confiar en nosotros. Ningún competidor hace esto — es el equivalente a
publicar el source del RNG.

## 4. Diferenciadores disruptivos (lo que nos hace únicos)

1. **Math Cert reproducible** — arriba. Nadie más publica simulación
   verificable del RTP.
2. **Engine híbrido composable** — mecánicas como pipeline de datos;
   "un slot que es cluster→hold&win→ways" sale de una config.
3. **Skill-layer honesto** — decisiones del jugador (pick/hold/gamble)
   como inputs verificables; engagement sin tocar el fairness.
4. **Carbon-aware mode** (sinergia Producto A): el juego detecta
   `eco_mode` y degrada partículas/shaders → los operadores ESG reportan
   menor consumo en pantallas de juego. Unique selling point para
   casinos que ya nos compran BEDS.
5. **LLM host cosmético** — el avatar/marca del casino habla por skin;
   nunca toca matemática (el engine es puro). Marketing white-label real.
6. **Multi-tenant fair ledger** — un `server_seed` por operador con
   commit publicado on-chain (ya tienen blockchain L1 en rust-sidecar)
   → fairness anclado a una cadena pública. Eso SÍ es disruptivo:
   "nuestro commit-reveal está sellado en blockchain".

## 5. Roadmap propuesto

| Fase     | Entregable                                             | Esfuerzo             |
| -------- | ------------------------------------------------------ | -------------------- |
| **v4.1** | Hold & Win + Feature Buy + Ante Bet + Mult persistente | ~1-2 sesiones engine |
| **v4.2** | Math Cert endpoint + volatility bands                  | ~medio día           |
| **v4.3** | Pick bonus + gamble + hold columns + bonus wheel       | ~1 sesión            |
| **v4.4** | Hybrid pipeline (composición de evaluators)            | refactor medio       |
| **v4.5** | Jackpot de red + torneos/ligas (capa de servicio)      | backend              |
| **v5**   | Skill-layer + carbon-aware mode + on-chain commits     | investigación        |

## 6. Estado de implementación (2026-11-28)

### ✅ v4.1 parcial — implementado y testeado (31/31 tests slots)

- **Hold & Win / Money Respin**: `HoldWinConfig` + `run_hold_win` en
  `slots.rs`. Coins pegados, respins con reset por coin nueva, rondas
  secas consecutivas permitidas (semántica clásica), `max_rounds` de
  seguridad, valores por `coin_values` × (bet/bet_divisor). El board
  post-respin de cada ronda queda en `HoldWinResult.spins` → verify-safe.
- **Feature Buy**: `spin_with_feature_buy(config, rng, bet, pot, "hold_win")`
  — re-sortea el grid hasta el umbral (máx 500 intentos del mismo stream
  → determinista). El precio (`cost_mult`× bet) es capa API/integrador.
- **Factory + builtin**: `default_respins()` → `byebut-slots-respins`
  ("Money Respins") registrada en `api/casino.rs`.
- Ortogonal a mechanic: funciona sobre cualquier `SlotMechanic`.

### Pendiente v4.1

- **Ante Bet** (boost de scatter/feature por +25-50% stake).
- **Mult persistente en cascada** (estilo Sweet Bonanza: multiplicador
  que crece y persiste entre cascadas del mismo spin).

### Hecho v4.2 — Math Cert ✅

- `slots::math_cert(config, game_id, spins, bet)` en el engine: corre N
  spins con `cert_seed = blake3("byebut-math-cert-v1"|game_id|config|spins|bet)`
  — seed **pública derivada**, no usa server_seed ni nonces → reproducible
  por cualquiera SIN reveal y sin contaminar el fairness de rondas reales.
- Reporte: `{rtp, volatility (σ del múltiplo/spin), hit_freq,
max_win_multiple, total_wagered/returned, config_hash, cert_seed,
jackpot_excluded, cert_hash}` — `cert_hash` = blake3 del reporte
  canónico.
- Endpoint: `GET /api/v1/game-dev/casino/games/{id}/cert?spins=N&bet=B`
  (default 50k spins, clamp 1k–200k; v1 solo slots).
- **RTP respins calibrado**: `bet_divisor` 10→50 + `min_bet` 100 (el
  unit bet = bet/divisor debe ser ≥1 — con bet 10 y divisor alto el
  unit quedaba en 0 y los coins no pagaban). Medido: **1.0457**
  (50k spins, algo generoso pero sano para play-money).

### Hecho v4.3 (parcial) — Bonus wheel ✅

- `WheelConfig`/`WheelSegment`/`WheelResult` en el engine: scatters ≥
  `trigger_scatters` → sortea UN segmento por peso, paga `mult × bet`.
  Consume RNG después de hold_win y antes de free spins (orden fijo).
- Factory `default_wheel()` ("Wheel Classic", builtin
  `byebut-slots-wheel`): 5×3 paylines, trigger 3 scatters, segmentos
  x5/x10/x25/x50/x100 (pesos 30/28/20/15/7, EV ~24× bet por trigger —
  el trigger es raro ~0.8%, la rueda paga fuerte).
- **RTP medido (50k spins): 0.9864** ✅ — paytable ~60% de classic +
  rueda sin free spins (la rueda ES el feature, RTP calibrable en una
  sola tabla).

### Hecho v4.3 — Pick bonus ✅ (completa Tier A engine-side)

- `PickBonusConfig`/`PickBonusPending`/`PickBonusResolution`: 3+ scatters
  → el engine baraja `prize_table` (Fisher-Yates, posición RNG fija al
  final del spin) y deja `pick_bonus` en el spin con `prizes_commit`
  (blake3 de la mesa) — los valores NO se serializan (`#[serde(skip)]`).
- **Reveal multi-step** (patrón `mines`): segundo `/play` con el MISMO
  nonce + `slots_pick.indices` → `resolve_pick_bonus` reproduce el spin
  completo (mismo stream → misma mesa) y paga Σ mults × bet. Stats con
  bet=0 (no es apuesta nueva). Picks validados: exactos, distintos, < options.
- Factory `default_pick()` → builtin `byebut-slots-pick` ("Pick Bonus"):
  mesa 12 opciones media ~6× bet, 3 picks.
- **RTP sim (50k): 0.9498** ✅ — la sim suma el EV exacto del bonus
  (picks×media×bet por trigger) porque el win se revela fuera del spin.

### Hecho v4.3 — Hold columns ✅ (Tier A COMPLETO)

- `HeldColumn {reel, symbols[top→bottom]}` como input declarado por el
  cliente (engine sin estado, patrón `pot_before`/mines). `spin_with_holds()`
  nueva función; holds sanitizados server-side (feature off / reel
  duplicado o inválido / símbolo inexistente / largo incorrecto → se
  ignoran, tope `hold_cols.max_holds`).
- RNG: los reels held NO consumen draws — orden fijo documentado
  (reel izq→der, fila arriba→abajo; held se salta sus row_count draws).
  Mismo nonce + mismo input → mismo grid, verificable por /verify
  (`held_cols` también en VerifyRequest).
- Holds aplican SOLO al grid base: cascadas/features/free spins sortean
  normal. Eco `held_reels` en SlotsSpin para el cliente.
- Factory `default_hold()` → builtin `byebut-slots-hold` ("Hold Classic"):
  3×3, max 2 holds, paytable 3-kind + bonus wheel x5-x100 por 3 scatters
  (homenaje al Cosmos de Aurelia — hold + wheel en un solo título).
- **RTP sim base sin holds (50k): 0.9366** ✅ — la estrategia de hold
  del jugador puede subir el RTP observado (skill-layer honesto:
  Math Cert mide el juego sin estrategia, documentado).
- **Tier A engine-side COMPLETO**: hold&win, feature buy, wheel, pick
  bonus, hold columns. Queda Tier B (híbrido composable) y jackpots
  de red (capa de servicio).

### Siguiente

- **Math Cert para no-slots** (roulette/dice/plinko ya tienen matemática
  cerrada — el cert formal es más trivial ahí).
- **Certs persistidos**: guardar el reporte en el manifest del paquete
  para que el operador lo descargue sin re-correr la sim.
- **v4.4**: hybrid pipeline (composición de evaluators) + jackpots de
  red (capa de servicio) + ante bet.
