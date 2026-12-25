> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Configuración de Vercel para Frontend

> **Estado:** esta guía conserva referencias históricas de staging. No usar URLs
> `*-staging.up.railway.app` ni `byebut-staging.vercel.app`, ni configurar la
> rama `staging` como producción. El destino vigente es el proyecto Vercel
> `byebut/byebut-remix`, con raíz del repositorio y frontend en `landing-next/`.

La configuración ejecutable está en [vercel.json](../vercel.json). El deploy
oficial se ejecuta desde la raíz:

````powershell
npm run deploy:vercel

```text
Vercel solo sirve el frontend Next.js. Express y Rust deben estar disponibles
en otro hosting o localmente; no se debe configurar `NEXT_PUBLIC_API_URL` con
una URL de Railway vencida.

## Instrucciones para Configurar Vercel

### 1. Crear Proyecto en Vercel

1. **Ir a [Vercel Dashboard]([https://vercel.com/dashboard](https://vercel.com/dashboard))**
2. Click en "Add New" → "Project"
3. Importar repositorio GitHub: `ByeBut Remix`
4. Configurar proyecto:
   - **Framework Preset:** Next.js
   - **Root Directory:** `landing-next/`
   - **Build Command:** `npm run build`
   - **Output Directory:** `.next`
   - **Install Command:** `npm ci`

### 2. Configurar Variables de Entorno

En Vercel Dashboard → Project Settings → Environment Variables:

```bash
# ========== SUPABASE STAGING ==========

NEXT_PUBLIC_SUPABASE_URL=[https://byebut-staging.supabase.co](https://byebut-staging.supabase.co)
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ_staging_anon_key_here

# ========== API BACKEND ==========

NEXT_PUBLIC_API_URL=[https://byebut-backend-staging.up.railway.app](https://byebut-backend-staging.up.railway.app)

# ========== FRONTEND ==========

NEXT_PUBLIC_BASE_URL=[https://byebut-staging.vercel.app](https://byebut-staging.vercel.app)
NODE_ENV=staging

# ========== ANALYTICS ==========
# Opcional para staging

NEXT_PUBLIC_PLAUSIBLE_DOMAIN=staging.byebut.com
NEXT_PUBLIC_POSTHOG_KEY=phc_your_staging_key

# ========== AUTH ==========
# Solo para pruebas locales, no usar en producción

NEXT_PUBLIC_MOCK_AUTH=false

# ========== FEATURE FLAGS ==========

NEXT_PUBLIC_BLOCKCHAIN_ENABLED=false
NEXT_PUBLIC_E2E_ENABLED=false
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=your_walletconnect_project_id

```text
### 3. Configurar Deploy Settings

En Vercel Dashboard → Project Settings → Git:

- **Production Branch:** `staging` (para ambiente staging)
- **Branch Prefix:** `feat/` (para preview deploys)
- **Auto Deploy:** ✅ Habilitado
- **Preview Deployments:** ✅ Habilitado

### 4. Configurar Dominios

En Vercel Dashboard → Project Settings → Domains:

- **Generated Domain:** `byebut-staging.vercel.app`
- **Custom Domain (opcional):** `staging.byebut.com`

### 5. Configurar Build Settings

En Vercel Dashboard → Project Settings → Build & Development:

- **Node.js Version:** 18.x o 20.x
- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Output Directory:** `.next`
- **Root Directory:** `landing-next/`

### 6. Configurar Functions

En Vercel Dashboard → Project Settings → Functions:

- **Function Regions:** Washington D.C. (iad1) o más cercano a usuarios
- **Maximum Execution Duration:** 10 segundos
- **Memory:** 1024 MB

### 7. Configurar Health Checks

Crear archivo `landing-next/app/api/health/route.ts`:

```typescript
// landing-next/app/api/health/route.ts
import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
  });
}

```text
### 8. Verificar Deploy

1. **Ir a Vercel Dashboard → Deployments**
2. Verificar que el deploy está completado
3. Probar el sitio:

   ```bash
   curl [https://byebut-staging.vercel.app](https://byebut-staging.vercel.app)
   curl [https://byebut-staging.vercel.app/api/health](https://byebut-staging.vercel.app/api/health)
````

### 9. Configurar Preview Deployments

Para cada Pull Request a la branch `staging`:

- Vercel creará un preview deployment automáticamente
- URL: `{pr-number}-byebut-staging.vercel.app`

### 10. Configurar Analytics (Opcional)

En Vercel Dashboard → Analytics:

- Habilitar Web Vitals
- Habilitar Real User Monitoring (RUM)

---

## Script para Configuración Automática (CLI)

````bash
# Instalar Vercel CLI

npm i -g vercel

# Login

vercel login

# Inicializar proyecto

cd landing-next
vercel

# Configurar variables de entorno

vercel env add NEXT_PUBLIC_API_URL production [https://byebut-backend-staging.up.railway.app](https://byebut-backend-staging.up.railway.app)
vercel env add NEXT_PUBLIC_SUPABASE_URL production [https://byebut-staging.supabase.co](https://byebut-staging.supabase.co)
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production eyJ_staging_anon_key_here

# Deploy

vercel --prod

```text
---

## Configuración Next.js para Staging

Crear o actualizar archivos de configuración:

### `landing-next/next.config.js`

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  },
  images: {
    domains: ['byebut-staging.supabase.co'],
  },
};

module.exports = nextConfig;

```text
### `landing-next/.env.staging`

```bash
# Variables específicas para staging

NEXT_PUBLIC_API_URL=[https://byebut-backend-staging.up.railway.app](https://byebut-backend-staging.up.railway.app)
NEXT_PUBLIC_SUPABASE_URL=[https://byebut-staging.supabase.co](https://byebut-staging.supabase.co)
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ_staging_anon_key_here
NEXT_PUBLIC_BASE_URL=[https://byebut-staging.vercel.app](https://byebut-staging.vercel.app)

```text
---

## Troubleshooting

### Problema: Build falla en Vercel

**Solución:**

1. Verificar Node.js version (18.x+)
2. Verificar que `npm run build` funciona localmente
3. Revisar logs de build en Vercel Dashboard

### Problema: CORS errors con backend

**Solución:**
Verificar que `NEXT_PUBLIC_API_URL` apunta al backend staging correcto.

### Problema: Supabase no conecta

**Solución:**
Verificar que `NEXT_PUBLIC_SUPABASE_ANON_KEY` es correcta para staging.

### Problema: Images no cargan

**Solución:**
Configurar `next.config.js` con dominios permitidos.

---

## Integración con Railway

El frontend staging debe apuntar al backend staging:

```bash
NEXT_PUBLIC_API_URL=[https://byebut-backend-staging.up.railway.app](https://byebut-backend-staging.up.railway.app)

```text
Y el backend debe permitir CORS desde el frontend staging:

```bash
ALLOWED_ORIGINS=[https://byebut-staging.vercel.app](https://byebut-staging.vercel.app)

```text
---

## Monitoreo

1. **Vercel Analytics:** Habilitar en Dashboard
2. **Health Checks:** `/api/health` endpoint
3. **Error Tracking:** Integrar con Sentry (opcional)

---

## Estado Actual del Día 2

✅ **Completado:**

1. Variables de entorno staging creadas
2. Endpoints de health extendidos implementados
3. Configuración de Railway para backend staging

🔧 **En Progreso:** 4. Configuración de Vercel para frontend staging

📋 **Próximo:** 5. Configuración de Supabase proyecto staging 6. Configuración de GitHub Actions para deployment staging
````
