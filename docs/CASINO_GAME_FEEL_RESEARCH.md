# CASINO_GAME_FEEL_RESEARCH — Game feel de casinos premium aplicado a ByeBut Games

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> Reconstruido 2026-11-22. La versión anterior quedó corrupta (contenía un
> route handler de API por una escritura destructiva del codegen — ver
> `docs/CASINO_UX_GAPS_2026-11-22.md` §2). Este doc consolida la investigación
> de timing/pacing de NetEnt, Hacksaw, Relax y Rise of Bets ya aplicada en
> `components/ide/casino/gameFeel.ts` + estado de implementación.

## 1. Principio rector

El fetch puede resolver en milisegundos; la UI **dosifica** la revelación.
La coreografía es lo que separa un demo técnico de un juego que se siente
premium. Orden canónico: `NO MORE BETS → animación → win presentation`.

## 2. Timings vigentes (gameFeel.ts)

| Fase                              | Duración                       | Dónde                      |
| --------------------------------- | ------------------------------ | -------------------------- |
| Betting closed (pausa pre-reveal) | 450ms (600ms ruleta)           | `PACING.bettingClosedMs`   |
| Vuelo de bolilla                  | 1900ms                         | `rouletteBallMs`           |
| Deal→result baccarat              | 1500ms                         | `baccaratResultMs`         |
| Aim de dado                       | 380ms                          | `diceAimMs`                |
| Spin de rodillos (normal / drama) | 1700ms / 2600ms + creep 1500ms | SlotsMachine               |
| Stagger entre rodillos            | 230ms / 420ms                  | `mainStep`                 |
| Hitstop pre-celebración grande    | ~130ms                         | SlotsMachine               |
| Win count-up                      | ~1.1s eased + winTick          | `useCountUp` + casinoAudio |

## 3. Checklist P0 — YA IMPLEMENTADO (verificado en disco)

- [x] Win count-up eased + `winTick` sincronizado (efecto Starburst).
- [x] `reelTick` cada ~120ms durante el spin.
- [x] Pre-bounce ~12px/50ms antes del spin.
- [x] Hitstop ~130ms antes de celebración grande.
- [x] Balance delta animation + `sessionNet` + RTP en lenguaje llano.
- [x] Crash: history strip color-coded + slow-mo pre-bust.
- [x] Anticipación hold/creep en último rodillo (near-miss honesto).
- [x] Reel squash + screen shake (soft/hard) + ParticleBurst 3 tipos.
- [x] `NO MORE BETS` global + fases por juego (dealing, aim, cashed_out).
- [x] Skin system por tema (5 skins) + fondos generados por asset pipeline.
- [x] Avatar host procedural con frases + LLM sidecar (timeout 5s).
- [x] `casinoAudio` 100% sintetizado WebAudio (0 assets, ~4KB→~6KB).
- [x] Lobby: búsqueda, filtros tipo/volatilidad, favoritos, "seguir jugando",
      badges HOT/IA, entrada escalonada, contadores por tipo, ordenamiento
      (destacados/populares/RTP/A-Z), stats reales de plays (2026-11-22).
- [x] Ruleta: rueda SVG real de 37 pockets en orden europeo que gira con
      ease-out mientras la bolilla orbita y cae en el pocket del server
      (`RouletteWheel.tsx`), mesa de apuestas completa preexistente.
- [x] Identidad por juego: `GameEmblem` — emblema SVG temático por tipo
      (rodillos/rueda/cohete/dado/cartas) + fondos PNG donde existen.
- [x] Avatar vivo: blink 2.5–6.5s, eye-tracking al cursor, drag con inercia,
      pop de evento (agregado 2026-11-22 — `CasinoAvatar.tsx`).
- [x] Sound tiering `winTier(ratio)` + `winMega` + ducking del master
      (`casinoAudio.duck`) + banner "¡PREMIO ×N!" con sheen (2026-11-22).
- [x] Microinteracciones: spacebar/enter para jugar, chip-pop en fichas,
      display LCD en dado, cohete SVG animado en crash, glow de premio
      en máquina de slots.
- [x] **Reel engine propio** (`components/ide/casino/reelEngine.ts`,
      2026-11-23): reemplaza strip+CSS-transition por perfil de velocidad
      por rodillo (accel→crucero→decel→creep→bounce amortiguado), tracks
      compilados a 240Hz, clock inyectable, rAF único, blur por velocidad
      real, símbolos por refs sin re-render por frame. Celdas en pool
      (rows + 2×buffer) con índice de strip virtual por módulo.
- [x] **Celebration rig por tiers** (2026-11-23): banners visuales
      mega (≥25×, fucsia/latido) y epic (≥10×, violeta/pulso) + doble
      ParticleBurst (confetti + monedas) sincronizado con winTier audio.

## 4. Pendiente real (próximas fases)

- [ ] Celebration rig formal completo: layouts distintos para 50×/100×
      y skip button explícito en la celebración (hoy el banner no es
      bloqueante pero no tiene gesto de skip formal).
- [ ] Reality check opt-in de sesión + límites de juego (responsible gaming).
- [ ] Avatar GLB real (requiere asset externo — hoy es SVG procedural).
- [ ] Lobby: "Nuevos" por fecha real (hoy IA = source ollama:*), tour de
      juego, sonido de lobby/ambiente opcional.
- [ ] Hold&win engine (fase 2b documentada en CASINO_GAMES.md).
- [ ] Modo Broadcast 9:16 para streamers + stats exportables.
- [ ] Fairness Theater: verify animado + historial público de rounds.
- [ ] Torneo semanal play-money sobre `casino-stats.jsonl`.

## 5. Reglas duras (no negociables)

1. **La matemática nunca se anima**: los rods/celdas muestran el resultado
   del engine; fillers del strip son cosméticos.
2. **`/verify` reproduce todo**: cualquier animación debe poder derivarse
   del resultado deterministic — nada de "casi gana" inventado post-hoc.
3. **`prefers-reduced-motion`**: `reducedMotion()` escala pacing ~0.45×;
   features nuevas deben respetarlo.
4. **Nada bloquea la jugada**: LLM/sonido/imágenes son fire-and-forget con
   timeout; el resultado del server manda.
5. **Play-money siempre visible**: badge permanente, cero ambigüedad legal.
