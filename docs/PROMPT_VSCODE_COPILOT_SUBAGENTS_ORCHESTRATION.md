# 🤖 Prompt para VS Code + Copilot - Orquestación de Subagentes Rust

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

**Contexto**: ByeBut Remix - Neural Media Studio & Generador de Apps
**Fecha**: 2026-10-22
**Objetivo**: Orquestar implementación de gaps pendientes usando subagentes Rust

---

## 📋 INSTRUCCIONES PARA VS CODE + COPILOT

Actúa como orquestador principal del sistema de subagentes Rust de ByeBut. Tu tarea es coordinar la implementación de los gaps pendientes de Neural Media Studio y Generador de Apps, delegando tareas específicas a los subagentes especializados del sistema.

---

## 🎯 CONTEXTO DEL PROYECTO

### Stack Tecnológico

- **Backend**: Express (TypeScript) - puerto 3002
- **Frontend**: Next.js 16+ (React 19) - puerto 3000
- **Rust Sidecar**: Actix-web - puerto 8080
- **Database**: Supabase (PostgreSQL)
- **LLM Local**: Ollama (Mistral 7B Q4_K_M)

### Sistema de Subagentes Rust

El sistema tiene subagentes especializados en `rust-sidecar/src/autonomous/subagents/`:

- **AgentRegistry**: Registro y descubrimiento de subagentes
- **TaskRouter**: Enrutamiento inteligente de tareas
- **SubagentExecutorEngine**: Motor de ejecución de tareas registradas
- **RoadmapOrchestration**: Coordinación de roadmaps en paralelo
- **CodeExecutionBridge**: Aplica mutaciones recibidas y puede usar Git Sandbox; no genera código por sí mismo
- **StreamingSubagent**: Hub central de logs y progreso
- **WorkspaceWriterAgent**: Escribe contenido provisto por el orquestador dentro del repositorio para tareas `code_write` o `workspace_write`.

No inventes agentes especializados que no estén registrados en `rust-sidecar/src/main.rs`. El `WorkspaceWriterAgent` es un escritor de archivos, no un generador de código ni un ejecutor de comandos.

### Módulos Relevantes

- **Neural Media**: `rust-sidecar/src/modules/media_generation/`
- **Audio Generator**: `rust-sidecar/src/modules/media_generation/audio_generator.rs`
- **Video Generator**: `rust-sidecar/src/modules/media_generation/video_generator.rs`
- **Style Transfer**: `rust-sidecar/src/modules/media_generation/style_transfer.rs`
- **Multi-Reference**: `rust-sidecar/src/modules/media_generation/multi_reference.rs`
- **Character Consistency**: `rust-sidecar/src/modules/media_generation/character_consistency.rs`
- **Ollama Client**: `rust-sidecar/src/modules/ollama_client.rs`
- **Local Llama**: `rust-sidecar/src/llm_integration/local_llama.rs`

---

## Estado de los ocho gaps

### Gap #1: TTS local

**Estado**: Síntesis local operativa con FFmpeg Flite en `rust-sidecar/src/ml/tts.rs`, expuesta en `POST /api/v1/speech/synthesize` y protegida por `AgentAuth` (loopback). Valida texto, voz, velocidad, pitch, concurrencia, tamaño de salida y timeout.

**Límite importante**: Flite ofrece voces básicas en inglés. No es Kokoro, Piper ni TTS neural, no requiere descargar modelos y no satisface aún el objetivo de voz neural multilingüe. No se midieron las metas de latencia/calidad propuestas.

---

### Gap #2: Voice Interface local

**Estado**: Pipeline offline cableado en `rust-sidecar/src/interactive/voice_pipeline.rs` y `rust-sidecar/src/api/voice_pipeline.rs`, montado en `POST /api/v1/speech/speech-to-speech` con `AgentAuth` (loopback). Procesa Whisper local → Ollama en `127.0.0.1` → Flite.

**Límite importante**: El pipeline no descarga Whisper y falla explícitamente cuando no encuentra sus pesos locales. Ollama también debe estar disponible localmente. La respuesta hablada es Flite en inglés básico; no se verificaron precisión ni latencia objetivo.

---

### Gap #3: Image-to-Video (FFmpeg-based)

**Estado Actual**: Implementado como transformación local determinística, no como generación neural.

**Endpoint**: `POST /api/v1/media/image-to-video`.

**Entrada**: JSON con `image_base64`, `duration_seconds` (1–5), `fps` (8–24), `width` (320–1280) y `height` (240–720); dimensiones de salida pares. La imagen debe ser base64 estándar, hasta 8 MiB, 4096 px por lado y 16.777.216 píxeles.

**Salida y límites**: MP4 base64 con zoompan FFmpeg fijo. El trabajo se ejecuta fuera del runtime async, admite hasta dos transformaciones concurrentes, FFmpeg tiene timeout de 60 s y la salida se limita a 12 MiB. No modifica `VideoRequest`, no genera contenido neural y no afirma coherencia IA entre frames.

**Verificación**: `cargo test --test media_video_transforms` genera y valida un MP4 con FFmpeg instalado; los tests API cubren payload inválido y límites de parámetros.

---

### Gap #4: Conversational Editing (Chat-based)

**Estado**: `POST /api/v1/media/edit/chat` y su ruta de compatibilidad `/api/media/edit/chat` están montadas en la ruta canónica del sidecar. `AgentAuth` restringe el handler a loopback. Ollama interpreta una directiva JSON acotada; los píxeles solo pasan por la transferencia de estilo determinista existente.

**Límite importante**: No es edición generativa ni ejecución de instrucciones libres. Las pruebas Cargo y la latencia objetivo siguen pendientes de verificación.

---

### Gap #5: 9 Aspect Ratios

**Estado Actual**: El motor soberano tenía cuatro presets (`square`, `hd`, `portrait`, `story`) y `custom`. Se añadieron y verificaron presets `1:3`, `3:1`, `2:1` y `1:2`: ocho presets fijos más `custom`.

**Implementación**: `rust-sidecar/src/modules/media_generation/sovereign_render_engine.rs`, en `resolve_dimensions`; endpoint existente `POST /api/v1/media/sovereign/generate`. La prueba `supported_aspect_ratio_presets_have_expected_dimensions` comprueba proporciones exactas y límites del motor.

**Contrato**: Enviar `format` con `1:3`, `3:1`, `2:1` o `1:2`. La prueba de integración `rust-sidecar/tests/sovereign_aspect_ratios.rs` verifica los ocho presets fijos y el límite de 2048 px (`cargo test --test sovereign_aspect_ratios`). No se añadió validación Zod: `server/routes/neural_media.ts` no proxifica el endpoint soberano; Next.js reescribe `/api/v1/*` directamente al sidecar. No cambiar el contrato de `generate-image`, que usa otra API y otro schema.

**Archivos a Modificar**:

1. `rust-sidecar/src/modules/media_generation/sovereign_render_engine.rs` - Agregar ratios
2. `rust-sidecar/src/api/neural_media.rs` - Endpoint soberano existente; no requiere cambios para los nuevos formatos
3. `server/routes/neural_media.ts` - Proxy/schema independiente; no requiere cambios para este contrato

**Pasos de Implementación**:

1. Agregar los presets 1:3, 3:1, 2:1 y 1:2 al motor soberano.
2. Verificar dimensiones y límites con la prueba de integración específica.
3. Mantener intacto `generate-image` y su schema independiente.

**Capacidades Requeridas**: `image_generation`, `aspect_ratio_calculation`

---

### Gap #6: Video Extension

**Estado Actual**: Implementado como extensión local del último frame; no es generación de escenas nuevas.

**Endpoint**: `POST /api/v1/media/extend-video`.

**Entrada**: JSON con `video_base64` (base64 estándar, hasta 8 MiB) y `extension_seconds` (1–5). No acepta rutas proporcionadas por el usuario.

**Procesamiento y límites**: FFmpeg vuelve a codificar hasta los primeros 15 s de entrada, limita la salida a 1280×720 y 24 fps, y congela el último frame durante la extensión. Si hay pista de audio, la conserva y la prolonga con silencio. El trabajo se ejecuta fuera del runtime async, admite hasta dos transformaciones concurrentes, tiene timeout FFmpeg de 60 s y salida máxima de 12 MiB.

**Verificación**: `cargo test --test media_video_transforms` genera, extiende y valida un clip corto sin red cuando FFmpeg está instalado.

---

### Gap #7: Catálogo local de plugins

**Estado**: API montada en `GET /api/v1/plugins/marketplace` y `POST /api/v1/plugins/marketplace/install-local`; requiere `AgentAuth` (loopback). El catálogo SQLite se inicializa al arrancar y los paquetes se guardan en el directorio de datos del usuario.

**Límite importante**: Solo valida y prepara contenido inerte en staging (`executable=false`, `staged_not_executable`). No descarga, clona, carga ni ejecuta plugins; no hay marketplace remoto ni UI. No se requiere migración Supabase.

---

### Gap #8: Speech-to-Speech

**Estado**: Endpoint local `POST /api/v1/speech/speech-to-speech` montado y protegido con `AgentAuth`. Usa el pipeline offline descrito en el Gap #2.

**Límite importante**: No usa Sesame CSM-1B ni es tiempo real. Requiere modelos y servicios ya presentes localmente; sin los pesos Whisper devuelve error explícito. No se midió una precisión superior al 95%.

---

## 🚀 ORQUESTACIÓN CON SUBAGENTES RUST

### Delegación de cambios de código

1. Inspeccionar el código vivo y los tests antes de asignar un gap; esta lista es una propuesta, no evidencia de que cada gap siga pendiente.
2. Descomponer cada cambio en archivos concretos y dependencias. No ejecutar en paralelo tareas que editen los mismos archivos.
3. El orquestador prepara el contenido completo y lo entrega al `WorkspaceWriterAgent` mediante `/api/v1/subagents/execute`, especificando `required_capability: "code_write"` y los parámetros `task_id`, `file_path`, `content`, `mode` y `description`.
4. El escritor queda confinado a la raíz del repositorio. Rechaza `.env*`, `.git`, `target`, `node_modules`, directorios de secretos/credenciales, directorios `migrations` y extensiones de llaves/certificados; limita cada escritura a 10 MiB. No ejecuta shell, Git, descargas, migraciones ni tests.
5. Las rutas mutables de subagentes exigen una conexión local (`AgentAuth`). No expongas esos endpoints en red para habilitar delegación.
6. Revisar el diff resultante y ejecutar los tests/build pertinentes antes de aceptar o integrar los cambios. No auto-commitear ni auto-pushear.

El `DocumentWriterAgent` existente conserva su whitelist explícita para las tareas documentales originales. `WorkspaceWriterAgent` amplía la escritura al código del repositorio sin eliminar los límites de raíz y de archivos sensibles.

---

## 📋 ORDEN DE PRIORIDAD (Según Predictor)

1. **TTS Real con Kokoro-82M** (Priority: 93/100)
2. **Voice Interface Local** (Priority: 88/100)
3. **Image-to-Video FFmpeg-based** (Priority: 80/100)
4. **Conversational Editing con Ollama** (Priority: 78/100)
5. **9 Aspect Ratios** (Priority: 70/100)
6. **Video Extension** (Priority: 68/100)
7. **Marketplace de Plugins** (Priority: 75/100)
8. **Speech-to-Speech** (Priority: 72/100)

---

## 💡 INNOVACIONES SUGERIDAS (Beyond Market Leaders)

### Innovación #1: Sovereign TTS with Style Conditioning

- Integrar Style Transfer (ya implementado) con Kokoro TTS
- Generar voz con estilo visual de imagen (color, mood, lighting)
- Diferenciador: Nadie ofrece TTS con style conditioning visual

### Innovación #2: Voice Consistency Across Media

- Usar Character Consistency (ya implementado) para mantener voz en videos
- Mismo personaje, misma voz en imagen + video + audio
- Diferenciador: Cross-media voice consistency

### Innovación #3: Real-time Voice Adaptation

- Adaptar voz según contexto (emotional, formal, casual)
- Voice tags como Fish Speech S2 `[laugh]`, `[whispers]`
- Diferenciador: Dynamic voice adaptation

---

## 🎯 ESTRATEGIA DE IMPLEMENTACIÓN

### Fase 1: Quick Wins (Gaps 1, 2, 5)

- TTS Real con Kokoro-82M
- Voice Interface Local
- 9 Aspect Ratios

### Fase 2: Core Capabilities (Gap 4 pendiente; gaps 3 y 6 implementados)

- Image-to-Video determinístico con FFmpeg (implementado)
- Conversational Editing con Ollama
- Video Extension del último frame con FFmpeg (implementado)

### Fase 3: Advanced Features (Gaps 7, 8)

- Marketplace de Plugins
- Speech-to-Speech

---

## 🔧 COMANDOS ÚTILES

### Compilar Rust Sidecar

````bash
cd rust-sidecar
cargo check --bin byebut-sidecar

```text
### Ejecutar Rust Sidecar

```bash
cd rust-sidecar
cargo run --bin byebut-sidecar

```text
En Windows, serializar `cargo build`/`cargo run` con el wrapper del repo: `& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" -CargoArguments @('run','--bin','byebut-sidecar')`.

### Endpoints propuestos (no asumir que ya están montados)

```bash
# TTS

curl -X POST [http://localhost:8080/api/v1/media/tts/generate](http://localhost:8080/api/v1/media/tts/generate) \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Hello world", "voice": "nova"}'

# Voice Interface

curl -X POST [http://localhost:8080/api/v1/voice/converse](http://localhost:8080/api/v1/voice/converse) \
  -H "Content-Type: application/json" \
  -d '{"text": "Hola, ¿cómo estás?"}'

```text
---

## 📝 NOTAS IMPORTANTES

1. **Egress**: Verificar cada implementación; la descarga inicial de pesos puede requerir red. No afirmar zero-egress hasta demostrar operación sin red después de la instalación.
2. **Licencias**: Verificar por separado la licencia del código, pesos del modelo, tokenizer y dependencias antes de uso comercial; no asumir que todos comparten licencia.
3. **Costo y calidad**: Medir en el hardware objetivo; los objetivos y puntuaciones del predictor no son resultados verificados.
4. **Integraciones externas**: No habilitar APIs externas ni descargas automáticas en runtime sin autorización y configuración explícitas.

---

## 🚦 EJECUCIÓN

Como orquestador, tu rol es:

1. **Analizar** cada gap y descomponer en tareas granulares
2. **Registrar** subagentes especializados para cada gap
3. **Crear** roadmap de tareas usando RoadmapOrchestration
4. **Ejecutar** tareas en paralelo usando ExecutorEngine
5. **Monitorear** progreso con StreamingSubagent
6. **Verificar** cada implementación con tests
7. **Reportar** resultados y métricas

NO subestimes la velocidad de implementación del desarrollador. Ejecuta eficientemente.
````
