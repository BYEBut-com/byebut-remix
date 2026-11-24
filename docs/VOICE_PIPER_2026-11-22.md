# Voz humana local — Piper TTS Fase 1 (2026-11-22)

> Estado: implementado y verificado en local. TTS en español real,
> local, $0, sin APIs externas.

## 1. Arquitectura

```
Avatar3D / ConciergeLayer
   synthesizeAvatarSpeech() / speakText()
        body: { text, config: { voice_profile: { gender:'female', accent:'spanish' } } }
        │
        ▼
Express :3002  POST /api/v1/speech/synthesize  (server/routes/speech.ts)
        │
        ├── accent === 'spanish' ──▶ server/services/piperTts.ts
        │                              spawn tools/piper/piper/piper.exe
        │                              --model voices/<voz>.onnx --length_scale
        │                              (pitch opcional → ffmpeg asetrate/atempo)
        │                              → WAV → base64 (mismo contrato)
        │
        └── resto ────────────────▶ rustBridge → rust-sidecar :8080
                                       TextToSpeechEngine (FFmpeg Flite, inglés)
```

Piezas: `tools/piper/` (binario self-contained + `espeak-ng-data` + DLLs),
`tools/piper/voices/*.onnx(+json)`, `server/services/piperTts.ts` (nuevo),
`server/routes/speech.ts` (branch por accent), `avatarChat.ts` +
`ConciergeLayer.tsx` (envían accent spanish).

## 2. Voces disponibles (descargadas)

| Voz                  | Origen    | Calidad        | Uso                             |
| -------------------- | --------- | -------------- | ------------------------------- |
| `es_AR-daniela-high` | Argentina | high (~114MB)  | **default marca** — rioplatense |
| `es_MX-claude-high`  | México    | high           | male spanish                    |
| `es_MX-ald-medium`   | México    | medium (~63MB) | alternativa liviana             |

Catálogo completo: `rhasspy/piper-voices` en HuggingFace (`voices.json`).
Más voces ES descargables: es_ES-davefx/sharvard/upc_ona, es_CO, etc.

## 3. Contrato y compatibilidad

- Request: `{ text, config? }` — `config.voice_profile.accent='spanish'` activa Piper.
- Response: `{ audio_base64, content_type:'audio/wav', contract:'byebut.speech.synthesize.v1' }` — idéntico al de Flite; el frontend no distingue engine.
- `speed` → `--length_scale` nativo de Piper. `pitch` → ffmpeg (solo si ≠1).
- Límite: 2048 bytes texto, timeout 30s, semáforo implícito por spawn.
- Si Piper no está: 503 honesto (no cae a Flite inglés leyendo español).
- Flite sigue intacto para profiles inglés/neutro.

## 4. Voice pack — formato propuesto (Fase 2)

Una "voz" pasa a ser un asset versionable, no una función hardcodeada:

```json
{
  "id": "byebut-daniela-v1",
  "display_name": "Bye (rioplatense)",
  "engine": "piper",
  "model": "voices/es_AR-daniela-high.onnx",
  "config": "voices/es_AR-daniela-high.onnx.json",
  "design": { "pitch": 1.0, "speed": 1.0, "eq": [], "formant": null },
  "locale": "es-AR",
  "license": "piper-voices (MIT dataset)",
  "verticals": ["familias", "escuelas", "general"]
}
```

- `design`: capa paramétrica propia (pitch/formant/EQ/tempo por ffmpeg) —
  la "voz firma" del avatar, editable sin reentrenar.
- Storage futuro: `.agents/voicepacks/` o Supabase Storage + tabla; el
  avatar picker elige pack por usuario/vertical.
- Monetización: packs premium/skins de voz conectan con avatar forge y NFT.

## 5. Estado honesto

- ✅ Piper funciona en CPU local: RTF ~0.99 en frase corta (≈realtime).
- ✅ Voces ES reales (no acento forzado sobre fonemas ingleses).
- ⚠️ Calidad: buena para producto, no humana-total._xtts/f5-tggs cloning
  quedan para fase GPU.
- ⚠️ `pitch` en Piper va por post-proceso ffmpeg (calidad aceptable, no
  formante real).
- ⚠️ Sin cache de audio todavía — mismo texto repite inferencia.
- ⚠️ Latencia total avatar: LLM ~3.8s + TTS ~1-3s por frase.

## 6. Pendiente (backlog)

1. Cache de síntesis por hash(text+voice+params) — los emotes repetidos
   son gran parte del tráfico.
2. Voice packs versionados + selector en UI del avatar.
3. Streaming TTS por oración (piper --output_raw / chunked).
4. XTTS/F5-TTS si hay GPU; voz propia entrenada (dataset licenciado).

## 7. Fase 2 — cache de síntesis + selector de voz (2026-11-22)

Implementado vía misión swarm `voice-packs-fase2` (PatchAgent ×4 + docs):

- **Cache LRU en memoria** en `piperTts.ts`: WAVs sintetizados se guardan
  por `sha1(voice|length_scale|pitch|text)` — max 100 entradas
  (`BYEBUT_PIPER_CACHE_MAX`), `BYEBUT_PIPER_CACHE=off` desactiva. Las
  frases de emotes/respuestas repetidas ahora responden en ~ms en vez de
  ~1-4s de inferencia.
- **`voice_id` en el contrato**: `config.voice_profile.voice_id` permite
  elegir voz explícita (catálogo o cualquier `.onnx` presente en
  `tools/piper/voices/`). Sin `voice_id` sigue el mapeo por gender.
- **`GET /api/v1/speech/voices`**: catálogo `byebut.speech.voices.v1` con
  las voces Piper existentes en disco (es_AR-daniela-high,
  es_MX-claude-high, es_MX-ald-medium).
- **Selector en Avatar3D**: botón `Volume2` en el toolbar cicla voces
  (persistido en `localStorage` `byebut:avatar3d:voice`), muestra el
  nombre en la burbuja y `synthesizeAvatarSpeech` envía el `voice_id`.
- Pendiente: persistencia del pack más allá de localStorage (Supabase /
  voice packs versionados con `design` paramétrico), TTS por usuario
  logueado, y catálogo navegable en UI (hoy es ciclo, no picker).

## 8. Fase 3 — capa design paramétrica + voice packs (2026-11-23)

Un **voice pack** es un JSON en `tools/piper/voicepacks/<id>.json`:

```json
{
  "id": "bye-signature",
  "name": "Bye — firma",
  "base_voice": "es_AR-daniela-high",
  "locale": "es-AR",
  "license": "internal",
  "verticals": ["default", "familias", "escuelas"],
  "design": { "pitch": 1.04, "tempo": 1.03, "eq_bass": 1.5, "eq_treble": 0.5, "presence": 1.0 }
}
```

Resolución en `synthesizeWithPiper`: `voice_profile.voice_pack` explícito, o
`voice_profile.voice_id` si coincide con un pack → `base_voice` + `design`.
`config.design` ad-hoc pisa al del pack. `config.pitch` legacy sigue vivo
(se mapea a `design.pitch`).

Cadena ffmpeg (`applyDesign`, una sola pasada): `asetrate+atempo` para pitch,
`atempo` para tempo, `equalizer` en 120Hz (bass), 3.2kHz (presence) y 7.5kHz
(treble). El cache LRU hashea el `designSig` completo → packs distintos no
colisionan.

Packs iniciales: `bye-signature` (daniela + calidez, default/familias) y
`bye-energia` (claude MX + tempo vivo, casino/gaming). `GET
/api/v1/speech/voices` ahora devuelve `voices` + `voice_packs`.

Esto es la base del producto "voz editable": una voz = archivo JSON
versionable + voz base licenciada → skins de voz vendibles, white-label por
vertical y, a futuro, pack entrenado propio.
