> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🚨 Railway Deployment - Fix Health Check Issue

**Problema:** Railway está intentando hacer health check en `/salud` pero falla
**Fecha:** 19 Agosto 2026

---

## 🔍 Diagnóstico del Problema

Los logs muestran:

````Path: /salud
El intento #1 falló y el servicio no está disponible

```text
**Causas posibles:**

1. Railway está usando configuración de `/salud` en lugar de `/health`
2. El servidor no está arrancando correctamente
3. Puerto incorrecto o variable de entorno faltante
4. Dependencias faltantes o error en build

---

## ✅ Solución 1: Actualizar Health Check Path en Railway Dashboard

### Opción A: Dashboard de Railway (Recomendado)

1. Ir a: [https://railway.app](https://railway.app)
2. Seleccionar proyecto "ByeBut"
3. Ir a Settings → Deploy
4. Buscar "Health Check Path"
5. Cambiar de `/salud` a `/health`
6. Guardar y redesplegar

### Opción B: Actualizar railway.toml

El archivo `railway.toml` ya tiene la configuración correcta:

```toml
[deploy]
healthcheckPath = "/health"
healthcheckTimeout = 300

```text
Si Railway no la está respetando, necesitas forzar la actualización desde el dashboard.

---

## ✅ Solución 2: Agregar Endpoint `/salud` como Alias

Si no puedes cambiar la configuración de Railway, agrega un alias en tu código:

### Modificar `server/index.ts`

Busca la línea donde está el health check:

```typescript
app.get('/health', healthCheck);

```text
Y agrega justo después:

```typescript
// Alias para Railway (español)
app.get('/salud', healthCheck);

```text
Esto creará ambos endpoints y Railway podrá acceder.

---

## ✅ Solución 3: Verificar Variables de Entorno

El servidor necesita estas variables para arrancar:

```bash
# Verificar en Railway Dashboard → Variables

PORT=3002
NODE_ENV=production
DATABASE_URL=<tu_supabase_connection_string>
SUPABASE_URL=<tu_supabase_url>
SUPABASE_SERVICE_ROLE_KEY=<tu_service_role_key>
JWT_SECRET=<tu_jwt_secret>
SESSION_SECRET=<tu_session_secret>

```text
**Verificar con Railway CLI:**

```bash
railway variables list

```text
---

## ✅ Solución 4: Verificar Build Logs

```bash
# Ver logs de build

railway logs --filter "build"

# Ver logs de runtime

railway logs --tail 50

```text
**Errores comunes:**

- `Module not found` → Dependencia faltante
- `Port already in use` → Variable PORT incorrecta
- `Cannot connect to database` → DATABASE_URL incorrecta
- `JWT_SECRET is required` → Variables de seguridad faltantes

---

## 🔧 Fix Rápido (Código)

Voy a agregar el endpoint `/salud` como alias:

```typescript
// server/index.ts
// Después de la línea: app.get('/health', healthCheck);

// Alias para Railway health check (español)
app.get('/salud', healthCheck);

// También agregar versión de API
app.get('/api/salud', async (req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    service: 'backend',
  });
});

```text
---

## 🧪 Verificar Localmente

Antes de desplegar, verifica que funciona localmente:

```bash
# Iniciar servidor

npm run dev

# En otra terminal, probar endpoints

curl [http://localhost:3102/health](http://localhost:3102/health)
curl [http://localhost:3102/salud](http://localhost:3102/salud)
curl [http://localhost:3102/api/health](http://localhost:3102/api/health)

# Deberían devolver 200 OK

```text
---

## 🚀 Redesplegar a Railway

### Método 1: Git Push (Recomendado)

```bash
git add server/index.ts
git commit -m "fix: add /salud endpoint for Railway health check"
git push origin main

```text
Railway desplegará automáticamente.

### Método 2: Railway CLI

```bash
railway up

```text
---

## 📊 Monitorear Deploy

```bash
# Ver logs en tiempo real

railway logs --tail

# Buscar el mensaje de inicio

railway logs --filter "Server listening"

# Verificar health check

railway logs --filter "salud"

```text
**Mensaje esperado:**

```Server listening on port 3002
GET /salud 200 - - ms

```text
---

## 🎯 Checklist de Verificación

### Pre-Deploy

- [ ] `/health` endpoint existe en código
- [ ] `/salud` endpoint agregado como alias
- [ ] Variables de entorno configuradas en Railway
- [ ] `railway.toml` con `healthcheckPath = "/health"`

### Post-Deploy

- [ ] Build exitoso (sin errores)
- [ ] Server arrancó (ver logs "Server listening")
- [ ] Health check pasando
- [ ] No hay errores en logs

### Verificación Externa

```bash
# Desde tu máquina local

curl [https://byebut-backend-production.railway.app/health](https://byebut-backend-production.railway.app/health)
curl [https://byebut-backend-production.railway.app/salud](https://byebut-backend-production.railway.app/salud)
curl [https://byebut-backend-production.railway.app/api/health](https://byebut-backend-production.railway.app/api/health)

#
# {"status":"ok","timestamp":"...","uptime":123}

```text
---

## 🚨 Si Sigue Fallando

### 1. Revisar Build Logs Completos

```bash
railway logs --filter "build" --tail 200

```text
Buscar errores de:

- Instalación de dependencias
- Compilación de TypeScript
- Variables de entorno faltantes

### 2. Verificar Runtime Logs

```bash
railway logs --tail 200

```text
Buscar:

- `Error: Cannot find module` → npm install faltante
- `EADDRINUSE` → Puerto ocupado
- `Connection refused` → Database no accesible
- `JWT_SECRET is required` → Variable faltante

### 3. Verificar Puerto

Railway asigna automáticamente un puerto. Tu código debe usar:

```typescript
const PORT = process.env.PORT || 3002;

```text
**NO hardcodear el puerto a 3002 sin el fallback.**

### 4. Verificar Database Connection

```bash
# Test de conexión a Supabase

railway run -- node -e "
  const { createClient } = require('@supabase/supabase-js');
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  client.from('profiles').select('count').then(console.log).catch(console.error);
"

```text
---

## 📞 Comandos de Emergencia

### Forzar Redespliegue

```bash
railway redeploy

```text
### Rollback a Despliegue Anterior

```bash
railway rollback

```text
### Ver Estado del Servicio

```bash
railway status

```text
### Ejecutar Comando en Contenedor

```bash
railway run -- node --version
railway run -- env | grep PORT

```text
---

## 💡 Mejores Prácticas

### 1. Múltiples Endpoints de Health Check

```typescript
// Health check simple
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Alias para diferentes idiomas
app.get('/salud', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Health check detallado
app.get('/api/health', async (req, res) => {
  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    services: {
      database: await checkDatabaseHealth(),
      redis: await checkRedisHealth(),
      rust: await rustBridge.healthCheck(),
    },
  };
  res.status(200).json(health);
});

```text
### 2. Logging del Health Check

```typescript
app.get('/health', (req, res) => {
  // NO loggear cada health check (genera demasiados logs)
  // Railway hace check cada 10 segundos
  res.status(200).json({ status: 'ok' });
});

```text
### 3. Timeout Apropiado

En `railway.toml`:

```toml
healthcheckTimeout = 300  # 5 minutos

```text
Esto le da tiempo al servidor para:

- Instalar dependencias
- Compilar código
- Conectar a database
- Inicializar servicios

---

## 🎯 Solución Inmediata (Copy-Paste)

Agrega esto en `server/index.ts` después de la línea 120:

```typescript
// ─── Health checks ─────────────────────────────────────────────────────────
app.get('/health', healthCheck);
app.get('/salud', healthCheck); // ← AGREGAR ESTA LÍNEA

```text
Luego:

```bash
git add server/index.ts
git commit -m "fix: add /salud endpoint for Railway"
git push origin main

```text
Railway desplegará automáticamente y el health check debería pasar.

---

**Última actualización:** 19 Agosto 2026
**Estado:** SOLUCIÓN PENDIENTE DE APLICAR
````
