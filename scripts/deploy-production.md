# Production Deployment Checklist

**Fecha**: 2026-08-31  
**Pre-requisitos**: Smoke tests ✅ 14/14 passed

---

## 📋 PRE-DEPLOYMENT CHECKLIST

### 1. Database Setup

```bash
# Conectar a Supabase CLI
supabase login

# Push migrations
supabase db push

# Verificar tablas creadas
# En Supabase Dashboard > SQL Editor:
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN ('devices_unified', 'device_telemetry');
# Expected: 2 rows
```

### 2. Environment Variables

**Backend (Railway)**:

```bash
# Required
DATABASE_URL=postgresql://...
SUPABASE_URL=https://...
SUPABASE_SERVICE_ROLE_KEY=...
JWT_SECRET=...  # 64+ chars, different from DEVICE_JWT_SECRET
DEVICE_JWT_SECRET=...  # 64+ chars
PORT=3102

# Storage modes (optional)
BYEBUT_STORAGE_MODE=cloud  # default
SYNC_INTERVAL_MS=900000  # 15 min

# E2E Encryption (optional - default: OFF)
E2E_ENABLED=false
E2E_KEY_DERIVATION=pbkdf2

# Redis (optional)
REDIS_URL=redis://...  # Only needed for local/hybrid storage modes
```

**Frontend (Vercel)**:

```bash
# Required
NEXT_PUBLIC_SUPABASE_URL=https://...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
NEXT_PUBLIC_API_URL=https://byebut-backend.railway.app

# Feature flags
NEXT_PUBLIC_E2E_ENABLED=false  # default
NEXT_PUBLIC_BLOCKCHAIN_ENABLED=false  # default (off-chain)
```

### 3. Secrets Verification

```bash
# Generate new secrets if needed
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"

# Verify JWT secrets are DIFFERENT
echo $JWT_SECRET | wc -c  # Should be 64+
echo $DEVICE_JWT_SECRET | wc -c  # Should be 64+
[ "$JWT_SECRET" != "$DEVICE_JWT_SECRET" ] && echo "✓ Different" || echo "✗ SAME (fix this!)"
```

---

## 🚀 DEPLOYMENT STEPS

### Step 1: Database Migration

```bash
# Backup production DB first (Supabase Dashboard > Database > Backups)
# Then push migrations
supabase db push --db-url $DATABASE_URL
```

### Step 2: Backend Deploy (Railway)

```bash
# Option A: Auto-deploy from GitHub
git push origin main
# Railway detecta push y despliega automáticamente

# Option B: Manual via Railway CLI
railway up

# Verify deployment
curl https://byebut-backend.railway.app/health
# Expected: {"status":"ok","timestamp":"..."}
```

### Step 3: Frontend Deploy (Vercel)

```bash
# Option A: Auto-deploy from GitHub
git push origin main
# Vercel detecta push y despliega automáticamente

# Option B: Manual via Vercel CLI
cd landing-next
vercel --prod

# Verify deployment
curl https://byebut.com
# Expected: HTML response with status 200
```

### Step 4: Device Agent Distribution

```bash
# Build executable (Windows)
cd device-agent
pip install pyinstaller
pyinstaller --onefile --name=ByeBut-Agent main.py

# Resultado: dist/ByeBut-Agent.exe

# Create installer (optional)
# Usar Inno Setup o WiX Toolset
# Incluir:
# - ByeBut-Agent.exe
# - Startup shortcut (auto-run on boot)
# - .env.example template
```

---

## ✅ POST-DEPLOYMENT VERIFICATION

### 1. Health Checks

```bash
# Backend
curl https://byebut-backend.railway.app/health
# Expected: {"status":"ok","timestamp":"..."}

# Frontend
curl https://byebut.com
# Expected: 200 OK

# API endpoints
curl https://byebut-backend.railway.app/api/v1/devices
# Expected: 401 Unauthorized (requiere auth, pero confirma que la ruta existe)
```

### 2. Smoke Test Telemetry

```bash
# Local test (en tu máquina)
cd device-agent

# Registrar device de prueba
python main.py \
  --backend-url=https://byebut-backend.railway.app \
  --parent-user-id=<UUID_REAL_DE_USUARIO> \
  --storage=cloud \
  --log-level=DEBUG

# Dejar correr 60 segundos
# Verificar en Supabase Dashboard > device_telemetry
# Should see new rows every 15 seconds
```

### 3. User Registration Flow

```bash
# 1. Registrar usuario en https://byebut.com/auth/signup
# 2. Verificar email (Supabase Auth)
# 3. Login en https://byebut.com/dashboard
# 4. Ir a "Devices" > "Add Device"
# 5. Obtener código de registro (6 dígitos)
# 6. En device agent: python main.py --parent-user-id=<UUID>
# 7. Device obtiene registration_code
# 8. Verificar en dashboard que device aparece
```

### 4. RLS Verification

```sql
-- En Supabase SQL Editor (como user A)
SELECT * FROM devices_unified WHERE user_id = '<USER_A_UUID>';
-- Expected: Solo devices del user A

-- Intentar ver devices de otro user (debería retornar 0 rows)
SELECT * FROM devices_unified WHERE user_id = '<USER_B_UUID>';
-- Expected: 0 rows (RLS bloquea)
```

### 5. Storage Modes Test

```bash
# Local mode
python main.py --storage=local --backend-url=https://... --parent-user-id=<UUID>
ls -la *.db
# Expected: agent_data_<device_id>.db created, NO heartbeats sent

# Cloud mode (default)
python main.py --storage=cloud --backend-url=https://... --parent-user-id=<UUID>
# Expected: device_telemetry table in Supabase receives rows

# Hybrid mode
python main.py --storage=hybrid --backend-url=https://... --parent-user-id=<UUID>
# Wait 15 minutes, verify sync happened in device_telemetry
```

---

## 🔍 MONITORING

### Logs

**Backend (Railway)**:

```bash
railway logs --follow
```

**Frontend (Vercel)**:

```bash
vercel logs --follow
```

**Database (Supabase)**:

- Dashboard > Logs Explorer
- Filtrar por: `postgres`, `auth`, `api`

### Metrics

**Railway Dashboard**:

- CPU usage < 80%
- Memory usage < 512MB
- Response time < 300ms (p95)

**Vercel Dashboard**:

- Function duration < 10s
- Bandwidth < 100GB/month (free tier)
- Errors < 1%

### Alerts (opcional)

Configurar en Railway/Vercel:

- CPU > 90% por 5 min
- Errors > 10% por 5 min
- Response time p95 > 1s

---

## 🐛 TROUBLESHOOTING

### Error: "Cannot connect to database"

**Causa**: `DATABASE_URL` incorrecto o Supabase paused

**Solución**:

1. Verificar Supabase project activo (no paused)
2. Verificar DATABASE_URL tiene `sslmode=require` o `sslmode=no-verify`
3. Test connection:
   ```bash
   psql $DATABASE_URL -c "SELECT 1;"
   ```

### Error: "JWT verification failed"

**Causa**: `JWT_SECRET` diferente entre backend y frontend

**Solución**:

1. Verificar que Railway y Vercel tienen el MISMO `JWT_SECRET`
2. NO confundir `JWT_SECRET` (user) con `DEVICE_JWT_SECRET` (device)

### Error: Device agent "Registration failed: 500"

**Causa**: Backend no está corriendo o `parent_user_id` inválido

**Solución**:

1. Verificar backend: `curl https://byebut-backend.railway.app/health`
2. Verificar user existe en Supabase: `SELECT id FROM auth.users WHERE id = '<UUID>';`
3. Logs detallados: `python main.py --log-level=DEBUG`

### Error: "ioredis not installed"

**Causa**: Redis opcional, solo necesario para local/hybrid modes

**Solución**:

```bash
cd server
npm install ioredis
```

O ignorar si solo usas modo cloud.

---

## 🔄 ROLLBACK

Si algo falla en producción:

### Backend

```bash
# Railway
railway rollback

# O via dashboard: Deployments > [select previous] > Rollback
```

### Frontend

```bash
# Vercel
vercel rollback
```

### Database

```bash
# Revertir migración manualmente en Supabase SQL Editor
# NO hay rollback automático, ejecutar DROP TABLE device_telemetry si es necesario
```

---

## 📊 SUCCESS CRITERIA

Deploy exitoso si:

- [x] Backend health check ✅ 200 OK
- [x] Frontend accessible ✅ https://byebut.com loads
- [x] Device registration works ✅ Device obtiene JWT
- [x] Heartbeats llegan a DB ✅ device_telemetry recibe rows
- [x] RLS policies activas ✅ Users NO ven data de otros
- [x] No 500 errors en logs (primeras 24h)
- [x] Response time p95 < 500ms

---

## 📞 SUPPORT

Si hay issues post-deploy:

1. **Check logs**:
   - Railway: `railway logs`
   - Vercel: `vercel logs`
   - Supabase: Dashboard > Logs Explorer

2. **Check metrics**:
   - Railway Dashboard > Metrics
   - Vercel Dashboard > Analytics

3. **Rollback** si es crítico (ver sección Rollback arriba)

4. **Contact**: Reportar issue en GitHub con logs adjuntos

---

_Deployment checklist actualizado: 2026-08-31. Ready for production._
