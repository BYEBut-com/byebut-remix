# Contributing to ByeBut Remix

Thank you for your interest in contributing to ByeBut Remix! This guide will help you get started and understand our development practices.

## 📋 Table of Contents

- [Quick Start](#quick-start)
- [Project Structure](#project-structure)
- [Development Setup](#development-setup)
- [Code Conventions](#code-conventions)
- [Testing](#testing)
- [Branch Strategy](#branch-strategy)
- [Pull Request Process](#pull-request-process)
- [Production vs Experimental](#production-vs-experimental)
- [Documentation](#documentation)
- [Security](#security)

## 🚀 Quick Start

### Prerequisites

- **Node.js** 20+ (for frontend and backend)
- **Rust** (for sidecar - optional for frontend-only work)
- **Python** 3.9+ (for device agent - optional)
- **Go** 1.21+ (for Carbon Engine - optional)
- **PostgreSQL** 15+ (or Supabase account)

### Clone and Setup

```bash
# Clone the repository
git clone https://github.com/your-org/byebut-remix.git
cd byebut-remix

# Install dependencies
npm install

# Copy environment files
cp .env.example .env
cp server/.env.example server/.env
cp rust-sidecar/.env.example rust-sidecar/.env

# Edit environment files with your configuration
# ⚠️ NEVER commit real credentials to version control
```

### Start Development

**Automated (recommended):**
```bash
# Windows
npm run local:start:win

# Linux/macOS
npm run local:start
```

**Manual (individual services):**
```bash
# Terminal 1: Frontend (Next.js)
npm run dev

# Terminal 2: Backend (Node.js/Express)
npm run dev:server

# Terminal 3: Rust Sidecar (optional)
npm run local:rust
```

## 📁 Project Structure

ByeBut Remix is a **monorepo** with clear separation of concerns:

```
byebut-remix/
├── landing-next/          # Frontend (Next.js 16 + React 19)
│   ├── src/app/          # App Router pages
│   ├── src/components/   # React components
│   ├── src/lib/          # Utilities and API clients
│   └── src/hooks/        # Custom React hooks
├── server/               # Backend API (Node.js + Express)
│   ├── services/         # Business logic (modularized)
│   ├── routes/           # API endpoints
│   ├── middleware/       # Express middleware
│   └── scripts/         # Utility scripts
├── rust-sidecar/         # Heavy computation (Rust + Actix-web)
│   ├── src/agent_interface/  # Device agent interface
│   ├── src/swarm/            # Swarm AI logic
│   └── src/autonomous/       # Autonomous agents
├── go-backend/            # Carbon Engine (Go) 🌍
│   ├── cmd/               # Application entry points
│   ├── internal/          # Internal packages
│   └── pkg/               # Public libraries
├── device-agent/         # Device enforcement (Python)
│   ├── main.py           # Entry point
│   ├── windows_enforcement.py
│   └── installer/        # MSI installer
├── migrations/           # Database migrations (SQL)
├── docs/                 # Documentation (organized by category)
├── e2e/                  # E2E tests (Playwright)
└── ARCHITECTURE.md       # Architecture documentation
```

### Key Directories

- **`landing-next/`**: ALL frontend code lives here. NO React code in `src/` (deleted).
- **`server/`**: Backend API with modularized services (e.g., `server/services/mercadoPago/`).
- **`rust-sidecar/`**: Optional sidecar for AI/ML computations.
- **`go-backend/`**: Carbon Engine for ESG scoring and carbon calculations.
- **`device-agent/`**: Windows enforcement agent (experimental).
- **`docs/`**: Documentation organized by category (architecture, security, deployment, etc.).

## 🔧 Development Setup

### Frontend (Next.js)

```bash
cd landing-next
npm run dev          # Development server on port 3000
npm run build        # Production build
npm run lint         # ESLint
npm run type-check   # TypeScript type checking
```

### Backend (Node.js)

```bash
npm run dev:server   # Development server on port 3002
npm run test         # Run unit tests (Vitest)
npm run test:e2e     # Run E2E tests (Playwright)
npm run lint         # ESLint
```

### Rust Sidecar

```bash
cd rust-sidecar
cargo run            # Development server on port 8080
cargo test           # Run tests
cargo build --release # Production build
```

### Go Backend

```bash
cd go-backend
go run main.go       # Development server on port 8081
go test ./...        # Run tests
go build -o byebut-go # Production build
```

### Device Agent

```bash
cd device-agent
python main.py        # Development
python -m PyInstaller main.py # Build EXE
```

## 📝 Code Conventions

### TypeScript/JavaScript

- **Strict mode**: Enabled in `tsconfig.json`
- **No `any`**: Use explicit types
- **Interfaces**: For data shapes
- **Types**: For unions and primitives
- **Naming**:
  - Components: PascalCase (`UserProfile.tsx`)
  - Functions: camelCase (`getUserData`)
  - Constants: UPPER_SNAKE_CASE (`API_BASE_URL`)
  - Files: kebab-case (`user-profile.tsx`)

### Rust

- **Style**: `cargo fmt` (use `rustfmt`)
- **Lints**: `cargo clippy` (use `clippy`)
- **Error handling**: Use `Result<T, E>` and `?` operator
- **Naming**: snake_case for functions and variables

### Go

- **Style**: `go fmt` (standard formatting)
- **Lints**: `golangci-lint`
- **Error handling**: Explicit error checking
- **Naming**: PascalCase for exported, camelCase for private

### Python

- **Style**: PEP 8 (use `black` formatter)
- **Lints**: `flake8` or `pylint`
- **Type hints**: Use `typing` module
- **Docstrings**: Google style or NumPy style

## 🧪 Testing

### Frontend

```bash
cd landing-next
npm run test:unit     # Vitest unit tests
npm run test:e2e      # Playwright E2E tests
npm run test:coverage # Coverage report
```

### Backend

```bash
npm run test                    # Vitest unit tests
npm run test:mercadopago        # Mercado Pago integration tests
npm run test:new-services       # New services tests
npm run test:coverage           # Coverage report
```

### Rust

```bash
cd rust-sidecar
cargo test
cargo test --release
```

### Go

```bash
cd go-backend
go test ./...
go test -race ./...
go test -cover ./...
```

### Performance Testing

```bash
npm run test:load     # k6 load test
npm run test:stress   # k6 stress test
npm run test:spike    # k6 spike test
npm run test:soak     # k6 soak test
```

## 🌿 Branch Strategy

We use a simplified Git flow:

- **`main`**: Production-ready code (always deployable)
- **`develop`**: Integration branch for features
- **`feature/*`**: Feature branches (e.g., `feature/mercado-pago-webhooks`)
- **`fix/*`**: Bug fixes (e.g., `fix/auth-login-error`)
- **`hotfix/*`**: Emergency production fixes

### Branch Naming

- Features: `feature/description`
- Fixes: `fix/description`
- Hotfixes: `hotfix/description`
- Refactors: `refactor/description`

## 🔄 Pull Request Process

### Before Submitting

1. **Update documentation** if needed
2. **Run tests**: `npm run test && npm run lint`
3. **Type check**: `npm run type-check`
4. **Update CHANGELOG.md** with your changes
5. **Rebase** on latest `main` or `develop`

### PR Description Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
- [ ] Unit tests pass
- [ ] E2E tests pass
- [ ] Manual testing completed

## Checklist
- [ ] Code follows project conventions
- [ ] Documentation updated
- [ ] No new warnings generated
- [ ] CHANGELOG.md updated
```

### Review Process

1. **Automated checks**: CI/CD runs tests and linting
2. **Code review**: At least one approval required
3. **Merge**: Squash merge to `develop` or `main`

## 🎯 Production vs Experimental

### Production (Stable)

- **Frontend**: `landing-next/` (Next.js 16)
- **Backend**: `server/` (Node.js + Express)
- **Database**: Supabase (PostgreSQL)
- **Payment**: Mercado Pago (modularized in `server/services/mercadoPago/`)
- **Auth**: Supabase Auth
- **Deployment**: Vercel (frontend), Railway (backend)

### Experimental (In Development)

- **Device Agents**: `device-agent/` (Python enforcement)
- **Rust Sidecar**: `rust-sidecar/` (Swarm AI)
- **Go Backend**: `go-backend/` (Carbon Engine)
- **Multi-region**: Geo-routing (in development)

**Note**: Experimental features may change or be removed. Use with caution in production.

## 📚 Documentation

### Where to Document

- **Architecture decisions**: `docs/architecture/` or `ARCHITECTURE.md`
- **API documentation**: `docs/api/`
- **Deployment guides**: `docs/deployment/`
- **Security**: `docs/security/`
- **Integration guides**: `docs/integrations/` (e.g., Mercado Pago)
- **Roadmap**: `docs/roadmap/`

### Documentation Standards

- Use clear, concise language
- Include code examples
- Update diagrams when architecture changes
- Keep docs in sync with code
- Use Markdown with proper formatting

### Key Documentation Files

- **`ARCHITECTURE.md`**: Overall system architecture
- **`README.md`**: Project overview and quick start
- **`docs/BEST_PRACTICES.md`**: Development guidelines
- **`docs/MERCADOPAGO_GUIDE.md`**: Mercado Pago integration (consolidated)
- **`CHANGELOG.md`**: Version history

## 🔒 Security

### Rules

- **NEVER commit**:
  - `.env` files with real credentials
  - API keys, tokens, or secrets
  - Passwords or certificates
  - Personal data

- **ALWAYS use**:
  - Environment variables for secrets
  - Railway/Vercel secrets for production
  - `.env.example` for template (no real values)

### Environment Variables

**Backend (.env):**
```env
# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Mercado Pago
MERCADOPAGO_ACCESS_TOKEN=your_access_token
MERCADOPAGO_PUBLIC_KEY=your_public_key
MERCADOPAGO_WEBHOOK_SECRET=your_webhook_secret
```

**Frontend (landing-next/.env.local):**
```env
# Backend URL
BACKEND_URL=http://localhost:3002

# Public keys only (SAFE)
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=your_public_key
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
```

### Security Best Practices

- Use parameterized queries (SQL injection prevention)
- Validate all inputs (Zod schemas)
- Implement rate limiting
- Use HTTPS in production
- Enable CORS properly
- Keep dependencies updated (`npm audit`)
- Run security scans (`npm run security:snyk`)

## 🐛 Troubleshooting

### Common Issues

**Port already in use:**
```bash
npm run clean:ports  # Kill processes on ports 3000, 3002, 8080
```

**TypeScript errors:**
```bash
npm run type-check  # Check for type errors
```

**Test failures:**
```bash
npm run test:ui  # Run tests with UI for debugging
```

**Environment variables not loading:**
- Verify `.env` file exists
- Check variable names match exactly
- Restart server after changing `.env`

## 📞 Getting Help

- **Documentation**: Check `docs/` directory
- **Architecture**: Read `ARCHITECTURE.md`
- **Issues**: Open a GitHub issue
- **Discussions**: Use GitHub Discussions for questions

## 🤝 Code of Conduct

- Be respectful and inclusive
- Provide constructive feedback
- Focus on what is best for the community
- Show empathy towards other community members

---

**Happy contributing! 🚀**
