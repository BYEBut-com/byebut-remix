> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 📊 Análisis de Mercado — ByeBut Game Dev SDK

**Fecha**: 2026-11-13
**Estado del producto**: ACTIVADO y verificado en vivo (sidecar :8090 + proxy Express `/api/v1/game-dev`)
**Tesis**: No competir como app de consumo — **darle herramientas a los que dominan el mercado** (studios, engines, marketplaces) y a los indies que los engines ya capturaron.

---

## 1. EL MAPA DE LOS DOMINADORES (verificado nov-2026)

| Player                                                                      | Qué dominan                                                                | Debilidad estructural                                                                                                      |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Unity AI** (Muse deprecado oct-2025 → "Unity AI" beta)                    | Editor integrado, agentic assistant, MCP server, plan/agent mode           | 100% cloud (Unity Cloud), modelos third-party vía gateway, sin generación procedural propia, pricing por suscripción Unity |
| **Unreal/Fab Copilots** (Ultimate Engine CoPilot, Claude Unreal, CodeScape) | 1.655 tools nativas, "design doc → build plan", 9.4M acciones AI, $49–$275 | Plugins de terceros, cada uno atado a UE5; ninguno es cross-engine ni local-first                                          |
| **Rosebud AI**                                                              | Prompt→playable en browser, 2.5M+ juegos, a16z/Khosla/Karpathy             | Consumer/Jam, ~$2M revenue, 13 empleados — no es herramienta profesional                                                   |
| **Layer.ai / Scenario / Ludo**                                              | Assets: sprites, spritesheets, style training (LoRA), MCP+REST+SDK         | _por-CU / credit-metered; generan assets, **no tocan código ni diseño**                                                    |
| **Roblox / Buildbox / GDevelop**                                            | Creación no-code cautiva                                                   | Ecosistemas cerrados                                                                                                       |

**Insight clave del mercado**: los dominadores se reparten el mercado en dos mitades que **nadie une**:

- _Generación de assets_ (Layer, Scenario, Muse generators) — sin código, sin diseño, sin engine-awareness profundo.
- _Agente dentro del editor_ (Unity AI, UE Copilots) — cloud-dependent, atado a UN engine, sin assets propietarios.

**ByeBut está posicionado exactamente en la intersección vacía**: assets propietarios (Sovereign Render/DPG, carbon-aware) + código cross-engine + diseño + learning propio, todo local.

---

## 2. QUÉ TIENE BYEBUT QUE ESTÁ FUNCIONAL Y VALIDADO HOY (2026-11-13)

No es roadmap — es lo que respondió 200 OK en vivo hoy:

| Capacidad                                 | Estado               | Evidencia                                                                                                           |
| ----------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Asset generation (image/video procedural) | ✅ Real              | `POST /api/v1/{unity,unreal,godot}/generate` → DPG engine en media-sidecar:8083, con `carbon_footprint_g` por asset |
| Game Design Doc via LLM                   | ✅ Real              | `POST /api/v1/game-dev/design` → Ollama byebut-mistral, GDD completo en Markdown                                    |
| Code translation C#/C++/GDScript          | ✅ Real              | `POST /api/v1/game-dev/translate` → qwen2.5-coder:7b, **27s**, output correcto verificado                           |
| Fast tier (drafts)                        | ✅ Real              | `"fast":true` → qwen2.5:1.5b en **2.4s**                                                                            |
| Response cache                            | ✅ Real              | segundo request idéntico → `"cached":true` en **6ms**                                                               |
| Character consistency check               | ✅ Real (heurístico) | `POST /api/v1/game-dev/consistency`                                                                                 |
| Learning persistente                      | ✅ Real              | `game_dev_learning.jsonl` en battery canónico, dedup, dominio `gamedev:*`                                           |
| FFI SDK (C ABI)                           | ✅ Compila           | `byebut-game-dev-sdk` cdylib + header C — falta consumidor                                                          |
| Proxy autenticado                         | ✅ Montado           | `server/routes/game_dev.ts` → `/api/v1/game-dev/*`                                                                  |

**Números honestos**: modelo grande ~6min/request en CPU local; fast tier ~2-7s; cache ~6ms. El gap de latencia vs cloud se resuelve con fast tier + cache + (futuro) GPU.

---

## 3. LOS 5 VECTORES DISRUPTIVOS (ranked por factibilidad × impacto)

### 🥇 V1 — "In-Editor Generative Asset" para Godot (la patente 5/5)

El patent analysis ya lo marcó: **generación de assets en tiempo real dentro del editor** = novelty 5/5. Nadie lo tiene nativo — Unity/Unreal AI generan placeholders, no assets finales con huella de carbono.

- **Qué falta**: plugin GDScript que llame al SDK FFI (`byebut_game_dev.dll`) o al HTTP :8090. Godot es el engine más barato de integrar y el que menos lock-in tiene.
- **Por qué gana**: Godot + ByeBut = stack 100% open-source, cero suscripción, soberano. Es el pitch perfecto para indies y para estudios que huyen del lock-in de Unity/Unreal.
- **Concatenación**: el mismo engine sirve a `rust-media-sidecar` (fusion engines), al landing (demo pública), y al battery (cada asset generado = training signal).

### 🥈 V2 — Cross-Engine Code Porting + GDD→Build (el "Copilot killer" de game dev)

Ningún competidor traduce C#↔C++↔GDScript ni convierte un GDD en implementación multi-engine. Los UE Copilots generan Blueprints/C++ pero **solo para UE5**.

- **Ya funcional**: `/translate` con qwen2.5-coder (27s, correcto) + `/design` con GDD completo.
- **El salto**: endpoint `POST /game-dev/build` que reciba GDD → desglose en tareas → generación por engine → salida en el formato del engine target (scenes .tscn, C# scripts, Blueprints JSON).
- **Moat**: es la única herramienta que trata el _design doc como fuente de verdad cross-engine_.

### 🥉 V3 — Carbon-Aware / ESG Generation (el diferenciador que nadie puede afirmar)

Tendencia verificada en el análisis previo: AAA studios exigen carbon footprint tracking. **Cada asset ByeBut ya reporta `carbon_footprint_g`** — Unity AI y Layer no miden ni declaran esto.

- Producto: "ESG-ready asset pipeline" — reporte por proyecto de huella de carbono de assets generados, integrable con los módulos ESG del monolito (`/api/v1/esg-onchain/*` ya existe).
- **Por qué es moat**: combina blockchain L1 (PoI consensus) + ESG on-chain + generación — stack que ningún competidor tiene ni cerca.

### V4 — Sovereign/Local-First para Studios (privacidad de IP)

Los estudios AAA **no pueden** subir su código y assets a clouds de terceros (Unity Cloud, OpenAI, Anthropic). ByeBut corre 100% on-prem con Ollama local.

- Pitch: "Your game code never leaves your building." + fine-tuned `byebut-mistral` que mejora con SU data, no con la de otros.
- El battery canónico es literalmente un **data moat**: cada estudio que usa el SDK genera learning que mejora el modelo — y puede ser federado o privado por tenant.

### V5 — Self-Learning Game-Dev Specialist Model

El battery ya junta `gamedev:*` events. En N meses de uso real → dataset SFT para fine-tune de `byebut-mistral` → modelo especialista en game dev que ningún competidor puede replicar sin los mismos datos propietarios.

---

## 4. ESTRATEGIA: A QUIÉN VENDERLE PRIMERO

No al consumidor final (Rosebud ya ganó ahí con $22M y comunidad). **A los dominadores como canal:**

1. **Godot Engine / comunidad Godot** — partner natural: engine open-source + SDK open-core. Distribución gratuita.
2. **Estudios indie medianos** (10-50 personas) — demasiado grandes para Rosebud, demasiado chicos para UE Copilots enterprise. Pagan $20-200/mo por asset+code tools.
3. **Asset marketplaces** (Fab, Unity Asset Store, itch.io) — listar el SDK como "tool & plugin" (el nicho donde Claude Unreal y CodeScape ya venden $50-275).
4. **AAA ESG angle** — largo plazo: pitch de compliance (V3) a studios con obligaciones ESG reales.

**Modelo de revenue sugerido**: open-core — SDK y sidecar gratis/on-prem para comunidad Godot; licencia comercial para studios (SLA, soporte, fine-tuning privado del modelo, ESG reporting).

---

## 5. RIESGOS HONESTOS

| Riesgo                                                    | Severidad  | Mitigación                                                                                       |
| --------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------ |
| Latencia LLM en CPU (6min modelo grande)                  | Alta       | fast tier (2.4s) + cache (6ms) ya implementados; GPU o API híbrida para quality tier             |
| Calidad de modelos chicos (qwen 1.5b inventa sintaxis)    | Media      | `source`/`degraded` honestos; fast tier = draft, no producción; code-specialized 7b para calidad |
| Plugins de engine requieren engine instalado para validar | Media      | Empezar con Godot (liviano, open); FFI ya compila                                                |
| Unity/Unreal pueden copiar features                       | Baja-media | El moat no es una feature — es el stack integrado (assets+code+diseño+ESG+learning local)        |
| Mercado prompt-to-playable es chico vs engines            | Media      | Enfoque B2B tools, no consumer games                                                             |

---

## 6. PLAN DE ITERACIÓN (próximos 90 días)

**Sprint 1 (semana 1-2) — Demo que vende**:

- Plugin Godot mínimo: botón en editor → `POST :8090/api/v1/assets/generate` → asset aparece en proyecto. _Esto es el video de 60 segundos que demuestra la patente._
- Endpoint `/game-dev/build` v0: GDD → tasks → code por engine.

**Sprint 2 (semana 3-6) — Validación con usuarios reales**:

- Publicar plugin Godot open-source en su asset library + repo.
- 5-10 indie devs beta → medir: tiempo de generación, % de assets usados en juegos reales, willingness to pay.
- Cada uso alimenta `game_dev_learning.jsonl` → primer fine-tune de byebut-mistral-game-dev.

**Sprint 3 (semana 7-12) — Moat**:

- ESG report por proyecto (V3) — único en el mercado.
- Plugin Unity (C#) llamando al mismo HTTP — la historia "one SDK, three engines".
- Pitch a 3-5 studios medianos con caso de estudio del indie beta.

**Métrica de éxito honesta**: no downloads — **assets generados que llegan a un juego publicado** y **studios que pagan por el SDK comercial**.

---

## 7. CONCLUSIÓN

El mercado está fragmentado: assets sin código (Layer/Scenario), código sin assets (UE Copilots), todo en cloud (Unity AI), consumer sin herramientas pro (Rosebud). **ByeBut ya tiene funcional y verificado el stack completo que nadie más tiene integrado**: generación procedural con huella de carbono + LLM local para diseño y código cross-engine + learning persistente + FFI SDK + opción 100% soberana.

La jugada no es "otro generador de assets" — es **ser la capa de IA soberana y carbon-aware para el game dev profesional**, empezando por Godot donde el lock-in es cero y la comunidad tiene hambre de herramientas serias y gratuitas.

_Próximo paso concreto: plugin Godot MVP (Sprint 1)._
