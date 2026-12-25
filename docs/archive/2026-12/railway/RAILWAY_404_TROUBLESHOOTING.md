> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🚨 Railway 404 Error - Troubleshooting Guide

**Problema:** Todos los endpoints devuelven 404
**URL:** [https://byebut-remix-production.up.railway.app](https://byebut-remix-production.up.railway.app)
**Fecha:** 19 Agosto 2026

---

## 🔍 Síntomas

````bash
curl [https://byebut-remix-production.up.railway.app/](https://byebut-remix-production.up.railway.app/)
# → 404 Not Found

curl [https://byebut-remix-production.up.railway.app/health](https://byebut-remix-production.up.railway.app/health)

curl [https://byebut-remix-production.up.railway.app/salud](https://byebut-remix-production.up.railway.app/salud)

```text
---

## 🎯 Causas Posibles

### 1. Servidor No Arrancó

**Señales:**

- Logs no muestran "Server listening on port X"
- Health checks fallan constantemente
- No hay tráfico HTTP en logs de red

**Solución:**
Revisar logs de build y runtime para encontrar el error

### 2. Build Falló

**Señales:**

- Deployment marcado como "FAILED"
- Errores de compilación TypeScript
- Dependencias faltantes

**Solución:**

```bash
railway logs --filter "build"

```text
### 3. Variables de Entorno Faltantes

**Señales:**

- Error: "JWT_SECRET is required"
- Error: "DATABASE_URL is required"
- Server se cierra inmediatamente

**Solución:**
Verificar que todas las variables estén configuradas

### 4. Puerto Incorrecto

**Señales:**

- Server arranca pero no responde
- Health checks timeout
- EADDRINUSE error

**Solución:**
Verificar que `PORT` variable esté configurada

### 5. Start Command Incorrecto

**Señales:**

- Build exitoso pero runtime falla
- "Cannot find module" errors
- Process exits immediately

**Solución:**
Verificar `package.json` scripts

---

## ✅ Diagnóstico Paso a Paso

### Paso 1: Verificar Estado del Deployment

```bash
railway status

```text
**Resultado esperado:**

```✓ Service is deployed
✓ Health checks passing

```text
### Paso 2: Ver Logs de Build

```bash
railway logs --filter "build" --tail 100

```text
**Buscar:**

- ✅ `npm install` completado
- ✅ `tsc` compilación exitosa
- ❌ Errores de npm
- ❌ Errores de TypeScript

### Paso 3: Ver Logs de Runtime

```bash
railway logs --tail 100

```text
**Buscar:**

- ✅ `Server listening on port 3002`
- ✅ `Database connected`
- ❌ `Error:` cualquier error
- ❌ `Exited with code 1`

### Paso 4: Verificar Variables

```bash
railway variables list

```text
**Variables críticas:**

- `PORT` = 3002 (o vacío para que Railway asigne)
- `NODE_ENV` = production
- `DATABASE_URL` = postgresql://...
- `JWT_SECRET` = (valor largo)
- `SESSION_SECRET` = (valor largo)
- `SUPABASE_URL` = [https://...](https://...)
- `SUPABASE_SERVICE_ROLE_KEY` = ey...

### Paso 5: Test Manual

```bash
# Ver si el puerto está abierto

railway run -- node -e "console.log('Port:', process.env.PORT)"

# Ver variables

railway run -- env | grep NODE_ENV
railway run -- env | grep PORT

```text
---

## 🔧 Soluciones Comunes

### Solución 1: Rebuild Completo

```bash
# Forzar rebuild desde cero

railway redeploy --clear-cache

```text
### Solución 2: Verificar package.json

Asegúrate de que `package.json` tenga:

```json
{
  "scripts": {
    "start": "node server/index.js",
    "build": "tsc"
  },
  "type": "module"
}

```text
### Solución 3: Verificar Start Command en Railway

1. Railway Dashboard → Settings
2. Buscar "Start Command"
3. Debe estar vacío (usa package.json) o:
   ```   node server/index.js
````

### Solución 4: Agregar Health Check Simple

Si el servidor arranca pero health check falla, agrega este endpoint básico:

````typescript
// server/index.ts
app.get('/ping', (req, res) => {
  res.send('pong');
});

```text
Luego en Railway Settings:

- Health Check Path: `/ping`

### Solución 5: Verificar TypeScript Build

```bash
# Local

npm run build

# Ver si hay errores
# Si hay errores locales, también habrá en Railway

```text
---

## 📊 Checklist de Verificación

### Build

- [ ] `npm install` completa sin errores
- [ ] TypeScript compila sin errores (`tsc`)
- [ ] No hay dependencias faltantes
- [ ] `node_modules` se genera correctamente

### Runtime

- [ ] Server arranca (`Server listening on port...`)
- [ ] Database se conecta
- [ ] Redis se conecta (si aplica)
- [ ] No hay errores en logs

### Configuración

- [ ] `PORT` variable configurada (o vacía)
- [ ] `NODE_ENV=production`
- [ ] Todas las variables de entorno configuradas
- [ ] `railway.toml` correcto

### Networking

- [ ] Puerto correcto expuesto
- [ ] Health check path correcto
- [ ] Domain configurado
- [ ] HTTPS funcionando

---

## 🚨 Errores Comunes y Sus Soluciones

### Error: "Server listening on port 3002" pero 404

**Causa:** Reverse proxy o routing incorrecto

**Solución:**

```typescript
// Asegúrate de tener esto en server/index.ts
app.set('trust proxy', 1);

```text
### Error: "Cannot find module './dist/server/index.js'"

**Causa:** Build output en directorio incorrecto

**Solución en package.json:**

```json
{
  "main": "server/index.js",
  "type": "module"
}

```text
### Error: "EADDRINUSE: address already in use"

**Causa:** Puerto ya ocupado o variable PORT incorrecta

**Solución:**

```typescript
const PORT = process.env.PORT || 3002;
// NO usar solo: const PORT = 3002;

```text
### Error: "Module not found: @supabase/supabase-js"

**Causa:** Dependencia no instalada

**Solución:**

```bash
npm install @supabase/supabase-js
git add package.json package-lock.json
git commit -m "fix: add missing dependency"
git push

```text
---

## 🔍 Debug Avanzado

### Ver Variables de Entorno en Runtime

```bash
railway run -- env

```text
### Ejecutar Server Localmente con Variables de Railway

```bash
# Exportar variables

railway variables export > .env.railway

# Cargar y ejecutar

source .env.railway
npm run dev

```text
### Verificar Conectividad de Database

```bash
railway run -- node -e "
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
pool.query('SELECT 1').then(() => console.log('DB OK')).catch(console.error);
"

```text
---

## 📞 Comandos de Railway Útiles

```bash
# Ver status general

railway status

# Ver logs en tiempo real

railway logs --tail

# Ver logs de build

railway logs --filter "build"

# Ver logs de error

railway logs --filter "error"

# Forzar redeploy

railway redeploy

# Ejecutar comando en contenedor

railway run -- <comando>


railway variables list

# Agregar variable

railway variables set KEY=value

```text
---

## 🎯 Solución Recomendada

Si todo lo demás falla, estos son los pasos para un deployment limpio:

### 1. Verificar Local Primero

```bash
# Asegurarse de que funciona local

npm install
npm run build
npm start

# Test endpoints

curl [http://localhost:3102/](http://localhost:3102/)
curl [http://localhost:3102/health](http://localhost:3102/health)
curl [http://localhost:3102/salud](http://localhost:3102/salud)

```text
### 2. Commit y Push

```bash
git add .
git commit -m "fix: railway deployment"
git push origin main

```text
### 3. Verificar Variables en Railway

```bash
railway variables list | grep -E "PORT | NODE_ENV | DATABASE | JWT"

```text
### 4. Forzar Rebuild

```bash
railway redeploy --clear-cache

```text
### 5. Monitorear Logs

```bash
railway logs --tail

```text
---

## 📧 Si Nada Funciona

1. **Rollback a deployment anterior:**

   ```bash
   railway rollback
````

1. **Crear nuevo servicio en Railway:**
   - Fresh start con configuración limpia
   - Re-importar desde GitHub

1. **Contactar soporte de Railway:**
   - [https://railway.app/help](https://railway.app/help)

---

**Última actualización:** 19 Agosto 2026
**Próxima acción:** Revisar logs de Railway dashboard
