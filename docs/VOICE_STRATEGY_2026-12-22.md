# VOICE_STRATEGY_2026-12-22 — Voz soberana ByeBut: dictado, comandos y actas

> Estado: 📋 análisis + roadmap (sin implementar). Fecha: 2026-12-22.
> Competidores analizados: Fireflies Talk, faster-whisper (SYSTRAN), ElevenLabs Speech-to-Text, Amazon Transcribe.
> Todo lo afirmado sobre el repo está verificado contra disco el 2026-12-22.

## 1. Tesis

Nadie en el mercado tiene **voz local soberana + rioplatense + conectada a un swarm de agentes con verificación**. Fireflies cobra suscripción por dictado; Amazon/ElevenLabs cobran por minuto de API. ByeBut ya tiene el STT corriendo en pm2 — el costo marginal de cada transcripción es $0. La jugada no es "otro dictado" sino **voz → acción verificable**: el usuario habla y el sistema ejecuta con evidencia (doctrina KeepHonest), algo que la competencia (infraestructura pura) no puede ofrecer.

## 2. Inventario verificado (lo que YA existe)

| Pieza | Ubicación | Estado |
|---|---|---|
| STT faster-whisper HTTP | `scripts/audio/stt_server.py` :8095 | ✅ pm2 `byebut-stt-server` online; tiny/base/small, CPU int8, VAD, detección idioma. Modelo `tiny` default |
| Transcripción batch | `scripts/audio/transcribe.py` | ✅ RTF ~0.05–0.10x CPU; usado para ~105min de grabaciones → `knowledge/audio-transcripts/` |
| Pipeline audio→conocimiento | `scripts/audio/process-recording.mjs` | ✅ fetch→snapshot→transcript→beliefs |
| STT en rust-sidecar | candle-whisper | ❌ DEPRECADO (~100x más lento que faster-whisper) — no usar para transcripción nueva |
| TTS rioplatense | Piper `es_AR-daniela-high` + es_MX | ✅ `server/services/piperTts.ts`, voice packs paramétricos, cache LRU, `GET /speech/voices`. Doc: `docs/VOICE_PIPER_2026-11-22.md` |
| TTS fallback | Windows SAPI (`mediaTts.ts`), Flite :8080 | ✅ |
| Comandos de voz → agentes | `server/routes/voice.ts` | ✅ `/command` ejecuta agentes autónomos, `/confirm` aprueba, `/events` SSE. **Admin-gated** (`requireAdmin` en loader.ts) |
| Dictado/comandos en IDE | `landing-next/src/components/ide/VoiceCommandRegistry.tsx` + `lib/voiceService.ts` + VoiceRecorder | ✅ toggle TTS en localStorage |
| Widget dispositivo | `device-agent/src/voice_engine.py` | ✅ push-to-talk STT+TTS (Windows, winsound) |
| Avatar parlante | Avatar3D → `avatarChat.ts` → LLM FAST → Piper TTS | ✅ jaw sync + emotes |
| Privacidad | `audio_recorder.rs` modo `stt:true, save_audio:false` | ✅ audio nunca persiste |
| Auth en speech | `requireAuth` en `/speech/transcribe` y `/speech/synthesize` | ✅ (resuelto 2026-12-02) |

## 3. Matriz competitiva

| Capacidad | Fireflies Talk | faster-whisper | ElevenLabs STT | Amazon Transcribe | ByeBut hoy |
|---|---|---|---|---|---|
| Dictado hold-key global (desktop+móvil) | ✅ | ❌ | ❌ | ❌ | ⚠️ solo widget/IDE |
| Command Mode (voz→acción IA) | ✅ | ❌ | ❌ | ❌ | ⚠️ backend existe, sin UX |
| Word timestamps | ❌ | ✅ | ✅ | ✅ | ❌ |
| Diarización (quién habla) | ❌ | ❌ | ✅ | ✅ | ❌ |
| Streaming real-time | ❌ | ❌ | ✅ turn-taking | ✅ | ❌ (HTTP por ventana 3–10s) |
| Multilingüe 90+ | ✅ | 99 idiomas (whisper) | ✅ | 80+ | ⚠️ motor soporta, sin UX |
| TTS natural | ❌ | ❌ | ✅ (su fuerte) | Polly | ⚠️ Piper robótico pero es_AR |
| Privacidad on-device | ✅ | ✅ | ⚠️ zero-retention API | ⚠️ cloud | ✅ local puro |
| Costo marginal | suscripción | gratis | por minuto | por minuto | **$0** |
| Voz→acción con verificación | ❌ | ❌ | ❌ | ❌ | ✅ (diferenciador) |

## 4. Gaps priorizados (roadmap)

Ordenado por (impacto demo × esfuerzo). Cada item declara su capa: `STT` (stt_server.py/transcribe.py), `EX` (Express server/), `FE` (landing-next), `DA` (device-agent), `DOC`.

### P0 — Command Mode (FE + EX, backend ya existe)
Unir transcript → `voice.ts /command` → swarm con confirmación. Es la feature estrella de Fireflies Talk y el backend ya está (`/command`, `/confirm`, `/events` SSE). Falta: frontend que capture voz (Web Speech API o MediaRecorder→stt_server), muestre la acción interpretada, y pida confirmación. OJO: `voice.ts` está admin-gated — decidir si Command Mode es feature interna (/ide) o de usuario final (requiere baja de privilegios + scoping por usuario).
**Criterio done**: decir "ejecutá X" → el sistema muestra interpretación → confirm → agente corre → resultado con evidencia visible.

### P1 — Word timestamps + vocabulario custom (STT)
- `word_timestamps=True` en `stt_server.py` y `transcribe.py` → habilita subtítulos, actas con marcas de tiempo, edición por voz ("borrá la frase de los 2:15").
- `initial_prompt` con glosario del usuario/dominio (nombres propios, jerga UY: "Mercado Pago", "BPS", "correo") — faster-whisper lo soporta gratis, mejora WER en dominio.
- Exponer `prompt`/`language` como campos del request JSON (hoy hardcoded `language` auto).

### P2 — Diarización (STT, requiere dependencia nueva)
- Opciones: `pyannote.audio` (pesado, necesita HF token) o **WhisperX** (alignment + diarización, más simple). Alternativa liviana: heurística de cambio de voz por correlación de embeddings — evaluar antes de sumar dependencia.
- Desbloquea: actas de reunión con "Speaker 1/2", transcripción de entrevistas, análisis por participante.

### P3 — Dictado global hold-key (DA + FE)
- Extender `voice_engine.py` (device-agent, ya corre en la laptop) con hotkey global de Windows (pynput/keyboard) → transcribe → escribe donde esté el cursor (pyautogui/pynput typewrite) o lo manda al chat widget.
- Es Fireflies Talk pero 100% local y $0. Requiere que el device-agent esté corriendo — ya es pm2-managed.

### P4 — Streaming STT real (STT, refactor)
- Hoy: HTTP request/response sobre ventanas de 3–10s. Streaming real = WebSocket con chunks rodantes + VAD endpointing (silence→commit) + `condition_on_previous_text` para coherencia entre chunks.
- Alternativa pragmática: mantener HTTP pero con pipeline de "ventana deslizante" en el cliente — latencia percibida ~1s sin refactor de protocolo.

### P5 — Modelo escalonado (STT, config)
- tiny (default actual) → comandos/latencia; small o distil-large-v3 → dictado/precisión. `stt_server.py` ya acepta `--model` pero solo tiny/base/small — agregar `distil-large-v3`, `medium`, `large-v3` a choices y endpoint `/health` que reporte modelo+VRAM/RAM.
- Si hay GPU NVIDIA disponible: `device="cuda", compute_type="float16"` — 5-10x más rápido. Verificar hardware antes.

### P6 — Multilingüe UX (FE)
- El motor ya detecta idioma (`info.language` + probability en respuesta). Falta: selector de idioma en UI, mixed-language (es/en) que whisper maneja nativo, y métricas de WER por idioma en el dashboard de calidad.

## 5. Diferenciadores a explotar (lo que la competencia NO tiene)

1. **Voz→acción con evidencia**: cada comando de voz puede emitir evento Nervio + resultado verificable (KeepHonest). Fireflies ejecuta y listo; nosotros probamos.
2. **Voz rioplatense real**: `es_AR-daniela-high` es la única voz argentina del mercado STT/TTS comercial. ElevenLabs cobra premium por voces en español; nosotros la tenemos local.
3. **Costo marginal $0**: dictado ilimitado sin suscripción ni créditos — mismo argumento que Fireflies pero sin el plan pago.
4. **Audio→conocimiento**: el pipeline `process-recording.mjs` ya convierte grabaciones en beliefs del sistema. Una reunión dictada puede alimentar el prediction engine directamente — nadie más cierra ese loop.
5. **Swarm multi-agente**: "decile al PlanningAgent que revise X" es un comando de voz natural en nuestro sistema; en Fireflies es un prompt más.

## 6. Riesgos y decisiones abiertas

- **`voice.ts` admin-gated**: ¿Command Mode es interno (/ide) o self-service? Si es self-service hay que diseñar scoping (qué agentes puede invocar cada usuario, rate limits por comando, confirmación obligatoria para acciones destructivas).
- **pyannote requiere HF token + modelo ~1.5GB**: evaluar WhisperX primero (más liviano) o heurística propia.
- **Hotkey global Windows**: pynput requiere permisos; alternativa es un companion Tauri/Electron — más trabajo pero cross-platform (Mac/Linux del equipo).
- **Modelos grandes en CPU**: distil-large-v3 en CPU int8 es usable pero no real-time; definir threshold de latencia aceptable (<2s para dictado, <500ms para comandos).
- **Privacidad como feature**: "tus audios nunca salen de tu máquina" es claim vendible — documentarlo en landing cuando P0-P3 estén listos.

## 7. Métricas de éxito (cuando se implemente)

- Latencia end-to-end dictado: audio stop → texto en pantalla < 1.5s (tiny CPU) / < 500ms (GPU o comando)
- WER en español rioplatense con glosario custom: benchmark contra grabaciones reales de `knowledge/audio-transcripts/`
- % de comandos de voz ejecutados sin corrección manual
- Horas de audio transcritas/mes con costo $0 (vs. Amazon Transcribe ~$0.024/min → una hora = $1.44)

## 8. Referencias

- STT server: `scripts/audio/stt_server.py`, `scripts/audio/stt-server-pm2.cjs`, `scripts/audio/transcribe.py`
- TTS: `docs/VOICE_PIPER_2026-11-22.md`, `server/services/piperTts.ts`, `server/services/mediaTts.ts`
- Comandos: `server/routes/voice.ts`, `landing-next/src/components/ide/VoiceCommandRegistry.tsx`, `landing-next/src/lib/voiceService.ts`
- Device agent: `device-agent/src/voice_engine.py`
- Audio pipeline: `docs/AUDIO_RECORDER.md`, `scripts/audio/process-recording.mjs`

## 9. Chat ByeBut (device-agent) — mejoras UX pendientes

El chat actual (`device-agent/src/chat_window.py`) es Tkinter con LLM qwen2.5:1.5b-instruct local. El usuario reporta:
- Bug: estado "Grabando... click ⏹ para enviar" se queda colgado al enviar audio
- Request: UX/mecánica de WhatsApp/Instagram/TikTok/Messenger/Threads/X/Alibaba aplicada a su flujo
- Pregunta: ¿por qué LLM? ¿sería mejor sin LLM?
- Pregunta: ¿cómo entra Superarita/Taca?

**Estado actual**:
- UI: Tkinter nativo, muy básico (botones rápidos, input, micrófono, toggle TTS)
- Backend: POST `/api/chat` a :8092 (LLM sidecar qwen2.5:1.5b)
- Voz: `voice_engine.py` (faster-whisper tiny, TTS Daniela)
- Acciones: `LocalExecutor` con allowlist (open_url, open_path, pm2, say)
- Superarita: sidecar Rust :8096 (Bevy 3D render), wired al IDE `/ide/superarita`
- Taca: avatar 3D del casino (`CasinoHost3D`), wired al panel `/dashboard/casino`

**Bug grabando**: Race condition en `chat_window.py:267` — `_on_rec_state` callback no siempre dispara el cleanup del estado. Fix: agregar timeout de seguridad (5s → reset flag) + visualización de waveform durante grabación.

**Por qué LLM y no rule-based**:
- qwen2.5:1.5b es ultra-ligero (CPU local, ~1–2s respuestas) — no es el cuello de botella
- Sin LLM perdería comprensión de intenciones naturales ("el PC anda lento" vs "status CPU")
- Híbrido viable: comandos predefinidos (botones rápidos) → rule-based; queries naturales → LLM

**Superarita/Taca en el chat**:
- Opción A: chat Tkinter sigue siendo backend, pero la UI se migra a Next.js (PWA desktop) con Superarita viewport inline
- Opción B: chat actual se integra al IDE `/ide` donde ya existe Superarita
- Opción C: Superarita/Taca como "avatar de asistencia" visual (reacciona a emoción del texto, muestra animaciones)

**Acción requerida**: crear doc separado `docs/CHAT_UX_STRATEGY_2026-12-22.md` con spec de UX moderna (waveform, typing indicators, swipe, emoji picker, read receipts, animations) + decisión técnica (Tkinton→Electron/Tauri/Next.js PWA) + integración Superarita/Taca. Este doc es P0 del usuario ("a partir de acá es que yo voy a empezar a trabajar").
