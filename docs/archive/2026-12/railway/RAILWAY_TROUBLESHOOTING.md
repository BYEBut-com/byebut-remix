> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🚨 Railway Deployment Troubleshooting Guide

**Fecha:** 12 Agosto 2026
**Objetivo:** Resolver problemas comunes durante despliegue Railway

---

## 🔧 **PROBLEMAS COMUNES Y SOLUCIONES**

### **Problema 1: Build Fails - "Module not found"**

**Síntoma:**

````Error: Cannot find module 'express'
Error: Cannot find module '@supabase/supabase-js'

```text
**Causa:** Dependencies no instaladas

**Solución:**

1. Ir a Railway dashboard → Servicio → Settings → Build
2. Verificar Build Command
3. Cambiar a: `npm install && node --import tsx server/index.ts`
4. O usar: `npm ci --production` para instalar solo production deps

---

### **Problema 2: Rust Sidecar Build Fails**

**Síntoma:**

```Error: cargo build failed
Error: Database connection failed

```text
**Causa:** Dependencias de database o entorno

**Solución:**

1. Verificar que `DATABASE_URL` esté configurado en Railway
2. Verificar que use `sslmode=require` en DATABASE_URL
3. Asegurar que Supabase project esté activo
4. Verificar que HOST = `0.0.0.0` en configuración Rust

---

### **Problema 3: Health Check Fails - "database: unhealthy"**

**Síntoma:**

```json
{
  "status": "degraded",
  "services": {
    "database": { "status": "unhealthy" }
  }
}

```text
**Causa:** Database connection issue

**Solución:**

1. Verificar `DATABASE_URL` en Railway variables
2. Verificar que Supabase está online: [https://supabase.com/dashboard](https://supabase.com/dashboard)
3. Test connection: `psql $DATABASE_URL -c "SELECT 1"`
4. Verificar que `sslmode=require` está en DATABASE_URL

---

### **Problema 4: Rust Sidecar "unreachable"**

**Síntoma:**

```json
{
  "rustSidecar": { "status": "unreachable" }
}

```text
**Causa:** Rust Sidecar no corriendo o no accesible

**Solución:**

1. Verificar que servicio rust-sidecar esté corriendo
2. Verificar `RUST_SIDECAR_URL` en backend = `[http://rust-sidecar:8080`](http://rust-sidecar:8080`)
3. Verificar logs del servicio rust-sidecar
4. Verificar que HOST = `0.0.0.0` en configuración Rust

---

### **Problema 5: CORS Errors en Frontend**

**Síntoma:**

```Access to fetch at '[https://railway-url/api/...'](https://railway-url/api/...') from origin '[https://www.byebut.com'](https://www.byebut.com')
has been blocked by CORS policy

```text
**Causa:** Origen no permitido en backend

**Solución:**

1. Verificar `ALLOWED_ORIGINS` en Railway variables
2. Asegurar que incluya: `[https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app`](https://www.byebut.com,https://byebut.com,https://byebut-remix-production.up.railway.app`)
3. Verificar `FRONTEND_URL` está configurado
4. Redeploy backend después de cambios

---

### **Problema 6: Environment Variables Not Loaded**

**Síntoma:**

```Error: SUPABASE_URL is not defined
Error: JWT_SECRET is not defined

```text
**Causa:** Variables no configuradas en Railway

**Solución:**

1. Ir a Railway dashboard → Settings → Variables
2. Verificar que todas las variables de `.env.railway.production` estén configuradas
3. Verificar que cada variable esté en el servicio correcto (backend vs rust-sidecar)
4. Redeploy servicios

---

### **Problema 7: Port Already in Use**

**Sintoma:**

```Error: Port 3002 already in use
Error: Port 8080 already in use

```text
**Causa:** Puerto conflictado

**Solución:**

1. Railway asigna puertos automáticamente
2. Si necesitas puerto específico, ir a Settings → Environment
3. Verificar que `PORT` variable esté configurada
4. Railway usará el puerto configurado

---

### **Problema 8: Memory Limits Exceeded**

**Síntoma:**

```Error: JavaScript heap out of memory
Error: Process exited with signal 9 (SIGKILL)

```text
**Causa:** Límite de memoria del servicio

**Solución:**

1. Ir a Railway dashboard → Servicio → Settings
2. Aumentar Memory allocation (ej: 512MB → 1GB)
3. Aumentar CPU allocation si es necesario
4. Optimizar código para usar menos memoria

---

### **Problema 9: Database Connection Timeout**

**Sintoma:**

```Error: Connection timeout
Error: Database connection failed after 30s

```text
**Causa:** Database connection slow o blocked

**Solución:**

1. Verificar que Supabase está online
2. Verificar connection pool settings
3. Aumentar timeout en código si es necesario
4. Verificar que network allowlist incluye Railway IPs

---

### **Problema 10: 502 Bad Gateway**

**Síntoma:**

```Error: 502 Bad Gateway
Error: Service temporarily unavailable

```text
**Causa:** Servicio no inició o crash

**Solución:**

1. Verificar logs del servicio en Railway dashboard
2. Verificar que service está corriendo (green dot)
3. Si está rojo, click "Redeploy"
4. Si sigue fallando, rollback a deploy anterior

---

## 🔄 **PROCEDIMIENTO DE DEBUGGING**

### **1. Verificar Logs**

```Railway Dashboard → Servicio → Logs → View Logs

```text
- Buscar errores específicos
- Verificar timestamps
- Verificar que variables están cargadas

### **2. Verificar Environment Variables**

```Railway Dashboard → Settings → Variables

```text
- Verificar que todas estén configuradas
- Verificar que están en el servicio correcto
- Verificar que no hay typos

### **3. Verificar Service Status**

```Railway Dashboard → Proyecto → Services

```text
- Verde: Corriendo bien
- Amarillo: Build en progreso
- Rojo: Error o stopped
- Gray: Stopped

### **4. Test Localmente**

```# Simular Railway environment localmente

NODE_ENV=production PORT=3002 node --import tsx server/index.ts

```text
- Verificar que código funciona en producción
- Verificar que no hay dependencies de localhost específicas

---

## 🆘 **EMERGENCY PROCEDURES**

### **Rollback a Deploy Anterior**

1. Railway Dashboard → Servicio → Deployments
2. Click en deploy anterior (exitoso)
3. Click "Redeploy this deployment"
4. Esperar a que complete

### **Borrar y Recrear Servicio**

1. Railway Dashboard → Servicio → Settings
2. Click "Delete Service"
3. Crear servicio nuevo desde cero
4. Reconfigurar variables
5. Redeploy

### **Contactar Railway Support**

- Email: support@railway.app
- Docs: [https://docs.railway.app](https://docs.railway.app)
- Discord: [https://discord.gg/railway](https://discord.gg/railway)

---

## 📞 **CONTACTO DE SOPORTE**

**Problemas específicos:**

- **Database:** Check Supabase dashboard first
- **Payments:** Check Mercado Pago dashboard
- **Email:** Check SendGrid dashboard
- **Railway Platform:** Contact Railway support

**Estado:** Ready for deployment with comprehensive troubleshooting guide
````
