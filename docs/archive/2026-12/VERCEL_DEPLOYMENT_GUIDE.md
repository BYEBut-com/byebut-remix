> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Guía de Despliegue en Vercel - ByeBut Remix

> **Destino oficial (2026-09-15):** este proyecto Vercel despliega únicamente
> `landing-next/` (Next.js). El backend Express, el sidecar Rust y el agente de
> dispositivos no se despliegan en Vercel. Railway está fuera de servicio
> mientras el trial esté vencido.

## Comando oficial

Ejecutar desde la raíz del repositorio, nunca desde una subcarpeta:

````powershell
npm run deploy:vercel

```text
La configuración raíz [vercel.json](../vercel.json) fija el proyecto enlazado
`byebut/byebut-remix`, instala con `landing-next/package-lock.json` y ejecuta
el build de Next dentro de `landing-next/`. No usar `vercel --prod` desde
`landing-next/`, porque puede aplicar una configuración distinta al proyecto
enlazado.

## Arquitectura de despliegue vigente

- **Frontend Next.js (`landing-next/`)**: Vercel `byebut-remix` (activo).
- **Backend Express (`server/`)**: no desplegado; requiere hosting disponible
  o ejecución local.

- **Rust sidecar (`rust-sidecar/`)**: no desplegado; ejecución local en
  `8080`.

- **Base de datos y auth**: Supabase (externo).

Por tanto, el frontend puede estar online aunque las funciones que requieren
API, telemetría, dispositivos o sidecar no estén disponibles en producción.

> **Nota Importante:** Este proyecto ahora soporta desarrollo local **sin
> Docker**. Docker se mantiene solo para deployments en staging/producción.
> Para desarrollo local, usa `npm run local:start`. Ver
> [docs/LOCAL_DEVELOPMENT_NO_DOCKER.md](LOCAL_DEVELOPMENT_NO_DOCKER.md) para
> más detalles.
> **Última actualización:** 4 de agosto de 2026 - Despliegue exitoso en
> producción

## 🎯 Resumen del Problema Resuelto

Tu carpeta tenía **9 GB** principalmente por:

- `node_modules/` (~0.43 GB)
- `rust-sidecar/target/` (~7.39 GB)
- `rust-device-agent/target/` (~0.88 GB)
- Build artifacts y cache

**Solución implementada:** Reducción a **0.55 GB** (94% de reducción) mediante:

- Configuración de `.gitignore` optimizado
- Configuración de `.vercelignore`
- Limpieza de artefactos de compilación Rust
- Exclusión de directorios innecesarios para Vercel

## 🎉 Estado Actual del Despliegue

### Despliegue Exitoso en Producción

- **URL Principal**: <[https://byebut-remix.vercel.app>](https://byebut-remix.vercel.app>)
- **URL de Producción**: <[https://byebut-remix-46wxzkg8a-byebut.vercel.app>](https://byebut-remix-46wxzkg8a-byebut.vercel.app>)
- **Dominio Personalizado**: <[https://byebut.com>](https://byebut.com>) (requiere configuración DNS)
- **Estado**: Build exitoso, aplicación funcionando
- **Fecha**: 4 de agosto de 2026

### Configuración Implementada

- ✅ Git instalado y configurado (v2.55.0)
- ✅ Repositorio GitHub conectado: `[https://github.com/ByeBut/byebut-remix.git`](https://github.com/ByeBut/byebut-remix.git`)
- ✅ Vercel CLI instalado y autenticado (v58.5.1)
- ✅ Proyecto conectado a Vercel
- ✅ 35 variables de entorno configuradas
- ✅ Build optimizado con chunks consolidados
- ✅ Vulnerabilidad de seguridad en React Router corregida

### Problemas Resueltos

1. **Tamaño del proyecto**: 9GB → 0.55GB (94% reducción)
2. **Circular chunking error**: React libraries consolidadas en un solo chunk
3. **Vulnerabilidad React Router**: Actualizado a v7.11.0 (CSRF bypass fix)
4. **Dependencias faltantes**: Agregado `terser` para minificación
5. **CORS errors**: Configuración CORS implementada para comunicación frontend-backend

### Issues Conocidos

- ⚠️ **Dominio personalizado**: `byebut.com` tiene proxy Cloudflare detectado
  (requiere configuración DNS).

- ⚠️ **Warnings de npm**: `whatwg-encoding@3.1.1` y `scmp@2.1.0` deprecados
  (no críticos).

- ⚠️ **Vulnerabilidades npm**: 2 vulnerabilidades de alta severidad restantes
  (no críticas para funcionamiento).

- ✅ **CORS**: Configuración CORS implementada para permitir comunicación
  entre frontend y backend.

## ✅ Solución Optimizada

### Opción 1: Despliegue Automatizado con GitHub Actions (RECOMENDADO)

Esta es la mejor opción porque:

- ✅ CI/CD completo automático
- ✅ Cache de dependencias
- ✅ Deploy automático al hacer push
- ✅ Preview deployments para PRs
- ✅ Rollback automático

#### Configuración

1. **Limpiar el repositorio local:**

```powershell
# Ejecutar el script de limpieza

.\scripts\clean-for-deploy.ps1

#
rm -rf node_modules
rm -rf rust-sidecar/target
rm -rf rust-device-agent/target
rm -rf dist build coverage

```text
1. **Commit y push a GitHub:**

```bash
git add .
git commit -m "Clean up for deployment"
git push origin main

```text
1. **Configurar GitHub Secrets:**

- En tu repo: Settings → Secrets and variables → Actions
- Agregar:
  - `VERCEL_TOKEN`: Token de Vercel (obtener de vercel.com/account/tokens)
  - `VERCEL_ORG_ID`: ID de organización (en vercel.json)
  - `VERCEL_PROJECT_ID`: ID de proyecto (en vercel.json)

1. **Configurar Vercel Environment Variables:**

- En Vercel dashboard: Settings → Environment Variables
- Usar `.env.example` como referencia
- Variables críticas:
  - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
  - `REDIS_URL`
  - `STRIPE_SECRET_KEY`, `MERCADOPAGO_ACCESS_TOKEN`
  - `DD_API_KEY` (Datadog)

1. **Listo:** GitHub Actions hará deploy automático

### Opción 2: Despliegue Manual con Vercel CLI

Para despliegues manuales rápidos:

```bash
# 1. Limpiar repositorio

npm run clean:all

# 2. Instalar Vercel CLI

npm install -g vercel

# 3. Login

vercel login

# 4. Deploy preview

vercel

# 5. Deploy producción

vercel --prod

```text
### Opción 3: Integración Directa Vercel + GitHub

Más simple pero menos control:

1. Conectar repo a Vercel
2. Vercel detecta automáticamente config
3. Deploy automático en cada push

## 📊 Comparación de Opciones

| Opción         | Automatización | Control  | Tiempo Setup | Recomendado |
| -------------- | -------------- | -------- | ------------ | ----------- |
| GitHub Actions | ✅ Completa    | ✅ Alto  | 15 min       | ⭐⭐⭐⭐⭐  |
| Vercel CLI     | ❌ Manual      | ✅ Alto  | 5 min        | ⭐⭐⭐⭐    |
| Vercel Direct  | ✅ Auto        | ⚠️ Medio | 2 min        | ⭐⭐⭐      |

## 🔧 Scripts Disponibles

### Análisis de Tamaño

```bash
npm run analyze:size

```text
Muestra qué está ocupando espacio.

### Limpieza para Deploy

```powershell
.\scripts\clean-for-deploy.ps1

```text
Elimina archivos grandes automáticamente.

### Build Optimizado

```bash
npm run build:production

```text
Build con optimizaciones adicionales.

## 🚀 Pipeline de Despliegue Recomendado

### Flujo de Trabajo

```text

1. Desarrollo local
   ↓

1. npm run clean:all
   ↓

1. git commit -m "..."
   ↓

1. git push origin feature-branch
   ↓

1. GitHub Actions:
   - Cache dependencies
   - Run tests
   - Build project
   - Deploy preview
   ↓

1. PR approval
   ↓

1. Merge to main
   ↓

1. GitHub Actions:
   - Deploy production
   - Run health checks
   - Notify team

```text
## 💾 Optimización de Tamaño

### Antes (8.78 GB)

- node_modules: ~3 GB
- rust-sidecar/target: ~4 GB
- rust-device-agent/target: ~1 GB
- Build artifacts: ~0.5 GB
- Código fuente: ~50 MB

### Después Deploy (~100 MB)

- Código fuente: ~50 MB
- Dependencies (Vercel): ~30 MB
- Build output: ~20 MB
- **Reducción: 98.9%**

## 🔐 Variables de Entorno

### En Vercel Dashboard

- **Production**: Variables para producción
- **Preview**: Variables para staging
- **Development**: Variables locales

### Prioridad

1. Supabase (DB + Auth)
2. Redis (Caching)
3. Payment providers (Stripe + Mercado Pago)
4. Storage (Cloudflare R2)
5. Monitoring (Datadog)
6. Webhook secrets

## � Configuración CORS

### Problema Resuelto

El frontend en `[https://www.byebut.com`](https://www.byebut.com`) no podía comunicarse con el backend
en `[https://byebut-remix-idvt05iuj-byebut.vercel.app`](https://byebut-remix-idvt05iuj-byebut.vercel.app`) debido a errores de CORS:

- Error: "Redirect is not allowed for a preflight request"
- El preflight request OPTIONS fallaba debido a redirects en Vercel

### Solución Implementada

#### 1. Backend (`server/index.ts`)

Agregamos dominios de producción a la lista de orígenes permitidos:

```typescript
// Add production domains to allowed origins
if (process.env.NODE_ENV === 'production') {
  allowedOrigins.push('[https://www.byebut.com'](https://www.byebut.com'));
  allowedOrigins.push('[https://byebut.com'](https://byebut.com'));
  allowedOrigins.push('[https://byebut-remix-idvt05iuj-byebut.vercel.app'](https://byebut-remix-idvt05iuj-byebut.vercel.app'));
}

```text
#### 2. Vercel (`vercel.json`)

Agregamos headers CORS específicos para rutas `/api/*`:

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
### Verificación

Para verificar que CORS está funcionando correctamente:

1. **Test de preflight request:**

```bash
curl -X OPTIONS [https://byebut-remix-idvt05iuj-byebut.vercel.app/api/health](https://byebut-remix-idvt05iuj-byebut.vercel.app/api/health) \
  -H "Origin: [https://www.byebut.com"](https://www.byebut.com") \
  -H "Access-Control-Request-Method: GET" \
  -v

```text
1. **Verificar headers de respuesta:**

- `Access-Control-Allow-Origin: [https://www.byebut.com`](https://www.byebut.com`)
- `Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS`
- `Access-Control-Allow-Credentials: true`

### Troubleshooting CORS

Si tienes problemas de CORS después del deploy:

1. **Verificar dominios permitidos** en `server/index.ts`
2. **Revisar headers CORS** en `vercel.json`
3. **Verificar variable de entorno** `VITE_API_URL` en el frontend
4. **Limpiar cache del navegador** y probar de nuevo
5. **Verificar logs de Vercel** para errores de CORS

## �📈 Monitoring Post-Deploy

### Checklist después del deploy

1. [ ] Health check: `[https://your-app.vercel.app/api/health`](https://your-app.vercel.app/api/health`)
2. [ ] Database connectivity
3. [ ] Redis connection
4. [ ] Payment webhooks
5. [ ] Error tracking (Sentry)
6. [ ] Performance monitoring (Datadog)

## 🔄 Rollback operativo

Si algo falla:

```bash
# Volver a versión anterior

vercel rollback

# O desde GitHub Actions
# GitHub Actions → Workflows → deploy.yml
# Click "Re-run jobs"

```text
## 💡 Pro Tips

1. **Usar Preview Branches:**
   - Cada PR tiene su propio URL
   - Test antes de merge

1. **Edge Functions:**
   - Configurado en `vercel.json`
   - Para APIs que necesitan baja latencia

1. **CDN Cache:**
   - Configurado headers de cache
   - Assets estáticos cacheados 1 año

1. **Environment Specific:**
   - Branch `main` → Production
   - Branch `dev` → Preview
   - Branch `feature/*` → Preview

## 📞 Soporte

- Vercel docs: <[https://vercel.com/docs>](https://vercel.com/docs>)
- GitHub Actions: <[https://docs.github.com/actions>](https://docs.github.com/actions>)
- Issues: Verificar logs en Vercel Dashboard

## ✅ Resumen Final

**Mejor opción:** GitHub Actions + Vercel

**Por qué:**

- Automatización completa
- CI/CD profesional
- Rollback fácil
- Preview deployments
- Cache inteligente
- Integración perfecta con tu stack

**Tiempo total:** ~15 minutos de setup inicial

Tu proyecto estará desplegado en Vercel con un stack profesional.

## 📊 Performance Monitoring con Vercel Speed Insights

### Implementación (19 Ago 2026)

- **Paquete**: `@vercel/speed-insights@^2.0.0`
- **Ubicación**: `landing-next/src/app/layout.tsx`
- **Estado**: ✅ Activo y recopilando métricas

### Métricas Recopiladas

| Métrica | Descripción              | Target  |
| ------- | ------------------------ | ------- |
| FCP     | First Contentful Paint   | < 1.8s  |
| LCP     | Largest Contentful Paint | < 2.5s  |
| CLS     | Cumulative Layout Shift  | < 0.1   |
| TTFB    | Time to First Byte       | < 600ms |
| INP     | Input Next Paint         | < 200ms |

### Acceso a Datos

1. Ir a [Vercel Dashboard]([https://vercel.com/dashboard](https://vercel.com/dashboard))
2. Seleccionar proyecto **ByeBut Remix**
3. Navegar a **Performance** → **Speed Insights**

### Privacidad y Compliance

- ✅ GDPR: Datos procesados en UE
- ✅ CCPA: No se recopilan datos personales
- ✅ COPPA: No se recopilan datos de menores de 13 años
- ✅ LocalFirst: Datos directamente a Vercel, sin nuestros servidores

### Más Info

Ver [docs/integrations/02-speed-insights.md](integrations/02-speed-insights.md)
para documentación completa.

---

## 🔄 Rollback Plan
````
