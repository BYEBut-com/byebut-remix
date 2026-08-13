# ByeBut Remix

> **Digital Wellness Platform with AI-powered Swarm Intelligence & ESG Carbon Tracking**

## � Estado del Proyecto (Agosto 2026)

**Implementación:** 54% completado (4/11 funcionalidades principales)  
**Deploy:** ✅ Producción en https://www.byebut.com  
**Valoración:** $125,000 - $150,000 USD

**⭐ START HERE:** [📖 docs/README.md](docs/README.md) — Índice maestro con quick start por rol (CEO, Dev, Legal, Product)

**📋 Auditoría Completa:** [docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md](docs/AUDITORIA_PROMESAS_VS_REALIDAD_AGOSTO_2026.md) — Análisis detallado de promesas web vs código real

**Actualización (12 Agosto 2026):** Deploy exitoso en Vercel, Rust sidecar funcional, análisis completo de gaps entre promesas y realidad. **PREPARACIÓN COMPLETA PARA RAILWAY DEPLOYMENT** - Scripts automatizados, guía manual, secrets generados para mover backend de local a nube.

### 📖 Documentation Structure

```
docs/
├── audit/          # Auditoría, decisiones, roadmap (⭐ CEO: START HERE)
├── architecture/   # Diseño técnico y decisiones de arquitectura
├── testing/        # Estrategia y guías de testing
├── deployment/     # Deployment, releases, operaciones
├── landing/        # Landing page (legacy HTML; nuevo: /landing-next/)
├── security/       # Seguridad, compliance, GDPR
├── changes/        # Code reviews y refactors importantes
├── analysis/       # Análisis de producto, estrategia
├── integrations/   # Third-party: MercadoPago, Stripe, OAuth
├── api/           # API documentation
├── legal/         # Legal, GDPR, compliance docs
├── operations/    # Setup, deployment, operaciones
├── roadmap/       # Technical roadmap y planning
└── rust-implementation/ # Rust sidecar specifics
```

### ⚡ Quick Links by Role

**👨‍💼 CEO/Founder:**
- Start: [Auditoría Ejecutiva](docs/audit/02-executive-summary.md) (5 min)
- Action: [Acciones Inmediatas](docs/audit/05-immediate-actions.md) (10 min)

**👨‍💻 Developer:**
- Start: [Architecture](docs/architecture/) (20 min)
- Build: [Local Development](docs/operations/LOCAL_DEVELOPMENT_NO_DOCKER.md)
- Test: [Testing Strategy](docs/testing/TESTING_STRATEGY.md)

**⚖️ Legal/Compliance:**
- Start: [GDPR Status](docs/legal/LEGAL_COMPLIANCE_STATUS.md) (10 min)
- Deep Dive: [RoPA](docs/legal/RoPA.md) + [DPIA](docs/legal/DPIA.md)

**📊 Product/Marketing:**
- Overview: [Component Cheatsheet](docs/analysis/00-component-cheatsheet.md)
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
├── src/              # Frontend React components
├── server/           # Backend Node.js/Express API
├── rust-sidecar/     # Rust sidecar for heavy computations
├── docs/             # Documentation (organized by category)
├── migrations/       # Database migrations
├── e2e/              # E2E tests (Playwright)
└── public/           # Static assets
```

## 🔧 Services

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS
- **Backend**: Node.js + Express + Supabase Auth
- **Sidecar**: Rust + Actix-web + Tokio
- **Database**: PostgreSQL (Supabase)
- **Storage**: Cloudflare R2
- **Payments**: Mercado Pago
- **Notifications**: SendGrid/AWS SES

## 📝 Development Guidelines

- All documentation is auto-generated from code (see `scripts/docs-generator.ts`)
- Pre-commit hooks ensure docs stay synchronized
- Use TypeScript strict mode
- Follow existing code style
- Write tests for new features
- **Desarrollo local sin Docker** para mayor velocidad
- **Docker solo para staging/producción**

## 🤝 Contributing

1. Read the [Architecture Documentation](docs/architecture/)
2. Check the [Roadmap](docs/roadmap/TODO.md)
3. Follow the [Development Guidelines](docs/guides/)
4. Use local development without Docker: `npm run local:start`
5. Submit PR with clear description

## 📄 License

MIT License
