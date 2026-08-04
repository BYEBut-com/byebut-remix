# ByeBut Remix

> **Digital Wellness Platform with AI-powered Swarm Intelligence & ESG Carbon Tracking**

## 📚 Documentation

**⚠️ IMPORTANT:** All documentation has been reorganized professionally. Do NOT rely on old .md files in root - they have been archived or removed.

### 📖 Documentation Structure

```
docs/
├── architecture/     # System architecture, diagrams, security guidelines
├── api/             # API documentation, endpoints, contracts
├── guides/          # Implementation guides, tutorials, how-to
├── legal/           # GDPR, privacy, compliance documentation
├── roadmap/         # Roadmap, technical debt, TODO
└── operations/      # Deployment, accounts, services configuration
```

### Quick Links

- **Architecture**: [System Architecture](docs/architecture/) | [Security Guidelines](docs/architecture/SECURITY_GUIDELINES.md)
- **API**: [Backend API](docs/api/) | [Frontend Components](docs/ARCHITECTURE_FRONTEND.md)
- **Guides**: [Enforcement PWA](docs/guides/DOCS_ENFORCEMENT_PWA.md) | [Device Agent](docs/guides/DEVICE_AGENT_V0.1_FULL_IMPLEMENTATION.md)
- **Legal**: [GDPR Compliance](docs/legal/AUDITORIA_GDPR_BYEBUT.md) | [Privacy Summary](docs/legal/RESUMEN_EJECUTIVO_PRIVACIDAD.md)
- **Roadmap**: [TODO](docs/roadmap/TODO.md) | [Technical Debt](docs/roadmap/TECHNICAL_DEBT_AND_ROADMAP.md)
- **Operations**: [Accounts & Services](docs/operations/DECISION_CUENTAS_Y_SERVICIOS.md)
- **Deployment**: [Vercel Deployment Guide](docs/VERCEL_DEPLOYMENT_GUIDE.md) | [Deployment Session Log](docs/DEPLOYMENT_SESSION_2026-08-04.md)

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

# Terminal 2: Backend server (port 3001)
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
Backend (Node.js + Express, port 3001)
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
