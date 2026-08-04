# Guía de Despliegue en Vercel - ByeBut Remix

> **Nota Importante:** Este proyecto ahora soporta desarrollo local **sin Docker**. Docker se mantiene solo para deployments en staging/producción. Para desarrollo local, usa `npm run local:start`. Ver [docs/LOCAL_DEVELOPMENT_NO_DOCKER.md](LOCAL_DEVELOPMENT_NO_DOCKER.md) para más detalles.

## 🎯 Resumen del Problema
Tu carpeta tiene **8.78 GB** principalmente por:
- `node_modules/` (~2-3 GB)
- `rust-sidecar/target/` (~4-5 GB) 
- `rust-device-agent/target/` (~1-2 GB)
- Build artifacts y cache

**Estos archivos NO deben subirse a Git ni a Vercel.**

## ✅ Solución Optimizada

### Opción 1: Despliegue Automatizado con GitHub Actions (RECOMENDADO)

Esta es la mejor opción porque:
- ✅ CI/CD completo automático
- ✅ Cache de dependencias
- ✅ Deploy automático al hacer push
- ✅ Preview deployments para PRs
- ✅ Rollback automático

#### Configuración:

1. **Limpiar el repositorio local:**
```powershell
# Ejecutar el script de limpieza
.\scripts\clean-for-deploy.ps1

# O manualmente:
rm -rf node_modules
rm -rf rust-sidecar/target
rm -rf rust-device-agent/target
rm -rf dist build coverage
```

2. **Commit y push a GitHub:**
```bash
git add .
git commit -m "Clean up for deployment"
git push origin main
```

3. **Configurar GitHub Secrets:**
- En tu repo: Settings → Secrets and variables → Actions
- Agregar:
  - `VERCEL_TOKEN`: Token de Vercel (obtener de vercel.com/account/tokens)
  - `VERCEL_ORG_ID`: ID de organización (en vercel.json)
  - `VERCEL_PROJECT_ID`: ID de proyecto (en vercel.json)

4. **Configurar Vercel Environment Variables:**
- En Vercel dashboard: Settings → Environment Variables
- Usar `.env.example` como referencia
- Variables críticas:
  - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
  - `REDIS_URL`
  - `STRIPE_SECRET_KEY`, `MERCADOPAGO_ACCESS_TOKEN`
  - `DD_API_KEY` (Datadog)

5. **Listo:** GitHub Actions hará deploy automático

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
```

### Opción 3: Integración Directa Vercel + GitHub

Más simple pero menos control:

1. Conectar repo a Vercel
2. Vercel detecta automáticamente config
3. Deploy automático en cada push

## 📊 Comparación de Opciones

| Opción | Automatización | Control | Tiempo Setup | Recomendado |
|--------|---------------|---------|--------------|-------------|
| GitHub Actions | ✅ Completa | ✅ Alto | 15 min | ⭐⭐⭐⭐⭐ |
| Vercel CLI | ❌ Manual | ✅ Alto | 5 min | ⭐⭐⭐⭐ |
| Vercel Direct | ✅ Auto | ⚠️ Medio | 2 min | ⭐⭐⭐ |

## 🔧 Scripts Disponibles

### Análisis de Tamaño
```bash
npm run analyze:size
```
Muestra qué está ocupando espacio.

### Limpieza para Deploy
```powershell
.\scripts\clean-for-deploy.ps1
```
Elimina archivos grandes automáticamente.

### Build Optimizado
```bash
npm run build:production
```
Build con optimizaciones adicionales.

## 🚀 Pipeline de Despliegue Recomendado

### Flujo de Trabajo:
```
1. Desarrollo local
   ↓
2. npm run clean:all
   ↓
3. git commit -m "..."
   ↓
4. git push origin feature-branch
   ↓
5. GitHub Actions:
   - Cache dependencies
   - Run tests
   - Build project
   - Deploy preview
   ↓
6. PR approval
   ↓
7. Merge to main
   ↓
8. GitHub Actions:
   - Deploy production
   - Run health checks
   - Notify team
```

## 💾 Optimización de Tamaño

### Antes (8.78 GB):
- node_modules: ~3 GB
- rust-sidecar/target: ~4 GB  
- rust-device-agent/target: ~1 GB
- Build artifacts: ~0.5 GB
- Código fuente: ~50 MB

### Después Deploy (~100 MB):
- Código fuente: ~50 MB
- Dependencies (Vercel): ~30 MB
- Build output: ~20 MB
- **Reducción: 98.9%**

## 🔐 Variables de Entorno

### En Vercel Dashboard:
- **Production**: Variables para producción
- **Preview**: Variables para staging
- **Development**: Variables locales

### Prioridad:
1. Supabase (DB + Auth)
2. Redis (Caching)
3. Payment providers (Stripe + Mercado Pago)
4. Storage (Cloudflare R2)
5. Monitoring (Datadog)
6. Webhook secrets

## 📈 Monitoring Post-Deploy

### Checklist después del deploy:
1. [ ] Health check: `https://your-app.vercel.app/api/health`
2. [ ] Database connectivity
3. [ ] Redis connection
4. [ ] Payment webhooks
5. [ ] Error tracking (Sentry)
6. [ ] Performance monitoring (Datadog)

## 🔄 Rollback Plan

Si algo falla:

```bash
# Volver a versión anterior
vercel rollback

# O desde GitHub Actions
# GitHub Actions → Workflows → deploy.yml
# Click "Re-run jobs"
```

## 💡 Pro Tips

1. **Usar Preview Branches:**
   - Cada PR tiene su propio URL
   - Test antes de merge

2. **Edge Functions:**
   - Configurado en `vercel.json`
   - Para APIs que necesitan baja latencia

3. **CDN Cache:**
   - Configurado headers de cache
   - Assets estáticos cacheados 1 año

4. **Environment Specific:**
   - Branch `main` → Production
   - Branch `dev` → Preview
   - Branch `feature/*` → Preview

## 📞 Soporte

- Vercel docs: https://vercel.com/docs
- GitHub Actions: https://docs.github.com/actions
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

Tu proyecto estará desplegado como una "pieza de joyería" en Vercel con el stack más profesional posible. 🚀