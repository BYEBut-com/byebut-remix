# Arquitectura de ByeBut

**Última actualización:** 24 de Agosto, 2026  
**Estado:** Arquitectura limpia y consolidada

---

## 📋 Resumen Ejecutivo

ByeBut utiliza una arquitectura de **microservicios con frontend unificado**. El objetivo es mantener un stack tecnológico claro y consistente para evitar confusión y mejorar la velocidad de desarrollo.

**Regla de oro:** Un solo framework frontend (Next.js), un solo backend (Node.js/Express), y un sidecar para computación pesada (Rust).

---

## 🏗️ Estructura del Proyecto

```
byebut-remix/
├── landing-next/              # Frontend (Next.js 16)
│   ├── src/
│   │   ├── app/              # App Router (pages y routing)
│   │   ├── components/       # Componentes UI compartidos
│   │   ├── lib/              # Utilidades y helpers
│   │   ├── hooks/            # Custom React hooks
│   │   ├── contexts/          # React contexts (estado global)
│   │   ├── types/            # TypeScript types
│   │   └── i18n/             # Internacionalización
│   ├── public/               # Assets estáticos
│   └── package.json
├── server/                   # Backend API (Node.js + Express)
│   ├── services/             # Lógica de negocio
│   ├── routes/               # API endpoints
│   ├── middleware/           # Express middleware
│   ├── scripts/              # Scripts de utilidad
│   └── index.ts              # Entry point
├── rust-sidecar/             # Computación pesada (Rust + Actix-web)
│   ├── src/
│   │   ├── agent_interface/  # Interfaz con device agents
│   │   ├── swarm/            # Swarm AI logic
│   │   ├── autonomous/       # Autonomous agents
│   │   └── api/              # Rust API endpoints
│   └── Cargo.toml
├── device-agent/             # Device agent (Python)
│   ├── main.py               # Entry point
│   ├── windows_enforcement.py # Enforcement en Windows
│   ├── screen_time_tracker.py # Tracking de tiempo
│   └── installer/           # MSI installer
├── migrations/               # Database migrations (SQL)
├── docs/                     # Documentación
└── ARCHITECTURE.md           # Este archivo
```

---

## 🎯 Tecnologías y Responsabilidades

### Frontend: Next.js 16

**¿Por qué Next.js y no React puro?**

- ✅ **SEO:** Server-Side Rendering permite que motores de búsqueda indexen el contenido
- ✅ **Performance:** First Contentful Paint más rápido con SSR/SSG
- ✅ **Routing:** Sistema de routing automático basado en archivos
- ✅ **API Routes:** Endpoints API integrados sin necesidad de backend separado
- ✅ **Image Optimization:** Optimización automática de imágenes
- ✅ **Deployment:** Deploy en Vercel con un comando
- ✅ **TypeScript:** Soporte nativo de TypeScript
- ✅ **React por debajo:** Next.js ES React, solo que con superpoderes

**Responsabilidades:**
- UI y UX de la aplicación
- Routing de páginas
- Estado local (Zustand)
- Llamadas al backend API
- Internacionalización

**Ubicación:** `landing-next/`

**Comandos:**
```bash
cd landing-next
npm run dev          # Desarrollo (port 3000)
npm run build        # Build para producción
npm run start        # Iniciar producción
```

---

### Backend: Node.js + Express

**¿Por qué Express?**

- ✅ **Maduro:** Framework estable y probado en producción
- ✅ **Middleware:** Sistema de middleware flexible
- ✅ **Ecosistema:** Gran cantidad de paquetes disponibles
- ✅ **Performance:** Suficientemente rápido para la mayoría de casos
- ✅ **TypeScript:** Soporte completo con @types

**Responsabilidades:**
- API RESTful
- Lógica de negocio compleja
- Integración con base de datos (Supabase)
- Autenticación y autorización
- Procesamiento de pagos (Mercado Pago)
- Servicios de AI/ML
- Geo-routing y multi-region

**Ubicación:** `server/`

**Comandos:**
```bash
npm run dev:server    # Desarrollo (port 3002)
node --import tsx server/index.ts
```

---

### Sidecar: Rust + Actix-web

**¿Por qué Rust?**

- ✅ **Performance:** Cercano a C/C++ pero memory-safe
- ✅ **Concurrency:** Async/await eficiente con Tokio
- ✅ **Type Safety:** Sistema de tipos robusto
- ✅ **Zero-cost abstractions:** Abstracciones de alto nivel sin overhead
- ✅ **Memory Safety:** Sin garbage collector, sin memory leaks

**Responsabilidades:**
- Computación pesada (AI/ML)
- Swarm AI y agentes autónomos
- Procesamiento de datos en tiempo real
- Operaciones criptográficas
- Análisis de sentimiento

**Ubicación:** `rust-sidecar/`

**Comandos:**
```bash
cd rust-sidecar
cargo run            # Desarrollo (port 8080)
cargo build --release # Build optimizado
```

---

### Go Backend (Carbon Engine) 🌍

**¿Por qué Go?**

- ✅ **High Performance:** Ideal para telemetry de alta frecuencia
- ✅ **Concurrency:** Goroutines para procesamiento paralelo masivo
- ✅ **Binary Size:** Binarios estáticos pequeños (~10 MB)
- ✅ **Deployment:** Fácil deployment en contenedores
- ✅ **Carbon Calculations:** Perfecto para cálculos en tiempo real

**Responsabilidades:**
- 🌍 **Carbon Engine:** Cálculo de huella de carbono en tiempo real
- 📊 **ESG Scoring:** Sistema de puntuación de sostenibilidad empresarial
- 💰 **Carbon Credits:** Generación y gestión de créditos de carbono
- ⚡ **Telemetry Ingestion:** Ingesta ultrarrápida de señales de dispositivos
- 🔒 **Anti-Tampering:** Procesamiento de eventos de seguridad en tiempo real
- 📈 **Real-time Analytics:** Pipeline de analytics streaming

**Ubicación:** `go-backend/`

**Comandos:**
```bash
cd go-backend
go run main.go         # Desarrollo (port 8081)
go build -o byebut-go  # Build optimizado
```

**API Endpoints:**
- `POST /api/v1/carbon/calculate` - Calcular huella de carbono
- `POST /api/v1/carbon/credits/generate` - Generar créditos de carbono
- `GET /api/v1/esg/score/{organizationId}` - Obtener puntaje ESG
- `GET /api/v1/carbon/organization/{organizationId}` - Métricas de carbono organizacional

---

### Device Agent: Python

**¿Por qué Python?**

- ✅ **Cross-platform:** Funciona en Windows, macOS, Linux
- ✅ **Librerías:** psutil, pywin32 para integración con sistema
- ✅ **Rápido desarrollo:** Menos código para más funcionalidad
- ✅ **Empaquetado:** PyInstaller para crear standalone EXE

**Responsabilidades:**
- Enforcement de reglas en dispositivos
- Screen time tracking
- Integración con Windows Firewall
- Anti-tampering
- Auto-update

**Ubicación:** `device-agent/`

**Comandos:**
```bash
cd device-agent
python main.py        # Desarrollo
python -m PyInstaller main.py # Build EXE
```

---

### Smart TV Ecosystem 📺

**¿Por qué Smart TV Ecosystem?**

- ✅ **Expansión de Plataforma:** Extensión del control parental a dispositivos TV
- ✅ **Universal:** Soporte para Samsung Tizen, LG webOS, Android TV, Fire TV, Apple tvOS, Roku
- ✅ **Control Parental Avanzado:** Límites de tiempo, contenido, horarios de descanso
- ✅ **Ambient Mode:** Transformación a modo ambiental cuando no está en uso activo
- ✅ **Integración Cloud:** SmartThings, ThinQ, Google Home, LAN directa
- ✅ **CO2 Tracking:** Medición de impacto ambiental de consumo TV

**Responsabilidades:**
- Gestión de dispositivos Smart TV
- Control de tiempo de pantalla por TV
- Modo ambiental (ahorro energía)
- Comandos remotos (lock, unlock, power_off)
- Integración con cloud adapters de TV
- Tracking de sesiones y consumo
- Cálculo de CO2 evitado por modo ambiental

**Ubicación:** Backend integration en `server/`, database schema en `supabase/migrations/20260824000001_smart_tv_ecosystem.sql`

**Tablas de Base de Datos:**
- `smart_tv_devices` - Dispositivos TV registrados
- `smart_tv_sessions` - Sesiones de uso tracking
- `smart_tv_commands` - Cola de comandos para TVs

**Comandos:**
```bash
# Los comandos de TV se ejecutan vía backend API
POST /api/smart-tv/devices          # Registrar TV
POST /api/smart-tv/sessions         # Tracking sesión
POST /api/smart-tv/commands         # Enviar comando
GET  /api/smart-tv/devices/{id}     # Estado dispositivo
```

**Soporte de Plataformas:**
- **Samsung Tizen:** SmartThings cloud adapter
- **LG webOS:** ThinQ cloud adapter
- **Android TV:** Google Home integration / LAN directa
- **Fire TV:** Alexa integration / LAN directa
- **Apple tvOS:** HomeKit integration
- **Roku:** Roku API / LAN directa
- **Universal:** WebPWA fallback para cualquier TV con navegador

**Features Implementados:**
- Límites diarios de tiempo (configurable por dispositivo)
- Horarios de descanso (bedtime_start, bedtime_end)
- PIN parental para desbloqueo
- Modo ambiental automático
- Tracking de apps (YouTube, Netflix, Disney+, etc.)
- Cálculo de CO2 evitado por uso eficiente
- Comandos en tiempo real (lock, unlock, notify, power_off)
- Heartbeat monitoring de dispositivos
- Soporte multi-organización (enterprise)

---

## 🚫 Reglas de Oro

### 1. NO Mezclar Frameworks Frontend

**❌ PROHIBIDO:**
- Usar React puro fuera de Next.js
- Usar Vue, Angular, Svelte en el mismo proyecto
- Crear componentes en `src/` (directorio eliminado)

**✅ PERMITIDO:**
- Todo el frontend en `landing-next/`
- React Native para móvil (cuando se implemente)
- React Native Web para compartir código entre móvil y web

### 2. Separación Clara de Responsabilidades

**Frontend (Next.js):**
- UI y UX
- Routing
- Estado local
- Llamadas API

**Backend (Node.js):**
- API endpoints
- Lógica de negocio
- Base de datos
- Integraciones externas

**Rust Sidecar:**
- Computación pesada
- AI/ML
- Procesamiento en tiempo real

**Device Agent (Python):**
- Enforcement en dispositivo
- Screen time tracking
- Integración con sistema operativo

### 3. Comunicación Entre Servicios

```
Frontend (Next.js) → Backend API (Node.js) → Rust Sidecar
     ↓                      ↓                    ↓
  HTTP/REST            HTTP/REST            HTTP/WebSocket
```

**Reglas:**
- Frontend nunca llama directamente a Rust sidecar
- Backend actúa como orchestrator
- Rust sidecar es transparente para el frontend

### 4. Estado de la Aplicación

**Frontend (Next.js):**
- Estado local: Zustand
- Estado del servidor: API calls
- Caché: React Query (@tanstack/react-query)

**Backend (Node.js):**
- Base de datos: Supabase (PostgreSQL)
- Caché: Redis (opcional)
- Sessiones: JWT

**Rust Sidecar:**
- Estado en memoria (volatile)
- Persistencia vía backend API

---

## 🌍 Carbon Engine - Monetización de Sostenibilidad

### Business Model: Carbon Accounting as a Service

**Mercado Objetivo:**
- 🏢 **Empresas:** $35B+ mercado ESG global
- 📊 **Carbon Credits:** $100B+ mercado anual
- 🏆 **Certificaciones:** Valor de marca y compliance

**Productos:**
1. **Carbon Reporting Tiers:**
   - Basic: Reportes mensuales de carbono
   - Pro: Analytics en tiempo real + ESG scoring
   - Enterprise: White label + Carbon credits marketplace

2. **Carbon Credits Program:**
   - Generación de créditos por ahorro real
   - Certificación ByeBut Carbon Positive
   - Marketplace interno de trading

3. **ESG Certification:**
   - Niveles: Basic → Silver → Gold → Platinum
   - Badge para websites y marketing
   - Annual recertification

### Cálculos de Carbono (Científicamente Basados)

**Constants Globales:**
- Carbon intensity: 450g CO2/kWh (promedio global)
- Battery manufacturing: 75kg CO2/laptop battery
- Device manufacturing: 300kg CO2/laptop
- Device lifetime: 3 años (1095 días)
- Costo kWh: $0.14 USD (promedio global)

**Métricas Calculadas:**
- Ahorro energía (kWh) → CO2 savings (g)
- Longevidad devices → e-waste reduction (kg)
- Productivity → valor económico (USD)
- ESG score → certificación level

### API Endpoints del Carbon Engine

**Cálculo de Carbono:**
```bash
POST /api/v1/carbon/calculate
{
  "device_id": "device-123",
  "user_id": "user-456",
  "organization_id": "org-789",
  "screen_time_reduction_kwh": 5.2,
  "battery_optimization_kwh": 1.8,
  "network_efficiency_kwh": 0.5,
  "productivity_hours_saved": 2.5
}
```

**Generación de Carbon Credits:**
```bash
POST /api/v1/carbon/credits/generate
{
  "organization_id": "org-789",
  "period_start": "2026-01-01T00:00:00Z",
  "period_end": "2026-01-31T23:59:59Z",
  "certification_level": "enterprise"
}
```

**ESG Scoring:**
```bash
GET /api/v1/esg/score/{organizationId}
```

**Métricas Organizacionales:**
```bash
GET /api/v1/carbon/organization/{organizationId}
```

---

## 📦 Dependencias y Versiones

### Frontend (landing-next/package.json)
```json
{
  "next": "^16.3.0",
  "react": "^19.2.8",
  "react-dom": "^19.2.8",
  "@tanstack/react-query": "^5.101.4",
  "zustand": "^5.0.2",
  "typescript": "^5.8.3"
}
```

### Backend (package.json - raíz)
```json
{
  "express": "^4.21.2",
  "@supabase/supabase-js": "^2.110.8",
  "typescript": "~5.8.2"
}
```

### Rust Sidecar (rust-sidecar/Cargo.toml)
```toml
[dependencies]
actix-web = "4"
tokio = { version = "1", features = ["full"] }
```

### Device Agent (device-agent/requirements.txt)
```
psutil>=5.9.0
pywin32>=306
Flask>=2.3.0
```

---

## 🔧 Desarrollo Local

### Comandos Unificados

**Iniciar todo (automático):**
```bash
# Windows
npm run local:start:win

# Linux/macOS
npm run local:start
```

**Iniciar servicios individualmente:**
```bash
# Terminal 1: Rust sidecar
npm run local:rust

# Terminal 2: Backend
npm run local:server

# Terminal 3: Frontend
npm run dev
```

### Puertos

- Frontend (Next.js): `3000`
- Backend (Express): `3002`
- Rust Sidecar: `8080`
- Go Backend (Carbon Engine): `8081` 🌍
- WebSocket (family chat): `8082`
- Device Agent (local dashboard): `8083`

---

## 🚀 Deployment

### Frontend (Next.js)
- **Plataforma:** Vercel
- **Comando:** `vercel --prod`
- **Config:** `landing-next/vercel.json`

### Backend (Node.js)
- **Plataforma:** Railway o Vercel (serverless)
- **Comando:** `npm run railway:deploy`
- **Config:** `railway.toml`

### Rust Sidecar
- **Plataforma:** Railway (Docker)
- **Comando:** `docker build -f Dockerfile.rust -t byebut-sidecar .`
- **Config:** `Dockerfile.rust`

### Device Agent
- **Distribución:** MSI installer
- **Comando:** `cd device-agent/installer && build_installer.bat`
- **Config:** `device-agent/installer/`

---

## 📝 Convenciones de Código

### TypeScript
- **Strict mode:** Habilitado
- **No any:** Usar tipos explícitos
- **Interfaces:** Para shapes de datos
- **Types:** Para uniones y primitivas

### Naming
- **Componentes:** PascalCase (`UserProfile.tsx`)
- **Funciones:** camelCase (`getUserData`)
- **Constantes:** UPPER_SNAKE_CASE (`API_BASE_URL`)
- **Archivos:** kebab-case (`user-profile.tsx`)

### Estructura de Archivos
```
landing-next/src/
├── app/
│   ├── (auth)/           # Grupo de rutas
│   ├── (dashboard)/      # Grupo de rutas
│   ├── layout.tsx        # Layout raíz
│   └── page.tsx          # Home page
├── components/
│   ├── ui/               # Componentes base (Button, Input)
│   ├── features/         # Componentes de features
│   └── layouts/          # Componentes de layout
├── lib/
│   ├── api.ts            # API client
│   └── utils.ts          # Utilidades
└── hooks/
    └── useAuth.ts        # Custom hooks
```

---

## 🧪 Testing

### Frontend
- **Unit:** Vitest
- **E2E:** Playwright
- **Comandos:**
  ```bash
  cd landing-next
  npm run test:unit
  npm run test:e2e
  ```

### Backend
- **Unit:** Vitest
- **Integration:** Tests en `server/tests/`
- **Comandos:**
  ```bash
  npm run test
  npm run test:new-services
  ```

### Rust Sidecar
- **Unit:** Cargo test
- **Comandos:**
  ```bash
  cd rust-sidecar
  cargo test
  ```

---

## 🔒 Seguridad

### Frontend
- ✅ HTTPS obligatorio en producción
- ✅ Environment variables en `.env.local`
- ✅ No exponer secrets en cliente
- ✅ CSP headers configurados

### Backend
- ✅ Helmet.js para headers de seguridad
- ✅ Rate limiting con Redis
- ✅ Input validation con Zod
- ✅ SQL parameterized queries

### Device Agent
- ✅ Comunicación HTTPS con backend
- ✅ Tokens almacenados encriptados
- ✅ Anti-tampering activado
- ✅ Updates verificados con checksums

---

## 📊 Monitoreo

### Frontend
- **Analytics:** PostHog
- **Error tracking:** Sentry
- **Performance:** Web Vitals

### Backend
- **Logging:** Loki + Grafana
- **Metrics:** OpenTelemetry
- **Error tracking:** Sentry
- **Health checks:** `/health` endpoint

### Rust Sidecar
- **Logging:** Struct logging
- **Metrics:** Prometheus (opcional)
- **Health checks:** `/health` endpoint

---

## 🔄 Roadmap de Arquitectura

### Fase 1: Consolidación (COMPLETADO)
- ✅ Eliminar React puro en `src/`
- ✅ Unificar frontend en Next.js
- ✅ Documentar arquitectura

### Fase 2: Monorepo (Futuro)
- [ ] Migrar a Turborepo
- [ ] Separar packages compartidos
- [ ] Configurar builds optimizados

### Fase 3: Móvil (Futuro)
- [ ] Implementar React Native
- [ ] Compartir código con web (React Native Web)
- [ ] Publicar en App Store y Play Store

### Fase 4: Smart TV (Futuro)
- [ ] Implementar apps para Samsung Tizen
- [ ] Implementar apps para Android TV
- [ ] Reutilizar código web/React Native

---

## 📞 Preguntas Frecuentes

**¿Por qué no usar React puro?**
Next.js es React con superpoderes. Nos da SEO, SSR, routing automático, y deployment fácil. No hay razón para usar React puro cuando Next.js existe.

**¿Por qué no usar un solo lenguaje?**
Cada lenguaje tiene su propósito:
- JavaScript/TypeScript: Web y backend rápido
- Rust: Performance y computación pesada
- Python: Integración con sistema operativo

**¿Por qué no usar un framework backend como NestJS?**
Express es más simple y suficiente para nuestras necesidades. NestJS añadiría complejidad innecesaria.

**¿Cómo compartir código entre frontend y móvil?**
Cuando implementemos móvil, usaremos React Native + React Native Web para compartir componentes y lógica.

**¿Por qué no usar Docker para desarrollo local?**
Docker añade overhead. Para desarrollo local, es más rápido ejecutar directamente. Docker solo para staging/producción.

---

## 📚 Recursos

- [Next.js Documentation](https://nextjs.org/docs)
- [Express Documentation](https://expressjs.com/)
- [Rust Book](https://doc.rust-lang.org/book/)
- [Actix-web Documentation](https://actix.rs/docs/)
- [Supabase Documentation](https://supabase.com/docs)

---

**Última revisión:** Agosto 2026  
**Mantenedor:** Equipo de Desarrollo ByeBut
