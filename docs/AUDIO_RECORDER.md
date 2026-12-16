# Audio Recorder - Grabación Local de Audio

## Resumen

AudioRecorder es un módulo de grabación de audio **100% local** (zero-egress) implementado en Rust en `rust-media-sidecar` (:8083). Usa rodio para captura del micrófono y codificación WAV.

## Características

- **Zero-egress**: Todo el procesamiento es local, sin envío a servicios externos
- **WAV**: Codificación PCM 16-bit mono (sample rate del dispositivo, típicamente 16kHz)
- **STT en vivo**: transcripción en tiempo real vía faster-whisper (opcional, `stt:true`)
- **Modo solo-transcripción**: `save_audio:false` → no escribe WAV, cero disco
- **Endpoints REST**: API simple para start/stop/list/download/transcript
- **Sesiones**: Soporta múltiples grabaciones simultáneas con IDs únicos
- **Persistencia**: WAVs en `rust-media-sidecar/recordings/`, transcripts en `knowledge/audio-transcripts/`
- **Límite de duración**: `duration_seconds` corta la grabación automáticamente

## Endpoints

### POST /api/v1/audio/record/start
Inicia una nueva grabación del micrófono.

**Request**:
```json
{
  "duration_seconds": 300,  // opcional — auto-stop al llegar al límite
  "stt": true,              // opcional — transcripción en vivo (JSONL)
  "save_audio": false       // opcional — false = solo transcript, sin WAV
}
```

**Response**:
```json
{
  "id": "dc5358ae-0749-4c31-890b-bce9d4a816a5",
  "started_at": "2026-12-14T10:17:30.340195900Z",
  "sample_rate": 44100,
  "channels": 1,
  "file_path": "C:\\Users\\byebu\\Desktop\\ByeBut Remix\\rust-media-sidecar\\recordings\\recording_dc5358ae-0749-4c31-890b-bce9d4a816a5.wav"
}
```

### POST /api/v1/audio/record/stop/{id}
Detiene una grabación activa y guarda el archivo WAV.

**Response**: Same as start (con timestamp de inicio)

### GET /api/v1/audio/record/list
Lista todas las grabaciones activas.

**Response**:
```json
[
  {
    "id": "dc5358ae-0749-4c31-890b-bce9d4a816a5",
    "started_at": "2026-12-14T10:17:30.340195900Z",
    "sample_rate": 44100,
    "channels": 1,
    "file_path": "C:\\Users\\byebu\\Desktop\\ByeBut Remix\\rust-media-sidecar\\recordings\\recording_dc5358ae-0749-4c31-890b-bce9d4a816a5.wav"
  }
]
```

### GET /api/v1/audio/record/{id}
Descarga el archivo WAV de una grabación.

**Response**: Binary WAV file

### GET /api/v1/audio/record/{id}/transcript
Devuelve el transcript STT acumulado (JSONL → texto completo + segmentos).

**Response**:
```json
{
  "id": "...",
  "transcript_path": ".../recording_<id>.transcript.jsonl",
  "text": "texto completo concatenado",
  "segments": [{"index": 0, "start_s": 0.19, "text": "...", "language": "es", ...}]
}
```

## Pipeline STT (speech-to-text)

Dos caminos, ambos 100% locales:

### 1. Batch — grabación previa → transcript

```bash
python scripts/audio/transcribe.py <archivo.wav> --model tiny
```

- `faster-whisper` (CTranslate2, int8) — RTF ~0.05-0.11x en CPU (79min de audio ≈ 4min de proceso)
- Detecta idioma automáticamente (español p≈0.95 en grabaciones locales)
- Output: `knowledge/audio-transcripts/<name>.transcript.{json,md}` con segmentos timestamped
- Requiere `pip install faster-whisper` (incluye ctranslate2, av, tokenizers)

### 2. Real-time — durante la grabación

1. Levantar el servidor STT: `python scripts/audio/stt_server.py --port 8095 --model tiny`
2. Grabar con `stt:true` (+ `save_audio:false` para no escribir WAV):

```bash
curl -X POST http://127.0.0.1:8083/api/v1/audio/record/start \
  -H "Content-Type: application/json" -H "x-sidecar-key: $SIDECAR_API_KEY" \
  -d '{"duration_seconds": 7200, "stt": true, "save_audio": false}'
```

- El recorder envía chunks de 4s al servidor STT en threads separados (nunca bloquea captura)
- Cada chunk → `POST :8095/transcribe {audio_b64: <wav>}` → línea JSONL en `recordings/recording_<id>.transcript.jsonl`
- `GET /api/v1/audio/record/{id}/transcript` recupera el texto acumulado
- URL configurable con `STT_SERVER_URL` (default `http://127.0.0.1:8095`)

### Por qué faster-whisper y no el Whisper de rust-sidecar

- `rust-sidecar` usa candle `whisper-tiny` en CPU: ~11x más lento que tiempo real (10s de audio → 113s). Inutilizable para archivos largos.
- Además hf-hub 0.3.2 tiene bug de URL (`RelativeUrlWithoutBase`) — el modelo hay que cachearlo manual en `~/.cache/huggingface/hub/models--openai--whisper-tiny/` si se quiere usar esa ruta.
- faster-whisper (CTranslate2 int8) es ~100x más rápido en CPU y tiene VAD + auto-detección de idioma.

## Auth

Los endpoints requieren header `x-sidecar-key` con el valor de `SIDECAR_API_KEY` del `.env`. Si `SIDECAR_API_KEY` no está seteado, el guard permite requests sin auth (localhost only).

## Estado Actual

**✓ Completado**:
- API REST (start, stop, list, download)
- Captura real del micrófono con rodio (feature `recording`)
- Generación de archivos WAV con hound (PCM 16-bit)
- Gestión de sesiones activas
- Tests unitarios
- Logging detallado de samples capturados

**Probado**:
- Grabación real: 239,521 samples en ~15 segundos (468KB WAV)
- Mic detectado: "Micrófono (6- GENERAL WEBCAM)"
- Sample rate: 16000 Hz, channels: 1 (mono)

**⏳ Pendiente**:
- Pause/resume de grabación
- Formatos adicionales (MP3, OGG)
- Selección de dispositivo específico
- Supervivencia del stt_server entre reinicios (hoy es proceso manual en :8095)

## Implementación de Captura Real

Para implementar captura real del mic con rodio:

```rust
use rodio::{OutputStream, OutputStreamHandle, Source, Stream};

// En start_recording():
let (_stream, stream_handle) = OutputStream::try_default()?;
let mic_input = rodio::input_devices()?.next()?;
let input_stream = mic_input?.build_input_stream(&...)?;

// Bufferear samples y escribir al archivo WAV
```

## Pruebas

```bash
# Start recording
curl -X POST http://127.0.0.1:8083/api/v1/audio/record/start \
  -H "Content-Type: application/json" \
  -H "x-sidecar-key: $SIDECAR_API_KEY" \
  -d "{}"

# List active
curl http://127.0.0.1:8083/api/v1/audio/record/list \
  -H "x-sidecar-key: $SIDECAR_API_KEY"

# Stop recording
curl -X POST http://127.0.0.1:8083/api/v1/audio/record/stop/{id} \
  -H "x-sidecar-key: $SIDECAR_API_KEY"

# Download
curl http://127.0.0.1:8083/api/v1/audio/record/{id} \
  -H "x-sidecar-key: $SIDECAR_API_KEY" \
  --output recording.wav
```

## Archivos

- `rust-media-sidecar/src/audio_recorder.rs` - Lógica de grabación + STT chunks
- `rust-media-sidecar/src/main.rs` - Endpoints HTTP
- `rust-media-sidecar/Cargo.toml` - Dependencias (rodio, actix-files, reqwest, base64)
- `scripts/audio/transcribe.py` - Batch transcription (faster-whisper)
- `scripts/audio/stt_server.py` - STT server :8095 para tiempo real
- `scripts/audio/process-recording.mjs` - Pipeline viejo via rust-sidecar (obsoleto, lento)
- `knowledge/audio-transcripts/` - Transcripts generados (.json + .md)

---

Fecha: 2026-12-14
Autoría: Usuario uruguayo, implementación grabador local
