> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Mejores Prácticas de Desarrollo - ByeBut

**Última actualización:** Agosto 2026
**Propósito:** Guía centralizada de mejores prácticas para mantener consistencia y calidad en el código.

---

## 📋 Tabla de Contenidos

1. [Estructura de Archivos](#estructura-de-archivos)
2. [Variables de Entorno](#variables-de-entorno)
3. [Testing](#testing)
4. [Commits y Git](#commits-y-git)
5. [Code Review](#code-review)
6. [Documentación](#documentación)
7. [Seguridad](#seguridad)
8. [Performance](#performance)

---

## 📁 Estructura de Archivos

### Regla General

**Todo el código debe estar organizado en directorios lógicos. No archivos sueltos en la raíz.**

### Estructura Esperada

````byebut-remix/
├── landing-next/          # Frontend Next.js
│   ├── src/
│   │   ├── app/          # Pages y routing
│   │   ├── components/   # Componentes UI
│   │   ├── lib/          # Utilidades
│   │   ├── hooks/        # Custom hooks
│   │   └── types/        # TypeScript types
│   └── package.json
├── server/               # Backend Node.js
│   ├── services/         # Lógica de negocio
│   ├── routes/           # API endpoints
│   └── index.ts
├── rust-sidecar/         # Rust sidecar
├── device-agent/         # Python device agent
├── scripts/              # Scripts organizados
│   ├── deployment/
│   ├── migrations/
│   ├── validation/
│   └── testing/
├── tests/                # Tests organizados
│   ├── integration/
│   ├── e2e/
│   └── unit/
├── docs/                 # Documentación
├── migrations/           # Database migrations
├── README.md             # Solo en raíz
├── ARCHITECTURE.md       # Solo en raíz
└── LICENSE               # Solo en raíz

```text
### Reglas Específicas

**❌ PROHIBIDO:**

- Archivos de test en la raíz (`test_*.js`, `test_*.ts`)
- Scripts sueltos en la raíz
- Documentación .md en la raíz (excepto README, ARCHITECTURE, LICENSE)
- Múltiples archivos .env sin propósito claro

**✅ PERMITIDO:**

- Tests en `tests/` o `e2e/`
- Scripts en `scripts/` organizados por categoría
- Documentación en `docs/`
- Archivos .env con propósito claro (`.env.example`, `.env.local`)

---

## 🔐 Variables de Entorno

### Regla de Oro

**Nunca commitear secrets en el repositorio.**

### Archivos .env Permitidos

```.env.example           # Template con todas las variables (commiteado)
.env.local             # Desarrollo local (gitignored)
.env.staging           # Staging (gitignored)
.env.production        # Producción (gitignored)
.env.railway           # Railway específico (gitignored)

```text
### Uso por Entorno

**Desarrollo Local:**

```bash
cp .env.example .env.local
# Editar .env.local con tus valores

```text
**Staging:**

```bash
cp .env.example .env.staging
# Editar .env.staging con valores de staging

```text
**Producción:**

```bash
# Usar variables de entorno del hosting (Vercel, Railway)
# Nunca commitear .env.production

```text
### Variables Críticas

**Secretos (NUNCA commitear):**

- `SUPABASE_SERVICE_ROLE_KEY`
- `JWT_SECRET`
- `SESSION_SECRET`
- `ENCRYPTION_KEY`
- `SENDGRID_API_KEY`
- `TWILIO_API_KEY`
- `MERCADO_PAGO_ACCESS_TOKEN`

**Públicos (pueden estar en .env.example):**

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `FRONTEND_URL`
- `BACKEND_URL`

### Validación

Antes de commitear:

```bash
# Verificar que no hay secrets en .env

npm run validate:security

# Verificar que .gitignore está correcto

git check-ignore .env

```text
---

## 🧪 Testing

### Estrategia de Testing

**Jerarquía de Tests:**

1. **Unit Tests:** Tests de funciones individuales
2. **Integration Tests:** Tests de integración entre servicios
3. **E2E Tests:** Tests de flujo completo de usuario

### Ubicación de Tests

```tests/
├── unit/              # Tests unitarios
│   ├── services/
│   └── utils/
├── integration/       # Tests de integración
│   ├── api/
│   └── database/
└── e2e/               # Tests E2E (ya existe)
    └── *.spec.ts

```text
### Reglas de Testing

**❌ PROHIBIDO:**

- Archivos de test en la raíz (`test_*.js`, `test_*.ts`)
- Tests manuales mezclados con tests automatizados
- Commitear resultados de tests (`test-results/`)

**✅ PERMITIDO:**

- Tests en `tests/` organizados por tipo
- Scripts de test manual en `tests/manual/`
- Mock data en `tests/fixtures/`

### Comandos de Testing

```bash
# Unit tests

npm run test

# Integration tests

npm run test:integration

# E2E tests

npm run test:e2e

# Coverage

npm run test:coverage

```text
### Convenciones de Nombres

**Archivos de test:**

- Unit: `*.test.ts`
- Integration: `*.integ.test.ts`
- E2E: `*.spec.ts`

**Descripciones de test:**

```typescript
describe('UserService', () => {
  describe('createUser', () => {
    it('should create a new user with valid data', () => {
      // ...
    });

    it('should throw error if email already exists', () => {
      // ...
    });
  });
});

```text
---

## 📝 Commits y Git

### Convención de Commits

Usar **Conventional Commits**:

```<type>(<scope>): <subject>

<body>

<footer>

```text
**Types permitidos:**

- `feat`: Nueva feature
- `fix`: Bug fix
- `docs`: Cambios en documentación
- `style`: Cambios de formato (código, no lógica)
- `refactor`: Refactorización
- `test`: Agregar o actualizar tests
- `chore`: Cambios en build, tools, dependencies

**Ejemplos:**

```feat(auth): add JWT token refresh mechanism

fix(api): resolve race condition in user creation

docs(readme): update installation instructions

refactor(services): extract common logic to base service

test(user): add integration tests for user service

```text
### Branching Strategy

**Branches principales:**

- `main`: Producción
- `develop`: Desarrollo

**Feature branches:**

```feat/feature-name
fix/bug-description
hotfix/critical-fix

```text
**Workflow:**

```bash
# Crear feature branch

git checkout -b feat/add-user-profile

# Hacer commits

git add .
git commit -m "feat(profile): add user profile page"

# Push y crear PR

git push origin feat/add-user-profile

```text
### Pull Request Guidelines

**Antes de crear PR:**

1. Actualizar branch con `main`
2. Ejecutar tests: `npm run test`
3. Ejecutar lint: `npm run lint`
4. Type check: `npm run type-check`

**Template de PR:**

```markdown
## Description

Breve descripción del cambio

## Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing

- [ ] Unit tests added/updated
- [ ] Integration tests added/updated
- [ ] E2E tests added/updated
- [ ] Manual testing completed

## Checklist

- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex logic
- [ ] Documentation updated
- [ ] No new warnings generated

```text
---

## 👁️ Code Review

### Criterios de Review

**Funcionalidad:**

- ¿El código hace lo que se supone?
- ¿Manja edge cases apropiadamente?
- ¿Hay tests suficientes?

**Calidad de Código:**

- ¿Es legible y mantenible?
- ¿Sigue las convenciones del proyecto?
- ¿Está bien documentado?

**Performance:**

- ¿Hay posibles problemas de performance?
- ¿Se están haciendo queries innecesarias?
- ¿Hay memory leaks potenciales?

**Seguridad:**

- ¿Hay vulnerabilidades de seguridad?
- ¿Se valida input apropiadamente?
- ¿Se manejan secrets correctamente?

### Comentarios de Review

**Constructivos:**

```markdown
**Sugerencia:** Considerar extraer esta lógica a una función separada para reutilización.

**Pregunta:** ¿Por qué usamos `any` aquí en lugar de un tipo específico?

**Issue:** Este query podría causar N+1 problem. Considerar usar JOIN.

```text
**A evitar:**

```markdown
❌ "Esto está mal"
❌ "No me gusta"
❌ "Cambiar esto"

```text
---

## 📚 Documentación

### Tipos de Documentación

**1. Código (Inline):**

```typescript
/**

 * Calculate churn probability for a user
 *

 * @param userId - User ID to calculate churn for
 * @returns Churn prediction with probability and risk level
 * @throws Error if user not found
 */
async calculateChurn(userId: string): Promise<ChurnPrediction> {
  // ...
}

```text
**2. API Documentation:**

- Endpoints documentados en `docs/api/`
- Ejemplos de request/response
- Códigos de error

**3. Arquitectura:**

- `ARCHITECTURE.md` - Arquitectura general
- `docs/architecture/` - Decisiones arquitectónicas

**4. Guías de Usuario:**

- `docs/operations/` - Guías de operación
- `docs/deployment/` - Guías de deployment

### Reglas de Documentación

**Cuándo documentar:**

- ✅ Funciones públicas
- ✅ APIs públicas
- ✅ Lógica compleja
- ✅ Decisiones arquitectónicas
- ❌ Código obvio (`return x + y` no necesita doc)

**Dónde documentar:**

- Código: JSDoc comments
- APIs: `docs/api/`
- Arquitectura: `docs/architecture/`
- Operaciones: `docs/operations/`

---

## 🔒 Seguridad

### Reglas de Seguridad

**1. Secrets:**

- Nunca commitear secrets
- Usar variables de entorno
- Rotar secrets regularmente

**2. Input Validation:**

- Validar todo input del usuario
- Usar Zod schemas
- Sanitizar datos

**3. SQL Injection:**

- Usar parameterized queries
- Nunca concatenar strings en queries

**4. XSS:**

- Escapar output en frontend
- Usar CSP headers
- Validar input

**5. Authentication:**

- Usar JWT con expiración
- Implementar refresh tokens
- Rate limiting en auth endpoints

### Security Scripts

```bash
# Validar configuración de seguridad

npm run validate:security

# Scan con Snyk

npm run security:snyk

# Health check de seguridad

npm run health:check

```text
---

## ⚡ Performance

### Reglas de Performance

**1. Database:**

- Usar índices apropiadamente
- Evitar N+1 queries
- Usar connection pooling

**2. API:**

- Implementar caching (Redis)
- Usar pagination
- Comprimir respuestas

**3. Frontend:**

- Lazy loading de componentes
- Optimizar imágenes
- Minificar bundles

**4. Code:**

- Evitar loops innecesarios
- Usar memoization cuando apropiado
- Profile antes de optimizar

### Performance Monitoring

```bash
# Health check completo

npm run health:check

# Performance tests

npm run test:load
npm run test:stress

```text
---

## 🎯 Checklist Antes de Commitear

**Código:**

- [ ] Linting pasa: `npm run lint`
- [ ] Type check pasa: `npm run type-check`
- [ ] Tests pasan: `npm run test`
- [ ] No hay console.log en producción
- [ ] No hay secrets commiteados

**Documentación:**

- [ ] Código complejo documentado
- [ ] API endpoints documentados
- [ ] Cambios breaking documentados
- [ ] README actualizado si necesario

**Seguridad:**

- [ ] Input validado
- [ ] Secrets en variables de entorno
- [ ] No vulnerabilidades obvias

**Performance:**

- [ ] No queries N+1
- [ ] No memory leaks obvios
- [ ] Caching implementado si necesario

---

## 📖 Recursos Adicionales

**Documentación del proyecto:**

- [ARCHITECTURE.md](../ARCHITECTURE.md)
- [README.md](../README.md)

**Herramientas:**

- [Conventional Commits]([https://www.conventionalcommits.org/](https://www.conventionalcommits.org/))
- [ESLint]([https://eslint.org/](https://eslint.org/))
- [Prettier]([https://prettier.io/](https://prettier.io/))
- [Vitest]([https://vitest.dev/](https://vitest.dev/))
- [Playwright]([https://playwright.dev/](https://playwright.dev/))

**Seguridad:**

- [OWASP Top 10]([https://owasp.org/www-project-top-ten/](https://owasp.org/www-project-top-ten/))
- [Snyk]([https://snyk.io/](https://snyk.io/))

---

**Última revisión:** Agosto 2026
**Mantenedor:** Equipo de Desarrollo ByeBut
````
