# ByeBut Troubleshooting Guide

Guía de diagnóstico y solución para problemas comunes en ByeBut.

## Quick Diagnosis

### Is the system down?

````bash
# Check backend health

curl -v [https://api.byebut.com/health](https://api.byebut.com/health)

# Check landing

curl -v [https://byebut.com](https://byebut.com)

# Check database

psql $DATABASE_URL -c "SELECT 1"

# Check Redis

redis-cli -u $REDIS_URL ping

```text
Si alguno falla → Ir a [Emergency Response](#emergency-response)

---

## Common Issues

### 1. Device Cannot Register

**Symptom**: Device returns 400 Bad Request when calling `/api/child-devices/register`

**Diagnosis**:

```bash
# Check error message

curl -X POST [http://localhost:3001/api/child-devices/register](http://localhost:3001/api/child-devices/register) \
  -H "Content-Type: application/json" \
  -d '{
    "device_name": "Test",
    "platform": "windows",
    "registration_code": "ABC123"
  }' | jq '.message'

```text
**Solutions**:

| Error                       | Cause                   | Fix                                           |
| --------------------------- | ----------------------- | --------------------------------------------- |
| `Invalid registration_code` | Code no existe o expiró | Generar nuevo código en Landing               |
| `Invalid platform`          | platform no en lista    | Usar: windows, mac, android, ios              |
| `Missing device_name`       | Nombre vacío            | Proporcionar nombre no-vacío                  |
| `Invalid JSON`              | Payload malformado      | Verificar JSON válido (sin comillas en valor) |

**Advanced Debug**:

```bash
# Verificar código en BD

psql $DATABASE_URL -c \
  "SELECT device_id, user_id, created_at FROM devices_unified WHERE registration_code = 'ABC123';"

# Verificar que el padre existe

psql $DATABASE_URL -c \
  "SELECT id, email FROM auth.users WHERE id = '<user_id>';"

# Ver logs del backend

railway logs --service backend --tail 50

```text
---

### 2. Heartbeat Fails with "Invalid Signature"

**Symptom**: Device sends heartbeat, backend returns 401 Unauthorized

**Diagnosis**:

```python
# device-agent/test_ed25519_validation.py

from nacl.signing import SigningKey
from nacl.encoding import HexEncoder
import hashlib
import json

# Simular heartbeat

device_id = "d4fb3c5a-8b19-..."
timestamp = "2026-08-29T10:30:00Z"
nonce = "a1b2c3d4...f0 (64 hex)"

telemetry = {"cpu_usage": 45.2, "memory_usage": 62.1}
telemetry_hash = hashlib.sha256(json.dumps(telemetry).encode()).hexdigest()

canonical = f"{device_id} | {timestamp} | {nonce} | {telemetry_hash}"
print(f"Canonical: {canonical}")

# Verificar que el dispositivo tiene Ed25519 key

signing_key = SigningKey.generate()
public_key_hex = signing_key.verify_key.encode(encoder=HexEncoder).decode()
print(f"Public key: {public_key_hex}")

# Firmar

signed = signing_key.sign(canonical.encode())
signature_hex = signed.signature.hex()
print(f"Signature: {signature_hex}")

```text
**Solutions**:

| Issue                            | Fix                                                                 |
| -------------------------------- | ------------------------------------------------------------------- |
| Device no tiene public_key en DB | Backend debe generar y guardar public key al registrar              |
| Canonical payload incorrecto     | Verificar formato: `device_id\ | timestamp\ | nonce\ | sha256(telemetry)` |
| Ed25519 keypair inconsistente    | Device debe usar el mismo keypair siempre                           |
| Timestamp en el futuro           | Sincronizar reloj del device: `ntpdate -s ntp.ubuntu.com`           |
| Nonce no es 64 hex chars         | Usar: `secrets.token_hex(32)` en Python                             |

**Fix Backend if needed**:

```typescript
// server/routes/childDevices.ts - Generar public key al registrar
async function handleRegister(req, res) {
  // ... create device ...

  // Generar Ed25519 keypair si no existe
  if (!newDevice.public_key) {
    const { PublicKey } = await import('@noble/ed25519')
    const publicKeyHex = crypto.randomBytes(32).toString('hex')

    await supabaseAdmin
      .from('devices_unified')
      .update({ public_key: publicKeyHex })
      .eq('device_id', device_id)
  }

  res.json({ device_id, device_token, ... })
}

```text
---

### 3. Backend Connection Refused

**Symptom**: `ECONNREFUSED` when trying to reach backend

**Diagnosis**:

```bash
# Check if backend is running

ps aux | grep node | grep "dev:server"

# Check port 3001 is listening

lsof -i :3001
#
netstat -ano | findstr :3001

# Try to connect

curl -v [http://localhost:3001/health](http://localhost:3001/health)

```text
**Solutions**:

```bash
# If backend not running

npm run dev:server

# If port in use
# Kill process on port 3001

lsof -ti:3001 | xargs kill -9  # Linux/Mac
Get-Process -Id (Get-NetTCPConnection -LocalPort 3001).OwningProcess | Stop-Process  # Windows

# If database connection fails
# Check DATABASE_URL

echo $DATABASE_URL

# Test connection

psql $DATABASE_URL -c "SELECT version();"

# If can't connect, start postgres
# macOS: brew services start postgresql
# Linux: sudo systemctl start postgresql
# Windows: net start PostgreSQL

```text
---

### 4. Nonce Replay Protection Triggered

**Symptom**: `400 Bad Request - Nonce already used`

**Cause**: Device enviando heartbeat con nonce duplicado

**Solutions**:

```bash
# Check Redis nonce store

redis-cli KEYS "nonce:*" | head -10

# Check nonce TTL (should expire in 5 min)

redis-cli TTL "nonce:a1b2c3d4..."

# Clear nonce store (development only!)

redis-cli FLUSHDB

# Restart device agent

pkill -f "python.*main.py"
python device-agent/main.py --device-name "Test" --platform windows

```text
**Prevention**:

```python
# device-agent/main.py - Ensure unique nonce

import secrets

def send_heartbeat(self):
    # Generate new nonce every time (DON'T reuse!)
    nonce = secrets.token_hex(32)  # 64-char hex, unique every time

    # ... rest of heartbeat ...

```text
---

### 5. Timestamp Skew Error

**Symptom**: `400 Bad Request - Timestamp skew too large`

**Cause**: Device clock is not synchronized with server

**Solutions**:

```bash
# Check system time

date

# Sync clock to NTP server
#
ntpdate -s time.nist.gov
# or

timedatectl set-ntp true

#
w32tm /config /syncfromflags:manual /manualpeerlist:time.google.com
w32tm /resync

#
docker exec container_name timedatectl set-ntp true

# Python device check current time

python -c "from datetime import datetime; print(datetime.now(timezone.utc).isoformat())"

```text
**Backend workaround** (for development):

```typescript
// server/routes/childDevices.ts - Aumentar tolerance (dev only!)
const TIMESTAMP_TOLERANCE_MS = 300 * 1000; // 5 minutes instead of 60s

const skew = Math.abs(now - hbTime);
if (skew > TIMESTAMP_TOLERANCE_MS) {
  return res.status(400).json({ message: 'Timestamp skew too large' });
}

```text
---

### 6. RLS Policy Blocking Access

**Symptom**: Parent1 sees Parent2's devices or gets 404 for own devices

**Diagnosis**:

```bash
# Check RLS is enabled

psql $DATABASE_URL -c "SELECT * FROM pg_policies WHERE tablename = 'devices_unified';"

# Test RLS policy with parent user

psql $DATABASE_URL -U postgres -c \
  "SELECT COUNT(*) FROM devices_unified WHERE user_id = '<parent1_id>';"

# Check if row exists at all

psql $DATABASE_URL -c "SELECT COUNT(*) FROM devices_unified;"

```text
**Solutions**:

```bash
# Fix RLS policy

psql $DATABASE_URL << 'EOF'
ALTER TABLE devices_unified ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS parent_devices_policy ON devices_unified;
CREATE POLICY parent_devices_policy ON devices_unified
  FOR SELECT
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS parent_manage_policy ON devices_unified;
CREATE POLICY parent_manage_policy ON devices_unified
  FOR UPDATE
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS parent_delete_policy ON devices_unified;
CREATE POLICY parent_delete_policy ON devices_unified
  FOR DELETE
  USING (user_id = auth.uid());
EOF

# Test policy works

supabase sql query "SELECT * FROM devices_unified LIMIT 1;" --project-id staging

```text
---

### 7. Redis Connection Failed

**Symptom**: `Error: connect ECONNREFUSED 127.0.0.1:6379`

**Diagnosis**:

```bash
# Check if Redis is running

redis-cli ping

# Check port

lsof -i :6379

netstat -ano | findstr :6379

```text
**Solutions**:

```bash
# Start Redis
# macOS: brew services start redis
# Linux: systemctl start redis-server
# Docker: docker run -d -p 6379:6379 redis

# Or use Railway Redis in production

echo $REDIS_URL


redis-cli -u $REDIS_URL ping

# If using remote Redis, ensure firewall allows port 6379

telnet redis-host.railway.app 6379

```text
**Fallback for development** (Redis optional):

```typescript
// Backend will work without Redis, but:
// - No nonce replay protection
// - No session caching
// - Slower performance

// If you see "Redis optional, continuing without cache"
// It's working as designed for development

```text
---

### 8. Database Locked Error

**Symptom**: `Error: database is locked`

**Cause**: Otro proceso accediendo la BD (SQLite development)

**Solutions**:

```bash
# Kill other connections

psql $DATABASE_URL -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'byebut_dev';"

# Or restart database

systemctl restart postgresql  # Linux
brew services restart postgresql  # macOS

```text
---

### 9. High Latency / Slow Heartbeat

**Symptom**: Heartbeat takes > 500ms, sometimes timeout

**Diagnosis**:

```bash
# Check backend response time

time curl -w "\nTotal time: %{time_total}s\n" [http://localhost:3001/health](http://localhost:3001/health)

# Check database performance

psql $DATABASE_URL -c "EXPLAIN ANALYZE SELECT * FROM devices_unified WHERE device_id = 'xxx';"

# Check Redis latency

redis-cli --latency

# Check CPU/memory

top  # Linux/Mac
Get-Process w3wp | Sort-Object WorkingSet -Descending | head 5  # Windows

```text
**Solutions**:

```typescript
// Add database indexing
psql $DATABASE_URL << 'EOF'
CREATE INDEX IF NOT EXISTS idx_devices_device_id ON devices_unified(device_id);
CREATE INDEX IF NOT EXISTS idx_devices_user_id ON devices_unified(user_id);
CREATE INDEX IF NOT EXISTS idx_heartbeats_device_id ON heartbeats(device_id);
CREATE INDEX IF NOT EXISTS idx_commands_device_id ON commands(device_id);
EOF

// Increase connection pool (backend)
const pool = new Pool({
  max: 50,  // Increase from 20
  idleTimeoutMillis: 30000,
})

// Enable query caching
const CACHE_TTL = 60  // 60 seconds
const rulesCache = new Map()

function getCachedRules(deviceId) {
  const cached = rulesCache.get(deviceId)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL * 1000) {
    return cached.rules
  }
  return null
}

```text
---

### 10. Device Agent Crashes

**Symptom**: Device agent process exits unexpectedly

**Diagnosis**:

```bash
# Check Python version

python --version  # Should be 3.8+

# Check dependencies

pip list | grep -E "requests | nacl | apscheduler"

# Run with verbose logging

python device-agent/main.py \
  --device-name "Test" \
  --platform windows \
  --log-level DEBUG

# Check error logs

tail -100 ~/.byebut/device.log

```text
**Solutions**:

```bash
# Install missing dependencies

pip install -r device-agent/requirements.txt

# Check for file permission issues

ls -la ~/.byebut/
# Should have 700 permissions (user only)

# Update PyNaCl (if Ed25519 issues)

pip install --upgrade pynacl

# Run with supervisor/systemd for auto-restart
# Linux: Create /etc/systemd/system/byebut-device.service

[Unit]
Description=ByeBut Device Agent
After=network.target

[Service]
Type=simple
User=root
ExecStart=/usr/bin/python3 /path/to/device-agent/main.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target

# Enable service

systemctl enable byebut-device
systemctl start byebut-device

```text
---

## Emergency Response

### System is Down (API + Landing)

```bash
# 1. TRIAGE (5 min)

curl [https://api.byebut.com/health](https://api.byebut.com/health)  # Should return 200
curl [https://byebut.com](https://byebut.com)              # Should return 200

# 2. CHECK INFRASTRUCTURE (5 min)
# Railway dashboard: [https://railway.app](https://railway.app)
# Check: Backend status, Database status, Redis status
# Vercel dashboard: [https://vercel.com](https://vercel.com)
# Check: Landing deployment status

# 3. CHECK RECENT DEPLOYMENTS (5 min)
# Did anything deploy in last 30 min?

railway logs --service backend --tail 100
vercel logs

# 4. ROLLBACK IF NEEDED (10 min)
#
git log --oneline | head -5
git revert HEAD
git push


railway redeploy <previous-release-id>

# 5. NOTIFY USERS (immediately)
#
# @channel - ByeBut API is experiencing issues. ETA for fix: 30 min

# 6. INVESTIGATE & FIX (ongoing)
# See specific issues above

```text
### Database Down

```bash
# 1. Try to connect

psql $DATABASE_URL -c "SELECT 1;"

# 2. Check Supabase dashboard
# [https://supabase.com/dashboard](https://supabase.com/dashboard)

# 3. If no response, restart
# Supabase: Click "Restart database" in dashboard
#
supabase db pull  # Takes ~5 min

# 4. Restore from backup if corrupted

npm run backup:restore production --date=2026-08-28

# 5. Monitor recovery

rails logs --tail 200

```text
### Redis Down

```bash
# 1. Check connection

redis-cli -u $REDIS_URL ping

# 2. Restart if needed
# Railway: Click "Restart" on Redis addon
#
railway restart

# 3. NOTE: Backend works without Redis (degraded mode)
# But nonce replay protection disabled temporarily

# 4. Monitor logs

railway logs --service redis

```text
---

## Monitoring Dashboard

### Setup Datadog Dashboards

```bash
# Create custom metrics dashboard
# 1. Go to [https://app.datadoghq.com](https://app.datadoghq.com)
# 2. Create new dashboard: "ByeBut Health"
#
Widgets:
├─ Backend Response Time (p95)
├─ Error Rate (%)
├─ Heartbeat Success Rate (%)
├─ Database Connection Pool %
├─ Redis Memory Usage
├─ Devices Online Count
├─ Commands Pending Count
└─ Alerts (red/yellow)

#
├─ API Response Time p95 > 1000ms
├─ Error Rate > 1%
├─ Heartbeat Success Rate < 95%
├─ Database Connections > 90%
└─ Zero API requests in 5 min (possible outage)

```text
---

## Getting Help

### Resources

1. **Documentation**
   - [API Reference](./API_DEVICES.md)
   - [Integration Guide](./INTEGRATION_GUIDE.md)
   - [Architecture](./ARCHITECTURE.md)

1. **Logs**
   - Backend: `railway logs --service backend`
   - Frontend: Vercel dashboard → Deployments → Logs
   - Device: `~/.byebut/device.log`

1. **Monitoring**
   - Datadog: [https://app.datadoghq.com](https://app.datadoghq.com)
   - Railway: [https://railway.app/dashboard](https://railway.app/dashboard)
   - Vercel: [https://vercel.com/dashboard](https://vercel.com/dashboard)

1. **Team**
   - Slack: #incidents
   - On-call: [https://pagerduty.com](https://pagerduty.com)
   - Standup: Daily 10am

---

**Last Updated**: 2026-08-29
**Escalation**: Page on-call if critical issue
**Maintained by**: ByeBut Support Team
````
