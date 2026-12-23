# CHAT_UX_STRATEGY_2026-12-22 — Chat ByeBut: UX de nivel mundial + Superarita/Taca

> Estado: 📋 diseño + roadmap (sin implementar). Fecha: 2026-12-22.
> Usuario: "a partir de acá es que yo voy a empezar a trabajar" — P0.
> Referencias UX: WhatsApp, Instagram, TikTok, Messenger, Threads, X chat, Alibaba.
> Doctrina motion: `byebut-motion-craft` (GPU-only, springs, staggering, prefers-reduced-motion).

## 1. Bug urgente: "Grabando..." se queda colgado

**Causa**: `chat_window.py:267` — `_on_rec_state` callback desde thread de audio no siempre dispara el cleanup del flag `_recording`. Si el callback falla (exceptión silenciada en `_on_rec_state:277`), el botón queda en "⏹" y el mensaje "Grabando..." persiste.

**Fix inmediato** (sin cambiar tech stack):
```python
# chat_window.py, método _toggle_recording:
def _toggle_recording(self):
    if not self.voice:
        return
    if self._recording:
        self.voice.stop_recording()
        # Agregar timeout de seguridad
        self.root.after(5000, self._reset_recording_state)
    else:
        if self.voice.start_recording():
            self._recording = True
            self.mic_btn.config(text="⏹", bg="#FF5555")
            self._append("system", "🎤 Grabando... click ⏹ para enviar.\n")

def _reset_recording_state(self):
    """Safety: reset flag si callback no disparó."""
    if self._recording:
        self._recording = False
        self.mic_btn.config(text="🎤", bg="#2A2D3E")
        self._append("system", "⚠ Timeout de grabación. Intentá de nuevo.\n")
```

## 2. Por qué LLM y no rule-based

**Hoy**: qwen2.5:1.5b-instruct local, CPU-only, ~1–2s respuesta promedio. No es el cuello de botella.

**Sin LLM perderías**:
- Comprensión de intenciones naturales ("el PC anda lento" vs "dame CPU%")
- Flexibilidad para queries nuevos sin código
- Memoria de contexto (últimos 20 mensajes) para diálogo fluido

**Híbrido viable**:
- **Botones rápidos** (Estado PC, Qué apps, Limpieza) → rule-based directo a `personal_system_agent.py` (0 latencia)
- **Queries naturales** → LLM qwen2.5 (flexibilidad)
- **Comandos predefinidos** (ej. "abre X", "reinicia PM2") → parseo regex + LocalExecutor (determinista)

**Conclusión**: mantener LLM pero **optimizar la latencia percibida** con:
- Streaming de respuesta (en lugar de un chunk) — hace que el usuario vea texto inmediatamente
- Typing indicator realista (3 dots animados) mientras el LLM procesa
- Cache de respuestas frecuentes (ej. "status PC" → resultado cacheado 30s)

## 3. Análisis de los mejores chats del mundo (mecánicas)

| Feature | WhatsApp | Instagram DM | TikTok DM | Messenger | Threads | X chat | Alibaba |
|---|---|---|---|---|---|---|---|
| **Waveform de audio** | ✅ waveforms visuales | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Audio playback speed** | ✅ 1x/1.5x/2x | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Swipe actions** | ✅ delete/archivar | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Read receipts** | ✅ ✓✓ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Typing indicator** | ✅ "escribiendo..." | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Message reactions** | ✅ emoji | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Message threading** | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Mentions** | ✅ @usuario | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Quick replies** | ✅ (buttons) | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ |
| **Auto-scroll to latest** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Unread indicator** | ✅ badge | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Dark mode** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Swipe to reply** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Emoji picker** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **File attachment** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Voice note preview** | ✅ waveform + scrub | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |

**Patrones que ByeBut debe adoptar**:
1. **Waveform visual durante grabación** — en lugar de solo "Grabando...", mostrar una barra que reacciona al volumen en tiempo real (audio visualizer)
2. **Typing indicator animado** — 3 dots bouncing (spring physics) mientras LLM piensa
3. **Streaming de respuesta** — texto aparece en tiempo real mientras LLM genera (no esperar 2s entero)
4. **Quick replies** — chips/tapas de respuesta sugerida después de la respuesta del asistente
5. **Message reactions** — emoji de feedback rápido (👍/🤔/👎) a mensajes del sistema
6. **Auto-scroll suave** — nuevo mensaje entra con scroll behavior smooth + spotlight en el nuevo mensaje
7. **Audio playback controls** — si ByeBut responde con voz (Daniela), mostrar mini-player con play/pause/speed

## 4. Arquitectura técnica: ¿Tkinter → ?

**Estado actual**: Tkinter (Python stdlib), sync UI, muy básico.

**Opciones**:

| Opción | Pros | Contras | Veredicto |
|---|---|---|---|
| **Tkinter mejorado** | Sin deps, ya funciona | Limitado a animaciones, diseño feo, no cross-platform moderno | ❌ No escala a UX de nivel mundial |
| **Electron** | Web stack (React/Next.js), motion-craft disponible | Peso (~100MB), sobrekill para chat simple | ⚠️ Solo si ya usamos para otra cosa |
| **Tauri** | Rust backend + web frontend, muy liviano | Curva de aprendizaje, requiere Rust | ⚠️ Buena opción pero esfuerzo |
| **Next.js PWA (landing-next)** | Ya existe motion-craft, shared components, deployable | Requiere navegador o wrapper | ✅ **Recomendado** — chat se integra al IDE `/ide` o `/dashboard/chat` |
| **Flutter** | Flutter 3.0 animaciones, cross-platform | Nuevo stack, menos overlap con repo actual | ❌ Overhead |

**Recomendación**: migrar el chat a **Next.js PWA** (dentro de `landing-next`), con estas opciones:

- **Opción A**: Chat como panel dentro del IDE `/ide` (donde ya existe Superarita) — chat inline con viewport 3D al lado
- **Opción B**: Chat standalone como `/dashboard/chat` (PWA desktop) — app separada que se puede abrir como ventana independiente
- **Opción C**: Hybrid — chat en IDE y PWA compartiendo mismo componente

**Backend**:
- Mantener `chat_window.py` como **backend HTTP API** (no más UI Tkinter)
- Expone endpoints: `POST /chat` (LLM), `POST /audio/start`, `POST /audio/stop`, `POST /tts`
- Frontend Next.js consume estos endpoints

## 5. Diseño visual aplicado a ByeBut (con motion-craft)

**Estilo**: **Sovereign Dark** (default) + **Bento Telemetry** para stats del PC.

### Componentes:

1. **Header**
   - Logo ByeBut + modelo actual badge (`qwen2.5:1.5b`)
   - Avatar circular del usuario (si existe) o placeholder
   - Settings icon (gear) para configurar voz/modelo

2. **Área de mensajes**
   - Bubbles: usuario derecho (cyan), asistente izquierdo (green-400)
   - Transitions: `transform: translateY(20px) → 0, opacity: 0 → 1` con spring (stiffness 300, damping 20)
   - Stagger: si llegan varios mensajes, entran con delay 50ms cada uno
   - Spotlight: nuevo mensaje tiene borde sutil glow (`box-shadow: 0 0 20px rgba(16, 185, 129, 0.3)`) por 500ms

3. **Typing indicator**
   - 3 dots horizontal, animados con spring physics (scale 1 → 1.5 → 1)
   - Aparece al enviar request, desaparece cuando streaming empieza

4. **Input area**
   - Textarea auto-creciente (1–4 líneas, expande al escribir)
   - Botón attach (paperclip) para archivos
   - Botón micrófono (push-to-talk) con waveform visual durante grabación
   - Botón send (flecha) con hover glow

5. **Waveform de audio**
   - Visualizer en tiempo real usando Web Audio API (`AnalyserNode`)
   - Barra de 40 barras verticales, animadas por volumen
   - Color: cyan para grabación, green para playback

6. **Quick replies** (después de respuesta)
   - Chips horizontales ("Dame más detalle", "Ejecutá limpieza", "Abre dashboard")
   - Taps en cascada (stagger 30ms)

7. **Superarita/Taca integration**
   - **Modo panel derecho**: viewport 3D inline (Superarita para contexto creativo, Taca para casino/gaming)
   - **Modo avatar chat**: avatar reacciona a emoción del mensaje (emote detectado en texto) + animación de idle/breathing
   - Implementación: `SuperaritaViewport.tsx` ya existe en `/ide/superarita` — reutilizar con prop `context="chat"`

### Motion-craft rules aplicadas:
- Todas las animaciones son `transform` + `opacity` (GPU-only)
- `@media (prefers-reduced-motion: reduce)` → animaciones deshabilitadas, solo transiciones instantáneas
- Spring curves: `cubic-bezier(0.22, 1, 0.36, 1)` para entrada de mensajes
- Stagger: listas de quick replies entran con delay 50ms

## 6. Integración de Superarita y Taca

**Superarita** (:8096, Bevy 3D render):
- **Rol**: asistente creativo/visual — cuando el chat habla de diseño, UI, o contextos creativos, Superarita muestra visualización
- **Integración**: viewport inline en el panel derecho del chat, con comandos tipo `/visualiza X` para activar
- **Ejemplo**: usuario dice "dame ideas para el diseño del landing" → Superarita muestra moodboard animado

**Taca** (CasinoHost3D, avatar 3D del casino):
- **Rol**: asistente gaming/casino — cuando el chat habla de juegos, estadísticas o contextos casino, Taca reacciona
- **Integración**: avatar pequeño en esquina inferior derecha (similar a Clippy pero con 3D) que hace emotes basados en emoción del texto
- **Ejemplo**: usuario dice "qué tal mi sesión hoy" → Taca hace emote "celebration" si ganó, "sad" si perdió

**Trigger**: parseo de emoción del texto (keyword matching simple al inicio: "ganó" → celebration, "perdió" → sad, "bien" → happy). Evolución: detectar emoción con qwen2.5 en modo classifier.

## 7. Roadmap de implementación (actualizado con decisiones)

### Fase 1 — Fix inmediato (Hoy)
- Fix bug "Grabando..." colgado (timeout safety en `chat_window.py`)
- Agregar waveform visual básico (audio visualizer) usando `pyaudio`/`sounddevice` + matplotlib
- Agregar typing indicator animado (3 dots)

### Fase 2 — Backend central + Supabase persistencia (2–3 días)
- Crear endpoint Express `server/routes/chat.ts`:
  - `POST /api/v1/chat` — envío de mensaje
  - `POST /api/v1/chat/upload` — upload imágenes/archivos
  - `GET /api/v1/chat/sessions` — listar sesiones
  - `GET /api/v1/chat/messages/:sessionId` — historial
  - `WS /api/v1/chat/ws` — WebSocket para updates reales
- Crear tabla Supabase `chat_sessions` (id, user_id, created_at, device_info)
- Crear tabla Supabase `chat_messages` (id, session_id, role, content, attachments, thinking_steps, created_at)
- Migración SQL + RLS policies (owner-only)
- Device-agent como proxy local: ejecuta acciones locales y reporta al backend central

### Fase 3 — AppInspector + Task Manager + Windows Admin Tools (5 días)
- Crear `device-agent/src/app_inspector.py`:
  - Detecta apps instaladas (VS Code, Ollama, Railway, Vercel, Supabase, Docker, Devin, etc.)
  - Lee configs safe-only (allowlist de paths)
  - Sanitiza credenciales (redacta token/key/secret/password)
  - Devuelve metadata estructurada
- Crear `device-agent/src/task_manager_inspector.py`:
  - Acceso completo a Task Manager en tiempo real (psutil + WMI)
  - Endpoints: procesos, rendimiento, startup, usuarios, servicios, historial
  - Integración con `personal_system_agent.py` para telemetría enriquecida
- Crear `device-agent/src/windows_admin_tools.py`:
  - Task Scheduler (taskschd.msc) → tareas programadas, triggers, historial
  - Event Viewer (eventvwr.msc) → logs de sistema, aplicación, seguridad
  - Windows Defender → estado de antivirus, amenazas detectadas
  - Firewall → reglas de firewall, conexiones permitidas/bloqueadas
  - Monitor de rendimiento (perfmon) → contadores de rendimiento
  - System metadata → hardware completo, placa madre, GPU, SO
  - Backup tools → historial de backups, puntos de restauración
  - Charmap integration → mapa de caracteres
  - Calculadora → eval local de expresiones
  - Calendario → citas del día (Outlook local si está disponible)
- Integrar al chat:
  - `/inspeccionar <app>` → configs de app
  - `/taskmanager:*` → Task Manager endpoints
  - `/taskscheduler:*` → tareas programadas
  - `/eventviewer:*` → logs de eventos
  - `/defender:*` → Windows Defender
  - `/firewall:*` → firewall
  - `/backup:*` → backups
  - `/system:*` → metadatos del sistema
  - `/calc <expr>` → calculadora
  - `/charmap` → mapa de caracteres
  - Queries naturales: "qué extensions tengo en VS Code", "qué está consumiendo más CPU", "qué tareas fallaron hoy"

### Fase 4 — Frontend Next.js + Dual IDE/PWA (3–5 días)
- Crear `landing-next/src/app/ide/chat/page.tsx` (chat en IDE)
- Crear `landing-next/src/app/dashboard/chat/page.tsx` (PWA standalone)
- Ambos comparten componentes:
  - `MessageBubble` (con CoT desplegable)
  - `ThinkingIndicator` (con flechita)
  - `AudioWaveform` (visualizer)
  - `QuickReplies` (chips contextuales)
  - `FileUpload` (attach button + drag & drop)
  - `AttachmentPreview` (thumbnail/icon)
- Integrar motion-craft primitives
- WebSocket client para sync multi-device
- SSE client para streaming LLM

### Fase 5 — Chain of Thought visible (1–2 días)
- Backend emite eventos de pensamiento via WebSocket (`type: thinking`, `step: {...}`)
- Frontend renderiza pasos colapsables con iconos
- Integrar con orquestador de agentes (cuando el chat delega al swarm, cada paso de agentes se emite como pensamiento)

### Fase 6 — Upload de imágenes/archivos + Vision (2 días)
- Frontend: file picker + drag & drop
- Backend: upload a Supabase Storage
- Vision model integration (qwen2.5-vl o API externa) para descripción de imágenes
- Text extraction de archivos (PDF parser, code reader)
- Context enrichment: contenido de archivos se agrega al prompt del LLM

### Fase 7 — Superarita/Taca (2–3 días)
- Integrar `SuperaritaViewport.tsx` como panel derecho condicional
- Integrar `CasinoHost3D` como avatar de esquina
- Parseo de emoción + emote triggering

### Fase 8 — Sincronización con repo (1–2 días)
- `/repo:status` → git status (branch, dirty, commits)
- `/repo:read <path>` → leer archivo del repo
- `/repo:write <path>` → escribir archivo (con confirmación)
- Integrar con `server/routes/ipTrust.ts` para actions sobre repo (ya existe)

### Fase 9 — Polish UX (2 días)
- Quick replies contextuales
- Message reactions (emoji feedback)
- Audio playback controls
- Settings panel (modelo, voz, dark mode, dispositivo activo)
- Offline mode (PWA Service Worker)

## 8. Decisiones tomadas por el usuario (2026-12-22)

1. **¿Chat en IDE o standalone PWA?** — **Ambos**: chat se sincroniza entre IDE (`/ide/chat`) y PWA (`/dashboard/chat`). Mismo backend, misma data, dos frontends.
2. **¿Streaming SSE o WebSocket?** — **Ambos**: SSE para streaming simple (LLM→frontend), WebSocket para status updates reales y multi-device sync.
3. **¿Persistencia de historial?** — **Supabase**: historial accesible entre sesiones, multi-device, con RLS por usuario.
4. **¿Multi-device?** — **Sí**: chat se sincroniza entre laptop y móvil, requiere backend central + auth (Supabase Auth ya existe).
5. **¿Sincronización con repo?** — **Sí**: el chat puede leer el repo (git status, commits, archivos) y ejecutar acciones sobre él.
6. **¿Subir imágenes/archivos?** — **Sí**: soporte para upload de imágenes y archivos, que el chat puede leer/interpretar/intuir.
7. **¿Pensamientos visibles?** — **Sí**: mostrar Chain of Thought con flechita desplegable (como Devin/Claude) con pasos: "se cuestiona X", "ejecutó Y", "verificó Z".
8. **¿Acceso a archivos internos de otras apps?** — **Sí**: el chat puede acceder a archivos/config de apps instaladas (VS Code, Ollama, Antigravity, Devin, Railway, Vercel, Supabase, Docker, Google Studio, DeepSeek, Kiro) via:
   - Carpetas de instalación (ej. `%APPDATA%/Code/User/settings.json`)
   - Propiedades de apps (via registry en Windows o `info.plist` en Mac)
   - Logs/configs accesibles
   - Docker containers/imagenes
   - Ollama models

## 9. Nuevos gaps derivados de las decisiones

### 9.1 Backend central para multi-device
- Hoy el chat es solo local (device-agent Python). Necesita backend central (Express `server/`) que:
  - Exponga endpoints WebSocket para sync
  - Persista historial en Supabase (`chat_messages`, `chat_sessions`)
  - Maneje auth (Supabase Auth ya existe)
  - Wiree al device-agent para acciones locales

### 9.2 Archivos internos de otras apps
Requiere `LocalExecutor` extendido con:
- **VS Code**: `~/.vscode/settings.json`, `%APPDATA%/Code/User/settings.json` — prefs, extensions activas
- **Ollama**: `~/.ollama/models/` — modelos instalados, tamaños
- **Railway**: `~/.config/railway/` — projects, tokens
- **Vercel**: `~/.config/vercel/` — projects, tokens
- **Supabase**: `~/.supabase/` — projects local
- **Docker**: `docker ps`, `docker images`, `~/.docker/` — containers, imagenes
- **Devin**: `~/.config/devin/` — settings, proyectos
- **Antigravity/Kiro/DeepSeek**: ubicación de config/instalación a detectar

**Riesgo**: algunas apps guardan credenciales en config. Política: **nunca exponer credenciales** en el chat, solo metadata (nombres, versiones, paths).

### 9.3 Inventario de datos accesibles por app

| App | Ubicación (Windows) | Datos accesibles | Credenciales? |
|---|---|---|---|
| **VS Code** | `%APPDATA%\Code\User\settings.json`, `%USERPROFILE%\.vscode\extensions\` | Settings, extensions activas, workspaces recientes | ⚠️ tokens en keyring (acceso restringido) |
| **Ollama** | `%USERPROFILE%\.ollama\models\`, `%USERPROFILE%\.ollama\modelfile\` | Modelos instalados, tamaños, versiones | ❌ |
| **Railway** | `%USERPROFILE%\.config\railway\` | Projects list, env names | ⚠️ token en config (no exponer) |
| **Vercel** | `%USERPROFILE%\.config\vercel\` | Projects list, user handle | ⚠️ token en config (no exponer) |
| **Supabase** | `%USERPROFILE%\.supabase\` | Projects local, access tokens | ⚠️ tokens (no exponer) |
| **Docker** | `%USERPROFILE%\.docker\config.json`, docker ps/images | Containers running, images list, registry config | ⚠️ registry auth (no exponer) |
| **Devin** | `%USERPROFILE%\.config\devin\` | Settings, proyectos, skills | ⚠️ API keys (no exponer) |
| **Antigravity** | Detectar ubicación instalada | Config, projects | ❓ |
| **Kiro** | Detectar ubicación instalada | Config, projects | ❓ |
| **DeepSeek** | Detectar ubicación instalada | Config, models | ❓ |
| **Google Studio** | Detectar ubicación instalada | Config, projects | ❓ |

**Implementación**:
- `AppInspector` en `device-agent/src/app_inspector.py` — detecta apps instaladas y lee configs safe-only
- Allowlist de paths accesibles (nunca `~/.ssh/`, tokens, keyrings)
- Sanitización: cualquier línea con `token`, `key`, `secret`, `password` se marca como `[REDACTED]`

### 9.4 Chain of Thought (CoT) visible

El chat debe mostrar el **flujo de pensamiento** del agente con una flechita desplegable (estilo Devin/Claude):

**Formato**:
```
ByeBut está pensando... ▼

[Al hacer click, se despliega:]
→ Analizando query: "estado de mi PC"
→ Ejecutando: personal_system_agent.collect_metrics()
→ CPU: 45%, RAM: 62%, Disco: 78%
→ Ejecutando: script audio device
→ Resultado: 104 líneas verdes OK
→ Verificando: docs/VOICE_STRATEGY_2026-12-22.md
→ Creado: docs/VOICE_STRATEGY_2026-12-22.md
→ Ejecutando: npm run docs:verify
→ Verificado: 0 errores, 0 warnings
→ Listo. Respuesta: "Tu PC está funcionando correctamente..."
```

**Implementación**:
- Backend (`chat_window.py` / API) emite eventos de pensamiento vía WebSocket
- Frontend (`ChatMessage` component) renderiza `ThinkingIndicator` con flechita
- Colapsable por defecto, expandible con click
- Estilo: monospace, gris oscuro, con iconos para cada tipo de paso (🔍 análisis, ⚡ ejecución, ✅ verificación)

**Tipos de pensamientos**:
- `analyze`: analizando query/contexto
- `execute`: ejecutando script/comando
- `verify`: verificando resultado
- `read`: leyendo archivo
- `write`: escribiendo archivo
- `error`: error con contexto

### 9.5 Upload de imágenes y archivos

El chat debe soportar upload de:
- **Imágenes**: PNG, JPG, GIF — el chat puede verlas, describirlas, analizar contenido (OCR, descripción visual)
- **Archivos**: PDF, TXT, MD, JSON, CSV — el chat puede leer contenido y responder preguntas
- **Archivos de código**: PY, TS, JS, RS — el chat puede analizar código, sugerir fixes

**Implementación**:
- Frontend: botón attach (paperclip) → file picker → drag & drop
- Backend:
  - POST `/chat/upload` → sube a Supabase Storage (`chat-uploads/{user}/{uuid}`)
  - Devuelve URL pública
  - Si es imagen: invoca vision model (qwen2.5-vl u otro) para descripción
  - Si es texto/código: extrae contenido y lo agrega al contexto del LLM
- Chat bubble muestra thumbnail de imagen o icono de archivo
- Usuario puede hacer click para abrir/preview

**Vision models opciones**:
- qwen2.5-vl (si está disponible en :8092)
- Claude Vision (API, requiere creditos)
- Local: CLIP para embeddings + captioning simple

### 9.6 Windows paths específicos para cada app

| App | Path principal | Configs leíbles | Logs/otros |
|---|---|---|---|
| **VS Code** | `%LOCALAPPDATA%\Programs\Microsoft VS Code\` | `%APPDATA%\Code\User\settings.json`, `%APPDATA%\Code\User\keybindings.json`, `%USERPROFILE%\.vscode\extensions\` | `%APPDATA%\Code\logs\` |
| **Ollama** | `%USERPROFILE%\.ollama\` | `%USERPROFILE%\.ollama\models\manifest.json`, `%USERPROFILE%\.ollama\modelfile\` | — |
| **Railway** | `%USERPROFILE%\.config\railway\` | `%USERPROFILE%\.config\railway\config.json` | — |
| **Vercel** | `%USERPROFILE%\.config\vercel\` | `%USERPROFILE%\.config\vercel\auth.json`, `%USERPROFILE%\.config\vercel\projects.json` | — |
| **Supabase** | `%USERPROFILE%\.supabase\` | `%USERPROFILE%\.supabase\access-token.txt`, `%USERPROFILE%\.supabase\projects\` | — |
| **Docker** | `%PROGRAMDATA%\Docker\` | `%USERPROFILE%\.docker\config.json` | `%PROGRAMDATA%\Docker\logs\` |
| **Devin** | `%USERPROFILE%\.config\devin\` | `%USERPROFILE%\.config\devin\config.json`, `%USERPROFILE%\.config\devin\skills\` | `%USERPROFILE%\.config\devin\logs\` |
| **Antigravity** | Detectar vía `where antigravity` | `%APPDATA%\Antigravity\` | — |
| **Kiro** | Detectar vía `where kiro` | `%APPDATA%\Kiro\` | — |
| **DeepSeek** | Detectar vía `where deepseek` | `%APPDATA%\DeepSeek\` | — |
| **Google Studio** | Detectar vía `where google-studio` | `%APPDATA%\GoogleStudio\` | — |

**Detección automática**:
- Para apps de CLI (Antigravity, Kiro, DeepSeek): usar `where <app>` en Windows para encontrar path de instalación
- Para apps GUI: buscar en `C:\Program Files\`, `C:\Program Files (x86)\`, `%LOCALAPPDATA%\Programs\`
- Registry: `HKEY_CURRENT_USER\Software\` para paths de instalación y versiones

**Política de seguridad**:
- Paths allowlist-only: solo leer paths explícitamente permitidos
- Sanitización: cualquier línea con palabras sensibles → `[REDACTED]`
- Lista de palabras sensibles: `token`, `key`, `secret`, `password`, `credential`, `auth`, `api_key`, `access_token`, `private_key`, `session`
- Excepción: si el usuario pregunta explícitamente "mostrame mi token de Railway" → pedir confirmación extra (dialog) antes de exponer

### 9.7 Windows Task Manager — acceso completo en tiempo real

El chat debe tener acceso al **Administrador de Tareas de Windows** en tiempo real para:
- **Rendimiento**: CPU, RAM, disco, red, GPU, temperatura
- **Historial de aplicaciones**: qué apps se usaron, cuándo, por cuánto tiempo
- **Inicio**: apps que arrancan al boot (startup)
- **Usuarios**: usuarios conectados, sesiones activas
- **Detalles**: detalles de procesos (PID, handles, threads, IO)
- **Servicios**: servicios de Windows (estado, startup type)

**¿Por qué es crítico?**
- Es la mejor fuente de datos para que el chat aprenda el comportamiento del usuario
- Permite detectar patrones: "siempre abres VS Code a las 9 AM", "Chrome consume 4GB RAM cuando tienes 30 tabs"
- El chat puede sugerir optimizaciones basadas en datos reales: "cerraste Firefox pero sigue consumiendo 500MB RAM — kill?"

**Implementación con psutil + Windows APIs**:

| Categoría | API (psutil) | Datos obtenidos |
|---|---|---|
| **Procesos** | `psutil.process_iter()` | PID, nombre, CPU%, RAM%, handles, threads, path exe, cmdline, parent PID, create time |
| **Archivos abiertos** | `process.open_files()` | archivos que cada proceso tiene abiertos (útil para detectar locks) |
| **Conexiones de red** | `process.connections()` | conexiones TCP/UDP de cada proceso (útil para detectar conexiones sospechosas) |
| **CPU** | `psutil.cpu_percent(interval=1, percpu=True)` | % por core, carga total |
| **RAM** | `psutil.virtual_memory()` | total, usado, disponible, swap |
| **Disco** | `psutil.disk_usage('/')` | total, usado, libre, % usado |
| **Red** | `psutil.net_io_counters()` | bytes sent/recv, packets sent/recv |
| **Temperatura** | `psutil.sensors_temperatures()` | temp CPU, GPU (si disponible) |
| **Usuarios** | `psutil.users()` | usuarios conectados, terminal, host |
| **Servicios** | `psutil.win_service_iter()` (Windows) | nombre, estado (running/stopped), startup type |
| **Startup apps** | Registry `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` | apps que arrancan al boot |
| **Historial de apps** | Windows Activity History (WMI/Registry) | última vez que se abrió cada app, duración de sesión |

**Windows Activity History** (historial de uso):
- Ubicación: Registry `HKCU\Software\Microsoft\Windows\CurrentVersion\ActivityContext\ActivityCache` o WMI `Win32_StartupCommand`
- Alternativa: usar `device-agent/src/personal_system_agent.py` que ya tiene `track_window_event` y `UsageEvent` — se puede extender para capturar historial más rico
- Datos: timestamp, app_name, duration_seconds, cpu_usage, memory_usage

**Endpoints del chat para Task Manager**:
- `/taskmanager:processes` → lista de procesos (con top por CPU/RAM)
- `/taskmanager:performance` → métricas de rendimiento (CPU, RAM, disco, red)
- `/taskmanager:startup` → apps de inicio
- `/taskmanager:services` → servicios de Windows
- `/taskmanager:users` → usuarios conectados
- `/taskmanager:history` → historial de uso de apps (últimas 24h)
- `/taskmanager:kill <pid>` → matar proceso (con confirmación)
- `/taskmanager:restart <service>` → reiniciar servicio (con confirmación)

**Learning del chat con Task Manager**:
- **Patrones temporales**: "abres VS Code entre 9–11 AM y 3–6 PM" → sugerir modo split morning/afternoon
- **Anomalías**: "Chrome subió a 6GB RAM después de abrir tab X" → sugerir cerrar tab específico
- **Optimizaciones**: "tienes 15 apps de startup que suman 30s de boot" → sugerir deshabilitar no críticas
- **Salud del sistema**: "CPU > 80% por más de 10min" → sugerir cerrar proceso específico
- **Servicios parásitos**: detectar servicios corriendo innecesariamente (ej. update services)

**Ejemplos de queries del usuario**:
- "¿Qué está consumiendo más CPU ahora?"
- "¿Qué apps usé más hoy?"
- "¿Qué apps arrancan al boot y cuáles puedo deshabilitar?"
- "¿Hay algún servicio de Windows consumiendo mucho?"
- "¿Qué procesos de Chrome tengo abiertos?"
- "¿Por qué mi PC está lenta? Dame el top 5 de procesos por RAM."
- "¿Qué apps abrí ayer y por cuánto tiempo?"
- "¿Hay algún proceso sospechoso corriendo?"

**Riesgo y seguridad**:
- `/taskmanager:kill <pid>` requiere confirmación explícita antes de matar proceso
- `/taskmanager:restart <service>` requiere confirmación (no reiniciar servicios críticos como WinDefend sin aviso)
- Excluir procesos del sistema críticos de sugerencias de kill (System, csrss, lsass, etc.)

### 9.8 Learning del sistema con Task Manager data

**Esta es la mejor fuente de datos para que el chat aprenda el comportamiento del usuario**. Los datos del Administrador de Tareas alimentan:

1. **Prediction Engine (:8087)**:
   - Predicción de cuándo el usuario va a abrir X app (patrones temporales)
   - Predicción de cuándo la PC va a estar bajo carga (uso de CPU/RAM histórico)
   - Predicción de cuándo el usuario va a necesitar más RAM/DISCO (tendencias)

2. **Autonomous Sidecar (:8084)**:
   - Agente de optimización automática (kill procesos zombies, limpiar cache)
   - Agente de sugerencias (recomendar cerrar apps pesadas)
   - Agente de salud (alertar cuando CPU > 90% por más de 10min)

3. **Personal System Agent (device-agent)**:
   - Ya tiene `collect_metrics()`, `get_usage_summary()`, `should_cleanup()` — se extiende con datos de Task Manager
   - `track_window_event` captura cambios de foco de ventanas → historial de uso más rico

**Pipeline de datos**:
```
Task Manager (psutil + WMI)
    ↓
device-agent (telemetry JSONL)
    ↓
Express server (/api/v1/telemetry)
    ↓
Prediction sidecar (/api/v1/predictions/domain=system)
    ↓
Autonomous sidecar (agentes de optimización)
    ↓
Chat ByeBut (sugerencias basadas en predicciones)
```

**Ejemplo de predicción basada en Task Manager**:
- Historial: usuario abre VS Code de 9–11 AM todos los días laborales
- Predicción (a las 8:50 AM): "probabilidad 85% de que abras VS Code en los próximos 10min"
- Acción del chat: sugerir abrir VS Code ahora ("¿Querés que abra VS Code? Suelen abrirlo a esta hora.")

**Ejemplo de optimización automática**:
- Dato: Chrome consume 4GB RAM con 50 tabs, usuario no usa desde hace 2h
- Predicción: "probabilidad 92% de que Chrome sigue idle"
- Acción del agente autónomo: sugerir cerrar Chrome o matar tabs específicos

**Métricas de learning**:
- Precisión de predicción de apertura de apps (comparar predicción vs. realidad)
- Precisión de predicción de carga de CPU/RAM
- % de sugerencias aceptadas por el usuario
- Tiempo de respuesta: cuánto tarda el chat en detectar anomalía y sugerir

### 9.9 Por qué Task Manager es la mejor fuente de aprendizaje

**Tesis**: el Administrador de Tareas de Windows, combinado con historial de uso, es **la mejor fuente de datos real-time para que el chat aprenda el comportamiento del usuario**. Razones:

1. **Ground truth factual**:
   - No es lo que el usuario dice que hace, es lo que **realmente hace** (apps abiertas, tiempo de uso, consumo de recursos)
   - No depende de auto-reporte (que suele ser sesgado)

2. **Richness de datos**:
   - No solo "usé VS Code" sino "usé VS Code 3h, consumió 2GB RAM, CPU promedio 15%, 4 threads"
   - No solo "Chrome está abierto" sino "Chrome tiene 50 tabs, 6GB RAM, 3 tabs consumiendo 80% de ese total"

3. **Temporal resolution**:
   - Eventos en tiempo real (cada ventana que se abre/cierra, cada proceso que corre)
   - Historial acumulativo (días, semanas, meses de uso)

4. **Cross-domain correlation**:
   - Correlación entre "uso de VS Code" y "consumo de RAM"
   - Correlación entre "hora del día" y "apps que se abren"
   - Correlación entre "servicio X corriendo" y "caída de rendimiento"

5. **Actionable predictions**:
   - No solo "predicción" sino "acción sugerida": "vas a abrir VS Code? — pre-calentá el ambiente"
   - No solo "detectar anomalía" sino "fix sugerido": "Chrome consume 6GB — cerrá tabs X"

**Comparación con otras fuentes de datos**:

| Fuente | Riqueza | Veracidad | Temporalidad | Actionable |
|---|---|---|---|---|
| **Task Manager** | 🟢 Alta (CPU/RAM/Procesos) | 🟢 Alta (ground truth) | 🟢 Real-time | 🟢 Muy alta |
| Historial de navegación | 🟡 Media (URLs) | 🟡 Media (puede ser borrado) | 🟡 Retrospectivo | 🟡 Media |
| Teclado/mouse tracking | 🟡 Media (input events) | 🟢 Alta | 🟢 Real-time | 🔴 Baja (noise) |
| Chat logs (usuario) | 🟢 Alta (intenciones) | 🔴 Baja (auto-reporte sesgado) | 🟡 Episódico | 🟡 Media |
| Sistema de archivos | 🟡 Media (modificaciones) | 🟢 Alta | 🟡 Event-based | 🟡 Media |

**Conclusión**: Task Manager + historial de uso = **el dataset principal** para el learning del sistema. El chat que tiene acceso a esto tiene una ventaja incomparable sobre cualquier asistente que solo depende de lo que el usuario le dice en texto.

### 9.10 Windows Administrative Tools — acceso completo

El chat debe tener acceso a **todas las herramientas administrativas de Windows** para alimentarse de datos y aprender del sistema. Estas herramientas exponen metadata que el chat puede usar para predicciones, optimizaciones y diagnósticos.

**Herramientas agrupadas por categoría**:

| Categoría | Herramienta | API/Path | Datos obtenidos |
|---|---|---|---|
| **Administración de equipo** | Administración de equipo | `compmgmt.msc` | Usuarios locales, grupos, carpetas compartidas, servicios |
| **Sistema** | Configuración del sistema | `sysdm.cpl` | Nombre de equipo, RAM, CPU, perfil hardware, inicio avanzado |
| **Sistema** | Desfragmentar y optimizar unidades | `dfrgui.exe` | Estado de fragmentación, optimización programada |
| **Sistema** | Diagnóstico de memoria de Windows | `mdsched.exe` | Estado de diagnóstico de RAM, errores detectados |
| **Sistema** | Editor del registro | `regedit.exe` | Keys/values del registry (lectura safe-only) |
| **Sistema** | Información del sistema | `msinfo32.exe` | Hardware completo, drivers, software instalado |
| **Sistema** | Iniciador iSCSI | `iscsicpl.exe` | Conexiones iSCSI (para almacenamiento de red) |
| **Sistema** | Liberador de espacio en disco | `cleanmgr.exe` | Archivos temporales, cache, archivos viejos |
| **Sistema** | Monitor de recursos | `resmon.exe` | CPU, RAM, disco, red por proceso (más detallado que Task Manager) |
| **Sistema** | Monitor de rendimiento | `perfmon.exe` | Contadores de rendimiento (customizable) |
| **Sistema** | ODBC Data Sources (32/64) | `odbcad32.exe` / `odbcad64.exe` | Conexiones ODBC (bases de datos) |
| **Sistema** | **Programador de tareas** | `taskschd.msc` | Tareas programadas, triggers, historial de ejecución |
| **Sistema** | Servicios | `services.msc` | Servicios de Windows (estado, startup type, dependencias) |
| **Sistema** | Servicios de componentes | `dcomcnfg.exe` | Componentes COM/DCOM |
| **Sistema** | Unidad de recuperación | `recdisc.exe` | Puntos de restauración del sistema |
| **Sistema** | **Visor de eventos** | `eventvwr.msc` | Logs de sistema, aplicación, seguridad, setup |
| **Seguridad** | Windows Defender | `windowsdefender://` | Estado de antivirus, histórico de escaneos, amenazas detectadas |
| **Seguridad** | Firewall con seguridad avanzada | `wf.msc` | Reglas de firewall, conexiones permitidas/bloqueadas |
| **Configuración** | Pantalla | `desk.cpl` | Resolución, brillo, múltiples monitores |
| **Configuración** | Sonido | `mmsys.cpl` | Dispositivos de audio, volumen |
| **Configuración** | Notificaciones | Settings → Notificaciones | Apps que pueden notificar, modo no molestar |
| **Configuración** | Asistente de concentración | Settings → Concentración | Reglas de concentración (qué apps pueden interrumpir) |
| **Configuración** | Energía/Suspensión | `powercfg.cpl` | Planes de energía, hibernación, suspensión |
| **Configuración** | Reloj y región | `timedate.cpl` | Zona horaria, formato de fecha/hora |
| **Configuración** | Accesibilidad | Settings → Accesibilidad | Narrador, lupa, teclado en pantalla |
| **Configuración** | Reconocimiento de voz | Settings → Voz | Configuración de reconocimiento de voz Windows |
| **Configuración** | Almacenamiento | Settings → Almacenamiento | Uso de disco por app, limpieza automática |
| **Configuración** | Multitarea | Settings → Multitarea | Comportamiento de ventanas, escritorio virtual |
| **Configuración** | Proyección de este equipo | Settings → Proyección | Proyectar a monitor inalámbrico |
| **Configuración** | Experiencias compartidas | Settings → Experiencias compartidas | Near Share, sincronización de clipboard |
| **Configuración** | Portapapeles | Settings → Portapapeles | Historial de portapapeles, sincronización |
| **Configuración** | Escritorio remoto | `mstsc.exe` | Conexiones RDP, historial |
| **Configuración** | Características opcionales | `optionalfeatures.exe` | Windows features instalados (IIS, Hyper-V, etc.) |
| **Herramientas útiles** | Mapa de caracteres | `charmap.exe` | Mapa de caracteres Unicode |
| **Herramientas útiles** | Calendario | `outlookcal.exe` / Win10 Calendar | Citas, eventos |
| **Herramientas útiles** | Calculadora | `calc.exe` | Calculadora estándar/científica |
| **Herramientas útiles** | Inno Setup 6/Compiler | Detectar instalación | Instalador de software (si está instalado) |

**Integración prioritaria** (señaladas por el usuario como importantes):

1. **Programador de tareas (Task Scheduler)**:
   - API: `pythoncom` + `win32com.client` para `Schedule.Service`
   - Datos: tareas programadas, triggers (tiempo/evento), historial de ejecución, última ejecución, resultado
   - Queries: "qué tareas están programadas", "qué tareas fallaron hoy", "qué tareas corren al boot"
   - Acciones: crear/eliminar tareas (con confirmación), deshabilitar tareas de actualización innecesarias

2. **Visor de eventos (Event Viewer)**:
   - API: `win32evtlog` (pywin32) para leer logs de Windows
   - Logs: System, Application, Security, Setup
   - Datos: errores, warnings, eventos de servicio, eventos de seguridad (login/logout)
   - Queries: "qué errores hubo hoy", "qué apps fallaron", "qué services se reiniciaron"
   - Learning: detectar patrones de fallos (ej. "Service X falla todos los días a las 3 AM")

3. **Windows Defender**:
   - API: `win32com.client` para `Microsoft Defender Antivirus`
   - Datos: estado de protección, última fecha de escaneo, amenazas detectadas, exclusiones
   - Queries: "el antivirus está activo", "qué amenazas detectó hoy", "cuándo fue el último escaneo"
   - Acciones: iniciar escaneo rápido/completo (con confirmación), agregar exclusión

4. **Firewall con seguridad avanzada**:
   - API: `netsh advfirewall` o `win32com` para `HNetCfg.FwPolicy2`
   - Datos: reglas de firewall, conexiones permitidas/bloqueadas, perfiles (público/privado/dominio)
   - Queries: "qué apps tienen acceso a red", "qué puertos están abiertos"
   - Acciones: agregar/eliminar regla (con confirmación), bloquear app específica

5. **Monitor de recursos / Monitor de rendimiento**:
   - API: `perfmon` via `win32pdh` (Performance Data Helper)
   - Datos: contadores de rendimiento (CPU por proceso, I/O de disco, network latency)
   - Queries: "qué contadores están altos", "cuál es el I/O promedio del disco"
   - Learning: baselines de rendimiento, detección de anomalías

**Herramientas útiles integradas al chat**:

- **Mapa de caracteres**: `/charmap` → abrir charmap.exe para buscar caracteres especiales
- **Calculadora**: `/calc <expresión>` → evaluar expresión matemática local (sin enviar a LLM)
- **Calendario**: `/calendar` → mostrar citas del día, crear evento (integrar con Outlook Calendar si está disponible)

**Email interno (sistema de correo)**:
- Opción A: integrar con Outlook local (via `win32com.client Outlook.Application`)
- Opción B: email IMAP/SMTP propio (Supabase Auth + Storage)
- Opción C: chat puede enviar emails (via SMTP config) pero no recibir
- Recomendación: empezar con Opción A (Outlook local si está instalado) → evolución a Opción B

**Configuración de LLMs externos (DeepSeek, Devin, Cloud, Gemini, Grok)**:
- El usuario pregunta si está bien compartir datos o si se puede configurar
- **Por defecto**: NO compartir datos con LLMs externos — usar solo qwen2.5 local
- **Opt-in**: el usuario puede habilitar integración con:
  - DeepSeek API (si tiene token)
  - OpenAI (ChatGPT) — ya existe en `rust-llm-sidecar`
  - Gemini API (Google) — ya existe en `rust-llm-sidecar`
  - Grok (xAI) — agregar provider
- **Configuración**: settings panel del chat con toggle por provider + api key
- **Auditoría**: logs de qué requests se enviaron a qué provider (visible en chat como pensamiento "Enviando query a DeepSeek...")

**Implementación con pywin32 + win32com**:

```python
# device-agent/src/windows_admin_tools.py
import win32com.client
import win32evtlog
import win32pdh

class WindowsAdminTools:
    """Acceso a herramientas administrativas de Windows."""

    def get_scheduled_tasks(self):
        """Lee tareas programadas via Task Scheduler COM API."""
        scheduler = win32com.client.Dispatch('Schedule.Service')
        scheduler.Connect()
        root = scheduler.GetFolder('\\')
        tasks = []
        for task in root.GetTasks(0):
            tasks.append({
                'name': task.Name,
                'enabled': task.Enabled,
                'last_run': task.LastRunTime,
                'next_run': task.NextRunTime,
                'state': task.State
            })
        return tasks

    def get_event_logs(self, log_name='System', hours=24):
        """Lee logs del Event Viewer."""
        hand = win32evtlog.OpenEventLog(None, log_name)
        events = []
        flags = win32evtlog.EVENTLOG_BACKWARDS_READ | win32evtlog.EVENTLOG_SEQUENTIAL_READ
        while True:
            events_batch = win32evtlog.ReadEventLog(hand, flags, 0)
            if not events_batch:
                break
            for ev in events_batch:
                events.append({
                    'time': ev.TimeGenerated,
                    'source': ev.SourceName,
                    'event_id': ev.EventID,
                    'type': ev.EventType,
                    'message': win32evtlog.SafeFormatMessage(ev, log_name)
                })
        win32evtlog.CloseEventLog(hand)
        return events

    def get_defender_status(self):
        """Lee estado de Windows Defender."""
        defender = win32com.client.Dispatch('Microsoft Defender Antivirus')
        return {
            'enabled': defender.AntivirusEnabled,
            'last_scan': defender.LastScanTime,
            'threats': defender.ThreatDetected
        }

    def get_firewall_rules(self):
        """Lee reglas de firewall."""
        fw_policy = win32com.client.Dispatch('HNetCfg.FwPolicy2')
        rules = []
        for rule in fw_policy.Rules:
            rules.append({
                'name': rule.Name,
                'enabled': rule.Enabled,
                'direction': rule.Direction,
                'action': rule.Action,
                'protocol': rule.Protocol,
                'local_ports': rule.LocalPorts,
                'remote_ports': rule.RemotePorts
            })
        return rules
```

**Queries del usuario habilitadas**:
- "/taskscheduler:tasks" → listar tareas programadas
- "/taskscheduler:failed" → tareas que fallaron hoy
- "/eventviewer:errors" → errores en Event Viewer (últimas 24h)
- "/defender:status" → estado de Windows Defender
- "/firewall:rules" → reglas de firewall
- "/performance:counters" → contadores de rendimiento
- "/calc 2+2" → calculadora local
- "/charmap" → abrir mapa de caracteres
- "/calendar" → mostrar citas del día

### 9.11 Copias de seguridad (Backup) — integración

**Herramientas de backup de Windows**:
- **Historial de archivos**: `Settings → Backup → Historial de archivos` — backup de archivos a disco externo/Network
- **Copia de seguridad y restauración (Windows 7)**: `sdclt.exe` — backup completo del sistema
- **OneDrive**: backup de archivos a la nube (si está configurado)
- **Puntos de restauración del sistema**: `rstrui.exe` — rollback del sistema a punto anterior

**Integración con el chat**:
- `/backup:status` → estado de backup (último backup, tamaño, destino)
- `/backup:history` → historial de backups realizados
- `/backup:create` → crear backup del sistema (con confirmación)
- `/backup:restore <point>` → restaurar desde punto (con confirmación MUY fuerte)
- `/systemrestore:points` → listar puntos de restauración
- `/systemrestore:create` → crear punto de restauración manual

**Learning con backups**:
- Detectar patrones: "backup falló 3 veces esta semana" → sugerir revisar destino
- Predicción: "vas a necesitar un backup antes de instalar X" → sugerir crear punto de restauración

**Opción: backups integrados al repositorio**:
- El chat puede sugerir hacer backup de ciertos archivos del repo antes de cambios riesgosos
- Implementación: `git stash` o copia a carpeta `.backup/`

### 9.12 Mapa de caracteres — integración nativa

El usuario menciona que "tiene que tener todo este mapa de caracteres" — charmap.exe. Esto ya está en la tabla pero lo amplio:

**Integración**:
- `/charmap` → abrir charmap.exe en ventana flotante
- `/charmap <unicode>` → buscar carácter específico (ej. `/charmap 2713` → ✓)
- `/charmap insert <char>` → insertar carácter en el campo de texto actual del chat (si está enfocado)
- **Predicción**: si el usuario escribe "necesito el símbolo de check", el chat sugiere `/charmap 2713` → ✓

**Alternativa**: tener un componente inline en el chat (panel lateral con mapa de caracteres) en lugar de abrir charmap.exe externo. Más integrado pero más trabajo. Decisión: primero abrir charmap.exe, después evaluar inline.

### 9.13 Metadatos del sistema — hardware y configuración

El chat debe conocer **todos los metadatos del sistema** que el usuario puede ver en "Acerca de" y configuración avanzada:

| Metadata | API/Source | Datos |
|---|---|---|
| **Nombre de equipo** | `os.environ['COMPUTERNAME']` o `platform.node()` | Nombre del PC (ej. "FRONOJO-PC") |
| **RAM** | `psutil.virtual_memory()` | Total, usado, disponible, frecuencia (si disponible) |
| **CPU** | `platform.processor()`, `psutil.cpu_count()` | Modelo, cores, frecuencia |
| **GPU** | `GPUtil` o WMI `Win32_VideoController` | Modelo, VRAM, driver |
| **Almacenamiento** | `psutil.disk_usage('/')` | Total, usado, libre, tipo (SSD/HDD) |
| **Placa madre** | WMI `Win32_BaseBoard` | Modelo, fabricante, BIOS versión |
| **SO** | `platform.platform()`, `winver` | Versión de Windows, build, edition |
| **Red** | `psutil.net_if_addrs()` | IP, MAC, gateway, DNS |
| **Usuarios** | `psutil.users()` | Usuarios conectados, sesiones |
| **Licencia de Windows** | WMI `Win32_WindowsProductActivation` | Estado de activación, clave de producto (mascarada) |

**Implementación**:
```python
# device-agent/src/system_metadata.py
import platform
import psutil
import wmi

def get_system_metadata():
    """Metadatos completos del sistema."""
    c = wmi.WMI()
    return {
        'computer_name': os.environ.get('COMPUTERNAME'),
        'ram': {
            'total_gb': psutil.virtual_memory().total / (1024**3),
            'used_gb': psutil.virtual_memory().used / (1024**3),
            'speed_mhz': 2400  # si disponible
        },
        'cpu': {
            'model': platform.processor(),
            'cores': psutil.cpu_count(logical=False),
            'threads': psutil.cpu_count(logical=True),
            'frequency_ghz': 2.9
        },
        'gpu': [{
            'name': gpu.Name,
            'vram_mb': int(gpu.AdapterRAM) / (1024**2)
        } for gpu in c.Win32_VideoController()],
        'storage': [{
            'drive': d.DeviceID,
            'total_gb': d.Size / (1024**3),
            'used_gb': (d.Size - d.FreeSpace) / (1024**3),
            'type': 'SSD' if 'SSD' in d.MediaType else 'HDD'
        } for d in c.Win32_LogicalDisk()],
        'motherboard': {
            'manufacturer': c.Win32_BaseBoard()[0].Manufacturer,
            'model': c.Win32_BaseBoard()[0].Product,
            'bios_version': c.Win32_BIOS()[0].SMBIOSBIOSVersion
        },
        'os': {
            'version': platform.platform(),
            'build': platform.win32_ver()[1],
            'edition': c.Win32_OperatingSystem()[0].Caption
        }
    }
```

**Queries del usuario**:
- "/system:about" → mostrar "Acerca de" completo (como el panel de Windows)
- "/system:motherboard" → placa madre, BIOS
- "/system:gpu" → tarjetas gráficas
- "/system:network" → configuración de red

**Learning con metadatos**:
- Si el usuario tiene SSD de 477GB con 433GB usados (91%) → sugerir limpieza urgente
- Si la GPU tiene solo 128MB VRAM → no sugerir tareas de ML local pesadas
- Si la placa madre es H370M DS3H → compatible con ciertas actualizaciones de hardware

## 10. Métricas de éxito

- Latencia percepción: usuario envía → typing indicator < 100ms, primer char de respuesta < 2s
- Bug "Grabando..." colgado: 0 incidentes en 100 sesiones
- Engagement: % de quick replies clickeados, % de mensajes con reacción
- Satisfacción: rating implícito (feedback positivo/negativo en reacciones)
- Multi-device sync: latencia < 500ms entre dispositivos para nuevo mensaje
- AppInspector: % de apps detectadas correctamente, % de configs leídas sin error

## 11. Referencias

- Chat actual: `device-agent/src/chat_window.py`, `device-agent/src/voice_engine.py`
- LLM sidecar: `rust-llm-sidecar` :8092
- Superarita: `rust-superarita-sidecar` :8096, `landing-next/src/components/ide/superarita/SuperaritaViewport.tsx`
- Taca: `landing-next/src/components/ide/casino/CasinoHost3D.tsx`
- Motion doctrine: `.agents/skills/byebut-motion-craft/SKILL.md`
- Motion primitives: `landing-next/src/components/interactive/MotionPrimitives`
