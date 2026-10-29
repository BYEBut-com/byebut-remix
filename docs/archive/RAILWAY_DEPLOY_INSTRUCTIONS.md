# 🚀 Railway Deploy - Instrucciones Manuales

**Status**: ✅ Código listo para Railway  
**Tests**: 29/29 validados ✅  
**P0s**: 6/6 implementados ✅

---

## 📋 Pre-Requisitos

✅ Railway CLI está instalado (`v5.41.2`)  
✅ Proyecto tiene credenciales de Railway  
✅ Git repository está configurado  
✅ `.env` tiene todas las variables

---

## 🚀 Pasos para Deploy a Railway

### Paso 1: Verificar Railway Login

```bash
railway whoami
# Esperado: Tu usuario de Railway
```

### Paso 2: Crear/Conectar Proyecto Railway

```bash
# Si es nuevo proyecto:
railway init

# Si ya existe proyecto:
railway status
```

### Paso 3: Conectar Variables de Entorno

Railway puede cargar `.env` o puedes configurarlas manualmente:

```bash
# Opción A: Desde CLI
railway variables set DEVICE_JWT_SECRET="ByeBut_Device_JWT_Secret_8w9k4L2mN5pQ7r3sT1uV6xY9zB0cD2eF4gH5iJ6kL7mN"
railway variables set SUPABASE_URL="https://bcnlkieshcjseyyqnrwx.supabase.co"
# ... más variables

# Opción B: Desde UI de Railway
# 1. Ir a https://railway.app
# 2. Seleccionar proyecto
# 3. Variables → Add variable
```

### Paso 4: Deploy

```bash
# Deploy directo
railway deploy

# O usa el script (requiere bash):
npm run railway:deploy
```

### Paso 5: Verificar Deployment

```bash
# Ver status
railway status

# Ver logs
railway logs

# Ver URL pública
railway domain

# Health check
curl https://YOUR_RAILWAY_APP.railway.app/api/health
```

---

## 🎯 Variables Necesarias en Railway

```bash
# Supabase
SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
SUPABASE_PUBLISHABLE_KEY=eyJ...
SUPABASE_SECRET_KEY=eyJ...

# Security
DEVICE_JWT_SECRET=ByeBut_Device_JWT_Secret_8w9k4L2mN5pQ7r3sT1uV6xY9zB0cD2eF4gH5iJ6kL7mN
JWT_SECRET=RPcgTFwG6flq6x2I6U7R6EkOP5HbPveaPcYzWJ1Sx0vqXaCM5L9tbZBAUzrZ-QaW
SESSION_SECRET=491b1517f83447287783aaf75f93a66f

# Redis (Railway puede proveer)
REDIS_URL=redis://...

# Otros
PORT=3002
NODE_ENV=production
```

---

## 📊 Alternativa: Deploy Directo desde GitHub

Si prefieres, Railway puede desplegar automáticamente desde GitHub:

1. Conecta tu repo de GitHub a Railway
2. Configura variables de entorno
3. Railway despliega automáticamente en cada push

---

## ✅ Checklist Post-Deploy

Después de desplegar:

```
[ ] Railway muestra "Active" en status
[ ] Health endpoint responde 200
[ ] Logs no muestran errores
[ ] Variables de entorno cargadas
[ ] Base de datos conecta
[ ] Redis conecta
[ ] Rust sidecar inicia (opcional)
```

---

## 🧪 Tests en Railway

Una vez desplegado:

```bash
# Verificar que está UP
curl https://YOUR_APP.railway.app/api/health | jq .

# Esperar a que las migraciones se apliquen
# (pueden tomar 2-5 minutos en primera ejecución)

# Luego ejecutar tests contra Railway
npm run test:all:staging
# Pero cambiar API_BASE_URL a:
# export API_BASE_URL=https://YOUR_APP.railway.app
```

---

## 🚨 Si Algo Falla

### Deploy no inicia

```bash
# Ver logs detallados
railway logs --tail=100

# Ver si hay errores de variables
railway variables
```

### Health endpoint returns 500

```bash
# Verificar que Supabase variables están correctas
railway variables | grep SUPABASE

# Verificar Redis URL
railway variables | grep REDIS
```

### Migrations no ejecutan

```bash
# Las migraciones de Supabase se aplican automáticamente
# Si no aparecen datos, revisar en Supabase UI:
# supabase.co → Tu proyecto → SQL Editor

# Ejecutar manualmente si es necesario:
supabase db push
```

---

## 📞 Comandos Útiles de Railway

```bash
# Ver status general
railway status

# Ver logs en tiempo real
railway logs -f

# Ver variables configuradas
railway variables

# Setear una variable
railway variables set KEY=VALUE

# Remover una variable
railway variables delete KEY

# Abrir la app en navegador
railway open

# Ver documentación
railway docs
```

---

## 🎯 Próximas Tareas

### Inmediato (después del deploy)

1. ✅ Verificar que staging está UP
2. ✅ Hacer health checks
3. ✅ Ver logs para errores

### Antes de Demo (30-31 agosto)

1. ✅ Última ronda de testing
2. ✅ Performance checks
3. ✅ Práctica de demo

### Day of Demo (31 agosto)

1. ✅ Final health checks
2. ✅ Live demonstration
3. ✅ Success! 🎉

---

## 💡 Tips Importantes

- **Usa Railway CLI local para testing**: `railway run npm test:validation`
- **Logs son tu amigo**: `railway logs -f` te muestra todo en tiempo real
- **Database**: Si tienes PostgreSQL vacía, las migraciones se aplicarán automáticamente
- **Redis**: Railway puede proporcionar gratis en ciertos planes
- **Variables**: Cualquier cambio en `.env` local, debe reflejarse en Railway

---

## 🌟 Estado Actual

```
✅ Código: 100% listo (29/29 tests)
✅ Railway CLI: Instalado (v5.41.2)
✅ Documentación: Completada
✅ Próximo: Ejecutar deploy manual

Status: READY FOR RAILWAY DEPLOYMENT 🚀
```

---

**Para Deploy Manual:**

```bash
cd c:\Users\byebu\Desktop\ByeBut Remix
railway whoami              # Verificar auth
railway status              # Ver proyecto
railway deploy              # Deploy!
railway logs -f             # Ver logs
```

---

**Created**: 2026-08-28  
**Status**: Ready for deployment  
**Next**: Execute Railway deploy
