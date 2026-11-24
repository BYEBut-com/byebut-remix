# Integración Avatar 3D ↔ LLM + TTS — ByeBut

> Estado al 2026-11-22. Documento de diseño + backlog priorizado.

## 1. Arquitectura del flujo

```text
Usuario clickea/escribe en Avatar3D (landing)
        │
        ▼
sendAvatarChat() ──POST /api/llm/chat──▶ rust-llm-sidecar :8092
        │                                  model: qwen2.5:1.5b-instruct (tier FAST)
        │                                  system: 'Sos Bye, la mascota 3D de ByeBut…'
        ▼
   texto de respuesta
        │
        ├──▶ burbuja de diálogo + emote por emoción (detectAvatarEmotion)
        │
        └──▶ synthesizeAvatarSpeech() ──POST /api/v1/speech/synthesize──▶ :8080 Flite
                     │                                                     WAV base64
                     ▼
              <audio> en el browser → talkingUntil = duración real
                     │
                     ▼
              mandíbula articulada (jaw sync REAL, no timer fake)
```

Piezas: `landing-next/src/components/avatar3d/avatarChat.ts` (helper),
`Avatar3D.tsx` (estado chat + botón Preguntar + jaw sync),
`ConciergeLayer.tsx` (mismo pipeline, tier FAST).

## 2. Decisión de modelo: FAST vs STANDARD

- Chat en vivo del avatar → **FAST** (`qwen2.5:1.5b-instruct`, ~7s CPU).
- El 7B (`byebut-mistral`, `qwen2.5-coder:7b`) tarda minutos en CPU y
  los codegen tasks con 7B ya timeoutearon (402s/923s, 2026-11-22).
- STANDARD queda para RAG/planning del backend, nunca para UI reactiva.
- Ver `.harness/steering/llm-routing.md` para la matriz completa.

## 3. Backlog priorizado

| #   | Feature                                                 | Impacto                         | Esfuerzo             | Estado                  |
| --- | ------------------------------------------------------- | ------------------------------- | -------------------- | ----------------------- |
| 1   | Chat avatar↔LLM + TTS + jaw sync                        | Alto                            | Hecho hoy            | ✅ MVP                  |
| 2   | Emotes por emoción de la respuesta                      | Medio                           | Hecho hoy (keywords) | ✅ MVP                  |
| 3   | Streaming token-a-token (SSE en :8092)                  | Alto (latencia percibida ~1s)   | Medio                | Pendiente               |
| 4   | Cache de respuestas por hash de prompt                  | Alto (preguntas repetidas → ms) | Bajo                 | Pendiente               |
| 5   | Templates deterministas para idle/saludos               | Medio                           | Bajo                 | Parcial (ya hay frases) |
| 6   | Memoria por usuario/vertical (Supabase)                 | Alto (retención)                | Medio                | Pendiente               |
| 7   | Avatar por segmento vía `avatarForSegment` en el rig 3D | Medio                           | Medio                | Pendiente               |
| 8   | CasinoAvatar → rig 3D compartido (host B2B)             | Alto (monetización)             | Alto                 | Pendiente               |
| 9   | Avatar Forge: variantes por seed → minting NFT          | Diferenciador                   | Alto                 | Pendiente               |

## 4. Monetización

- **B2B white-label**: host avatar licenciable por tenant de casino (playbook existente).
- **Vertical Familias/Escuelas**: compañero persistente del hijo + skins premium.
- **Marketplace de skins/emotes**: IP 100% procedural, costo marginal cero.
- **Avatar-as-a-Service**: embed del rig + pipeline de voz en sitios de clientes.

## 5. Honestidad de estado

- TTS = Flite local: funcional pero voz robótica. Piper (local, mejor) o
  ElevenLabs (mejor, pero rompe local-first) son upgrades futuros.
- `detectAvatarEmotion` es keyword-matching, no clasificación neural.
- No hay streaming todavía: la respuesta llega completa (~7s FAST).
- No hay memoria entre sesiones (solo posición en localStorage).

## Addendum v2 — memoria + streaming (2026-11-23)

**Memoria local** (`avatarMemory.ts`): localStorage `byebut:avatar3d:memory`
guarda nombre detectado (`me llamo X`/`soy X`), contador de visitas y
últimos 12 turnos. `buildChatMessages` inyecta `memoryContext` al system
prompt y los últimos 8 turnos como historial → el avatar recuerda entre
sesiones. Saludo personalizado `greetingFor` al montar si `visits>1`.
v1 es client-side; el contrato I/O (`load/saveAvatarMemory`) permite
migrar a Supabase sin tocar callers.

**Streaming NDJSON**: `:8092/api/chat` con `stream:true` devuelve una línea
JSON por token (protocolo Ollama). `sendAvatarChatStream` lee el body con
`ReadableStream`, acumula `message.content`, dispara `onPartial` por token
y `onSentence` por oración completa (regex de cierre). El rewrite de Next
proxea el stream raw — cero cambios en Rust/Express.

**TTS por oración + jaw sync**: `Avatar3D` encola cada oración sintetizada
(`enqueueSpeech`/`drainSpeech`); `talkingUntil` se fija a
`ahora + duración restante de la cola` → la mandíbula se mueve mientras el
avatar "habla" oración por oración, no al final. Fallback: si el stream
falla o vuelve vacío → `sendAvatarChat` + síntesis entera (camino v1).

Verificado: `stream:true` contra :8092 devuelve NDJSON token a token.

## Addendum v3 — forge + memoria server-side + voice picker (2026-11-23)

**Avatar forge (seed → spec)**: `avatarForge.ts` — `forgeFromSeed(seed)`
determinista (mulberry32 + FNV-1a) produce `ForgeSpec {seed, name, rig,
voiceDesign}`: paleta HSL única para `buildAvatarRig(T, spec)` y diseño
de voz paramétrico (`pitch/tempo/EQ`) que viaja como `config.design` en
`/api/v1/speech/synthesize`. Botón Dices en el toolbar → avatar único
persistido en `byebut:avatar3d:forge`. Preset `CASINO_HOST_SPEC` para el
host del casino. Es la base del mint/NFT futuro: spec = JSON portable.

**Rig parametrizable**: `buildAvatarRig(T, spec?)` acepta
`AvatarSpec.palette` (shell/shellDark/face/accent/primary/glow). Sin spec
= paleta ByeBut original — cero regresión.

**Memoria server-side**: tabla `public.avatar_memories` (migración
`20261123000005_avatar_memories.sql`, RLS owner-only). `avatarMemory.ts`
gana `syncAvatarMemory()` (upsert tras cada turno/visita) y
`hydrateAvatarMemory()` (merge remoto>local al montar). Sin sesión →
localStorage como antes.

**Voice picker + packs en UI**: `listAvatarVoices` mergea `voices` +
`voice_packs` del endpoint (kind='pack'). El botón de voz ahora abre un
menú con todas las voces y packs; `voice_id` acepta id de pack (el
server resuelve base_voice+design). `synthesizeAvatarSpeech(text, opts)`
acepta `voiceId` y `design` ad-hoc; el forge inyecta su voiceDesign
automáticamente.

## Addendum v4 — alma del código (2026-11-24)

`Avatar3D` acepta `soul="code"` + `storageKey`: el chat deja de pegarle a
`/api/llm/chat` y va a `POST /api/v1/avatar/chat` (Express, nuevo
`server/routes/avatarCode.ts`). El backend agrega el estado real del
sistema — health/agentes/verdict/power del sidecar :8084, health de
predicción :8087, git branch/dirty/last-commit — con cache de 45s y
timeouts de 2.5s por fuente (degrada honesto si un sidecar cae), y se lo
inyecta al LLM (:8092) como "ESTADO DEL SISTEMA" en el system prompt.
El modelo narra; el razonamiento queda en Rust. `GET
/api/v1/avatar/state` expone el snapshot crudo. Montado en `/ide`
(incluye `/dashboard/ide`, mismo `IDEDashboard`) y `/dashboard/system`
(System Pulse). Sin auth, igual que `/speech` — herramienta interna.
Streaming y heartbeat proactivo quedan como fases siguientes.

## Addendum v5 — latido, actuar y cuerpo que siente (2026-11-24)

**Latido (heartbeat)**: con `soul="code"` el avatar pollea
`GET /api/v1/avatar/state` cada 60s (primer chequeo a los 20s, baseline
silencioso) y `GET /api/v1/avatar/briefing` cada 10min (primer chequeo
a los 45s). Habla SOLO en transiciones: mood empeora → emote sad +
frase con la causa real (sidecar caído, verdict rojo, agentes
fallando); mejora → excited + "me siento mejor". El briefing del
GuardianBriefingAgent (autogenerado cada 6h por el sidecar, persistido
en `.agents/guardian/briefing-latest.json`) habla una vez por versión
si status ≠ ok. Todo en `avatarCodeState.ts` — moods 0/1/2, mensajes
deterministas rioplatenses, cero costo de LLM.

**Cuerpo que siente**: el rim light del rig deriva por lerp hacia
esmeralda (#10b981, ok) / ámbar (#f59e0b, attention) / rojo (#ef4444,
critical) y baja intensidad 12→8→4 según `codeMoodLevel`.

**Actuar**: botón Wrench en el toolbar (solo soul='code') →
`apiRef.act()` → `runCodeCheckup()` → `authenticatedFetch POST
/api/v1/subagents/execute {description, priority:1}` (mismo contrato
que ByeButAgentConsole) → burbuja + chat panel con
`subagent_name` + resultado truncado. Requiere sesión (la ruta
/subagents tiene extractJWT+authenticateUser).

**Backend**: `GET /api/v1/avatar/briefing` proxea
`/api/v1/subagents/guardian/briefing` del sidecar con x-sidecar-key
(server-side). Typecheck limpio (server y landing-next).

## Addendum v6 — siguiente nivel (2026-11-24)

**Streaming**: `POST /api/v1/avatar/chat` acepta `stream:true` y proxea
el NDJSON crudo de :8092 (fetch + ReadableStream → res.write, timeout
120s, cancel on close). Frontend: `pumpNdjsonStream()` extraído como
parser compartido Ollama; `sendCodeAvatarChatStream()` postea al
endpoint nuevo. El ask() de soul='code' ahora streamea con TTS por
oración igual que la mascota; fallback no-stream si falla.

**Actuar inteligente**: `suggestCodeAction(state, briefing)` elige el
agente según el problema real — sidecar :8084 caído →
ServiceGuardianAgent, predicción offline → PredictionValidationAgent,
LLM offline → UptimeSentryAgent, verdict rojo → WiringAuditAgent,
briefing crítico → GuardianBriefingAgent, >30 dirty files →
AutoRepairAgent, si no → chequeo genérico AUTO. `runSmartCheckup()`
manda `agent_name` explícito en AgentExecutionRequest. El botón 🔧
abre `confirm()` con la sugerencia antes de lanzar. Estado y briefing
se cachean en `avatarCodeState.ts` (`getLastCodeState`/`getLastBriefing`)
— el heartbeat los mantiene frescos.

**Cuerpo por subsistema** (`deriveSubsystemMoods`): core del pecho =
sidecar autónomo (color+emissive lerp + pulso), pupilas/ojos = LLM
sidecar (emissiveIntensity 0.35→0.06 si cae), brazo derecho =
predicción (cae 0.5 rad si offline), cabeza gacha si no puede hablar.
`AvatarRig` ahora expone `core` (mesh del octaedro pectoral).
`/state` suma `llm_sidecar` al snapshot.

## Addendum v7 — modo sin LLM (2026-11-24)

El avatar puede vivir 100% sin modelo de lenguaje: los sentidos ya son
datos reales. `deterministicReply()` en `avatarCode.ts` arma respuestas
con reglas + templates rioplatenses sobre el mismo estado (saludo,
estado del sistema, agentes, predicción, voz, git, briefing, "qué
mejorar", "actuar"). Se fuerza con `AVATAR_CODE_LLM=off` o
`body.deterministic:true`; si el LLM sidecar falla, el catch cae al
determinista (`mode:'deterministic_fallback'`) — nunca queda mudo.
`emitNdjson()` emite el texto oración por oración en protocolo Ollama
→ el frontend hace TTS por oración igual que con LLM. Verificado en
vivo: respuestas instantáneas con datos reales (45 agentes, verdict
yellow, 182 dirty files, briefing crítico). Fix de parseo: `agents`
viene como array de strings (no objetos con status) y el verdict usa
`green/yellow/red` (+`pending_approvals`) → `verdictLevel()` 0/1/2.

## Addendum v8 — motor determinista v2: intents + herramientas (2026-11-24)

`deterministicReply()` pasó de ~10 regex a un motor de intents con
herramientas de análisis read-only sobre el repo:

- **Archivo mencionado** → `fileVitals()`: lenguaje, líneas, bytes,
  imports, exports, funciones, structs/clases, TODOs/FIXMEs, mtime.
  Fuzzy por basename contra `git ls-files` si el path no es exacto.
  Bloquea `.env`/secretos (`isSensitivePath`) — no lee credenciales.
- **Carpeta mencionada** (path con `/`, top-level tipo `landing-next`,
  o `server/routes`) → `dirSummary()`: archivos, subcarpetas,
  extensiones dominantes, ejemplos.
- **Agente mencionado** → `agentMention()` fuzzy (normaliza
  mayúsculas/espacios: "repo inspector" → RepoInspectorAgent) + status.
- **Intents nuevos**: capacidades/help, aprobaciones (lista real del
  briefing con riesgo), energía/power governor (dormidos/despertando/
  activos), predicciones, docs_freshness, env_drift, wiring_audit,
  seguridad (riesgo alto pendiente), tests (conteo real por área vía
  `git ls-files`), performance, arquitectura (archivos por carpeta),
  oportunidades, launch gate ($BYE blockers), urgencia (compone
  briefing + aprobaciones + verdict reasons + dirty files), git,
  briefing, actuar, voz/LLM, roster, estado.
- **Verdict reasons**: el estado ahora explica el POR QUÉ
  ("power: 4 servicios dormidos · 3 aprobaciones pendientes").

**Arquitectura híbrida**: `/chat` corre el determinista SIEMPRE primero
— si matchea un intent responde `mode:'deterministic_fastpath'`
instantáneo sin LLM; si devuelve null (conversación libre) sigue al
LLM :8092. `AVATAR_CODE_LLM=off` o `body.deterministic:true` fuerzan
determinista puro (cae a GENERIC_DET si no hay match). El LLM queda
para lo abierto; el código puro cubre todos los flujos del sistema.

Verificado en vivo: "analizá avatarCode.ts" → 1052 líneas/83
funciones/8 TODOs; "qué hay en server/routes" → 214 archivos;
"cuántos tests hay" → ~330 tests (80 FE/137 server/43 Rust);
"arquitectura" → 6594 archivos por carpeta; "urgente" → síntesis real
de briefing+aprobaciones+verdict; "qué podés hacer" → capacidades.
Pregunta abierta sin intent → cae al LLM correctamente.

Helpers: `repoRoot()` (git rev-parse, normalizado a separadores de
plataforma), `repoFiles()` (`git ls-files` cache 60s), `fileVitals()`,
`dirSummary()`, `extractPathMention()`, `agentMention()`,
`verdictReasons()`, `GENERIC_DET`.

## Addendum v9 — planificador multi-fuente (2026-11-24)

`composeActionPlan()` + `planReply()` en `avatarCode.ts`: el motor
determinista ahora COMPONE planes de acción cruzando todas las
fuentes en orden de prioridad real — sidecar :8084 caído > verdict
rojo > aprobaciones de riesgo alto > aprobaciones pendientes >
agentes fallando > prediction :8087 off > LLM :8092 off > launch gate
blockers > working tree sucio > prioridad del briefing. Cada paso
lleva su razón y apunta a la herramienta correcta (Pulso, /ide/repairs,
WiringAuditAgent, dashboard/system). Máx 5 pasos.

Intents que lo usan: "plan de acción", "por dónde empiezo", "qué
hago", "prioridades", "roadmap", "siguientes pasos" → plan completo;
"urgente/alerta/crítico/atención" → planReply; "cómo mejorar/consejo"
→ briefing top o top-2 del plan. Sin pasos = "todo verde" honesto.

Verificado en vivo: "plan de acción" → 1) decidir 3 aprobaciones de
riesgo alto (WarningCleanerAgent, PatchAgent ×2) 2) 2 blockers launch
gate $BYE 3) 39 archivos sin commitear 4) bloqueo $BYE del briefing —
instantáneo, sin LLM, todo con datos reales. Hardening: awaiting_
approval/priority_items validados con Array.isArray y optional
chaining (entradas null del briefing ya no rompen el composer).

## Addendum v10 — plan por etapas ejecutables (2026-11-24)

`GET /api/v1/avatar/plan` devuelve el plan estructurado:
`{rank, text, executable, agent_name?, description?, hint?}`.
`executable:true` → lanzable vía `POST /api/v1/subagents/execute`
(ServiceGuardianAgent, WiringAuditAgent, PredictionValidationAgent,
UptimeSentryAgent, AutoRepairAgent, GuardianBriefingAgent según la
causa); `executable:false` → decisión humana con `hint` a dónde ir
(/ide/repairs, /dashboard/system).

Frontend (`avatarCodeState.ts`): `fetchActionPlan()`,
`peekNextPlanStep()` (preview para el confirm) y `runNextPlanStep()`
— cursor por firma del plan (si el estado cambia, vuelve a etapa 1),
ejecuta UN paso por click y reporta "Etapa N/M ✓ agente: resumen —
quedan X". El botón 🔧 de Avatar3D ahora corre etapas en vez de una
sola acción: confirm muestra la etapa exacta antes de lanzar.
Verificado: /plan devuelve pasos con flags correctos en vivo.

## Addendum v11 — trabajador autónomo (2026-11-24)

`POST /api/v1/avatar/auto-execute` — el avatar ejecuta etapas del plan
SIN gesto humano, pero solo las seguras:

- **Política por write_scope**: consulta
  `GET :8084/api/v1/subagents/contracts` (cache 5min) y auto-ejecuta
  únicamente agentes `read_only` o `delegates_http`
  (AutoRepairAgent, GuardianBriefingAgent, PredictionValidationAgent,
  WiringAuditAgent, RepoInspectorAgent, DebtTrackerAgent…).
  `service_control` (ServiceGuardianAgent, UptimeSentryAgent) y
  `workspace_write` (PatchAgent, WarningCleanerAgent) quedan detrás
  del botón 🔧 con confirmación — reiniciar servicios o escribir
  código nunca se auto-dispara.
- **Guardas**: dedup por firma del plan (no repite el mismo paso si
  el estado no cambió), tope 3 pasos por firma, cooldown 8min entre
  ejecuciones, timeout 120s por agente.
- **Fallback**: si /contracts no responde, allowlist manual de scopes
  verificados contra el sidecar vivo.

Frontend: `runAutoPlanStep()` en avatarCodeState.ts + `autoTick` en
Avatar3D — primera corrida ~2min tras abrir /ide, después cada 10min
(junto al briefing). Solo narra en burbuja si hubo ejecución real
(emote thinking/sad según resultado).

Verificado en vivo: auto-execute corrió etapa 3/4 con AutoRepairAgent
(read_only) → respuesta real del sidecar con circuit_breaker_status;
segunda llamada → `{executed:false, reason:'cooldown'}`.

**Nota operativa**: el server Express corre bajo PM2 (`byebut-api`),
NO con tsx watch — los cambios de `server/` requieren
`pm2 restart byebut-api`. Los shells `tsx watch` que intentan bindear
:3002 mueren con EADDRINUSE o quedan huérfanos sirviendo código viejo.

## Addendum v12 — multi-personaje + UX del chat (2026-11-24)

**Avatares como personajes** (no skins de color): `avatarRig.ts` ahora
tiene 5 builders procedurales que devuelven la misma interfaz
`AvatarRig` (ojos/pupilas/párpados/cejas/mandíbula/brazos/core):
robot (Byte), fox, dog, ghost, brain. `AvatarSpec.character` elige
el cuerpo; `palette` lo re-skinnea (forge/verticales). Cada rig
expone `anim {headBaseY, bodyBaseY, rootScale, tailWag}` — la
animación ya no está hardcodeada al robot; fox/dog tienen cola con
wag propio. `types.ts` define 7 skins-personaje con glifos SVG
propios (`avatarGlyphs.tsx`, trazo consistente — chau emojis
genéricos). `AvatarSkinSelector` muestra personaje + nombre.
El efecto Three.js depende de `selectedSkin` → cambiar de personaje
reconstruye la escena en vivo. Forge spec mergea palette/character.

**Chat panel rediseñado**: ancho (240–560, default 300) y alto de
respuesta (90–460, default 150) redimensionables desde la esquina
inferior derecha (persiste en localStorage). Header con grip:
arrastrar mueve el avatar entero. Respuesta con scroll, selección de
texto y botón copiar (Check de feedback). La burbuja se oculta cuando
el panel está abierto (chau mensajes montados). `clampPos` reserva
el ancho del chat para que no se salga de pantalla.

**Acciones inline**: el 🔧 ya no usa window.confirm — propone la etapa
en el chat con botones Ejecutar/Cancelar (promesa vía
planConfirmRef). Emoji → iconos lucide (Mic/Square/Send/Copy/Check/
Hand/PartyPopper/GripVertical/MoreHorizontal). Toolbar reorganizada:
forge+mint movidos a dropdown "más" (7 items, entra en 240px).

## Addendum v13 — intents endurecidos + latencia LLM (2026-11-24)

**Bug "repite siempre lo mismo"**: no era el modelo — eran los intents
del motor determinista. Regex amplios (`recomiend`, `mejorar`,
`prueba`, `lento`, `aprendiz`, `roadmap`, `cambio`, `resumen`,
`sistema`, `cómo va el`) capturaban preguntas de cualquier tema y
devolvían la misma respuesta enlatada del briefing. Fix: cada intent
exige ahora contexto de código/sistema o quedó calificado
(`resumen del sistema`, `cómo va el proyecto`, `mejorar` requiere
`codeCtx`, `git` ya no matchea "cambio" solo, etc.).

**Deriva al estado**: preguntas abiertas ("dato curioso") arrastraban
al modelo a hablar de sidecars — system prompt ahora dice explícito
"si no es sobre código/sistema, respondé normal sin mencionar
métricas".

**Loop degenerativo**: "resumen del libro" producía
"El resumen del libro es: 'El resumen..." — `repeat_penalty: 1.15`
en options de Ollama.

**Latencia**: `keep_alive: '30m'` (Ollama descargaba el modelo a los
5min → cada chat pagaba reload en CPU), `num_predict` 220→160 (el
prompt pide máx 4 líneas), `num_ctx: 4096`. Resultado: fast-path
sigue en ~10-500ms; LLM warm ~9-13s, pero con CPU al 97-99% puede
llegar a 30-45s — es contención de hardware (prediction sidecar
come ~20% CPU solo), no del código. Streaming NDJSON muestra tokens
progresivamente, así que la espera percibida es menor que el total.
