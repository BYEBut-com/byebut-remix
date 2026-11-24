# Integración Avatar 3D ↔ LLM + TTS — ByeBut

> Estado al 2026-11-22. Documento de diseño + backlog priorizado.

## 1. Arquitectura del flujo

```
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
