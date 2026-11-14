# 🚀 Pasos Manuales para Completar Fase 1 en Railway

**Fecha:** 18 Agosto 2026
**Objetivo:** Deploy código Fase 1 + Configurar Redis en Railway
**URL Producción:** [https://byebut-remix-production.up.railway.app/](https://byebut-remix-production.up.railway.app/)

---

## 📋 **PASO 1: Configurar Variable REDIS_URL en byebut-remix**

### **Opción A: Si ya existe Redis addon**

1. **Abrir Railway Dashboard**
   - Ir al proyecto BYEBUT
   - Seleccionar service `byebut-remix`

1. **Agregar variable REDIS_URL**
   - Ir a Settings → Variables
   - Click "Add Variable"
   - **Name:** `REDIS_URL`
   - **Value:** `${{Redis.REDIS_URL}}` (referencia al addon Redis)
   - **Importante:** Usar la referencia, NO copiar el password manualmente

1. **Guardar cambios**
   - Click "Save Changes"
   - Railway detectará el cambio y sugerirá redeploy

### **Opción B: Si NO existe Redis addon**

1. **Crear Redis addon primero**
   - En el proyecto BYEBUT, click "New Service"
   - Seleccionar "Redis"
   - Railway creará el servicio Redis automáticamente

1. **Luego seguir Opción A** para configurar la variable

---

## 📋 **PASO 2: Redeploy byebut-remix con código Fase 1**

### **Verificar que el código Fase 1 esté commitado**

El código de Fase 1 ya está implementado localmente:

- ✅ `server/services/redisCheck.ts` - Nuevo servicio Redis health
- ✅ `server/index.ts` - Actualizado con `/api/health/redis`
- ✅ Smoke tests creados

### **Opción A: Deploy Automático (Git push)**

````bash
# 1. Commit los cambios de Fase 1

git add server/services/redisCheck.ts server/index.ts scripts/smoke-test-*.sh docs/RAILWAY_GUIDE.md
git commit -m "Fase 1 Railway: Redis health check + smoke tests"

# 2. Push a GitHub

git push origin main

# 3. Railway detectará el cambio y redeployará automáticamente

```text
### **Opción B: Deploy Manual desde Railway**

1. **Ir al service byebut-remix en Railway**
2. **Click "Deploy"** → "New Deployment"
3. **Seleccionar el branch correcto** (main/master)
4. **Click "Deploy"**
5. **Esperar a que complete el build**

### **Opción C: Deploy con Railway CLI**

```bash
# 1. Login a Railway

railway login

# 2. Seleccionar proyecto

railway project

# 3. Redeploy

railway up

# 4. O forzar redeploy sin cambios

railway up --detach

```text
---

## 📋 **PASO 3: Smoke Tests Post-Deploy**

### **Ejecutar los 3 tests críticos**

```bash
# Test 1: Health básico

curl -sS [https://byebut-remix-production.up.railway.app/health](https://byebut-remix-production.up.railway.app/health)

# Test 2: Health completo con todos los servicios

curl -sS [https://byebut-remix-production.up.railway.app/api/health](https://byebut-remix-production.up.railway.app/api/health)

# Test 3: Redis health específico (DEJA DE SER 404 post-deploy)

curl -sS [https://byebut-remix-production.up.railway.app/api/health/redis](https://byebut-remix-production.up.railway.app/api/health/redis)

```text
### **Resultados Esperados**

#### **Test 1: /health**

```json
{
  "status": "healthy",
  "timestamp": "2026-08-18T...",
  "uptime": <nuevo uptime tras redeploy>
}

```text
#### **Test 2: /api/health**

```json
{
  "status": "healthy",
  "timestamp": "2026-08-18T...",
  "sidecar": "up",
  "services": {
    "node": { "status": "up", "version": "v22.23.2" },
    "database": { "status": "healthy", "latencyMs": <ms> },
    "redis": {
      "status": "healthy" | "not_configured",
      "configured": true | false,
      "message": "..."
    },
    "rust": { "status": "up" }
  }
}

```text
#### **Test 3: /api/health/redis (CRÍTICO)**

**ANTES del deploy (actual):**

```json
{
  "error": "NOT_FOUND",
  "message": "Route GET /api/health/redis not found",
  "statusCode": 404
}

```text
**DESPUÉS del deploy (éxito):**

```json
{
  "service": "redis",
  "status": "healthy" | "not_configured" | "degraded",
  "configured": true | false,
  "message": "..."
}

```text
---

## 🔍 **Interpretación de Resultados**

### **✅ ÉXITO Fase 1 Completa:**

- `/api/health/redis` **NO es 404**
- Redis aparece como `configured: true`
- Preferible `status: "healthy"`
- Rust sigue `status: "up"`
- ⚠️ 24 debería desaparecer o reducirse

### **⚠️ Éxito Parcial (Redis sin addon):**

- `/api/health/redis` responde (no 404)
- Redis aparece como `configured: false`
- `status: "not_configured"`
- **Solución:** Crear Redis addon y repetir PASO 1

### **❌ Falla:**

- `/api/health/redis` sigue siendo 404
- **Causa:** Código Fase 1 no se desplegó
- **Solución:** Verificar que el commit con cambios de Fase 1 esté en el branch correcto

---

## 🚨 **Sobre el ⚠️ 24 en byebut-remix**

### **Posibles causas:**

1. **Health check fallido** - Redis no configurado
2. **Build warnings** - Dependencias o variables faltantes
3. **Variables no resueltas** - REDIS_URL sin referencia correcta

### **Cómo investigar:**

1. **Abrir Deploy Logs** del service byebut-remix
2. **Buscar últimos deployments** post-redeploy
3. **Ver errores o warnings** en logs
4. **Revisar Variables** para confirmar referencias correctas

### **Qué esperar post-redeploy:**

- Si Redis está correctamente configurado: ⚠️ 24 debería desaparecer
- Si Redis sigue sin configurar: ⚠️ 24 puede persistir
- Revisar logs para diagnóstico exacto

---

## 📋 **Checklist Final**

### **Antes de empezar:**

- [ ] Verificar que código Fase 1 esté commitado
- [ ] Confirmar que Redis addon existe o crearlo
- [ ] Tener acceso a Railway dashboard

### **Durante deployment:**

- [ ] Configurar REDIS_URL con referencia correcta
- [ ] Verificar que deploy complete sin errores
- [ ] Revisar logs por warnings críticos

### **Post-deployment:**

- [ ] Ejecutar 3 smoke tests
- [ ] Verificar `/api/health/redis` no sea 404
- [ ] Confirmar Redis status en `/api/health`
- [ ] Revisar ⚠️ 24 estado
- [ ] Documentar resultados

---

## 🎯 **Criterios de Go/No-Go para Fase 2**

### **✅ GO (Fase 1 completada):**

- `/api/health/redis` responde correctamente
- Redis `configured: true` y preferible `healthy`
- Todos los servicios core funcionan
- ⚠️ 24 resuelto o entendido

### **❌ NO-GO (Fase 1 incompleta):**

- `/api/health/redis` sigue 404
- Redis `configured: false`
- Errores críticos en logs
- Servicios core down

---

**Cuando tengas los 3 JSON post-redeploy, podemos cerrar Fase 1 o diagnosticar el error exacto de Redis.**
````
