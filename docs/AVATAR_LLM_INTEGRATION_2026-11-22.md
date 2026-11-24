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
