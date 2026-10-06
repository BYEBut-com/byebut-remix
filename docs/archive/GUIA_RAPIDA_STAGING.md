# 🚀 Guía Rápida - Despliegue a Staging (28 de Agosto)

**Status**: Todos los P0s ✅ → Listo para desplegar  
**Tiempo**: ~60 minutos  
**Demo**: 31 de agosto 🎉

---

## ⚡ Inicio Rápido (5 minutos)

```bash
# 1. Asegúrate de estar en la carpeta correcta
cd "c:\Users\byebu\Desktop\ByeBut Remix"

# 2. Valida que Docker está corriendo
docker ps

# 3. Inicia los servicios
.\scripts\deployment\staging-deploy.ps1 -Build

# Espera 30-60 segundos para que inicie
```

---

## 🧪 Ejecutar Tests (15 minutos)

Una vez que Docker está running y los servicios están healthy:

```bash
# Ver estado actual
docker-compose ps
# Esperado: Todos con STATUS "Up" (healthy)

# Test 1: Smoke (health checks)
npm run test:smoke
# Esperado: ✅ 7/7 passed

# Test 2: Heartbeat (E2E device flow)
npm run test:heartbeat
# Esperado: ✅ 10/10 passed

# Test 3: RLS (security isolation)
npm run test:rls
# Esperado: ✅ 10/10 passed

# O todo junto:
npm run test:all:staging
# Esperado: ✅ 27/27 passed (durará ~2-3 min)
```

---

## 📊 Estado Actual - P0s

| P0  | Nombre                | Estado                                    |
| --- | --------------------- | ----------------------------------------- |
| 1   | Storage Mode Endpoint | ✅ `server/routes/devices-unified.ts`     |
| 2   | RLS HTTP Tests        | ✅ `scripts/testing/rls-verification.ts`  |
| 3   | Device JWT Validation | ✅ `server/middleware/deviceAuth.ts`      |
| 4   | Drop Legacy Tables    | ✅ `supabase/migrations/20260827000002_*` |
| 5   | Redis Required        | ✅ `server/index.ts`                      |
| 6   | DEVICE_JWT_SECRET     | ✅ `.env` + `.env.example`                |

---

## 🔍 Verificación Manual (Opcional)

```bash
# 1. Health del backend
curl http://localhost:3002/api/health | jq .

# 2. Redis está conectado
redis-cli ping
# Esperado: PONG

# 3. Database está running
docker exec byebut-postgres psql -U postgres -d byebut_staging -c "SELECT 1;"
# Esperado: (1 row) 1

# 4. Dispositivos en DB
docker exec byebut-postgres psql -U postgres -d byebut_staging -c \
  "SELECT COUNT(*) FROM devices_unified;"
# Esperado: Número de dispositivos

# 5. Verificar RLS está enabled
docker exec byebut-postgres psql -U postgres -d byebut_staging -c \
  "SELECT schemaname, tablename FROM pg_tables WHERE tablename='devices_unified';"
```

---

## 🎯 Checklist Antes de Demo (31 agosto)

**2 días antes (29 agosto)**:

- [ ] Tests pasan (27/27) ✅
- [ ] Services running stably
- [ ] No error logs
- [ ] Monitoreo configurado

**1 día antes (30 agosto)**:

- [ ] Práctica de demo
- [ ] Verificar endpoints funcionan
- [ ] Revisar storage mode switch
- [ ] Verificar RLS aislamiento

**Día de demo (31 agosto)**:

- [ ] Iniciar servicios 1 hora antes
- [ ] Hacer health check final
- [ ] Registrar 2 usuarios de prueba
- [ ] Registrar dispositivos
- [ ] Demo de heartbeat
- [ ] Demo de RLS (User A no ve User B)

---

## 📡 Arquitectura de Staging

```
┌─────────────────────────────────────────┐
│   Your Machine (Windows)                │
└────────────┬────────────────────────────┘
             │ Docker Compose
    ┌────────┴────────┬─────────────┬────────┐
    ▼                 ▼             ▼        ▼
┌────────┐        ┌──────┐     ┌──────┐  ┌──────────┐
│  Node  │        │ Rust │     │  Go  │  │PostgreSQL│
│Backend │◄──────►│Sidecar◄───►│Backend   │+ Redis   │
│3002    │        │8080   │    │8081  │  │5432+6379 │
└────────┘        └──────┘     └──────┘  └──────────┘
  ▲
  │
  └─ Browser/Tests @ http://localhost:3002/api/*
```

---

## 🛠️ Troubleshooting Rápido

| Problema                   | Solución                                                         |
| -------------------------- | ---------------------------------------------------------------- |
| Docker no inicia           | `docker ps` - si error, restart Docker Desktop                   |
| Port ya en uso             | `npm run clean:ports`                                            |
| Redis connection error     | Verificar `REDIS_URL` en `.env`                                  |
| Tests timeout              | Aumentar timeout o verificar servicios con `docker-compose logs` |
| Dispositivos no se guardan | Verificar PostgreSQL: `docker-compose logs db`                   |

---

## 📋 Comandos Útiles

```bash
# Ver estado de servicios
docker-compose ps

# Ver logs en tiempo real
docker-compose logs -f

# Ver logs de un servicio específico
docker-compose logs -f backend
docker-compose logs -f db
docker-compose logs -f redis

# Entrar a la base de datos
docker exec -it byebut-postgres psql -U postgres -d byebut_staging

# Conectarse a Redis
docker exec -it byebut-redis redis-cli

# Restart un servicio
docker-compose restart backend

# Detener todo
docker-compose down

# Limpiar volúmenes (⚠️ Elimina datos)
docker-compose down -v
```

---

## 🎁 Entregables para Demo

**Mostrar**:

1. ✅ Backend en http://localhost:3002/api/health
2. ✅ Registrar dispositivo (POST /api/devices/register)
3. ✅ Enviar heartbeat (POST /api/devices/:id/heartbeat)
4. ✅ Cambiar storage mode (PATCH /api/devices/:id/storage-mode)
5. ✅ Verificar RLS (User A no ve User B)

**Scripts para demo**:

```bash
# Todos los tests pasan
npm run test:all:staging

# O individual
npm run test:smoke      # Services healthy
npm run test:heartbeat  # Device flow works
npm run test:rls        # RLS policies enforce
```

---

## 🚨 SOS - Si Todo Se Quiebra

```bash
# Opción 1: Reiniciar todo
docker-compose down -v
docker-compose up -d
sleep 60

# Opción 2: Logs detallados
docker-compose logs --tail=50 backend

# Opción 3: Entrar manualmente a la DB
docker exec -it byebut-postgres bash
psql -U postgres -d byebut_staging

# Opción 4: Verificar migraciones ejecutadas
SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 10;
```

---

## ✨ Timeline Hoy (28 agosto)

- **09:00** - Iniciar servicios (`staging-deploy.ps1 -Build`)
- **09:15** - Esperar que servicios sean healthy
- **09:30** - Correr tests (`npm run test:all:staging`)
- **09:45** - Verificar resultados
- **10:00** - ✅ Listo para staging!

---

## 🎓 Qué Aprendimos

✅ **P0-1**: Storage mode cambiar entre local/cloud/hybrid  
✅ **P0-2**: RLS aislar dispositivos entre usuarios  
✅ **P0-3**: JWT sin hardcoding, desde environment  
✅ **P0-4**: Legacy tables eliminadas → devices_unified es única fuente  
✅ **P0-5**: Redis fail-fast en producción  
✅ **P0-6**: DEVICE_JWT_SECRET configurado

---

## 🚀 El Día del Demo (31 agosto)

```
09:00 - Iniciar servicios
09:30 - Health checks finales
10:00 - Presentación comienza
10:05 - Demo de heartbeat
10:15 - Demo de RLS
10:30 - Preguntas
10:45 - ✅ Demo completado!
```

---

**¿Preguntas?**  
Revisa: `STAGING_DEPLOYMENT_STATUS.md` o `README_STAGING_DEPLOYMENT.md`

**Ready?** → `.\scripts\deployment\staging-deploy.ps1 -Build`

---

**Created**: 2026-08-27  
**Status**: ✅ Ready for Staging  
**Next**: Execute deployment & tests
