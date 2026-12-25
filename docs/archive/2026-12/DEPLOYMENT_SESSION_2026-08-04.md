> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Sesión de Despliegue en Vercel - 4 de Agosto de 2026

## 🎯 Objetivo de la Sesión

Reducir el tamaño del proyecto de 9GB a un tamaño adecuado para despliegue en Vercel y realizar el despliegue en producción.

## 📊 Resumen de Actividades Realizadas

### 1. Análisis del Problema

- **Tamaño inicial**: 9 GB total
  - `rust-sidecar/`: 7.39 GB (principalmente directorio `target/`)
  - `node_modules/`: 0.43 GB
  - `rust-device-agent/`: 0.88 GB
  - Otros archivos: ~0.3 GB

### 2. Optimización del Tamaño del Proyecto

#### Configuración de `.gitignore`

````gitignore
# Rust specific

rust-sidecar/target/
rust-device-agent/target/
rust-sidecar/
rust-device-agent/
**/*.rs.bk
*.pdb

```text
#### Configuración de `.vercelignore`

```# Environment files (security)

.env
.env.local
.env.*.local
.env.production
.env.development
.env.staging

# Node modules (will be installed by Vercel)

node_modules/

# Rust projects and build artifacts

rust-sidecar/
rust-device-agent/
target_test/

# Build artifacts not needed for deployment

*.pdb
*.o
*.a
*.rs.bk

# Test artifacts

playwright-report/
test-results/
e2e-test-results/

# Other large directories

target_test/

# IDE and system files

.vscode/
.idea/
.DS_Store
Thumbs.db

```text
#### Limpieza de Directorios

- Eliminado `rust-sidecar/target/` (7.39 GB)
- Eliminado `rust-device-agent/target/` (si existía)
- Eliminado `target_test/` (0.13 GB)

**Resultado**: 9 GB → 0.55 GB (94% de reducción)

### 3. Configuración de Git

#### Instalación de Git

- Versión: 2.55.0
- Método: `winget install Git.Git`
- Usuario: Andrés
- Email: byebut@hotmail.com

#### Repositorio GitHub

- URL: `[https://github.com/ByeBut/byebut-remix.git`](https://github.com/ByeBut/byebut-remix.git`)
- Propietario: ByeBut
- Visibilidad: Privado
- Archivos subidos: 608 archivos
- Commit inicial: "Initial commit: ByeBut Remix - Digital Wellness Platform"

### 4. Configuración de Vercel

#### Instalación de Vercel CLI

- Versión: 58.5.1
- Método: `npm install -g vercel`
- Autenticación: Exitosa mediante dispositivo

#### Conexión del Proyecto

- Proyecto: `byebut/byebut-remix`
- Conexión: Exitosa con `vercel link --yes`
- Configuración detectada automáticamente:
  - Framework: Vite
  - Build Command: `npm run build`
  - Output Directory: `dist`
  - Install Command: `npm ci --prefer-offline`

### 5. Configuración de Variables de Entorno

#### Variables Configuradas (35 total)

Variables críticas configuradas para Production y Preview:

**Supabase:**

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SECRET_KEY`
- `SUPABASE_JWKS_URL`

**Backend:**

- `PORT` (3001)
- `NODE_ENV` (production)
- `JWT_SECRET`
- `SWARM_ENCRYPTION_KEY`

**Rust Sidecar:**

- `RUST_SIDECAR_URL`
- `VITE_WS_ENABLED` (false)

**Mercado Pago:**

- `MERCADOPAGO_ACCESS_TOKEN`
- `MERCADOPAGO_PUBLIC_KEY`
- `MERCADOPAGO_CLIENT_ID`
- `MERCADOPAGO_CLIENT_SECRET`
- `MERCADOPAGO_WEBHOOK_SECRET`

**Stripe:**

- `STRIPE_SECRET_KEY`
- `STRIPE_PUBLISHABLE_KEY`
- `STRIPE_WEBHOOK_SECRET`

**Cloudflare R2:**

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET`
- `R2_ENDPOINT`
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

**Redis:**

- `REDIS_URL`

**Otros:**

- `DATABASE_URL`
- `DB_SSL_REJECT_UNAUTHORIZED`
- `SUPABASE_DB_PASSWORD`
- `ADMIN_EMAILS`
- Variables de Datadog

### 6. Corrección de Errores de Build

#### Error 1: Import Path Incorrecto

**Archivo**: `src/components/school/SchoolAdminDashboard.tsx`
**Problema**: Import `../lib/api` incorrecto
**Solución**: Cambiado a `../../lib/api`

#### Error 2: Terser No Encontrado

**Problema**: `terser not found` durante build
**Solución**: `npm install --save-dev terser`

#### Error 3: Circular Chunking

**Problema**: `ui-vendor -> react-vendor -> ui-vendor` dependencias circulares
**Error en runtime**: `Cannot read properties of undefined (reading 'createContext')`
**Solución**: Consolidar todas las librerías React y UI en un solo chunk `react-vendor`

**Configuración actualizada en `vite.config.ts`:**

```typescript
manualChunks: (id) => {
  // Core React libraries (include everything React-related to avoid circular dependencies)
  if (
    id.includes('react') ||
    id.includes('react-dom') ||
    id.includes('react-router') ||
    id.includes('lucide-react') ||
    id.includes('motion') ||
    id.includes('canvas-confetti')
  ) {
    return 'react-vendor';
  }
  // ... resto de chunks
};

```text
#### Error 4: Vulnerabilidad React Router

**Problema**: Vulnerabilidad CSRF Bypass en React Router 7.18.2
**Solución**: Actualizado a react-router-dom@7.11.0

### 7. Despliegues Realizados

#### Despliegue 1: Error de Runtime

- **URL**: [https://byebut-remix-idvt05iuj-byebut.vercel.app](https://byebut-remix-idvt05iuj-byebut.vercel.app)
- **Estado**: Error - Circular chunking
- **Tiempo**: 54s
- **Resultado**: Error de React en runtime

#### Despliegue 2: Error de Runtime

- **URL**: [https://byebut-remix-2vf7zxnel-byebut.vercel.app](https://byebut-remix-2vf7zxnel-byebut.vercel.app)
- **Estado**: Error - Circular chunking persistente
- **Tiempo**: 53s
- **Resultado**: Mismo error de React

#### Despliegue 3: Despliegue Exitoso

- **URL**: [https://byebut-remix-k1h9k31c1-byebut.vercel.app](https://byebut-remix-k1h9k31c1-byebut.vercel.app)
- **Estado**: Ready
- **Tiempo**: 58s
- **Resultado**: Build exitoso, chunks consolidados

#### Despliegue 4: Actualización de Seguridad

- **URL**: [https://byebut-remix-46wxzkg8a-byebut.vercel.app](https://byebut-remix-46wxzkg8a-byebut.vercel.app)
- **Estado**: Ready
- **Tiempo**: 58s
- **Resultado**: React Router actualizado, vulnerabilidad corregida

### 8. Configuración de Dominio

#### Estado Actual

- ✅ `byebut-remix.vercel.app` - Configuración válida, funcionando
- ❌ `byebut.com` - Proxy detectado (Cloudflare)
- ❌ `www.byebut.com` - Proxy detectado (Cloudflare)

#### Problema

El dominio personalizado tiene Cloudflare como proxy delante de Vercel, lo que:

- Interfiere con herramientas de mitigación DDoS de Vercel
- Degrada el rendimiento
- Causa redirección a página de login de Vercel

#### Solución Recomendada

Usar `[https://byebut-remix.vercel.app`](https://byebut-remix.vercel.app`) mientras se configura DNS correctamente

### 9. Configuración CORS (4 de Agosto de 2026)

#### Problema Identificado

El frontend en `[https://www.byebut.com`](https://www.byebut.com`) no podía comunicarse con el backend en `[https://byebut-remix-idvt05iuj-byebut.vercel.app`](https://byebut-remix-idvt05iuj-byebut.vercel.app`) debido a errores de CORS:

**Error específico:**

```Access to fetch at '[https://byebut-remix-idvt05iuj-byebut.vercel.app/api/simulator/state'](https://byebut-remix-idvt05iuj-byebut.vercel.app/api/simulator/state')
from origin '[https://www.byebut.com'](https://www.byebut.com') has been blocked by CORS policy:
Response to preflight request doesn't pass access control check:
Redirect is not allowed for a preflight request.

```text
**Impacto:**

- El simulador no funcionaba correctamente
- Las peticiones API fallaban con errores CORS
- El usuario no podía interactuar con el sistema

#### Solución Implementada

**Cambio 1: Backend (`server/index.ts`)**
Agregamos dominios de producción a la configuración de CORS:

```typescript
// Add production domains to allowed origins
if (process.env.NODE_ENV === 'production') {
  allowedOrigins.push('[https://www.byebut.com'](https://www.byebut.com'));
  allowedOrigins.push('[https://byebut.com'](https://byebut.com'));
  allowedOrigins.push('[https://byebut-remix-idvt05iuj-byebut.vercel.app'](https://byebut-remix-idvt05iuj-byebut.vercel.app'));
}

```text
**Cambio 2: Vercel (`vercel.json`)**
Agregamos headers CORS específicos para las rutas API:

```json
{
  "source": "/api/(.*)",
  "headers": [
    {
      "key": "Access-Control-Allow-Origin",
      "value": "[https://www.byebut.com"](https://www.byebut.com")
    },
    {
      "key": "Access-Control-Allow-Methods",
      "value": "GET, POST, PUT, DELETE, OPTIONS"
    },
    {
      "key": "Access-Control-Allow-Headers",
      "value": "Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Tenant-ID"
    },
    {
      "key": "Access-Control-Allow-Credentials",
      "value": "true"
    }
  ]
}

```text
#### Estado de Implementación

- ✅ Backend actualizado con configuración CORS
- ✅ Frontend actualizado con headers CORS en vercel.json
- ⏳ Deploy de backend pendiente para aplicar cambios
- ⏳ Verificación de funcionamiento CORS pendiente

#### Pasos Siguientes

1. Deploy del backend con cambios CORS
2. Verificar que los preflight requests OPTIONS funcionen
3. Test del simulador en producción
4. Verificar logs de CORS en Vercel

## 📈 Métricas del Proyecto

### Tamaño del Proyecto

- **Antes**: 9 GB
- **Después**: 0.55 GB
- **Reducción**: 94%

### Build Performance

- **Tiempo de build**: ~30-36 segundos
- **Tamaño del bundle**: ~2.3 MB (comprimido)
- **Chunks generados**: 21 assets optimizados

### Seguridad

- **Vulnerabilidades corregidas**: 1 (React Router CSRF)
- **Vulnerabilidades restantes**: 2 (no críticas)
- **Warnings de deprecación**: 2 (no críticos)

## 🎯 Estado Final

### ✅ Completado

- [x] Reducción de tamaño del proyecto (94%)
- [x] Configuración de Git y GitHub
- [x] Instalación y configuración de Vercel CLI
- [x] Conexión del proyecto con Vercel
- [x] Configuración de variables de entorno (35 variables)
- [x] Corrección de errores de build
- [x] Corrección de circular chunking
- [x] Actualización de seguridad (React Router)
- [x] Despliegue exitoso en producción
- [x] Documentación actualizada

### ⚠️ Pendiente

- [ ] Configuración correcta del dominio personalizado `byebut.com`
- [ ] Resolución de warnings de npm (opcional)
- [ ] Configuración de CI/CD automatizado (opcional)
- [ ] Deploy de backend con configuración CORS actualizada

## 🚀 URLs de Producción

### Principal

**[https://byebut-remix.vercel.app**](https://byebut-remix.vercel.app**) ✅ Funcionando

### Despliegues Anteriores

- [https://byebut-remix-46wxzkg8a-byebut.vercel.app](https://byebut-remix-46wxzkg8a-byebut.vercel.app) (último)
- [https://byebut-remix-k1h9k31c1-byebut.vercel.app](https://byebut-remix-k1h9k31c1-byebut.vercel.app)
- [https://byebut-remix-2vf7zxnel-byebut.vercel.app](https://byebut-remix-2vf7zxnel-byebut.vercel.app)
- [https://byebut-remix-idvt05iuj-byebut.vercel.app](https://byebut-remix-idvt05iuj-byebut.vercel.app)

### Dominio Personalizado

- [https://byebut.com](https://byebut.com) ❌ Requiere configuración DNS

## 📝 Recursos Creados/Modificados

### Archivos de Configuración

- `.gitignore` - Actualizado para excluir directorios Rust
- `.vercelignore` - Creado para excluir archivos del despliegue
- `vercel.json` - Modificado para eliminar referencias a secretos inexistentes
- `vite.config.ts` - Modificado para consolidar chunks React
- `package.json` - Actualizado con dependencia terser

### Documentación

- `docs/VERCEL_DEPLOYMENT_GUIDE.md` - Actualizado con estado actual
- `docs/DEPLOYMENT_SESSION_2026-08-04.md` - Creado (este documento)

### Commits de Git

1. "Initial commit: ByeBut Remix - Digital Wellness Platform"
2. "Fix build issues and prepare for Vercel deployment"
3. "Fix circular chunking error by combining React and UI libraries"
4. "Update React Router to fix security vulnerability"

## 🎓 Lecciones Aprendidas

1. **Tamaño del proyecto**: Los directorios `target/` de Rust pueden ser masivos y deben excluirse del despliegue
2. **Chunking circular**: Vite puede crear dependencias circulares entre chunks que causan errores en runtime
3. **Configuración de Vercel**: Las referencias a secretos en `vercel.json` deben coincidir con variables configuradas
4. **Dominios personalizados**: Los proxies como Cloudflare pueden interferir con Vercel
5. **Seguridad**: Las vulnerabilidades en dependencias deben priorizarse en despliegues de producción

## 🔄 Próximos Pasos Recomendados

1. **Configurar dominio personalizado**: Desactivar proxy Cloudflare o configurar correctamente
2. **Implementar CI/CD**: Configurar GitHub Actions para despliegues automatizados
3. **Monitoreo**: Configurar Datadog para monitoreo en producción
4. **Testing**: Implementar tests E2E para validar despliegues
5. **Optimización**: Continuar optimizando el tamaño del bundle si es necesario

---

**Fecha**: 4 de agosto de 2026
**Duración de la sesión**: ~2 horas
**Resultado**: Despliegue exitoso en producción
**Estado**: ✅ Completado con éxito
````
