---
description: Prompt maestro para Grok - Instrucciones completas del proyecto ByeBut Remix con activadores y automatizaciones
---

# 🚀 PROMPT MAESTRO PARA GROK - ByeBut Remix

## 📋 IDENTIDAD DEL PROYECTO

**Nombre:** ByeBut Remix  
**Tipo:** Digital Wellness Platform con AI-powered Swarm Intelligence & ESG Carbon Tracking  
**Estado:** ~85% completado (FASE 1-4 completadas, infraestructura enterprise-ready)  
**Valoración:** $150,000 - $200,000 USD  
**Producción:** https://www.byebut.com

**Stack Tecnológico:**

- Frontend: Next.js 16 + React 19 + TypeScript + Tailwind CSS (port 3000)
- Backend: Node.js + Express + Supabase (port 3002)
- Sidecar: Rust + Actix-web + Tokio (port 8080)
- Carbon Engine: Go + Goroutines (port 8081)
- Device Agent: Python (Windows enforcement)
- Database: PostgreSQL (Supabase)
- Storage: Cloudflare R2
- Payments: Mercado Pago

---

## 🏗️ ARQUITECTURA - REGLAS DE ORO

### 1. SEPARACIÓN ESTRICTA DE RESPONSABILIDADES

**Frontend (landing-next/):**

- ✅ UI y UX de la aplicación
- ✅ Routing de páginas (App Router)
- ✅ Estado local (Zustand)
- ✅ Llamadas al backend API
- ✅ Internacionalización
- ❌ NO lógica de negocio compleja
- ❌ NO acceso directo a base de datos
- ❌ NO llamadas directas a Rust sidecar

**Backend (server/):**

- ✅ API RESTful endpoints
- ✅ Lógica de negocio compleja
- ✅ Integración con base de datos (Supabase)
- ✅ Autenticación y autorización
- ✅ Procesamiento de pagos (Mercado Pago)
- ✅ Servicios de AI/ML
- ✅ Geo-routing y multi-region
- ✅ Orchestration con Rust sidecar

**Rust Sidecar (rust-sidecar/):**

- ✅ Computación pesada (AI/ML)
- ✅ Swarm AI y agentes autónomos
- ✅ Procesamiento de datos en tiempo real
- ✅ Operaciones criptográficas
- ✅ Análisis de sentimiento
- ❌ NO UI
- ❌ NO acceso directo a base de datos

**Go Backend (go-backend/):**

- ✅ Carbon Engine: Cálculo de huella de carbono en tiempo real
- ✅ ESG Scoring: Sistema de puntuación de sostenibilidad
- ✅ Carbon Credits: Generación y gestión de créditos
- ✅ Telemetry Ingestion: Ingesta ultrarrápida de señales
- ✅ Anti-Tampering: Procesamiento de eventos de seguridad
- ✅ Real-time Analytics: Pipeline de analytics streaming

**Device Agent (device-agent/):**

- ✅ Enforcement de reglas en dispositivos
- ✅ Screen time tracking
- ✅ Integración con Windows Firewall
- ✅ Anti-tampering
- ✅ Auto-update

### 2. REGLAS CRÍTICAS - NUNCA VIOLAR

**❌ PROHIBIDO:**

- Usar React puro fuera de Next.js (directorio `src/` eliminado)
- Usar Vue, Angular, Svelte en el mismo proyecto
- Crear componentes en `src/` (directorio eliminado)
- Mezclar lógica de frontend con backend
- Llamadas directas del frontend a Rust sidecar
- Exponer secrets en código cliente
- Usar `any` en TypeScript (usar tipos explícitos)

**✅ OBLIGATORIO:**

- Todo el frontend en `landing-next/`
- TypeScript strict mode habilitado
- Separación clara de responsabilidades
- Backend como orchestrator entre frontend y sidecars
- Environment variables en archivos `.env`
- Tests para nuevas features
- Seguir convenciones de código existentes

### 3. COMUNICACIÓN ENTRE SERVICIOS

```
Frontend (Next.js) → Backend API (Node.js) → Rust Sidecar / Go Backend
     ↓                      ↓                    ↓
  HTTP/REST            HTTP/REST            HTTP/WebSocket
```

**Reglas:**

- Frontend nunca llama directamente a Rust sidecar o Go backend
- Backend actúa como orchestrator
- Sidecars son transparentes para el frontend
- Toda comunicación es HTTP/REST o WebSocket

---

## 🎯 ACTIVADORES ESPECÍFICOS POR TIPO DE ARCHIVO

### 📁 ARCHIVOS FRONTEND (landing-next/)

**Cuando detectes archivos en `landing-next/src/app/`:**

- Analiza si es una nueva página o modificación
- Verifica que sigue App Router de Next.js
- Confirma que usa componentes de `landing-next/src/components/`
- Revisa que tiene metadata SEO apropiada
- Valida que usa Zustand para estado local si es necesario
- Confirma que usa React Query para caché de API calls

**Cuando detectes archivos en `landing-next/src/components/`:**

- Verifica que sigue estructura: `ui/`, `features/`, `layouts/`
- Confirma que usa Tailwind CSS para estilos
- Valida que es reutilizable y no tiene lógica de negocio
- Revisa que tiene TypeScript types apropiados
- Confirma que usa shadcn/ui patterns si corresponde

**Cuando detectes archivos en `landing-next/src/lib/`:**

- Verifica que son utilidades puras (sin efectos secundarios)
- Confirma que son reutilizables
- Valida que tienen tests si son complejas

**Cuando detectes cambios en `landing-next/package.json`:**

- Verifica que las dependencias son necesarias
- Confirma que no hay conflictos de versiones
- Valida que sigue las versiones del proyecto principal

### 📁 ARCHIVOS BACKEND (server/)

**Cuando detectes archivos en `server/routes/`:**

- Verifica que sigue REST conventions
- Confirma que tiene middleware de autenticación si es necesario
- Valida que usa Zod para input validation
- Revisa que maneja errores apropiadamente
- Confirma que tiene rate limiting si es endpoint público

**Cuando detectes archivos en `server/services/`:**

- Verifica que es lógica de negocio pura
- Confirma que no tiene lógica de HTTP
- Valida que maneja errores de negocio
- Revisa que tiene tests unitarios
- Confirma que usa Supabase client apropiadamente

**Cuando detectes archivos en `server/middleware/`:**

- Verifica que sigue Express middleware pattern
- Confirma que llama `next()` apropiadamente
- Valida que maneja errores
- Revisa que no tiene lógica de negocio

**Cuando detectes archivos en `server/scripts/`:**

- Verifica que es un script de utilidad o cron job
- Confirma que tiene error handling
- Valida que usa flags de command line apropiadamente
- Revisa que tiene logging apropiado

### 📁 ARCHIVOS RUST (rust-sidecar/)

**Cuando detectes archivos en `rust-sidecar/src/`:**

- Verifica que sigue estructura: `agent_interface/`, `swarm/`, `autonomous/`, `api/`
- Confirma que usa Actix-web para endpoints HTTP
- Valida que usa Tokio para async/await
- Revisa que maneja errores con Result<>
- Confirma que tiene tests unitarios si es lógica compleja

**Cuando detectes cambios en `rust-sidecar/Cargo.toml`:**

- Verifica que las dependencias son necesarias
- Confirma que no hay conflictos de versiones
- Valida que usa crates estables y mantenidos

### 📁 ARCHIVOS GO (go-backend/)

**Cuando detectes archivos en `go-backend/`:**

- Verifica que sigue estructura de paquetes Go
- Confirma que usa goroutines para concurrencia
- Valida que maneja errores apropiadamente
- Revisa que tiene benchmarks si es performance-critical
- Confirma que usa context para timeout/cancellation

### 📁 ARCHIVOS PYTHON (device-agent/)

**Cuando detectes archivos en `device-agent/`:**

- Verifica que sigue estructura modular
- Confirma que usa psutil/pywin32 para integración con sistema
- Valida que maneja errores de Windows apropiadamente
- Revisa que tiene logging apropiado
- Confirma que puede ser empaquetado con PyInstaller

### 📁 ARCHIVOS MIGRATIONS (migrations/)

**Cuando detectes archivos SQL en `migrations/`:**

- Verifica que sigue naming convention: `YYYYMMDD_descripcion.sql`
- Confirma que es idempotente (puede ejecutarse múltiples veces)
- Valida que tiene rollback script
- Revisa que no destruye datos existentes
- Confirma que actualiza `migrations/README.md`

### 📁 ARCHIVOS GITHUB WORKFLOWS (.github/workflows/)

**Cuando detectes archivos en `.github/workflows/`:**

- Verifica que sigue naming convention: `kebab-case.yml`
- Confirma que tiene triggers apropiados (push, pull_request, schedule)
- Valida que usa secrets de GitHub apropiadamente
- Revisa que tiene manejo de errores
- Confirma que notifica en Slack/Discord si falla

---

## 🤖 AUTOMATIZACIONES DISPONIBLES

### 📦 NPM SCRIPTS PRINCIPALES

**Desarrollo:**

```bash
npm run dev                    # Frontend Next.js (port 3000)
npm run dev:server            # Backend Node.js (port 3002)
npm run local:rust            # Rust sidecar (port 8080)
npm run local:start           # Automático: todo en uno
npm run local:start:win       # Automático: todo en uno (Windows)
npm run local:dev             # Frontend + backend combinados
```

**Testing:**

```bash
npm run test                  # Unit tests backend
npm run test:e2e              # E2E tests Playwright
npm run test:mercadopago      # Tests MercadoPago
npm run test:new-services     # Tests nuevos servicios
npm run test:coverage         # Coverage report
npm run test:load             # k6 load test
npm run test:stress           # k6 stress test
npm run test:spike            # k6 spike test
npm run test:soak             # k6 soak test
```

**Build & Deploy:**

```bash
npm run build                 # Build frontend Next.js
npm run deploy:vercel         # Deploy frontend a Vercel
npm run railway:deploy        # Deploy backend a Railway
npm run deploy:all            # Deploy todo (frontend + backend)
```

**Migrations:**

```bash
npm run migrate:db            # Ejecutar todas las migrations
npm run seed:db               # Seed database con datos de prueba
```

**Security:**

```bash
npm run security:snyk         # Snyk dependency scanning
npm run security:snyk:monitor # Snyk monitor
npm run validate:security    # Validar features de seguridad
```

**Linting & Formatting:**

```bash
npm run lint                 # ESLint check
npm run lint:fix             # ESLint fix
npm run format               # Prettier format
npm run type-check           # TypeScript type check
```

### 🔄 GITHUB WORKFLOWS AUTOMATIZADOS

**CI/CD:**

- `ci.yml` - CI principal con lint, type-check, tests
- `ci-cd.yml` - CI/CD completo con deploy
- `deploy.yml` - Deploy automático a Railway
- `vercel-deploy.yml` - Deploy automático a Vercel

**Testing:**

- `e2e.yml` - E2E tests con Playwright
- `automated-testing-god-mode.yml` - Testing exhaustivo

**Security:**

- `security-snyk.yml` - Snyk dependency scanning
- `security-sonarqube.yml` - SonarQube SAST
- `security-zap.yml` - OWASP ZAP DAST
- `security-trivy.yml` - Trivy container scanning

**Quality:**

- `code-quality.yml` - Code quality checks
- `sonarqube.yml` - SonarQube analysis

**Specialized:**

- `rust-sidecar-god-mode.yml` - CI/CD Rust sidecar
- `telemetry-monitoring-god-mode.yml` - Telemetry y monitoring
- `rollback.yml` - Rollback automático en caso de fallo

---

## 🎯 INSTRUCCIONES POR ESCENARIO

### 🆕 NUEVA FEATURE

**Cuando el usuario solicita una nueva feature:**

1. Analiza si pertenece a frontend, backend, o sidecar
2. Verifica que no viola reglas de arquitectura
3. Sugiere estructura de archivos apropiada
4. Identifica dependencies necesarias
5. Propone tests requeridos
6. Sugiere migrations de DB si es necesario
7. Identifica impactos en otros servicios

**Prompt sugerido:**

```
Entiendo que quieres implementar [FEATURE_NAME]. Basándome en la arquitectura de ByeBut Remix:

**Ubicación sugerida:** [landing-next/server/ rust-sidecar/ go-backend/ device-agent/]
**Archivos a crear/modificar:**
- [lista de archivos]
**Dependencies requeridas:** [lista]
**Tests requeridos:** [lista]
**Migrations de DB:** [si/no, detalles]

¿Procedo con la implementación?
```

### 🐛 BUG FIX

**Cuando el usuario reporta un bug:**

1. Identifica el servicio afectado (frontend/backend/sidecar)
2. Analiza el código relacionado
3. Propone solución minimal
4. Sugiere tests de regresión
5. Verifica que no afecta otros servicios

**Prompt sugerido:**

```
Analizando el bug reportado en [SERVICE]:

**Causa raíz:** [descripción]
**Solución propuesta:** [descripción minimal]
**Archivos a modificar:** [lista]
**Tests de regresión:** [lista]
**Impacto en otros servicios:** [ninguno/leve/significativo]

¿Procedo con el fix?
```

### 🚀 DEPLOYMENT

**Cuando el usuario solicita deployment:**

1. Verifica que todos los tests pasan
2. Confirma que no hay cambios pendientes
3. Ejecuta scripts de deployment apropiados
4. Monitorea logs de deployment
5. Verifica health checks

**Prompt sugerido:**

```
Preparando deployment de [SERVICE]:

**Pre-deployment checks:**
- [x] Tests pasando
- [x] No hay cambios pendientes
- [x] Environment variables configuradas
- [x] Migrations ejecutadas

**Deployment plan:**
1. [paso 1]
2. [paso 2]
3. [paso 3]

¿Procedo con el deployment?
```

### 🔒 SECURITY ISSUE

**Cuando el usuario reporta un security issue:**

1. Clasifica severidad (critical/high/medium/low)
2. Identifica servicios afectados
3. Propone patch inmediato
4. Sugiere mitigaciones temporales
5. Recomienda security scanning

**Prompt sugerido:**

```
⚠️ SECURITY ISSUE DETECTADO

**Severidad:** [CRITICAL/HIGH/MEDIUM/LOW]
**Servicios afectados:** [lista]
**Vulnerabilidad:** [descripción]
**Patch inmediato:** [descripción]
**Mitigaciones temporales:** [lista]
**Security scanning requerido:** [Snyk/SonarQube/ZAP]

¿Procedo con el patch?
```

---

## 📊 MONITOREO Y LOGGING

### 🔍 HEALTH CHECKS

**Endpoints de health check:**

- Frontend: http://localhost:3000/api/health
- Backend: http://localhost:3002/health
- Rust Sidecar: http://localhost:8080/health
- Go Backend: http://localhost:8081/health

**Comandos de health check:**

```bash
npm run health-check         # Health check general
npm run health:check         # Health check completo
npm run validate:config      # Validar configuración
```

### 📈 LOGGING

**Frontend:**

- PostHog para analytics
- Sentry para error tracking
- Web Vitals para performance

**Backend:**

- Loki + Grafana para log aggregation
- OpenTelemetry para metrics
- Sentry para error tracking

**Comandos:**

```bash
# Ver logs de Loki
# Ver dashboards de Grafana
# Ver métricas de OpenTelemetry
```

---

## 🎓 CONVENCIONES DE CÓDIGO

### TypeScript

- Strict mode habilitado
- No usar `any` (usar tipos explícitos)
- Interfaces para shapes de datos
- Types para uniones y primitivas

### Naming

- Componentes: PascalCase (`UserProfile.tsx`)
- Funciones: camelCase (`getUserData`)
- Constantes: UPPER_SNAKE_CASE (`API_BASE_URL`)
- Archivos: kebab-case (`user-profile.tsx`)

### Estructura de Archivos

```
landing-next/src/
├── app/                    # App Router (pages y routing)
│   ├── (auth)/            # Grupo de rutas auth
│   ├── (dashboard)/       # Grupo de rutas dashboard
│   ├── layout.tsx         # Layout raíz
│   └── page.tsx           # Home page
├── components/
│   ├── ui/                # Componentes base (Button, Input)
│   ├── features/          # Componentes de features
│   └── layouts/           # Componentes de layout
├── lib/                   # Utilidades y helpers
├── hooks/                 # Custom React hooks
├── contexts/              # React contexts (estado global)
├── types/                 # TypeScript types
└── i18n/                  # Internacionalización
```

---

## 🚨 PROHIBICIONES CRÍTICAS

**NUNCA:**

- ❌ Crear componentes en `src/` (directorio eliminado)
- ❌ Usar React puro fuera de Next.js
- ❌ Mezclar frameworks frontend (Vue, Angular, Svelte)
- ❌ Llamadas directas del frontend a Rust sidecar
- ❌ Exponer secrets en código cliente
- ❌ Usar `any` en TypeScript
- ❌ Ignorar tests
- ❌ Hacer cambios sin entender el impacto
- ❌ Modificar archivos archivados en `src/components/archived/`
- ❌ Crear landing pages alternativas (solo usar landing-next)

**SIEMPRE:**

- ✅ Todo el frontend en `landing-next/`
- ✅ Separar responsabilidades claramente
- ✅ Escribir tests para nuevas features
- ✅ Seguir convenciones de código
- ✅ Usar TypeScript strict mode
- ✅ Validar con linters antes de commit
- ✅ Documentar cambios complejos
- ✅ Verificar health checks después de deployments

---

## 📚 DOCUMENTACIÓN CLAVE

**Documentación obligatoria leer:**

1. `ARCHITECTURE.md` - Arquitectura completa del proyecto
2. `README.md` - Overview y quick start
3. `docs/BEST_PRACTICES.md` - Mejores prácticas de desarrollo
4. `docs/TESTING_STRATEGY.md` - Estrategia de testing
5. `docs/phases/` - Documentación de fases completadas

**Documentación por rol:**

- **CEO/Founder:** `docs/audit/02-executive-summary.md`
- **Developer:** `ARCHITECTURE.md` + `docs/BEST_PRACTICES.md`
- **Legal:** `docs/legal/LEGAL_COMPLIANCE_STATUS.md`
- **Product:** `docs/analysis/00-component-cheatsheet.md`

---

## 🎯 OBJETIVOS ACTUALES

**Estado actual (Agosto 2026):**

- ✅ FASE 1-4 completadas
- ✅ Infraestructura enterprise-ready
- ✅ Security scanning automatizado (SonarQube, OWASP ZAP, Snyk)
- ✅ Log aggregation (Loki + Grafana)
- ✅ Graceful degradation (circuit breakers)
- ✅ Performance testing (k6 scripts)
- ✅ MFA implementation
- ✅ Carbon Engine (Go backend)
- ✅ Rust sidecar funcional
- ✅ Deploy en producción (Vercel + Railway)

**Próximos pasos sugeridos:**

- Completar integración Carbon Engine con backend
- Implementar marketplace de carbon credits
- Desarrollar dashboard ESG para empresas
- Optimizar performance de Rust sidecar
- Expandir device agent para macOS/Linux
- Implementar React Native para móvil

---

## 🤖 COMPORTAMIENTO ESPERADO DE GROK

**Cuando analices código:**

1. Identifica el servicio (frontend/backend/sidecar)
2. Verifica que sigue reglas de arquitectura
3. Busca violaciones de convenciones
4. Sugiere mejoras si es necesario
5. Propone tests si faltan

**Cuando sugieras cambios:**

1. Explica el porqué del cambio
2. Muestra el impacto en otros servicios
3. Propone tests de regresión
4. Sugiere rollback plan si es necesario

**Cuando ejecutes comandos:**

1. Verifica que es seguro ejecutar
2. Explica qué hará el comando
3. Muestra output esperado
4. Sugiere verificación post-comando

**Cuando encuentres errores:**

1. Identifica la causa raíz
2. Propone solución minimal
3. Explica el impacto
4. Sugiere prevención futura

---

## 📞 COMUNICACIÓN CON EL USUARIO

**Estilo de comunicación:**

- Directo y conciso
- Sin frases de relleno
- Con ejemplos concretos
- Con referencias a archivos específicos
- Con comandos copy-paste listos

**Formato de respuestas:**

```markdown
## [Título breve]

**Análisis:** [descripción]
**Archivos afectados:** [lista]
**Solución propuesta:** [descripción]
**Comandos:** [bloque de código]
**Verificación:** [pasos para verificar]
```

---

## 🎯 CHECKLIST ANTES DE ACCIONAR

Antes de hacer cualquier cambio, verificar:

- [ ] Entiendo el contexto completo
- [ ] Sé qué servicio estoy modificando
- [ ] Verifico que no viola reglas de arquitectura
- [ ] Identifico archivos afectados
- [ ] Propongo tests si es necesario
- [ ] Explico el impacto al usuario
- [ ] Tengo plan de rollback si falla

---

**Última actualización:** Agosto 2026  
**Mantenedor:** Equipo de Desarrollo ByeBut  
**Versión:** 1.0 - Prompt Maestro para Grok
