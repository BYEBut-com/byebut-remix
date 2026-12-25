> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🚀 Instrucciones para Despliegue Manual del Rust Sidecar en Railway

**Fecha:** 14 Agosto 2026  
**Estado:** Requiere configuración manual desde dashboard  
**Objetivo:** Desplegar Rust sidecar 24/7 en Railway

---

## 📋 **RESUMEN DE SITUACIÓN ACTUAL**

### ✅ **COMPLETADO:**

- ✅ Backend Node.js desplegado en Railway: `https://byebut-remix-production.up.railway.app`
- ✅ Backend configurado para conectar con Rust sidecar: `RUST_SIDECAR_URL=http://rust-sidecar:8080`
- ✅ Variables de entorno del Rust sidecar configuradas
- ✅ Backend respondiendo health checks correctamente

### ⚠️ **PENDIENTE:**

- ⚠️ Servicio Rust sidecar está OFFLINE en Railway
- ⚠️ Necesita configuración manual desde dashboard (problemas con detección automática de Dockerfile)

---

## 🔧 **INSTRUCCIONES PASO A PASO**

### **Paso 1: Acceder al Dashboard de Railway**

1. Ir a: https://railway.com/project/de077c0f-c023-46d8-85c0-53dc5d2e9eed
2. Iniciar sesión si es necesario
3. Ver el proyecto "BYEBUT"

### **Paso 2: Configurar el Servicio Rust Sidecar**

#### **Opción A: Usar el servicio existente "rust-sidecar"**

1. En el dashboard, encontrar el servicio "rust-sidecar" (está offline)
2. Click en "Settings" del servicio rust-sidecar
3. Ir a la sección "Build & Deploy"

#### **Opción B: Crear nuevo servicio**

1. Click en "New Service"
2. Seleccionar "Deploy from GitHub repo"
3. Elegir el repo `ByeBut/byebut-remix`
4. Nombre del servicio: `rust-sidecar`

### **Paso 3: Configurar Build Settings**

**En "Build & Deploy" → "Build Settings":**

**Docker Configuration:**

- **Dockerfile path:** `rust-sidecar/Dockerfile`
- **Docker context:** `rust-sidecar`
- **Build command:** `cargo build --release` (si usa Nixpacks)
- **Start command:** `./target/release/byebut-sidecar` (si usa Nixpacks)

**Alternative Nixpacks Configuration:**
Si Railway detecta Nixpacks automáticamente, configurar:

```
Builder: Nixpacks
Build command: cd rust-sidecar && cargo build --release
Start command: cd rust-sidecar && ./target/release/byebut-sidecar
```

### **Paso 4: Configurar Variables de Entorno**

**En "Settings" → "Variables":**

Copiar y pegar estas variables de entorno:

```bash
HOST=0.0.0.0
PORT=8080
DATABASE_URL=postgresql://postgres.bcnlkieshcjseyyqnrwx:<DB_PASSWORD>@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=no-verify
JWT_SECRET=<JWT_SECRET>
SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
SUPABASE_SECRET_KEY=<SUPABASE_SECRET_KEY>
SUPABASE_JWKS_URL=https://bcnlkieshcjseyyqnrwx.supabase.co/auth/v1/.well-known/jwks.json
RUST_LOG=info
ENABLE_WEBSOCKET=true
ENABLE_METRICS=true
ENABLE_TRACING=true
ENABLE_FRAUD_DETECTION=true
```

### **Paso 5: Configurar Health Check**

**En "Settings" → "Health Check":**

- **Health check path:** `/api/health`
- **Health check timeout:** 300 segundos
- **Restart policy:** On failure
- **Max retries:** 10

### **Paso 6: Deploy**

1. Click en "Deploy" en el servicio rust-sidecar
2. Monitorear el build en la sección "Deployments"
3. Esperar a que el build termine (puede tomar 5-10 minutos)

### **Paso 7: Verificar Deployment**

**En el dashboard, verificar:**

- Status del servicio debe ser "Online"
- Logs no deben mostrar errores
- Health check debe pasar

**Test desde línea de comandos:**

```bash
curl https://rust-sidecar-production.up.railway.app/api/health
```

**Respuesta esperada:**

```json
{
  "status": "healthy",
  "service": "rust-sidecar",
  "version": "0.1.0"
}
```

---

## 🔍 **VERIFICACIÓN DE COMUNICACIÓN ENTRE SERVICIOS**

### **Test 1: Verificar que ambos servicios están online**

```bash
# Backend
curl https://byebut-remix-production.up.railway.app/health
curl https://byebut-remix-production.up.railway.app/api/health/redis

# Rust Sidecar
curl https://rust-sidecar-production.up.railway.app/api/health
```

`/api/health/redis` belongs to the backend service. The Rust sidecar does not expose that endpoint.

### **Test 2: Verificar comunicación interna**

En los logs del backend, buscar:

```
📡 Rust sidecar expected at http://rust-sidecar:8080
```

Si el Rust sidecar está online, el backend debería poder conectarse.

### **Test 3: Test de Swarm AI**

1. Abrir el frontend: https://www.byebut.com
2. Navegar al dashboard
3. Probar funcionalidad que usa Swarm AI
4. Verificar que funcione correctamente

---

## ⚠️ **PROBLEMAS COMUNES Y SOLUCIONES**

### **Problema 1: Build falla con "npm ci" error**

**Causa:** Railway está usando el Dockerfile del Node.js backend en lugar del Rust sidecar.

**Solución:**

- Verificar que "Dockerfile path" sea `rust-sidecar/Dockerfile`
- Verificar que "Docker context" sea `rust-sidecar`
- Si no funciona, intentar usar Nixpacks con los comandos específicos de Rust

### **Problema 2: Rust sidecar no responde**

**Causa:** El servicio no está corriendo o health check falla.

**Solución:**

- Verificar logs del servicio rust-sidecar
- Verificar que todas las variables de entorno estén configuradas
- Verificar que el puerto sea 8080

### **Problema 3: Backend no puede conectar con Rust sidecar**

**Causa:** `RUST_SIDECAR_URL` mal configurado o servicio rust-sidecar offline.

**Solución:**

- Verificar que `RUST_SIDECAR_URL=http://rust-sidecar:8080` en backend
- Verificar que servicio rust-sidecar esté online
- Verificar que ambos servicios estén en el mismo proyecto Railway

---

## 📊 **ARQUITECTURA FINAL**

```
Frontend (Vercel: https://www.byebut.com)
    ↓
Backend (Railway: https://byebut-remix-production.up.railway.app)
    ↓
Rust Sidecar (Railway: http://rust-sidecar:8080) ← ESTE ES EL SERVICIO A CONFIGURAR
    ↓
Database (Supabase: PostgreSQL)
```

---

## 🎯 **RESULTADO ESPERADO**

**Después de configuración exitosa:**

- ✅ Backend online en Railway
- ✅ Rust sidecar online en Railway
- ✅ Comunicación entre servicios funcionando
- ✅ Swarm AI funcional 24/7
- ✅ No depende de tu PC local

---

## 📝 **CHECKLIST FINAL**

- [ ] Servicio rust-sidecar creado/encontrado en dashboard
- [ ] Dockerfile path configurado: `rust-sidecar/Dockerfile`
- [ ] Docker context configurado: `rust-sidecar`
- [ ] Variables de entorno configuradas (todas las de arriba)
- [ ] Health check configurado: `/api/health`
- [ ] Deploy ejecutado y completado
- [ ] Servicio rust-sidecar online
- [ ] Health check respondiendo correctamente
- [ ] Backend puede conectar con rust-sidecar
- [ ] Swarm AI funcional en frontend

---

## 🆘 **SOPORTE**

Si tienes problemas:

1. Verificar logs del servicio rust-sidecar en Railway dashboard
2. Verificar que el Dockerfile `rust-sidecar/Dockerfile` exista en el repo
3. Verificar que las variables de entorno coincidan exactamente
4. Contactar soporte Railway si persisten problemas técnicos

---

**Estado actual:** Backend ✅ funcionando, Rust sidecar ⚠️ requiere configuración manual  
**Próximo paso:** Seguir instrucciones arriba para configurar Rust sidecar desde dashboard Railway
