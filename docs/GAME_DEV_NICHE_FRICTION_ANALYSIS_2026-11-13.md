# Análisis de fricción — nicho "AI para game development" (2026-11-13)

> Método: investigación web (GamesRadar, HN, Reddit/r/aigamedev, r/godot, blogs
> de pipelines), consulta al predictor :8087 (research/query modo LLM), y
> auditoría del estado real verificado de ByeBut (sidecar :8090 + plugin Godot
> E2E). Complementa `GAME_DEV_SDK_MARKET_ANALYSIS_2026-11-13.md`.

## 1. Lo que el mercado sufre (evidencia real)

### 1.1 "La AI me pisó el código" — sin versionado ni vuelta atrás

- Rosebud (HN): "my changes would get wiped out by the next iteration";
  "I couldn't figure out a way to 'go back' to a previous iteration";
  código reemplazado por `// The rest of your code here.`
- **Fricción**: los agentes regenera-n todo sin historial restaurable.
- **ByeBut hoy**: learning JSONL existe pero NO hay historial consultable
  ni restore. → **Fix en curso (Agent A/B)**: `GET /game-dev/history`,
  `/history/{id}`, `/restore` + UI de historial en el plugin.

### 1.2 Acoplamiento frágil asset↔código

- Rosebud: la AI referencia assets que no existen; genera código que apunta
  a assets faltantes y no se recupera.
- **Fricción**: generación de asset y de código son silos; nada garantiza
  que el código use assets existentes ni que el asset exista en el proyecto.
- **ByeBut hoy**: assets van a `res://byebut_assets/` pero el código
  traducido/diseñado no sabe qué assets hay. → **Oportunidad siguiente**:
  endpoint `GET /api/v1/assets/manifest` (en curso) permite al plugin
  listar assets reales; futuro: inyectar la lista de assets disponibles en
  el prompt de translate/design ("asset-aware prompting").

### 1.3 "AI games feel samey" — sin anclaje de estilo

- Reddit consenso: juegos one-shot se sienten genéricos; la solución es
  iteración disciplinada, no más generación.
- Pipeline guides (Tripo, Forgehouse, Atlas): consistencia = reference
  sheets, golden set, style guide — hoy manual y por prompt.
- **Fricción**: cada generación es una isla estilística; no hay "sello"
  de estilo del proyecto.
- **ByeBut hoy**: `CharacterConsistency` era heurístico sobre frames
  binarios (casi inútil). → **Fix en curso**: `POST /consistency/palette`
  (histograma RGB determinista, score 0-1) + **style anchor** en el plugin
  (sufijo de estilo persistente por proyecto) — validado como paleta real,
  no invención.

### 1.4 Proveniencia/licencias — el miedo legal

- Studios: "cannot identify which tool/model/prompt produced a commercial
  asset" → bloquea uso comercial.
- **Fricción**: no hay manifest por asset (qué prompt, qué modelo, qué
  parámetros, qué licencia).
- **ByeBut hoy**: ya persistimos learning JSONL pero sin proveniencia
  estructurada por asset. → **Fix en curso (Agent A)**: `AssetManifest`
  con prompt/provider/params/carbon/tiempos + `GET /assets/manifest` +
  `/{id}/manifest`.

### 1.5 Costo de iteración — "token spend on small changes"

- Summer Engine/Rosebud: quejas de que cambios chicos queman muchos
  créditos; "no one is giving away a meaningful amount of compute for free".
- **Fricción**: cada iteración cuesta dinero → menos iteración → peor
  calidad.
- **ByeBut ventaja estructural**: todo corre local (Ollama) — costo
  marginal CERO por iteración + LlmCache (24h) + model routing fast/quality.
  Esto ya es un moat real; hay que **comunicarlo** (carbon + $0/iteración).

### 1.6 El "último 20%" — engines y lo que la AI no puede verificar

- Optional Rule: AI hace el 80% inicial; engines exigen frame budget,
  determinismo, thread safety — fallas invisibles que el modelo no detecta.
- **Fricción**: código generado compila pero tiene races/no-determinismo.
- **ByeBut oportunidad**: Sovereign Render/DPG es **determinista** por
  diseño; nuestro ángulo es "generación reproducible + verificación", no
  "más prompts". Futuro: tests generados junto al código traducido.

### 1.7 Lock-in y ownership

- Reddit #1 dealbreaker: plataformas que atrapan tu juego (sin export,
  sin código fuente).
- **ByeBut ventaja**: multi-engine por diseño (mismo SDK para Unity/
  Unreal/Godot) + código abierto del pipeline + assets en formato
  estándar (PNG) dentro del proyecto del usuario. → **Mensaje central**:
  "tu juego es tuyo, tu pipeline es tuyo, tu GPU es tuya".

### 1.8 Brecha 3D

- Todos los pipelines de assets duele: retopo, UVs, rigging, polycount.
  Scenario/Tripo lo hacen en cloud pago.
- **ByeBut hoy**: solo imágenes 2D (Sovereign Render). 3D queda como
  roadmap — honestamente fuera del MVP actual.

## 2. Mapa fricción → solución ByeBut (estado)

| #   | Fricción                   | Solución ByeBut                           | Estado                           |
| --- | -------------------------- | ----------------------------------------- | -------------------------------- |
| 1   | Sin undo/versionado        | `/game-dev/history` + restore + UI        | 🔨 Agent A+B                     |
| 2   | Asset↔código desconectados | `/assets/manifest` + asset-aware prompts  | 🔨 Agent A / siguiente iteración |
| 3   | Samey / sin estilo         | palette consistency + style anchor        | 🔨 Agent A+B                     |
| 4   | Proveniencia/licencias     | AssetManifest + endpoints manifest        | 🔨 Agent A                       |
| 5   | Costo por iteración        | Local-first + cache + routing (ya existe) | ✅ Ventaja — comunicar           |
| 6   | Último 20% engines         | DPG determinista + futuro test-gen        | 🔜 Roadmap                       |
| 7   | Lock-in                    | Multi-engine SDK + assets estándar        | ✅ Ventaja estructural           |
| 8   | Brecha 3D                  | —                                         | 🔜 Roadmap (no MVP)              |

## 3. Innovaciones que el predictor/no-mercado sugiere y nadie hace

1. **Carbon-aware generation con proveniencia**: nadie reporta CO₂ por
   asset ni lo liga a un manifest auditable. Nosotros ya medimos
   (estimación CPU) — conectar con CAG engine (:8083 `/fusion/cag`) para
   medición real y ESG on-chain (`/esg-onchain/*` del monolito :8080).
2. **Translation cross-engine con verificación**: nadie traduce
   C#↔C++↔GDScript Y valida sintácticamente. Futuro: pasada de
   validación (parse del código generado con el engine target).
3. **Learning que alimenta fine-tune**: el battery canónico ya junta
   `gamedev:*` — en meses, `byebut-mistral-game-dev` especialista.
   Nadie más tiene dataset propio de game-dev en local.
4. **Determinismo reproducible**: seed/params en manifest → mismo asset
   byte-a-byte. Diferenciador vs "slot machine" de generadores cloud.

## 4. Decisiones de producto derivadas

- **No competir en 3D ni en "one-shot games"** (Rosebud's game). Competir
  en: pipeline pro, multi-engine, soberano, auditable.
- **El plugin es el producto**; el sidecar es el motor. Cada feature del
  sidecar debe tener superficie visible en el plugin.
- **Honestidad como feature**: `source`/`degraded`/`confidence`/carbon
  visibles en UI — los competidores no reportan sus fallos.
