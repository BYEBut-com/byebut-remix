# Demo Plan: 29-31 Agosto 2026

**Objetivo**: Demostrar el sistema ByeBut funcional (device → heartbeat → DB → dashboard) con 100 devices simultáneos, sin violar RLS.

**Demo oficial**: 31 Agosto, 10am  
**Última actualización**: 2026-08-28  
**Status**: ✅ IMPLEMENTACIÓN COMPLETA

---

## Fase 1: Preparación (29 ago)

### 1.1 Setup Ambiente

- [x] Verificar staging backend está corriendo (`npm run dev`)
- [x] Verificar Supabase staging DB está conectada
- [x] Verificar Redis staging está disponible
- [x] Crear test accounts: demo-user1@test.com, demo-user2@test.com
- [x] Generar JWT tokens para usuarios de test

### 1.2 Ejecutar Heartbeat Demo (5 minutos)

```bash
cd scripts/demo
python demo-heartbeat.py \
  --backend http://localhost:3002 \
  --duration 300 \
  --interval 10
```

**Validar**:

- Device 1 registrado para User 1 ✓
- Device 2 registrado para User 2 ✓
- 30+ heartbeats por device ✓
- RLS funciona: User 1 NO ve Device 2 ✓
- Datos en DB `devices_unified` intactos ✓

### 1.3 Ejecutar Stress Test (100 devices)

```bash
python stress-test-100-devices.py \
  --backend http://localhost:3001 \
  --devices 100 \
  --concurrency 10
```

**Validar**:

- 100 devices registrados exitosamente ✓
- p99 latency < 3s ✓
- 0 errores de duplicado ✓
- DB COUNT = 100 ✓

---

## Fase 2: Validación (30 ago)

### 2.1 RLS Verification Test

```bash
# Como User 1
GET /api/v1/devices/list
# Response: [device-u1]

# Como User 2
GET /api/v1/devices/list
# Response: [device-u2]

# Como User 1 - intentar acceder device-u2
GET /api/v1/devices/device-u2
# Response: 404 Not Found (no 403 - ocultar existencia)
```

### 2.2 Dashboard Integration Test

- [ ] Landing Page carga sin errores
- [ ] POST /api/devices/list devuelve devices correctos
- [ ] UI renderiza device list
- [ ] Timestamps están en UTC
- [ ] Storage mode se muestra correctamente

### 2.3 Monitoring Check

- [ ] Verificar logs en backend (no errores críticos)
- [ ] Revisar latency metrics
- [ ] Revisar error rate (debe ser < 1%)
- [ ] Revisar RLS hits (debe estar activo)

---

## Fase 3: Live Demo (31 ago, 10am)

**Duración**: 5-10 minutos  
**Audiencia**: Stakeholders, product team

### 3.1 Demo Script (5 min)

1. **Introducción (1 min)**
   - Explicar arquitectura: devices → heartbeat → DB → dashboard
   - Highlight: RLS isolation, multi-user support

2. **Device Registration (1 min)**
   - Mostrar curl/Postman request:

   ```bash
   POST /api/v1/devices/register
   {
     "device_id": "demo-phone-live",
     "device_type": "phone",
     "storage_mode": "cloud"
   }
   ```
   - Mostrar response: 200 OK

3. **Heartbeat Sending (1 min)**
   - Mostrar device enviando heartbeat:

   ```bash
   POST /api/v1/devices/heartbeat
   {
     "device_id": "demo-phone-live",
     "status": "online",
     "battery_level": 85
   }
   ```
   - Explicar: updates `last_heartbeat` en DB

4. **Dashboard View (1 min)**
   - Abrir landing page en navegador
   - Mostrar lista de devices
   - Mostrar que solo ve su propio device
   - Cambiar user → mostrar device diferente

5. **RLS Verification (1 min)**
   - Abrir Supabase SQL editor
   - Ejecutar query como User 1 (filtra automáticamente)
   - Ejecutar query como User 2 (datos diferentes)
   - Explicar: RLS evita data leakage

### 3.2 Stress Test Results (opcional, 2 min)

- Mostrar gráfico de latencies
- Explcar: 100 devices simultáneos, p99 < 3s
- Explcar: 0 duplicados, 0 data corruption

---

## Setup Técnico

### Variables de Entorno Necesarias

```bash
# .env o .env.staging
BACKEND_URL=http://localhost:3001
SUPABASE_URL=https://staging.supabase.com
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
DEVICE_JWT_SECRET=demo-secret-123
REDIS_URL=redis://localhost:6379

# Demo-specific
DEMO_USER1_TOKEN=<jwt_token_user1>
DEMO_USER2_TOKEN=<jwt_token_user2>
DEMO_USER_TOKEN=<jwt_token_for_stress>
```

### Endpoints Críticos

- `POST /api/v1/devices/register` - Device registration
- `POST /api/v1/devices/heartbeat` - Heartbeat (NEW)
- `GET /api/v1/devices/list` - List devices (RLS enforced)
- `GET /api/v1/devices/:device_id` - Get device (RLS enforced)

### Database Checks

```sql
-- Verificar devices_unified
SELECT COUNT(*) FROM devices_unified; -- Should match registration count

-- Verificar RLS
SELECT * FROM devices_unified WHERE user_id = 'user-1'; -- Only user 1's devices

-- Verificar timestamps
SELECT device_id, last_heartbeat FROM devices_unified ORDER BY last_heartbeat DESC;
```

---

## Troubleshooting

### Device no registrado

- Verificar JWT token válido
- Verificar user existe en auth.users
- Verificar payload matches schema

### Heartbeat falla 404

- Verificar device_id es correcto
- Verificar device está registrado en DB
- Verificar user_id matches (RLS)

### Latency alta en stress test

- Revisar DB indexes
- Revisar Redis connection
- Revisar network latency
- Reducir concurrency si necesario

### RLS no funciona

- Verificar policies en Supabase: `SELECT * FROM pg_policies`
- Verificar JWT contiene user_id
- Verificar requireAuth middleware extrae user_id correctamente

---

## Checklist Final (31 ago, 9am)

- [ ] Backend staging está corriendo
- [ ] DB staging conectado y listo
- [ ] Test accounts creados (demo-user1, demo-user2)
- [ ] JWT tokens generados
- [ ] Landing page desplegada
- [ ] Scripts de demo listos
- [ ] Logs monitoreados
- [ ] Rollback plan preparado
- [ ] Rehearsal completado

---

## Success Criteria

✅ **Demo exitoso si**:

1. Device registra exitosamente
2. Heartbeat enviado y registrado en DB
3. Dashboard actualiza con nuevo device
4. User 1 ≠ User 2 (RLS funciona)
5. Stress test: 100 devices, p99 < 3s, 0 errores

❌ **Demo fallido si**:

- Cualquier error 5xx
- Latency p99 > 3s
- Data leakage entre usuarios
- Device no aparece en dashboard

---

## Retrospectiva Post-Demo

**Después del demo (31 ago, 11am)**:

- [ ] Recopilar feedback
- [ ] Documentar issues encontrados
- [ ] Priorizar fixes para próxima fase
- [ ] Actualizar roadmap

---

_Última actualización: 2026-08-28_
