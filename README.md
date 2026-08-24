# ByeBut Remix

> **Digital Wellness Platform with AI-powered Swarm Intelligence & ESG Carbon Tracking**

## 📊 Estado del Proyecto (Agosto 2026)

**Implementación:** ~85% completado (FASE 1-4 completadas, infraestructura enterprise-ready)  
**Deploy:** ✅ Producción en https://www.byebut.com  
**Base de Datos:** ✅ 12 tablas nuevas creadas (FASE 4.1 + FASE 4.3)  
**Valoración:** $150,000 - $200,000 USD (con nuevas capacidades enterprise)

**⭐ START HERE:** [📖 docs/README.md](docs/README.md) — Índice maestro con quick start por rol (CEO, Dev, Legal, Product)

**📋 Auditoría Completa:** [docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md](docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md) — Análisis detallado de promesas web vs código real

**📋 Documentación de Fases:** [docs/phases/](docs/phases/) — FASE 1, FASE 2 completadas

**📖 Mejores Prácticas:** [docs/BEST_PRACTICES.md](docs/BEST_PRACTICES.md) — Guía de desarrollo y convenciones

**🏗️ Arquitectura:** [ARCHITECTURE.md](ARCHITECTURE.md) — Documentación completa de arquitectura

**Actualización (12 Agosto 2026):** Deploy exitoso en Vercel, Rust sidecar funcional, análisis completo de gaps entre promesas y realidad. **PREPARACIÓN COMPLETA PARA RAILWAY DEPLOYMENT** - Scripts automatizados, guía manual, secrets generados para mover backend de local a nube.

### 📖 Documentation Structure

```
docs/
├── archive/          # Documentación de sesiones pasadas (legacy)
├── audit/           # Auditoría, decisiones, roadmap (⭐ CEO: START HERE)
├── architecture/    # Diseño técnico y decisiones de arquitectura
├── testing/         # Estrategia y guías de testing
├── deployment/      # Deployment, releases, operaciones
├── security/        # Seguridad, compliance, GDPR
├── analysis/        # Análisis de producto, estrategia
├── integrations/    # Third-party: MercadoPago, Stripe, OAuth, SendGrid, Twilio
├── phases/          # Documentación de fases de desarrollo
├── operations/      # Setup, deployment, operaciones
├── api/            # API documentation
├── legal/          # Legal, GDPR, compliance docs
└── roadmap/        # Technical roadmap y planning
```

### ⚡ Quick Links by Role

**👨‍💼 CEO/Founder:**
- Start: [Auditoría Ejecutiva](docs/audit/02-executive-summary.md) (5 min)
- Action: [Acciones Inmediatas](docs/audit/05-immediate-actions.md) (10 min)

**👨‍💻 Developer:**
- Start: [Architecture](ARCHITECTURE.md) (20 min)
- Best Practices: [Development Guidelines](docs/BEST_PRACTICES.md) (15 min)
- Build: [Local Development](docs/operations/LOCAL_DEVELOPMENT_NO_DOCKER.md)
- Test: [Testing Strategy](docs/testing/TESTING_STRATEGY.md)

**⚖️ Legal/Compliance:**
- Start: [GDPR Status](docs/legal/LEGAL_COMPLIANCE_STATUS.md) (10 min)
- Deep Dive: [RoPA](docs/legal/RoPA.md) + [DPIA](docs/legal/DPIA.md)

**📊 Product/Marketing:**
- Overview: [Component Cheatsheet (Legacy)](docs/archive/00-component-cheatsheet-legacy.md)
- Positioning: [vs Competencia](docs/analysis/POSICIONAMIENTO_VS_COMPETENCIA.md)
- Revenue: [MercadoPago Setup](docs/integrations/MERCADOPAGO_INTEGRATION.md)

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- Rust (for sidecar)
- PostgreSQL 15+ (local installation or Supabase)

### Installation

```bash
# Install dependencies
npm install

# Copy environment files
cp .env.example .env
cp server/.env.example server/.env
cp rust-sidecar/.env.example rust-sidecar/.env

# Edit environment files with your configuration
```

### Run Development (Sin Docker - Recomendado)

**Opción automatizada (todo en uno):**
```bash
# Linux/macOS
npm run local:start

# Windows
npm run local:start:win
```

**Opción manual (servicios individuales):**
```bash
# Terminal 1: Rust sidecar (port 8080)
npm run local:rust

# Terminal 2: Backend server (port 3002)
npm run local:server

# Terminal 3: Frontend (port 3000)
npm run dev
```

**Opción combinada (frontend + backend):**
```bash
npm run local:dev
```

### Run Development (Con Docker - Para Staging/Producción)

```bash
# Staging deployment
npm run staging:deploy

# Staging logs
npm run staging:logs

# Stop staging
npm run staging:stop
```

> **Nota:** Para desarrollo local se recomienda ejecutar sin Docker para mayor velocidad y facilidad de depuración. Docker se mantiene para deployments en staging/producción.

## 🏗️ Architecture

```
Frontend (React + TypeScript, port 3000)
    ↓
Backend (Node.js + Express, port 3002)
    ↓
Rust Sidecar (Actix-web, port 8080)
    ↓
PostgreSQL (Local or Supabase)
```

## 📖 Development Modes

### Local Development (Sin Docker)
- **Uso:** Desarrollo diario
- **Velocidad:** Rápido (sin overhead de contenedores)
- **Depuración:** Fácil (acceso directo a procesos)
- **Comando:** `npm run local:start`
- **Documentación:** [docs/LOCAL_DEVELOPMENT_NO_DOCKER.md](docs/LOCAL_DEVELOPMENT_NO_DOCKER.md)

### Staging/Production (Con Docker)
- **Uso:** Testing en staging, producción
- **Velocidad:** Más lento (overhead de contenedores)
- **Consistencia:** Entorno aislado y reproducible
- **Comando:** `npm run staging:deploy`
- **Documentación:** Ver scripts en `scripts/deploy-staging.sh`

## 📁 Project Structure

```
byebut-remix/
├── landing-next/     # Frontend Next.js (React + SSR)
├── server/           # Backend Node.js/Express API
├── rust-sidecar/     # Rust sidecar for heavy computations
├── device-agent/     # Python device agent for enforcement
├── docs/             # Documentation (organized by category)
├── migrations/       # Database migrations
├── e2e/              # E2E tests (Playwright)
└── ARCHITECTURE.md   # Architecture documentation
```

**⚠️ IMPORTANTE:** Todo el frontend vive en `landing-next/`. El directorio `src/` fue eliminado (React legacy). Ver [ARCHITECTURE.md](ARCHITECTURE.md) para detalles completos.

## 🔧 Services

- **Frontend**: Next.js 16 + React 19 + TypeScript + Tailwind CSS
- **Backend**: Node.js + Express + Supabase Auth
- **Sidecar**: Rust + Actix-web + Tokio
- **Device Agent**: Python (Windows enforcement)
- **Database**: PostgreSQL (Supabase)
- **Storage**: Cloudflare R2
- **Payments**: Mercado Pago
- **Notifications**: SendGrid/AWS SES

**📖 Arquitectura detallada:** Ver [ARCHITECTURE.md](ARCHITECTURE.md) para explicación completa de tecnologías y responsabilidades.

## 📝 Development Guidelines

- **Frontend:** Todo en `landing-next/` (Next.js 16). NO usar React puro.
- **Backend:** Todo en `server/` (Node.js + Express).
- **Arquitectura:** Ver [ARCHITECTURE.md](ARCHITECTURE.md) para reglas detalladas.
- TypeScript strict mode habilitado
- Seguir estilo de código existente
- Escribir tests para nuevas features
- **Desarrollo local sin Docker** para mayor velocidad
- **Docker solo para staging/producción**

## 🤝 Development Team

ByeBut is developed by an internal team. External contributions are not accepted.

For partnership inquiries, contact: partnerships@byebut.com

## 📄 License

ByeBut Proprietary License - All Rights Reserved

This software is the proprietary and confidential property of ByeBut.
Unauthorized copying, distribution, modification, or use is strictly prohibited.

For licensing inquiries: licensing@byebut.com
