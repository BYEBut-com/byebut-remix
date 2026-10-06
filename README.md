# ByeBut — Plataforma de Bienestar Digital y Control de Uso

**Solución integral de bienestar digital para familias, empresas y escuelas. Opcional: mide impacto ambiental.**

---

## 🎯 ¿Cuál es mi segmento?

| Segmento       | Caso de Uso                                                                    | Comenzar                                           |
| -------------- | ------------------------------------------------------------------------------ | -------------------------------------------------- |
| 👨‍👩‍👧‍👦 **Familia** | Gestionar tiempo de pantalla de hijos, bienestar digital familiar              | [Ver planes familiares](/pricing?segment=families) |
| 🏢 **Empresa** | Productividad digital de equipos, wellness corporativo, cumplimiento normativo | [Hablar con ventas](/contact?type=enterprise)      |
| 🏫 **Escuela** | Gestión de dispositivos en aula, seguridad digital estudiantil (En desarrollo) | [Solicitar demo](/contact?type=school)             |

---

## � Release Automation

Este proyecto usa **Semantic Release** para automatizar releases basados en Conventional Commits:

- **Automatic versioning**: Bump de versión según commits (feat → minor, fix → patch)
- **Automated changelog**: CHANGELOG.md generado automáticamente
- **GitHub Releases**: Release notes automáticas publicadas en GitHub
- **Versioned API docs**: Documentación API sincronizada con versiones

### Convención de Commits

Usa el formato `[type]: description` para commits:

```bash
feat: add new feature
fix: resolve bug
docs: update documentation
perf: improve performance
```

Usa `npx cz` para commits interactivos guiados.

### Workflow de Release

1. Developer hace commit con conventional commit
2. Git hooks (Lefthook) validan formato
3. CI/CD pasa (tests, lint, build)
4. Push a main
5. Semantic-release crea release automáticamente

Ver [CONTRIBUTING.md](CONTRIBUTING.md) para más detalles.

---

## �🚀 Quick Start

### Prerrequisitos

- **Node.js** 18+ y npm/yarn
- **Rust** (para sidecar) — [rustup.rs](https://rustup.rs)
- **Python** 3.9+ (para device agent)
- **Supabase** account — [supabase.com](https://supabase.com)
- **PostgreSQL** + **Redis** (local o cloud)

### Instalación Local

```bash
# 1. Clonar y configurar
git clone <repo-url>
cd byebut-remix

# 2. Instalar dependencias
npm install
cd landing-next && npm install && cd ..
cd server && npm install && cd ..

# 3. Configurar .env (copiar de .env.example)
cp .env.example .env
# Completar con tus credenciales de Supabase

# 4. Ejecutar migración maestra en Supabase
# Ve a tu dashboard de Supabase > SQL Editor
# Ejecuta: supabase/migrations/20260827000001_devices_unified_master.sql

# 5. Levantar servicios
docker-compose up
# O en Windows, con ciclo de vida administrado:
npm run local:start:win        # Next.js 3000 + Express 3002 + Rust 8080
npm run local:stop:win         # Detiene solo los procesos que inició el supervisor
npm run local:status:win       # Muestra PID y estado de cada proceso administrado
```

### Verificar que funciona

```bash
# Test de registro de dispositivo
curl -X POST http://localhost:3002/api/v1/devices/register \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <tu-device-jwt>" \
  -d '{
    "device_id": "laptop-test-001",
    "device_type": "laptop",
    "owner_id": "<uuid-del-padre>",
    "device_name": "Laptop de prueba"
  }'

# Debe responder: { "success": true, "device": {...} }
```

---

## 📁 Estructura del Proyecto

```
landing-next/       → Next.js frontend (puerto 3000)
  ├── src/app/      → App Router (Next 14)
  ├── src/api/      → API routes
  └── src/components/

server/             → Express backend (puerto 3002)
  ├── routes/       → API routes (devices, auth, payments)
  ├── middleware/   → JWT validation, error handling
  └── lib/          → Supabase client, logger, analytics

rust-sidecar/       → WebSocket + telemetría (puerto 8080)
  ├── src/websocket/ → Real-time communication
  ├── src/esg/       → CO2 y ESG calculation
  └── src/auth/      → JWT validation

device-agent/       → Python agent (corre en dispositivo del niño)
  ├── agent.py       → Heartbeat, comandos de control
  └── localDatabase/ → SQLite para storage local

supabase/
  ├── migrations/    → SQL migrations (devices_unified)
  └── functions/     → Edge functions (si se usan)

docs/               → Documentación
  └── _archive/      → Documentos históricos (no código)

scripts/            → Utilities (hygiene, bootstrap, deploy)

.kiro/              → Kiro AI configuration (steering, hooks)
```

---

## 🗄️ Base de Datos

### Tabla Principal: `devices_unified`

Reemplaza las tablas legacy:

- ❌ `devices` (deprecated)
- ❌ `child_devices` (deprecated)
- ❌ `smart_tv_devices` (deprecated)

**Schema**:

```sql
devices_unified (
  id UUID PRIMARY KEY,
  device_id TEXT UNIQUE,           -- Identificador del agente
  device_type TEXT,                -- laptop | tv | tablet | phone
  owner_id UUID,                   -- auth.users (padre/madre)
  child_profile_id UUID,           -- profiles (hijo asignado)
  storage_mode TEXT,               -- local | cloud | hybrid
  status TEXT,                     -- online | offline | locked
  last_heartbeat TIMESTAMPTZ,
  metadata JSONB,
  created_at, updated_at
)
```

**RLS habilitado**: cada usuario solo ve sus propios dispositivos.

---

## 🔐 Autenticación

### Usuario (padre/madre)

- **Supabase Auth** (JWT estándar)
- Flujo: signup → email verification → login

### Dispositivo (agente)

- **JWT firmado** con `DEVICE_JWT_SECRET`
- Payload: `{ device_id, owner_id, child_profile_id }`
- Validado en Express y Rust WebSocket

**No usar**: tokens hardcodeados como `user-123`.

---

## 🌍 Storage Modes

| Modo     | Telemetría                                  | Supabase                                          | Uso                                                                  |
| -------- | ------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------- |
| `local`  | SQLite del dispositivo; no envía telemetría | Solo registro/estado mínimo necesario para operar | Máxima privacidad; el dashboard no recibe telemetría detallada       |
| `cloud`  | Envía telemetría al backend configurado     | Sincronización completa                           | Solo con consentimiento y región/proveedor verificados               |
| `hybrid` | SQLite local + cola de sincronización       | Envía lotes cuando la política lo permite         | Equilibrio configurable; no implica soberanía geográfica por sí solo |

**No son tres bases de datos separadas**. Es un flag de preferencia del usuario.

### Privacidad y residencia de datos

`local`, `cloud` y `hybrid` describen dónde se procesa y almacena la telemetría del agente; no garantizan por sí mismos que los datos permanezcan dentro de Uruguay. En `cloud` y `hybrid`, la residencia depende de la región y los proveedores configurados para Supabase, Redis, logs, analítica y pagos. Antes de activar esos modos para datos reales hay que verificar contractualmente la región de cada proveedor y documentar el consentimiento correspondiente. Para una prueba local con datos sensibles, usar `local` y no configurar integraciones externas de analítica.

El arranque local no modifica el `storage_mode` de un dispositivo existente ni envía telemetría por su cuenta: solo administra los procesos de desarrollo.

---

## 📊 Stack Tecnológico

- **Frontend**: Next.js 14, React, Tailwind CSS, shadcn/ui
- **Backend**: Express, Supabase (Postgres + Auth + Storage + Realtime)
- **Sidecar**: Rust (Tokio, Axum, WebSocket)
- **Agent**: Python (heartbeat, control parental)
- **Payments**: Mercado Pago
- **Analytics**: PostHog
- **Caché**: Redis (opcional)
- **Deploy**: Vercel (Next), Railway (Express + Rust), Supabase (DB)

---

## 🎯 Features (MVP para 31/08/2026)

### ✅ Funcionales

- [x] Registro de dispositivos → `devices_unified`
- [x] Heartbeat del agente Python
- [x] RLS funcionando (isolation por usuario)
- [x] Storage mode configurable (local/cloud/hybrid)
- [x] WebSocket para comandos en tiempo real
- [x] Dashboard de padres (ver dispositivos online)

### 🚧 En desarrollo

- [ ] Cálculo de CO2 real (Rust sidecar)
- [ ] ESG score basado en hábitos
- [ ] Integración Mercado Pago (payments)

### ❌ Fuera de scope (post-31/08)

- CarbonNFT + yield farming
- Verra API integration
- Quantum architecture
- AI BERT para análisis de hábitos
- 100% test coverage
- ❌ Cálculo de CO2 real → **Roadmap Q4 2026** (módulo opcional)

---

## 🛠️ Development

### Comandos útiles

```bash
# Dev (todos los servicios)
docker-compose up

# Dev individual
npm run dev                      # Next.js
cd server && npm run dev         # Express
cd rust-sidecar && cargo run     # Rust
cd device-agent && python agent.py  # Python agent

# Build
npm run build                    # Next.js
cd server && npm run build       # Express
cd rust-sidecar && cargo build --release  # Rust

# Linting
npm run lint
cd server && npm run lint

# Tests
npm test
cd server && npm test
cd rust-sidecar && cargo test

# Hygiene (limpiar docs)
.\scripts\hygiene.ps1 -DryRun    # Preview
.\scripts\hygiene.ps1            # Execute

# Git hooks (lefthook)
npx lefthook install             # Instalar hooks
npx lefthook run                 # Ejecutar hooks manualmente

# Commit messages (commitlint + commitizen)
npx cz                           # Commits interactivos guiados
npx commitlint --edit            # Validar commit message
```

### Variables de entorno

Ver `.env.example` para la lista completa. Mínimas para arrancar:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...

# Device JWT
DEVICE_JWT_SECRET=tu-secret-de-256-bits

# Redis (opcional)
REDIS_URL=redis://localhost:6379

# PostHog (opcional)
NEXT_PUBLIC_POSTHOG_KEY=phc_xxx
NEXT_PUBLIC_POSTHOG_HOST=https://eu.posthog.com
```

---

## 🚢 Deploy

### Vercel (Frontend)

```bash
vercel --prod
# Configurar env vars en dashboard
```

### Railway (Backend)

```bash
railway up
# Configurar env vars en proyecto Railway
```

### Supabase (Database)

Ya configurado. Solo ejecutar migrations:

```bash
supabase db push
```

---

## � Code Quality & Automation

El proyecto utiliza las siguientes herramientas para mantener la calidad del código:

### Git Hooks (Lefthook)

- **Propósito**: Ejecutar checks automáticamente antes de cada commit
- **Qué hace**:
  - ESLint: Lint de código TypeScript/JavaScript
  - Prettier: Formateo automático
  - TypeScript: Type checking
  - Tests: Ejecución de tests unitarios
- **Configuración**: `lefthook.yml`
- **Comandos**:
  ```bash
  npx lefthook install  # Instalar hooks
  npx lefthook run      # Ejecutar manualmente
  ```

### Commit Linting (Commitlint)

- **Propósito**: Forzar mensajes de commit estandarizados (Conventional Commits)
- **Formato**: `type(scope): description`
- **Tipos permitidos**: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`
- **Configuración**: `commitlint.config.js`
- **Comandos**:
  ```bash
  npx cz                    # Commit interactivo guiado
  npx commitlint --edit     # Validar mensaje manualmente
  ```

### Dependabot

- **Propósito**: Actualizaciones automáticas de dependencias
- **Qué hace**: Crea PRs automáticas para actualizar paquetes npm, Cargo y GitHub Actions
- **Frecuencia**: Semanal (lunes para npm, martes para Rust, miércoles para GitHub Actions)
- **Configuración**: `.github/dependabot.yml`
- **Requiere**: Habilitar Dependabot en configuración del repo de GitHub

### EditorConfig

- **Propósito**: Configuración unificada de estilos entre editores
- **Qué hace**: Indentación, encoding, line endings consistentes
- **Configuración**: `.editorconfig`
- **Soportado**: VS Code, IntelliJ, WebStorm, Sublime Text, etc.

---

## �📚 Documentación

- **Para agentes AI**: lee `AGENTS.md` antes de tocar código
- **Stack y arquitectura**: `docs/SOURCE_OF_TRUTH.md`
- **Embudo Enterprise & Ventas**: [`docs/enterprise_funnel.md`](docs/enterprise_funnel.md) (captura de leads, autocompletado de planes, checkout autoservicio y métricas Prometheus en `/api/metrics`)
- **Archive**: `docs/_archive/2026-08/` (reportes históricos)

### 🏢 Embudo de Ventas Enterprise

- **Landing B2B**: `/enterprise`
- **Formulario con autocompletado**: `/contact?type=enterprise&plan=enterprise-scaleup`
- **Métricas Prometheus**: `GET /api/metrics`
- **Checkout Intents**: `POST /api/checkout/intents`

---

## 🧹 Mantenimiento

```bash
# Limpiar documentación de la raíz
.\scripts\hygiene.ps1

# Backup de .env
.\scripts\backup-env.ps1

# Ver dispositivos offline
psql $DATABASE_URL -c "SELECT * FROM mark_offline_devices(5);"
```

---

## 📝 Licencia

Propietario. No distribuir sin autorización.

---

## 🤝 Contribuir

Proyecto cerrado. Solo equipo interno.

---

## 📧 Contacto

- **Email**: [tu-email]
- **Repo**: [url-del-repo]

---

_Última actualización: 2026-08-27_
