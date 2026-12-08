# Guía de Arquitectura de Sidecars Rust - ByeBut

**Fecha**: 2026-10-23
**Actualizado**: 2026-10-25
**Objetivo**: Explicar cómo levantar y usar los sidecars Rust separados

---

## 📊 Arquitectura Actual

El monolito original permanece fuera del arranque local general. El supervisor de desarrollo usa `rust-sidecar-core` en 8080 y reserva 8090 para `rust-game-dev-sidecar`, evitando que ambos intenten enlazar el mismo puerto.

### Servicios Rust Separados (puertos del supervisor local)

| Servicio                | Puerto                        | Estado del código                                                                         | Propósito                             |
| ----------------------- | ----------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------- |
| rust-sidecar-core       | 8080                          | Health implementado; requiere `JWT_SECRET` para arrancar                                  | Módulos core + DRP + ESG              |
| rust-media-sidecar      | 8083                          | Health implementado; generación/procesamiento responde 501 donde aún no está implementado | Neural Media Studio                   |
| rust-autonomous-sidecar | 8084                          | Health implementado; ejecución de agentes no integrada                                    | Registro y enrutamiento de subagentes |
| rust-prediction-sidecar | 8087                          | Health implementado                                                                       | Prediction Engine                     |
| rust-game-dev-sidecar   | 8090                          | Health implementado                                                                       | Integración con Unity, Unreal y Godot |
| rust-sidecar original   | No iniciado por el supervisor | Legado; no se inicia junto al core                                                        | Monolito anterior                     |

La tabla describe los puertos del supervisor local. El perfil `rust-sidecar-core-shadow` de Docker Compose mantiene su puerto de contenedor separado.

---

## 🚀 Cómo Levantar Todos los Servicios

### Opción 1: Usar Docker Compose (Recomendado para producción)

````bash
# Levantar todos los servicios

docker-compose up -d

# Ver logs

docker-compose logs -f

# Detener todos los servicios

docker-compose down

```text
**Servicios Docker Compose**:

- `db` - PostgreSQL (puerto 5432)
- `redis` - Redis (puerto 6379)
- `rust-media-sidecar` - Puerto 8083
- `rust-sidecar` - Puerto 8080 (monolito original)
- `rust-sidecar-core-shadow` - Puerto 8090 (requiere profile `rust-split-shadow`)
- `go-backend` - Puerto 8081
- `backend` - Express (puerto 3002)

### Opción 2: Usar Script PowerShell (Desarrollo local)

```bash
# Levantar solo los sidecars Rust

powershell -ExecutionPolicy Bypass -File scripts/setup/start-all-sidecars.ps1

# Levantar backend + frontend + rust-sidecar original

node scripts/setup/start-local.mjs

```text
No ejecutes ambos supervisores a la vez: `start-local.mjs` prepara un entorno aislado antes de iniciar `start-local.ps1`, mientras que `start-all-sidecars.ps1` asigna el puerto 8080 al core.

**Script `start-all-sidecars.ps1`**:

- Compila los cinco sidecars en serie mediante `cargo-serial.ps1`, respetando el mutex de Cargo en Windows.
- Inicia los binarios antes de esperar readiness, para que los servicios arranquen en paralelo.
- Valida que cada `/health` responda HTTP 200 con `status: healthy`; el core comprueba PostgreSQL, reporta el estado del `rust-media-sidecar` activo y devuelve HTTP 503 si PostgreSQL deja de responder.
- Reutiliza un servicio que ya esté saludable y detiene únicamente procesos iniciados por esa sesión al salir.
- Usa los puertos locales 8080, 8083, 8084, 8087 y 8090. El core requiere `JWT_SECRET` y `DATABASE_URL` válidos en el entorno o en `.env`.
- El core carga primero el `.env` de la raíz; si no existe, usa el `.env` local. Las líneas deben ser asignaciones válidas `CLAVE=valor`; entrecomilla valores con espacios, como expresiones cron. Para Supabase, configura `sslmode=require` en `DATABASE_URL`.
- No inicia el monolito legado.

### Opción 3: Levantar Manualmente (Desarrollo)

```bash
# Terminal 1: rust-media-sidecar

cd rust-media-sidecar
cargo run --bin rust-media-sidecar

# Terminal 2: rust-autonomous-sidecar

cd rust-autonomous-sidecar
cargo run --bin rust-autonomous-sidecar

# Terminal 3: rust-prediction-sidecar

cd rust-prediction-sidecar
cargo run --bin rust-prediction-sidecar

# Terminal 4: rust-sidecar-core

cd rust-sidecar-core
$env:RUST_SIDECAR_CORE_PORT = '8080'
cargo run --bin rust-sidecar-core

# Terminal 5: rust-game-dev-sidecar

cd rust-game-dev-sidecar
cargo run --bin rust-game-dev-sidecar

# Terminal 6: Express Backend

cd server
npm run dev:server

# Terminal 7: Next.js Frontend

cd landing-next
npm run dev

```text
---

## 🔌 Conexión Entre Servicios

### Variables de Entorno (`.env`)

```bash
# Sidecars Rust

RUST_SIDECAR_URL=[http://localhost:8080](http://localhost:8080)              # rust-sidecar-core en el supervisor local
RUST_MEDIA_SIDECAR_URL=[http://localhost:8083](http://localhost:8083)       # Neural Media Studio
RUST_AUTONOMOUS_SIDECAR_URL=[http://localhost:8084](http://localhost:8084)   # Autonomous Development
RUST_PREDICTION_SIDECAR_URL=[http://localhost:8087](http://localhost:8087)   # Prediction Engine
RUST_SIDECAR_CORE_URL=[http://localhost:8080](http://localhost:8080)         # Core Services
RUST_GAME_DEV_SIDECAR_URL=[http://localhost:8090](http://localhost:8090)     # Game Development

# Backend Express

BACKEND_URL=[http://localhost:3102](http://localhost:3102)
DATABASE_URL=postgresql://...
REDIS_URL=redis://localhost:6379

# Frontend Next.js

NEXT_PUBLIC_API_URL=[http://localhost:3102](http://localhost:3102)
NEXT_PUBLIC_RUST_SIDECAR_URL=[http://localhost:8080](http://localhost:8080)

```text
### Service Bridge (Comunicación Inter-Servicios)

Los sidecars pueden comunicarse entre sí usando el `ServiceBridge`:

```rust
// En rust-sidecar-core, llamar a rust-media-sidecar
let media_url = "[http://127.0.0.1:8083";](http://127.0.0.1:8083";)
let bridge = ServiceBridge::new(media_url);
let response = bridge.get("/api/v1/media/templates").await?;

```text
---

## 🤖 Orquestación con Subagentes Rust

### Sistema de Subagentes

El sistema de subagentes está en `rust-sidecar/src/autonomous/subagents/`:

- **SubagentOrchestrator**: Orquestador principal con cola de tareas
- **AgentRegistry**: Registro de 42 subagentes especializados
- **TaskRouter**: Enrutamiento inteligente de tareas
- **SubagentExecutorEngine**: Motor de ejecución con Git Sandbox
- **CodeExecutionBridge**: Aplica mutaciones al workspace
- **WorkspaceWriterAgent**: Escribe archivos en el repositorio

### Endpoints de Subagentes

```POST /api/v1/subagents/execute      - Ejecutar tarea directamente
POST /api/v1/subagents/task         - Enqueue tarea async
GET  /api/v1/subagents/list         - Listar subagentes registrados
GET  /api/v1/subagents/metrics      - Métricas de ejecución
GET  /api/v1/subagents/health       - Health check
POST /api/v1/subagents/route        - Enrutar tarea a agente específico
POST /api/v1/subagents/executor/run-all-roadmaps - Ejecutar roadmaps
GET  /api/v1/subagents/executor/metrics - Métricas del executor
POST /api/v1/subagents/{task_id}/cancel - Cancelar tarea
GET  /api/v1/subagents/state        - Snapshot del estado interno
WS   /api/v1/subagents/logs/ws      - Streaming de logs en tiempo real

```text
### Ejemplo de Uso

```bash
# Ejecutar tarea con WorkspaceWriterAgent

curl -X POST [http://localhost:8080/api/v1/subagents/execute](http://localhost:8080/api/v1/subagents/execute) \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Escribir archivo TypeScript",
    "parameters": {
      "file_path": "src/example.ts",
      "content": "export const hello = () => console.log(\"Hello\");",
      "mode": "create"
    },
    "required_capability": "code_write"
  }'

```text
**Importante**: Los endpoints de subagentes están protegidos por `AgentAuth` (loopback only). Solo aceptan requests desde `127.0.0.1`.

---

## 🎯 Próximos Pasos para el IDE

### 1. Completar Predictive UX del IDE

Tareas pendientes:

- CodeAnalysisAgent hook en Monaco
- Inline hints component
- Smart hover decorations
- Terminal command prediction
- Relevance-based panel ordering

### 2. Completar Loops de Aprendizaje del IDE

Tareas pendientes:

- MetaLearningEngine integration
- User style learning hook
- Pattern detection system
- Feedback loop implementation

### 3. Diagnosticar 15 Fallos de Suite Next.js

Ejecutar:

```bash
cd landing-next
npm test

```text
### 4. Completar Paridad de Rutas del rust-sidecar-core

Reactivar:

- TickScheduler infrastructure
- TickTask implementations (co2_tracker, drp_orchestrator)
- fatigue_predictor
- Full API handlers
- Swarm integration (opcional)

### 5. Re-habilitar Rust Sidecar Original

Aplicar parche para deshabilitar Self-Play Training durante startup.

---

## 📝 Archivos Grises (Gitignoreados)

Los archivos en gris en VS Code son ignorados por git según `.gitignore`:

**Archivos temporales y build**:

- `target/` - Build artifacts de Rust
- `node_modules/` - Dependencias de Node.js
- `.next/` - Build de Next.js
- `*.log` - Logs

**Archivos sensibles**:

- `.env` - Variables de entorno con secrets
- `*.key`, `*.pem` - Certificados y llaves privadas
- `secrets/` - Directorio de secrets

**Archivos internos**:

- `.nervio/` - Sistema nervio (desarrollo interno)
- `.kiro/` - Kiro harness
- `.agents/` - Configuración de agentes
- `docs/AGENTES_CONFIGURACION_COMPLETA_*.md` - Documentación interna

**No modificar estos archivos manualmente**. Si necesitas agregar algo al git, revisa primero `.gitignore`.

---

## 🔍 Estado Actual de Funcionalidad

- ✅ **App Generator**: Funcional (Express + Next.js, puerto 3002)
- ✅ **Geo-Block**: Optimizado con cache (puerto 3002)
- ✅ **Neural Media Studio**: Funcional (rust-media-sidecar, puerto 8083)
- ❌ **Rust Sidecar Original**: Inactivo (timeout, puerto 8080)
- ❌ **Biological/Energy/Quantum**: Inactivos (dependen de Rust Sidecar original)
- ⚠️ **IDE Dashboard**: Parcialmente funcional (falta Predictive UX y loops de aprendizaje)

---

## 🚦 Recomendación

Para probar el IDE ahora mismo:

1. **Levantar servicios mínimos**:

   ```bash
   # Terminal 1: Express Backend
   cd server
   npm run dev:server

   # Terminal 2: Next.js Frontend
   cd landing-next
   npm run dev
````

1. **No levantar sidecars Rust aún** si no los necesitas para la funcionalidad específica que estás probando.

1. **Para usar sidecars Rust**, ejecutar:

   ```bash
   powershell -ExecutionPolicy Bypass -File scripts/setup/start-all-sidecars.ps1
   ```

1. **Para orquestar con subagentes**, usar el endpoint `/api/v1/subagents/execute` del rust-sidecar original (cuando esté activo) o rust-autonomous-sidecar.

---

## Auditoría de frescura — 2026-12-08 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-10-25
> - Último commit del archivo: 2026-10-29
> - Commits del repo en la ventana de auditoría: 441
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-08T17-55-18Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
