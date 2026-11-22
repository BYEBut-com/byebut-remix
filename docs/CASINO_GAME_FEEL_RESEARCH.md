# CASINO_GAME_FEEL_RESEARCH.md — Game feel, juice y UX de casino premium para ByeBut Games

> Documento de investigación. Fecha: 2026-11-20. Autor: agente de research.
> Alcance: cómo hacen los casinos premium su "feel", dashboards de lobby, avatar 3D conversacional,
> juice AAA aplicable a web, y un checklist de timing implementable en `landing-next`.
> Honestidad: todo lo marcado como "dato duro" viene de fuentes citadas inline; lo inferido se marca.

---

## 1. Game feel de tragamonedas premium

### 1.1 Anatomía de un spin (las 5 fases)

Toda tragamonedas premium estructura el spin como una **timeline de estados**, no como un evento único:

```
bet confirmado → anticipation/pre-roll (0–200ms) → reels spin (duración por rodillo) →
reveal staggered (rodillo por rodillo) → win count/count-up → celebration/idle
```

El principio innegociable (sblsc1977, sparkgametech): **la matemática decide el resultado ANTES de
animar; la animación solo lo revela**. Esto habilita turbo/skip sin tocar fairness — ByeBut ya cumple
esto (`SlotsSpinResult` viene del engine y `SlotsMachine.tsx` solo anima; ver §7).

### 1.2 Timing de rodillos: números concretos de la industria

| Parámetro                              | Valor típico                                                                           | Fuente                          |
| -------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------- |
| Duración total del spin principal      | **1.5–2.6s** (NetEnt tunea ~1.5–2s; Pragmatic similar)                                 | EntroPi Games, review de NetEnt |
| Símbolos por rodillo (strip scroll)    | actualizar cada **~80ms** en demos/simple; producción usa velocidad constante en px/ms | Rise chain cookbook             |
| Stagger de inicio (reels arrancan)     | intervalo **menor** que el de stop — cohesionan sin parecer sincronizados              | Spark reel engine               |
| Stagger de stop (reels frenan)         | **200–420ms entre rodillos**, intervalo mayor que el de start                          | TouMaili, Rise                  |
| Overshoot del rodillo                  | ≤ **0.5 símbolo de altura**; más allá el jugador sospecha que cambió el resultado      | Spark                           |
| Pre-bounce (retroceso antes de largar) | unos pocos ms de desplazamiento hacia atrás antes de acelerar — da sensación de fuerza | Spark                           |
| Curva de desaceleración                | ease-out fuerte (cubic-bezier tipo `0.12,0.78,0.22,1` o más agresiva) + snap final     | Spark, pixi-reels               |
| Velocidad inicial                      | ~3000–5000 px/s en simulaciones JS; aceleración negativa tipo fricción -1500 px/s²     | TouMaili                        |
| Frame-rate independence                | SIEMPRE delta-time / elapsed ms, nunca frames                                          | Spark, TouMaili                 |

**Hallazgo clave de Spark reel engine**: el intervalo de **start y stop deben diferir**. Start corto
(~80–120ms entre rodillos) para cohesión; stop largo (~230–420ms) porque el stagger de frenada es
EL recurso de ritmo y la señal que el jugador usa para contar "cuántos rodillos quedan".

ByeBut hoy: `SlotsMachine.tsx` usa `dur=1700ms`, `step=230ms`, curva `cubic-bezier(0.12,0.78,0.22,1)`
— está **dentro del rango óptimo de NetEnt/Rise**. En near-miss sube a `dur=2600`, `step=420` (ver §1.4).

### 1.3 Anticipación (el "tease")

El mecanismo más estudiado del game feel de slots. pixi-reels lo modela como una **fase dedicada del
pipeline del rodillo**, no como un delay genérico:

1. **Drop**: el rodillo frena bruscamente (primer tercio del hold).
2. **Hold**: se mueve a velocidad fija lenta ≈ **30% de la velocidad de spin** (clamp 8–100%).
3. **Creep**: sigue lento mientras entran los símbolos del resultado, uno por celda.

Detalles de implementación del ADR-020 de pixi-reels:

- `anticipation:reel` / `anticipation:reelEnd` como eventos auditables.
- La tease **sobrevive al skip**: si el jugador salta, el hold se colapsa pero la fase no se rompe.
- Audio: `anticipation()` sube de ~300Hz a ~900Hz sawtooth en 1.4s (ByeBut ya tiene esto en
  `casinoAudio.anticipation()`, usado en `SlotsMachine.tsx` cuando `nearMiss`).
- Música: swell de ~0.5s mientras el rodillo se arrastra.

ByeBut ya implementa near-miss: ≥2 scatters en primeros 3 rodillos + menos del trigger → últimos
rodillos lentos + overlay `bg-black/55` + aura ámbar (`casino-glow-pulse`) + `anticipating` state.
**Brecha**: hoy el "slow" es solo un `dur` más largo con la MISMA curva — no hay fase hold/creep
explícita ni creep de símbolos cell-by-cell. Mejora P1 (§7).

### 1.4 Near-miss design: la parte ética (importante para B2B)

La evidencia académica es abrumadora (GREO/Harrigan 2016, revisión de 51 estudios):

- Los near-misses **motivan seguir jugando aunque sean pérdidas** — el efecto existe por la mera
  presencia, no requiere sonido ni animación.
- Aumentan velocidad de siguiente spin y tamaño de apuesta (estudio PubMed 2024, preregistered).
- Generan respuesta fisiológica en ínsula (Dymond 2014), más marcada en problem gamblers.
- **Ontario ya regula**: "el display no indica qué tan cerca estabas de ganar" (regulación 2.1.10
  AGCO). Australia GMNS 12.1 (vigente marzo 2026) **prohíbe diseños de near-miss explícitos** y
  losses-disguised-as-wins (LDW).

Implicación para ByeBut (B2B, "provably fair"):

- La anticipación por **scatters reales ya en el grid** es legítima (revela un resultado real).
- Lo que hay que evitar: weighted reels que fabriquen near-misses, o animaciones que sugieran
  "casi gana" cuando el resultado ya era derrota total.
- Recomendación: documentar en docs/ que la anticipación solo se dispara sobre grids reales, y
  considerar un disclaimer tipo Ontario si el producto se vende a operadores regulados.
- Bonus: como somos provably-fair y el cliente puede auditar, el near-miss es VERIFICABLE — eso es
  un argumento de venta honesto ("el tease nunca miente").

### 1.5 Win presentation: tiers y count-up

Jerarquía de celebraciones observada en la industria (Spark audio-sfx, PaintPool, SlotVFX, Dribbble):

| Tier        | Disparo                     | Visual                                         | Audio                                      | Duración   |
| ----------- | --------------------------- | ---------------------------------------------- | ------------------------------------------ | ---------- |
| Win chico   | win > 0, ratio < 5          | pulse en celdas ganadoras + spark/coins sutil  | arpegio corto 1–2s                         | ~1–2s      |
| Big win     | ratio ≥ 5× bet              | banner + coins 3D + screen shake soft          | arpegio extendido + strings 3–5s           | 3–5s       |
| Jackpot/top | ratio ≥ 10× o jackpot_win>0 | confetti full + shake hard + banner full-width | fanfarria 8–15s, capas (coins+brass+vocal) | hasta 15s+ |

Reglas duras de las fuentes:

- **Umbral por ratio win/bet, no por monto absoluto** — si no, los high-rollers se desensibilizan y
  los low-rollers nunca oyen el top tier (Spark).
- **Al menos 2× duración por tier + nueva familia instrumental** — si solo es "más fuerte", el
  tiering es decorativo.
- **El contador de créditos sube mientras suena el audio** — el sonido loop se acelera/estira
  siguiendo el count-up (Starburst: el arpegio acelera con el counter — "sinesthetic").
- **El monto queda en pantalla hasta el final de la animación**; cortarla antes que "parecer
  necesaria" — si se extiende, la alegría se vuelve irritación (PaintPool).
- Una sola "rig" de celebración con skins para Win/BigWin/Jackpot (LinkedIn SlotVFX, 160 frames
  Start/Loop/End) — ByeBut ya tiene `ParticleBurst` con `kind: 'coins'|'confetti'|'sparks'` +
  `intensity`, exactamente ese patrón.
- **LDW (loss disguised as win)**: sonidos de victoria en spins que pierden dinero. ByeBut
  distingue visualmente (`text-amber-300` para win<bet vs `text-emerald-300`) — mantener esa
  honestidad, es un diferenciador regulatorio.

### 1.6 Estructura de fases: timings recomendados (síntesis)

| Fase                  | Duración                                  | Feedback clave                                                             |
| --------------------- | ----------------------------------------- | -------------------------------------------------------------------------- |
| Click spin            | 0–120ms                                   | click sonoro + botón press squash; el resultado YA está decidido           |
| Pre-roll/anticipation | 0–300ms                                   | reels pueden hacer pre-bounce (movimiento hacia atrás ~30ms) + spin whoosh |
| Spin                  | 1500–2200ms base / hasta 3000ms near-miss | strips a velocidad constante, tick sutil cada ~120ms                       |
| Stop staggered        | step 200–400ms rodillo a rodillo          | `reelStop(i)` con tono decreciente por rodillo (ByeBut: 900−90i Hz ✓)      |
| Reveal/settle         | 200–400ms post-último-rodillo             | squash de la máquina (~400ms) + flash en celdas ganadoras                  |
| Win count-up          | 400ms–2s según monto                      | counter eased, sonido que acelera con el count                             |
| Celebration           | 3–15s según tier                          | burst/particles + shake + banner                                           |
| Return to idle        | inmediato tras celebration                | auto-spin tiene cooldown ~500ms                                            |

---

## 2. Dashboards / lobbies de casino premium

Fuentes: Born Digital (iGaming UX patterns), Zenix UX, NovaPlay, Gaminity (Stake), ArtHouseLabs
(provably fair UI), ClefDev/iDesy (responsible gaming).

### 2.1 Patrones de lobby que funcionan

- **Curaduría > inventario**: 3–5 featured/hero arriba, categorías (Popular, New, Slots, Live,
  Jackpots), NO grid infinito de miles de tiles. "Finding a game in <10s" es la métrica.
- **Hero carousel rotativo** basado en prioridades comerciales + preferencias del jugador.
- **Recently Played** persistente arriba + **Favourites** (heart toggle) — el jugador recurrente
  vuelve directo a su juego en 1 tap.
- **Search con fuzzy matching** ("starburs" → Starburst) — feature first-class, no afterthought.
- **Filtros por provider/features** (volatilidad, megaways, buy bonus) para catálogos grandes.
- **Game tiles con thumbnail animado** y badge de estado (NEW, HOT, jackpot amount).
- **First impression en 3–5 segundos**: profesionalismo + trust signals (licencias, badges de pago,
  RTP visible) + excitement.
- **Balance siempre visible** en header persistente, con **net position de sesión** al lado —
  no solo saldo (ClefDev: "un balance responde qué podés apostar, no dónde estás").

### 2.2 Lo que hace Stake (referente B2B crypto)

- Glassmorphism cyber-casino aesthetic, tiles con hover lift, badges de multiplicador máximo.
- **Provably fair como feature visible**, no escondida: seed hash commit antes de jugar, reveal
  después, verificación self-service. Copy en lenguaje llano, progressive disclosure (panel de
  detalle separado del juego).
- Historial de rondas siempre accesible (round IDs, crash points coloreados por rango).
- Originales (crash, dice, plinko, mines) con UI minimalista: curva grande, bet panel, history strip.
- Multipliers history strip **color-codificado por rangos** (rojo <2x, ámbar medio, verde alto) —
  se lee de un vistazo.

### 2.3 GG Poker / PokerStars / ClubGG / Betsson / LeoVegas — patrones aplicables

- **Table list con filtros densos** (stake, format, max players, avg pot) — para nosotros:
  catálogo de games con filtros por tipo (slots/roulette/crash/dice/baccarat), RTP, volatilidad,
  y estado del pozo.
- **HUD dentro de la mesa**: stats del jugador (VPIP, PFR en GG) → análogo casino: stats del spin
  (último resultado, streak, RTP acumulado de la sesión).
- **Balance + buy-in siempre en la misma pantalla de juego**, nunca detrás de un modal.
- **Promos/banners en lobby rotando** pero sin empujar el juego principal fuera de pantalla.

### 2.4 Responsible gaming (obligatorio para B2B serio)

Patrones 2026 (Spinlab, ClefDev, iDesy):

- Límites **donde está la plata**: junto al balance y al botón de depositar, no en settings.
- **Reality check con datos**: "Jugaste 38 minutos, gastaste X, neto Y" con 2–3 acciones
  (pausa / setear límite / seguir) — no un toast que se desvanece.
- Períodos daily/weekly/monthly + regla de "bajar límite = inmediato, subir = 24h cooldown".
- RTP/volatilidad explicados en lenguaje llano con tooltip ("wins frecuentes chicos, grandes raros").
- Self-exclusion como state machine, no boolean.

Para ByeBut play-money esto es más liviano, pero el patrón "net position de sesión visible" y
"RTP/volatilidad con tooltip" son **diferenciadores de venta B2B** — copialos.

---

## 3. Avatar 3D conversacional para producto

### 3.1 Opciones reales

| Opción                                                  | Qué es                                                                                                                                                                                  | Costo/licencia                      | Viabilidad self-hosted                                   |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------- |
| **VRM + @pixiv/three-vrm**                              | Estándar japonés de avatar 3D con blendshapes (visemas aa/ih/ou/ee/oh, parpadeo, expressions)                                                                                           | Gratis, open source (three-vrm MIT) | ✅ Total — GLB/VRM en public/, corre en browser          |
| **glTF riggeado + morph targets ARKit/Oculus**          | Ready Player Me exportaba GLB con 52–72 morph targets. **OJO: RPM cerró su servicio público el 31-ene-2026 (Netflix lo compró)** — los GLB ya exportados siguen funcionando self-hosted | Gratis si tenés el GLB              | ✅ con asset propio (Market, Sketchfab CC, Mixamo-based) |
| **Procedural Three.js (partes articuladas)**            | Geometría primitiva articulada (cabeza, ojos, boca) — lo que ya hace ByeBut con `AvatarFace`                                                                                            | $0                                  | ✅ trivial                                               |
| **three-vrm-lip-sync**                                  | Lip-sync real-time por MFCC→visemas en AudioWorklet, `playUrl()/useMicrophone()/useStream()`, escribe solo los 5 visemas VRM                                                            | MIT, npm                            | ✅ drop-in sobre three-vrm                               |
| **wawa-lipsync / avatar-engine / WEBWAIFUV2**           | Repos de referencia: blink 2.5–6.5s random, eye tracking a cursor, idle breathing, morph targets jawOpen/mouthFunnel                                                                    | MIT                                 | ✅ copiar patrones                                       |
| **Tavus CVI / HeyGen LiveAvatar / Anam / Simli / D-ID** | Avatares fotorrealistas/neural rendering por API (WebRTC, <300ms first frame)                                                                                                           | $59–397+/mes + $0.08–0.19/min       | ❌ hosted-only, caro para landing                        |
| **Inworld**                                             | Es un LLM/conversational AI (no avatar renderer) — para la parte "cerebro" sí es viable vía API                                                                                         | API paga                            | ⚠️ opcional                                              |

### 3.2 Lo que usa la industria

- **Tavus Phoenix-4.5**: audio→video en ~134ms, perception (Raven) + turn-taking (Sparrow), WebRTC.
- **HeyGen LiveAvatar**: FULL mode (STT+LLM+TTS+avatar) ~$0.158–0.19/min; LITE ~$0.079–0.095/min;
  median first frame <300ms.
- Para un **avatar arrastrable en landing** (no conversación full-duplex), todo eso es overkill
  y caro. La industria web (firefly, TalkMateAI, Avarynx) usa **R3F + GLB + morph targets +
  blink procedural + eye tracking**, sin costo por minuto.

### 3.3 Recomendación concreta para ByeBut

**Tier A (recomendado, P1): avatar procedural mejorado** — ya tienen `AvatarFace` en
`concierge/avatars.tsx` y `CasinoHost`. Mejoras baratas:

- Parpadeo procedural: `scaleY` de párpados a intervalo random 2.5–6.5s (patrón firefly).
- Eye tracking: ojos siguen el puntero del mouse (drei `useCursor` o leer `state.pointer`).
- Head/body sutil: rotate/tilt siguiendo mouse (parallax), squash-and-stretch al hablar.
- Emotes por evento: `spin` → ojos fijos adelante; `win` → smile morph; `bust` → ceño.
- Drag: pointer events con inertia/damping (drei `PivotControls` o custom).

**Tier B (si quieren "cara real"): GLB estilo Ready Player Me ya exportado** —

- Cualquier GLB humanoide con morph targets ARKit u Oculus visemes funciona.
- `three-vrm` si conseguís un .vrm (hay paquetes gratuitos tipo VRoid Studio).
- Lip-sync: `three-vrm-lip-sync` (MFCC→visemas, 100% browser, sin server) o RMS amplitude mapping
  más simple (AnalyserNode → jawOpen) — suficiente para burbujas de texto cortas del CasinoHost.
- TTS: Web Speech API (`speechSynthesis`) gratis, o Edge TTS, o el LLM sidecar :8092 + Kokoro.

**No recomendado**: Tavus/HeyGen/Anam para esto — costo por minuto y dependencia de red matan
la landing page. Solo tendría sentido si el avatar conversa en tiempo real con usuarios (eso sería
feature de producto, no de marketing).

---

## 4. Juice de juegos AAA aplicable a web

### 4.1 Fortnite (Celia Hodent, ex-directora UX Epic)

- **Memory load**: la UI muestra el control/contexto en el momento (ej. icono de ammo dentro del
  icono de arma). Aplicar: en cada botón del casino, tooltip con "qué hace" visible sin hover
  en mobile; estado del juego siempre legible.
- **Health bar verde vs daño rojo**: color reservado para estados de alerta → en casino: verde
  solo para wins reales; rojo reservado para bust/crash; ámbar para "casi" (near-miss, LDW).
- **Juice**: squash-and-stretch en botones, hit feedback inmediato (<100ms), screen shake en
  eventos grandes, slow-mo en momentos de alto valor (ej. el frame antes del último rodillo en
  near-miss o antes del crash bust).

### 4.2 Rocket League / battle royale

- **Goal explosion**: cuando pasa algo grande, el mundo entero celebra (slow-mo + zoom + particles)
  → jackpot = "goal": pausa dramática 300–500ms antes del reveal final.
- **UI impact frames**: el HUD reacciona al evento (brilla, tiembla) → el panel de créditos
  "tiembla" en big win, el ticker del pozo brilla cuando sube.
- **Kill feed / event feed**: actividad reciente siempre visible → live bets feed / recent results
  strip en CrashGame y RouletteTable (ya existe historial en ambos).
- **Squash & stretch + anticipation**: nada se mueve a velocidad constante — todo acelera/decelera
  con easing; los timers críticos tienen "wind-up" visible.

### 4.3 Traducción directa al casino HTML5

| AAA                                      | Casino                                                                            |
| ---------------------------------------- | --------------------------------------------------------------------------------- |
| Hitstop (congelar 2–3 frames al impacto) | Congelar 80–150ms el frame antes del último rodillo en bonus/jackpot reveal       |
| Screen shake por magnitud                | `casino-screen-shake` (soft) / `casino-shake-hard` — ya existe, calibrar por tier |
| Slow-mo en kill/carrera                  | Slow-mo 0.4× en el reveal del scatter que falta / antes del bust del crash        |
| Chromatic aberration en daño             | Flash rojo/violeta sutil en pantalla en `bust`                                    |
| Sound que acelera con la acción          | Arpegio de win que acelera con el count-up (Starburst-style)                      |
| Dust/particles en impacto                | `ParticleBurst` coins/confetti/sparks — ya existe, falta sync con el count        |
| Combo counter                            | Multiplier/chain counter visible en cascades (`cascades[].multiplier`)            |
| Killcam/replay                           | Botón "verificar spin" → drawer provably-fair (commit hash → nonce → recompute)   |

---

## 5. Timing checklist final (implementable)

> Todos los valores en ms. "Feedback" = qué debe verse/oírse. Ajustar ±20% en playtest.

### Slots (`SlotsMachine.tsx`)

| Acción           | Duración                              | Feedback                                                                                              |
| ---------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Click SPIN       | 0–120                                 | `casinoAudio.click()` + button `:active` scale 0.95; bloqueo inmediato del botón                      |
| Pre-roll         | 80–150                                | reels strip 1–2 símbolos de "kick" hacia atrás (pre-bounce) o simplemente whoosh `casinoAudio.spin()` |
| Spin base        | **1700–2000**                         | strips a velocidad constante; tick sutil cada ~120ms (opcional, `casinoAudio` nuevo `reelTick`)       |
| Spin near-miss   | **2400–3000**                         | último rodillo a ~30% velocidad con hold 400–600ms + `casinoAudio.anticipation()` + overlay oscuro    |
| Stagger de stops | **step 200–350** entre rodillos       | `reelStop(i)` tono decreciente 900→630Hz + squash de máquina al final                                 |
| Settle/reveal    | 250–400                               | celdas ganadoras pulse + flash; grid final visible                                                    |
| Win count-up     | **600–1500** (escala con log10 monto) | counter eased-out; arpegio que acelera; `winSmall`/`winBig`/`jackpot` por ratio win/bet               |
| Celebration      | win:1.5s / big:3s / jackpot:4–8s      | `ParticleBurst` + shake soft/hard + banner; host reacciona (`CasinoHost event`)                       |
| Return idle      | 400–600                               | auto-spin habilita; `onAnimatingChange(false)`                                                        |
| Bonus free spins | cada spin 900–1100, step 100–150      | banner "Giro gratis i/n" + `winBig` al entrar + acumulador visible                                    |
| Jackpot          | banner 2400 + fade                    | `casinoAudio.jackpot()` + confetti intensity 1                                                        |

### Crash (`CrashGame.tsx`)

| Acción         | Duración                                                                                                   | Feedback                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Launch         | 0–100                                                                                                      | whoosh + curve empieza; `crashRiserStart()` riser 2.4s→1400Hz       |
| Flight         | hasta crash_point (cap visual 25x, ANIM_MS 2600 actual — considerar 3000–4000 para drama en crashes altos) | curva exponencial `t^2.4`, liveMult grande, history strip actualiza |
| Cashout manual | instantáneo                                                                                                | `casinoAudio.cashout()` + burst + curva se congela con marcador     |
| Bust           | 0–300                                                                                                      | `crashBust()` + pantalla flash roja sutil + curva muere             |
| Auto-cashout   | antes del bust check                                                                                       | payout = bet × mult at cashout (verificar orden en engine)          |

### Ruleta (`RouletteTable.tsx`) / Dados / Baccarat

| Acción        | Duración                   | Feedback                                                          |
| ------------- | -------------------------- | ----------------------------------------------------------------- |
| Spin/throw    | 1500–2500                  | bola/dado animado + ticks por casilla/paso                        |
| Result reveal | 300–500                    | número resaltado en layout + `rouletteTick()` + historial prepend |
| Win           | 800–1500                   | payout count-up + burst suave                                     |
| Baccarat deal | 4 cartas × 400–600 stagger | cartas deslizan desde shoe, flip 300ms                            |

### Global / lobby

| Acción                | Duración               | Feedback                                                            |
| --------------------- | ---------------------- | ------------------------------------------------------------------- |
| Hover tile            | instant                | lift 2–4px + glow; thumbnail puede animar (CSS)                     |
| Click tile → juego    | ≤800ms perceived       | skeleton/spinner del juego; balance visible desde el primer frame   |
| Balance update        | 300–500                | count-up del delta + flash verde/rojo sutil; nunca saltar el número |
| Session reality check | cada 30–60min (opt-in) | modal con tiempo + neto + 3 botones (P2, no urgente en play-money)  |
| Provably-fair drawer  | <300ms open            | commit hash visible con copy button; "verificar" llama /verify      |

---

## 6. Audio: capas y síntesis (casinoAudio ya es 100% WebAudio — bien)

Estructura recomendada (3 capas, patrón Sonic Racing adaptado a slots):

1. **Ambient** (si algún día hay música): pad -18 a -12dB, loop que desarrolla capas cada 30–60s
   (NetEnt: la melodía sola primero, percusión después — enseña a quedarse).
2. **Action**: clicks/ticks 40–120ms attack, 2–5kHz bright, latencia <20ms. `reelStop`, `click`,
   `rouletteTick` ya están.
3. **Reward**: sub-thump 60–120Hz + tail 400–800ms para wins grandes. `winBig`/`jackpot` ya tienen
   arpegios — **mejora**: que la duración/velocidad del arpegio escale con el count-up del win.

Reglas de tiers (Spark): umbral por **ratio win/bet**; ≥2× duración por tier; nueva familia
instrumental por tier; pentatónica para jingles (nunca disonante). `casinoAudio` ya sintetiza —
solo falta: `reelTick` durante spin, count-up hook en win, y ducking (bajar master 30% durante
voice del host si se agrega TTS).

---

## 7. Implementación ByeBut — recomendaciones priorizadas

> Archivos reales verificados en disco (nov-2026). Lo que YA existe se marca ✓ para no rehacer.

### Estado actual (verificado)

- `SlotsMachine.tsx` (559 líneas): ✓ reels con strip+fillers, stagger stop 230ms/1700ms,
  near-miss con anticipation overlay, squash/shake/particles, bonus auto-play, jackpot banner,
  cascades, paylines highlight, pot ticker. **Ya está por encima del promedio indie.**
- `casinoAudio.ts` (193 líneas): ✓ 100% WebAudio sintetizado — spin, reelStop(i), anticipation,
  winSmall/winBig/jackpot, crashRiser/ Bust/cashout, rouletteTick. Mute con fade.
- `ParticleBurst.tsx` (213 líneas): ✓ coins/confetti/sparks con intensity.
- `CrashGame.tsx` (239): ✓ curva animada RAF con ease-out, riser audio, cashout/bust sounds.
- `RouletteTable.tsx`, `BaccaratTable.tsx`, `DiceGame.tsx`: existen con historial/sonidos.
- `CasinoScene3D.tsx` (290): ✓ Three.js background — monedas flotantes, niebla, parallax mouse,
  `celebrateKey` lluvia de monedas, DPR cap, cleanup.
- `CasinoHost.tsx` (245): ✓ host procedural por skin con frases ES-AR + LLM sidecar :8092
  (fire-and-forget 5s timeout), `AvatarFace` de `concierge/avatars.tsx`, burbuja + halo por evento.
- `CasinoPanel.tsx` (1093): hub con catálogo, créditos, verify provably-fair, skins.
- `skins.ts` + `symbols.tsx`: sistema de temas (olympus/vegas/neon/fruit/crypto).

### P0 — alto impacto, bajo esfuerzo

1. **Win count-up con audio sincronizado** (`SlotsMachine.tsx` + `casinoAudio.ts`):
   hoy `total_win` aparece de golpe en el panel post-spin. Agregar counter eased (requestAnimationFrame,
   duración = clamp(600 + log10(win)*300, 800, 2500)ms) sobre el monto y hook `casinoAudio.winTick(step)`
   cada vez que el counter cruza un umbral — el "Starburst effect" de sonido que acelera. Es EL gap
   más visible vs premium.
2. **Pre-bounce de rodillos** (`SlotsMachine.tsx` `animateTo`): antes del `offset: -FILLER*CELL`,
   hacer un mini-movimiento de ~30–50ms hacia atrás (offset +8px) — la literatura dice que unos ms
   de retroceso "aumentan notablemente la sensación de fuerza". Barato: un `transition` extra.
3. **Reel tick durante spin** (`casinoAudio.ts` + schedule en `SlotsMachine`): click suave cada
   ~120ms mientras los strips se mueven (o al menos 1 tick por celda pasada). Refuerza velocidad.
4. **Balance delta animation** (`CasinoPanel.tsx`): cuando cambia el balance post-spin, count-up del
   delta + flash verde/rojo 300ms. Nunca saltar números.
5. **Hitstop en reveals grandes**: 80–150ms freeze del último frame antes de mostrar jackpot/big-win
   banner (sleep extra antes de `setBanner` en `celebrate()` cuando ratio ≥10).

### P1 — impacto medio, esfuerzo medio

> **Estado al 2026-11-20** (implementado en `landing-next/src/components/ide/casino/`):
>
> - ✅ **#6 Anticipación hold/creep**: implementada como variante dentro del modelo
>   CSS-transition — el último rodillo vuela ~2× más lento (`lastExtra` 800→1500ms
>   pace-adjusted) con overlay de anticipación activo durante todo el creep y doble
>   tick de `casinoAudio.anticipation()` (inicio + 55% del vuelo). No es creep
>   cell-by-cell literal (requeriría stepping por símbolo); documentado honestamente.
>   Sigue siendo solo sobre grids reales del server — cero near-miss fabricado.
> - ✅ **#9 Session net + RTP**: `sessionNet` acumulado por round en `CasinoPanel`
>   (chip verde/rojo en header, reset en Recargar) + párrafo RTP ~96% en lenguaje
>   llano dentro del panel de fairness + nonce/client_seed visibles.
> - ✅ **#10 Crash polish (completo)**: history strip color-coded (rojo <2x, ámbar
>   2–10x, verde >10x, últimos 14, último resaltado) + marcador de cashout +
>   **slow-mo 0.5× en los últimos 300ms pre-bust cuando crash >10x**
>   (`simMs` accumulator en el RAF de `CrashGame.tsx`, respeta reduced-motion).
> - ⏸️ **#8 PF drawer**: ya existían commit hash + client seed editable + verify;
>   se sumó nonce/seed en la línea de fairness. Drawer colapsable completo: P2.
> - ⏸️ **#7 Avatar mejorado / #11 Sound tiering**: sin cambios esta pasada.

6. **Anticipación real hold/creep** (`SlotsMachine.tsx`): reemplazar el near-miss actual (mismo dur,
   más largo) por fase explícita: rodillos 4–5 a 30% velocidad + hold 400–600ms + creep de símbolos
   result cell-by-cell. Patrón pixi-reels ADR-020. Subir `casinoAudio.anticipation()` antes del hold.
7. **Avatar procedural mejorado** (`concierge/avatars.tsx` + `CasinoHost.tsx`):
   - Parpadeo random 2.5–6.5s (scaleY párpados).
   - Eye tracking al cursor (mouse) — trivial con el state.pointer o listener.
   - Emotes por `CasinoHostEvent`: ya tienen halo/burbuja; sumar squash-stretch y "boca" más expresiva.
   - **Drag**: envolver avatar en pointer-events con drag + inertia (drei `PivotControls` si usan R3F,
     o transform manual). P1 porque es el "wow" del landing.
8. **Provably-fair drawer pulido** (`CasinoPanel.tsx`): panel con seed hash commit (ya tienen
   `server_seed_commit`), client seed editable, nonce, botón "verificar resultado" → /verify.
   Progressive disclosure: resumen en 1 línea + detalle en drawer. Es el trust signal #1 del B2B.
9. **Session net position + RTP tooltip** (`CasinoPanel.tsx`): mostrar "neto sesión" junto al
   balance y tooltip "RTP 96% = a largo plazo recuperás ~96 de cada 100 apostados" en lenguaje llano.
10. **Crash polish**: history strip color-coded por rangos (rojo<2x, ámbar 2–10x, verde>10x) +
    marcador de cashout visible durante flight + slow-mo 0.5× los últimos 300ms antes del bust alto.
11. **Sound tiering**: nuevo `casinoAudio.reelTick()`, `winTick(step)`, y ducking del master al
    hablar el host (si se agrega TTS). Escalar duración/intensidad por ratio win/bet (tabla §5).

### P2 — nice to have / cuando haya tiempo

12. **Avatar GLB real** (Tier B §3.3): si consiguen un GLB con morph targets (ARKit/Oculus visemes),
    `three-vrm` + `three-vrm-lip-sync` + Web Speech API TTS → lip-sync real sin costo. Alternativa
    liviana: mejorar `AvatarFace` con más morphs/emotes.
13. **Lobby/featured polish** (`CasinoPanel.tsx`): sección "featured" rotativa, badges NEW/HOT,
    búsqueda fuzzy sobre el catálogo, filtro por volatilidad. Si el catálogo crece.
14. **Reality check opt-in**: timer de sesión con modal "llevás X min, neto Y" — play-money lo hace
    opcional pero es buen marketing responsable para B2B.
15. **Celebración escalonada por tipo de win**: una sola "rig" de celebration con skins
    (Win/BigWin/Jackpot) como hace la industria — hoy `celebrate()` ya bifurca por ratio; formalizar
    con más tiers (ej. 25×, 50×, 100×) y duraciones distintas.

### Cosas a NO hacer (de la investigación)

- ❌ Near-miss fabricado (weighted reels que simulan "casi") — problema regulatorio (Ontario/NSW
  GMNS 12.1) y contradice el pitch provably-fair. La anticipación solo sobre grids reales ✓ (ya es así).
- ❌ LDW: sonido de victoria cuando win < bet. Hoy `casinoAudio.winSmall()` suena igual — considerar
  variante "quasi-win" más neutra cuando `win < bet` (P2, mejora de honestidad).
- ❌ APIs de avatar hosted (Tavus/HeyGen) para landing — costo/minuto + dependencia.
- ❌ Animación basada en frames (`setTimeout` por frame) — siempre delta-time/elapsed ms.
- ❌ Resultado decidido por la animación — el engine decide primero ✓ (ya cumple).

---

## 8. Fuentes principales

- Spark GameTech — reel engine curves/stop timing, audio SFX tiers: sparkgametech.com
- pixi-reels architecture — anticipation phase ADR-020: pixi-reels.schmooky.dev
- TouMaili — slot animation math (RAF, delta-time, stagger 200–400ms)
- sblsc1977 — animation sequence timing (logic vs presentation, delta time)
- GREO/Harrigan 2016 — near-miss & LDW evidence brief (51 studies)
- PubMed 2024 — near-miss effect conceptual replications (motivation, speed, bet size)
- NSW GMNS 12.1 / AGCO Ontario 2.1.10 — regulación near-miss/LDW
- EntroPi Games — NetEnt cinematic craft (spin 1.5–2s, reel settle, audio layers 30–60s)
- That Eric Alper — slot big-win sound design (Starburst, Book of Dead)
- Play'n GO / iGaming Expert — audio como fundación, "restraint and intention"
- PaintPool Studio — anatomía big-win screen (4 capas: counter, lights, coins, character)
- SlotVFX — win popups system (single rig, skins, Start/Loop/End states)
- Born Digital / Zenix / NovaPlay — iGaming lobby UX patterns
- ArtHouseLabs — provably fair interface design (progressive disclosure, seed states)
- Celia Hodent / Ars Technica — Fortnite UX (memory load, color semantics)
- DeepGameDive / Naavik / Raviosoft — Royal Match & Candy Crush juice analysis
- Lobbyface / GitHub three-vrm-lip-sync / s-soltys/LipSync / firefly / avatar-engine /
  WEBWAIFUV2 / wawa-lipsync — avatar 3D self-hosted viable
- Tavus/HeyGen/Anam pricing — hosted avatars $0.08–0.19/min
- Crash games: crashgamesplay.com guide, Hammer King case study (m=e^0.1733t, 2x≈4s)
- Responsible gaming: Spinlab 2026 patterns, ClefDev, iDesy (limits junto al dinero, reality check con datos)
