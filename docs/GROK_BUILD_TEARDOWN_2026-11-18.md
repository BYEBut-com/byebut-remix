# Teardown: cómo trabaja Grok Build (workspace `ssgrok-workspace` / "Órbita")

**Fecha**: 2026-11-18
**Alcance**: análisis de `C:\Users\byebu\Desktop\ssgrok-workspace` — un workspace de **Grok Build** (app builder de xAI) que contiene la app "Órbita" (simulador solar/galaxía, TanStack Start + React 19 + Tailwind v4 + Three.js + Better Auth + Neon Postgres + Mercado Pago + Vercel) junto con toda la instrumentación para que agentes de código (Grok, Devin, Claude) trabajen sin pisarse.
**Objetivo del documento**: entender las prácticas para aprender e innovar con estilo propio — no copiar.

---

## 1. La arquitectura de contexto en 4 capas

El diseño central del workspace es **graduar la información por costo de contexto**:

```
AGENTS.md                  ← contrato raíz, siempre cargado, deliberadamente delgado en reglas pero denso en "no negociables"
.grok/skills/*/SKILL.md    ← capacidades disparadas por trigger words; núcleo corto
.grok/references/*.md      ← profundidad que la skill manda leer on-demand ("don't inline it all")
.nervio/ + nervio/         ← estado en disco + médula determinista (Rust, ~3.9K líneas)
```

La idea rectora: **el agente nunca debería tener que leer todo para hacer una cosa bien**. Lo que siempre aplica está en AGENTS.md; lo que aplica a un dominio se carga cuando el trigger matchea; lo que es detalle se lee solo cuando la skill lo pide.

---

## 2. `AGENTS.md` — el contrato

Es un system-prompt portable ("instrucciones portables para agentes"). Patrones destacables:

### 2.1 Triage antes de scaffold (§0.5)

Antes de escribir nada, clasifica el pedido: build claro / vago-pero-claramente-app / trivial-o-sin-señal / no-es-build-request. Reglas duras: "nunca default a un juego para un prompt ambiguo", "la única pregunta permitida es '¿qué querés que construya?'". Esto elimina la clase de error "agente que construye una app para un 'hi'".

### 2.2 Defaults cerrados, no juicios

Auth y database están **OFF por default** con una lista cerrada de triggers ("accounts/login/per-user data/leadersboard → auth ON"). "Un high score en localStorage no es razón para auth". La decisión es una tabla, no una opinión del modelo.

### 2.3 Reglas duras no negociables

- `startup.sh` es un **contrato de revive**: path fijo, idempotente, no-bloqueante, probe `127.0.0.1:8080`, se actualiza el mismo turno que cambia el server.
- Chrome de plataforma intocable (branding, `PreviewHostBridge`) — hay regla explícita de _rehusar_ pedidos de ocultarlo y redirigir a project settings.
- "Never invent tool calls": solo llamar `imagine_*` si aparecen en las tools disponibles; sin ellas, arte procedural es "the correct path, not a failure".

### 2.4 Ejecución en loop

Triage → consultar skill(s) → contrato compartido antes de trabajo paralelo → loop de ejecución → verificación → brand pass. La sección de trabajo paralelo (subagents) exige **establecer el contrato compartido (rutas, tipos, tokens) ANTES de cualquier escritura paralela** — la misma regla que el commitment layer de Nervio hace mecánica.

### 2.5 La sección 0.5 injertada (Nervio)

El usuario le agregó un workflow obligatorio de 7 pasos (handoff → intent → promise → event → verify → done → handoff) con "células" (frontend-dev, billing-specialist, etc.) y un principio de "cambio predecible, reversible, documentado". Demuestra que AGENTS.md funciona como punto de inyección de proceso: cualquier mecanismo determinista se puede volver ley del repo agregando una sección.

---

## 3. Sistema de skills (`.grok/skills/`)

18 skills. Todas comparten anatomía:

### 3.1 Frontmatter con triggers

```yaml
---
name: design-ui
description: >
  Design and build polished, non-generic UI ... Triggers on "design", "UI",
  "make it look good", "polish", "landing page", "theme", "style", ...
metadata:
  short-description: 'Polished, non-generic UI: tokens, layout, type, color, motion, anti-slop'
user-invocable: false
---
```

- `description` no describe QUÉ es sino **CUÁNDO cargarla** — incluye trigger words explícitas. Es el mecanismo de routing: el runtime lista skills con sus triggers y el agente abre la que matchea.
- `user-invocable: false` en las de fondo (se cargan solas, no las invoca el usuario).
- `metadata.short-description` para listings compactos.

### 3.2 Progressive disclosure

El SKILL.md tiene el núcleo (~100-300 líneas); `references/*.md` tiene la profundidad que se lee on-demand. `design-ui` tiene 5 references (typography, surfaces, animations, performance, refined-ui). `building-games` tiene 14 references + 9 genre playbooks.

### 3.3 Scripts ejecutables

Las skills de arte traen `scripts/` Python deterministas. Regla clave: **el agente escribe los prompts creativos; los scripts solo procesan** (chroma-key, slicing, validación, export). "Scripts may assemble, slice, chroma-key, crop, validate, compose previews — never write creative prompts or draw final art."

### 3.4 Patrón SOURCE.md + LICENSE

`generate2dsprite`, `generate2dmap`, `video2dsprite` declaran su origen:

```
# Source
Vendored from agent-sprite-forge (github.com/0x0funky/agent-sprite-forge @53dce605)
MIT License — see LICENSE.
Adapted for Grok Build / app-builder sandbox ...
```

O sea: **skills de terceros se vendorean con licencia y pin de commit**, y se adaptan declarando qué se cambió. Trazabilidad legal y de versiones en el propio skill.

### 3.5 Catálogo

| Skill                                                  | Rol                                                                                    |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `design-ui`                                            | UI pulida anti-"AI-slop": tokens CSS-first, shadcn/Radix, tipografía, motion           |
| `building-games`                                       | Loop de juego, timing delta, 3D/cámara, colisiones, performance + playbooks por género |
| `controls`                                             | Controles WASD/vehículo/vuelo — "inverted A/D is the top ship-blocker"                 |
| `threejs`                                              | API dump oficial de Three.js                                                           |
| `auth`, `neon`, `xai-api`                              | Integraciones concretas                                                                |
| `og`                                                   | Share cards / identidad de app                                                         |
| `multiplayer-p2p`                                      | WebRTC mesh para co-op casual                                                          |
| `imagine`                                              | Uso de las tools de generación de imagen/video                                         |
| `generate2dsprite` / `generate2dmap` / `video2dsprite` | Pipelines de arte 2D                                                                   |
| `game-asset-core` + 4 especialistas                    | Doctrine/QC de assets                                                                  |

---

## 4. `.grok/references/` — profundidad bajo demanda

6 documentos que las skills referencian: `scaffold.md` (snippets exactos para los 4 entry files), `hibernate-revive.md` (ciclo de vida sesión/sandbox), `browser-qa.md` (QA agent-driven), `data-and-auth.md`, `deploy-target.md` (constraints de Vercel), `generated-art.md` (router de pipelines de arte).

Patrón: AGENTS.md dice _cuándo_ importa cada referencia ("read X at each point it matters") y la skill dice _leer_ el archivo. El conocimiento profundo no compite por atención con las reglas duras.

---

## 5. Nervio — el sistema nervioso multi-agente

El mecanismo más original del workspace. Binario Rust único (~3.868 líneas en `nervio/src/`), cero red, cero LLM dentro del reflexo. Metáfora biológica llevada a implementación:

### 5.1 Conceptos

- **Célula** = agente con contrato: `role` (write/verify/review/predict/guard/plan/context), `paths` (lo que POSEE), `observe` (lo que puede leer). Definidas en `.nervio/nervio.toml`.
- **Médula** (`medulla.rs`) = motor de reflejos **determinista**: misma entrada → mismo reflexo. Comentario literal: "No LLM. Same input → same reflex class."
- **Cuerpo en disco** = `.nervio/` con `events.jsonl`, `decisions.jsonl`, `commitments.jsonl`, `graph.json`, `body.json`, `handoff.md` — todo JSONL replayable, sin daemon ni base de datos.

### 5.2 Los 3 gates antes de escribir

1. **Ownership**: `nervio intent --from <cell> --path <file>` → la célula debe poseer el path según `nervio.toml`. Si no → `REJECT` (exit 2).
2. **Commitment**: `nervio promise --cell X --path ...` abre un lock; si otra célula ya prometió paths que se solapan (`paths_overlap` con normalización de `..`, `.\` vs `/`) → `REJECT`.
3. **Coupling**: `nervio tick` clasifica el trabajo vivo con **union-find** sobre el grafo de tareas — dependencia declarada, paths compartidos, units compartidas (inferidas por config si no declaradas) → `SERIALIZE`; independiente → `PARALLELIZE` (con `max_parallel` y flag `worktrees`).

### 5.3 Reflexos

`ADMIT / REJECT / SERIALIZE / PARALLELIZE / PREDICT / HOLD / CONSENSUS / REVERT / ESCALATE`. Cada `tick` loguea `Decision` (evento, timestamp, reflexo, razones) en `decisions.jsonl` + `decisions.md` — audit trail completo.

### 5.4 Verify-gate y growth

- `nervio verify` corre los `[verify] commands` del toml (ej: `cargo test`, `npm run typecheck`).
- `nervio done TASK --verify-ok` → `gate_done` solo marca Done si el caller afirma que verify pasó. La médula no corre los comandos (eso es del device/CI) — **solo gatea estado**. Separación limpia: el verificador es externo, el gate es de estado.
- `[growth]` pesos (`debt/ship/rework/risk`) alimentan `decide_predict`: ranking determinista de próximos pasos sobre el grafo (status Review > Doing > Claimed > Open > Blocked, penalización por superficie de paths y dependencias). Configurable por proyecto — Órbita lo tuneó para Three.js, ByeBut tiene su propio template.

### 5.5 Handoff — la pieza de continuidad

`handoff.md` es una **proyección de una pantalla**: body (kind/revision/branch/dirty/host), live work con owners y paths, commitments abiertos, últimos 8 eventos, y "How to continue" en 4 imperativos ("Read this file. Do not invent prior context."). Se regenera en `pulse`, `event --tick`, `handoff`, `tick`. Cualquier agente —incluido uno que despierta de hibernación— lee UN archivo y sabe dónde está todo.

### 5.6 Extensiones de dominio (lo que NO es genérico)

- `ephemeris.rs`/`physics.rs`: motor astronómico real de Órbita (conjunciones, tránsitos, resonancias) + comandos `astro-agenda`/`astro-sky`/`astro-predict`/`horizon-scan`.
- `ollama.rs`: síntesis LLM **encima** del resultado determinista (prompt enriquecido con los datos físicos) — el LLM narra, nunca decide el reflexo.
- Célula `scout` (`nervio/byebut/SCOUT.md` como ejemplo de contrato de célula): trae evidencia externa a `.nervio/context/` con URL+fecha+sha256 — "no opina, trae evidencia; equivale a una API de contexto, no a un oráculo".
- `kill.json`: kill switch del sistema.

### 5.7 WASM dual-surface

`nervio-astro` compila el mismo core a `cdylib`/`wasm` y `src/lib/astro/nervio-wasm.ts` lo carga en browser y Node con la misma API JSON. **Un core determinista, dos superficies** (CLI para agentes, lib para runtime).

---

## 6. Pipelines de arte generado (el foco del usuario)

Acá está la parte más densa en prácticas transferibles. Dos capas que NO se mezclan:

### 6.1 Doctrine vs Pipeline

- **`game-asset-core`** (+ `game-animation-frames`, `game-tilesets`, `game-character-consistency`, `game-ui-icons`): pura doctrina/QC — "users state WHAT they need, not HOW; el how es tu trabajo". Tabla de defaults no pedidos (sprite → fondo keyable + silueta limpia; tiles → tileable verificado con composite 2×2 real; mismo personaje → edit-chain, nunca regenerar).
- **`generate2dsprite` / `generate2dmap` / `video2dsprite`**: el pipeline ejecutable — parámetros inferidos, prompt escrito a mano por el agente, scripts Python solo de postproceso.

### 6.2 El contrato magenta `#FF00FF`

Toda imagen generada para pipeline de sprites se pide con **fondo magenta sólido `#FF00FF`** — no un hex arbitrario: es el color que los scripts de chroma-key (flood-fill + despill) esperan. Es un **contrato entre generador y procesador**, no una preferencia estética. Regla explícita: "Keep the solid #FF00FF background rule unless the user explicitly wants a different processing workflow."

### 6.3 La doctrina de grids (anti-drift)

- **Single-row prohibido para cuerpos animados**: `1x4`, `1xN` derivan horizontalmente. Default multi-fila: 4 frames → `2x2`, 6 → `2x3`, etc.
- **Sujeto centrado en safe area 60-70%**, escala consistente entre celdas, ancla de pies estable.
- **Body/FX separados**: un slash arc o muzzle flash ancho en el sheet del cuerpo encoge el sprite dentro de la celda fija. Body-only por default; FX/projectile/impact en sheets propios.
- **No mezclar acciones no relacionadas en un sheet crudo**: los atlas multi-acción se ensamblan determinísticamente DESPUÉS del QC por acción.
- **Prop packs clasificados**: square packs solo para props compactos; plataformas/paredes/tiles van en strips `1x3/1x4` o celdas custom — "no resolver edge-touch relajando QC, reclasificar y regenerar".

### 6.4 Verify ciego (la práctica más transferible)

De `game-asset-core`:

1. **Spec checklist privado**: listar TODA propiedad pedida + defaults aplicables; verificar contra ella; nunca pegarla en prompts.
2. **Prompt en lenguaje del generador**: 2-5 oraciones vívidas con palabras de estilo/medio; geometría como configuraciones nombrables ("posiciones de reloj"), nunca números abstractos.
3. **Describir a ciegas y diffear**: escribir qué muestra la imagen ANTES de releer el spec; cada propiedad es pass/fail — "no 'good enough', no self-negotiated waivers; un hedge en tu propia descripción = check fallado".
4. **Escalar representación, luego estrategia**: retry con re-expresión más concreta; si el generador repite el fallo, es un prior → construir composicionalmente (partes + PIL) o quedarte con el mejor y **flaggear el defecto**. ~2 descartes máximo.
5. **Entregar y reportar**: declarar cada defecto no resuelto y cada default del que se desvió conscientemente.

### 6.5 Casos de estudio por especialista

- **`game-animation-frames`**: "video-first" — el generador de imagen dibuja poses; el de video entiende movimiento. Base still en magenta → `imagine_image_to_video` (run-in-place, cámara fija) → harvest de frames → chroma → muestreo denso. "Select frames that LOOP — el final debe fluir al inicio; no forzar count". Flip test: narrar el movimiento en orden estricto y chequear cierre de loop.
- **`game-tilesets`**: "un tile's job is invisibility in repetition". Anti-motivo (nada reconocible que se repita), composite 2×2 OBLIGATORIO con PIL para ver seams/checkerboarding, transition tilesets como UNA imagen pintada continua (nunca "tiles"), rotation economy (1 edge + 1 corner rotados = 4, si la luz es neutra — con caveat de direction-encoding), "judge by will the player notice the grid?".
- **`game-character-consistency`**: bookkeeping de asimetría por vista (tabla side-map ANTES de prompt, viewer-relative nunca body-relative), edit-chain desde una base (`imagine_image_to_image` con freeze-list), "keep the style words in every edit prompt — edits without style words drift toward photorealism", estados de daño como ESTADOS no action frames, verificar sets lado a lado.
- **`game-ui-icons`**: un contrato de estilo para todo el set (stroke, fill, paleta, padding — un ícono distinto falla el SET aunque sea bueno solo), estados normal/hover/pressed como edits con freeze-list, "no text anywhere" (los modelos garblean texto y los engines localizan), wordmark = generar + leer letra por letra + retry.
- **`generate2dmap`**: "a playable map is never one baked image" — el deliverable expone geometría/props/collision como capas o metadata, la imagen baked es solo referencia. Pipeline por `map_mode` (tile/scene/side_scroll/grid/room_chunk/baked_scene) decidido antes de generar. "A reference handoff is a file path, not a sentence" — pasar el `file_path` real + nombrar features concretas a preservar.

### 6.6 Minecraft — el genre playbook

`building-games/references/genres/voxel-minecraft.md` NO es la base del arte 2D: es un **playbook de género** para juegos voxel en browser, y su tesis es "Three.js/WebGL performance problem first, game second". Doctrina: mundo en chunks 16×16×256 con bloques en `Uint8Array` plano (no objetos), **un mesh merged por chunk** (no un mesh por bloque — "if you render each block as its own mesh, nothing else matters"), face culling obligatorio (solo emitir caras contra aire/transparentes, incluyendo bordes de chunk), greedy meshing como optimización posterior (merge de caras coplanares del mismo tipo), rebuild solo al editar, mesh off-main-thread en workers, **voxel raycast por grid-DDA (Amanatides & Woo)** para break/place — no `Raycaster.intersectObjects`, place en `hitCell + faceNormal`, collision AABB vs voxels axis-separated, world gen con simplex noise en el worker.

Hay 9 playbooks más: fps, platformer-2d, racing-kart, puzzle-match3-tetris, endless-runner, topdown-twin-stick, tower-defense, board-card-chess. `building-games/SKILL.md` tiene además las leyes universales: RAF loop nunca setInterval, delta-time en todo, cap de delta, fixed timestep para física, `THREE.Timer` (no `Clock` — getDelta da ~0 en segunda llamada del frame), ecs-architecture, game-feel-juice, input, audio, save-persistence, procedural-generation, ai-pathfinding.

### 6.7 Otras prácticas notables

- **`imagine`**: "build accurate visuals with code, not the image tools" — los modelos de imagen fallan en texto/números/estructura exacta; cuando la corrección discreta importa, construir con código (HTML/CSS). Loop de verificación: inspeccionar output real con `read_file` y confirmar cada palabra/número/label. "Rule of thumb: no refs → text_to__; one ref → image_to__; 2+ refs → reference_to_*". Edit-chaining para consistencia de personaje.
- **`video2dsprite` platform gate**: "Refuse on non-Grok runtimes with a short explanation + alternative" — gatear la skill por capacidad real, no por nombre de tool.
- **`browser-qa.md`**: QA 100% agent-driven (Playwright/Chromium baked) — "the user is not your QA".
- **Abstract stays procedural**: tetris/snake/pong NO llevan arte generado aunque las tools existan — "generated sprite sheets there are a quality regression". La decisión de usar gen-art es por dominio, no por disponibilidad.

---

## 7. Mapa de aplicabilidad a ByeBut

| Práctica Grok                                | ByeBut hoy                                                                                                                                                                                                                           | Brecha / oportunidad                                                                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AGENTS.md delgado + references on-demand     | AGENTS.md de 1.700+ líneas siempre cargado, con drift doc-vs-disco documentado                                                                                                                                                       | **Alto valor**: externalizar profundidad a `docs/`/`references/` ya existe parcialmente; las "capacity cards" de §0.1 podrían ser references bajo demanda |
| Skills con triggers + progressive disclosure | `.agents/skills/` (3), `.devin/skills/` (supabase vendored OK), `.harness/skills/` (3 workflows md)                                                                                                                                  | Formato SKILL.md ya se usa; falta convención de triggers y references/ en skills propias                                                                  |
| Nervio (gate determinista pre-write)         | Crate portado en `rust-sidecar/crates/nervio` (extendido: kill/scout/directory/system), `NervioBridge` + `/api/swarm/nervio/*`, `.nervio/` vivo — pero `nervio.toml` genérico (`implementer` posee `"."`) = **audit-only, gate off** | Falta: cells reales, CLI para agentes, handoff útil. Es el piloto A+B                                                                                     |
| Handoff de una pantalla                      | No existe equivalente; `.agents/` tiene reportes pero nada generado/proyectado                                                                                                                                                       | Barato de implementar vía el crate existente                                                                                                              |
| Doctrine vs pipeline de arte                 | `rust-game-dev-sidecar` tiene `asset_generator` (bridge a media-sidecar) y `character_consistency` **stub fake** ("ML-based" que calcula un ratio de bytes)                                                                          | La doctrine es portable como prompts/reglas; el postproceso determinista puede ser Rust en media-sidecar (ver ASSET_FORGE_DOCTRINE)                       |
| Verify ciego / spec checklist                | AGENTS.md dice "verificá" pero no hay checklist mecánico                                                                                                                                                                             | Incorporable como checklist en skills propias de generación                                                                                               |
| Genre playbooks                              | No existen; rust-game-dev-sidecar tiene game_designer/game_learning_engine                                                                                                                                                           | Adaptables como references por género para el sidecar de game-dev                                                                                         |
| SOURCE.md+LICENSE para skills vendored       | `.devin/skills` supabase ya trae CHANGELOG; sin SOURCE.md                                                                                                                                                                            | Convención a adoptar si se vendorea más skills                                                                                                            |
| scout cell (evidencia URL+hash)              | `WebResearchClient` + battery ya hacen research con fuentes; falta el contrato de "evidencia, no opinión"                                                                                                                            | El concepto ya está en espíritu; formalizar como cell/prompt                                                                                              |
| startup.sh revive contract                   | `scripts/setup/start-all-sidecars.ps1` hace restart de sidecars                                                                                                                                                                      | Mismo patrón; el de Grok es más estricto (idempotente+probe+sync same-turn)                                                                               |
| Triage antes de scaffold                     | No existe como regla explícita en AGENTS.md                                                                                                                                                                                          | Candidata a regla en sección de prompts de agentes                                                                                                        |

**Lo que NO aplica** (confirmado): chrome de plataforma Grok (branding pill, PreviewHostBridge), reglas de auth/db del app-builder, pipelines `imagine_*`/`generate2d*` atados a tools de xAI, neuro-astro de Órbita.

---

## 8. Recomendaciones priorizadas

1. **Nervio como gate real** (piloto ya en curso): cells por dominio ByeBut + CLI + handoff. Es la pieza más original y ya está 60% portada.
2. **Doctrine de asset-forge propia**: destilar las prácticas de §6 en `docs/ASSET_FORGE_DOCTRINE_2026-11-18.md` y diseñar el postproceso determinista en Rust para `rust-media-sidecar` (image crate ya es dependencia del ecosistema).
3. **Skills**: adoptar triggers-en-description + `references/` en skills propias (`.agents/skills/`); documentar convención.
4. **AGENTS.md a dieta**: evaluar mover inventarios de capacidades a references bajo demanda — el archivo ya admite que tiene drift y 1.700 líneas.
5. **Genre playbooks**: adaptar los 9-10 playbooks como references para `rust-game-dev-sidecar` (especialmente voxel-minecraft si el roadmap de games es web/Three.js).

---

_Documento generado por análisis directo del workspace `ssgrok-workspace` el 2026-11-18. Archivos fuente citados inline; rutas relativas a `.grok/` salvo indicación._
