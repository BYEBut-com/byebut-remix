# ByeBut Integration Guide: Device Agent ↔ Backend ↔ Landing

Guía técnica completa sobre cómo se integran los tres componentes principales del sistema ByeBut.

## Tabla de Contenidos

1. [Architecture Overview](#architecture-overview)
2. [Device Agent ↔ Backend Integration](#device-agent--backend-integration)
3. [Backend ↔ Landing Integration](#backend--landing-integration)
4. [Complete Flow Diagrams](#complete-flow-diagrams)
5. [Security Model](#security-model)
6. [Configuration & Deployment](#configuration--deployment)

---

## Architecture Overview

### Componentes Principales

````┌─────────────────────────────────────────────────────────────┐
│                   ByeBut Platform                           │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────────┐    ┌──────────────┐  ┌──────────────┐ │
│  │  Device Agent    │    │   Backend    │  │   Landing    │ │
│  │   (Python)       │◄──►│  (Express)   │◄─►│  (Next.js)   │ │
│  │                  │    │              │  │              │ │
│  │ - Registration   │    │ - API Routes │  │ - Parent UI  │ │
│  │ - Heartbeat      │    │ - Auth JWT   │  │ - Device Mgmt│ │
│  │ - Enforcement    │    │ - RLS Policy │  │ - Settings   │ │
│  │ - Commands       │    │ - Commands   │  │              │ │
│  └──────────────────┘    └──────────────┘  └──────────────┘ │
│           ▲                      ▲                   ▲        │
│           │                      │                   │        │
│           └──────────────────────┼───────────────────┘        │
│                                  │                            │
│                      ┌───────────▼────────────┐               │
│                      │   Supabase Postgres    │               │
│                      │   - devices_unified    │               │
│                      │   - unlock_tokens      │               │
│                      │   - commands           │               │
│                      │   - heartbeats         │               │
│                      └────────────────────────┘               │
│                                                               │
└─────────────────────────────────────────────────────────────┘

```text
### Stack Técnico

| Componente   | Tecnología                    | Lenguaje         | Deploy          |
| ------------ | ----------------------------- | ---------------- | --------------- |
| Device Agent | requests, PyNaCl, APScheduler | Python 3.8+      | Device local    |
| Backend      | Express.js, Supabase SDK      | TypeScript/Node  | Railway         |
| Landing      | Next.js 14, React             | TypeScript/React | Vercel          |
| Database     | Supabase (Postgres)           | SQL              | Supabase Cloud  |
| Cache        | Redis                         | -                | Railway (addon) |

---

## Device Agent ↔ Backend Integration

### 1. Device Registration Flow

#### Requisitos Previos

- Device debe tener código de emparejamiento (pairing code) válido
- Backend en `[http://localhost:3001`](http://localhost:3001`) (desarrollo) o URL remota (producción)

#### Flujo Paso a Paso

```┌─────────────────────────────────────────────────────────────┐
│ 1. DEVICE REGISTRATION                                      │
└─────────────────────────────────────────────────────────────┘

Device Agent                              Backend
    │                                        │
    │  1. Genera device_id (UUID)            │
    │  2. Lee pairing_code del config        │
    │                                        │
    ├──────── POST /api/child-devices/register ──────────┐
    │    {                                              │
    │      device_name: "Mi iPad",                      │
    │      platform: "ios",                             │
    │      registration_code: "ABC123XYZ"               │
    │    }                                              │
    │                                        ┌──────────┘
    │                                        │
    │                                   ✅ Valida código
    │                                   ✅ Inserta en DB
    │                                   ✅ Genera JWT
    │                                   ✅ Firma con secret
    │                                        │
    │  3. Recibe JWT device_token    ◄──────│
    │  4. Guarda en archivo seguro          │
    │  5. Inicia heartbeat periódico        │
    │                                        │
    ▼                                        ▼
Response 201:
{
  "device_id": "d4fb3c5a-8b19...",
  "device_uuid": "uuid_value",
  "device_token": "eyJhbGciOiJIUzI1NiIs..."
}

```text
#### Código Python (device-agent/main.py)

```python
import requests
import uuid
import json

class DeviceAgent:
    def __init__(self, backend_url, device_name, platform):
        self.backend_url = backend_url
        self.device_name = device_name
        self.platform = platform
        self.device_id = str(uuid.uuid4())
        self.device_token = None
        self.public_key = None

    def register(self, pairing_code):
        """Registra el dispositivo con el backend."""
        payload = {
            'device_name': self.device_name,
            'platform': self.platform,
            'registration_code': pairing_code
        }

        response = requests.post(
            f'{self.backend_url}/api/child-devices/register',
            json=payload,
            timeout=10
        )

        if response.status_code == 201:
            data = response.json()
            self.device_id = data['device_id']
            self.device_token = data['device_token']

            # Guardar token de forma segura
            self._save_token_securely()

            return True
        else:
            print(f'❌ Registration failed: {response.status_code}')
            return False

    def _save_token_securely(self):
        """Guarda el JWT de forma segura (cifrado en producción)."""
        config_path = Path.home() / '.byebut' / 'device.json'
        config_path.parent.mkdir(exist_ok=True, mode=0o700)

        config = {
            'device_id': self.device_id,
            'device_token': self.device_token,
            'registered_at': datetime.now().isoformat()
        }

        with open(config_path, 'w') as f:
            json.dump(config, f)

        # Proteger archivo (Linux/Mac)
        os.chmod(config_path, 0o600)

```text
#### Código Backend (server/routes/childDevices.ts)

```typescript
router.post(
  '/register',
  asyncHandler(async (req: Request, res: Response) => {
    const { device_name, platform, registration_code } = req.body;

    // 1. Validar entrada
    if (!registration_code || registration_code.length < 6) {
      return res.status(400).json({ message: 'Invalid registration_code' });
    }

    // 2. Verificar código en base de datos
    const { data: parentData, error: lookupError } = await supabaseAdmin
      .from('devices_unified')
      .select('user_id')
      .eq('registration_code', registration_code)
      .single();

    if (lookupError || !parentData) {
      return res.status(400).json({ message: 'Invalid or expired registration code' });
    }

    // 3. Crear dispositivo
    const device_uuid = crypto.randomUUID();
    const device_id = req.body.device_id || crypto.randomUUID();

    const { data: newDevice, error: insertError } = await supabaseAdmin
      .from('devices_unified')
      .insert({
        device_id,
        device_uuid,
        user_id: parentData.user_id,
        device_name,
        platform,
        device_type: platform,
        registration_code: null, // Single-use code
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (insertError) {
      return res.status(500).json({ message: 'Failed to create device' });
    }

    // 4. Generar JWT
    const device_token = generateDeviceToken(device_id, parentData.user_id, platform, device_uuid);

    // 5. Responder
    res.status(201).json({
      device_id,
      device_uuid,
      device_token,
    });
  })
);

```text
---

### 2. Heartbeat Flow with Ed25519 Signature

#### Qué es un Heartbeat

Un heartbeat es un mensaje periódico que el device agent envía al backend para:

- ✅ Confirmar que el dispositivo está en línea
- ✅ Reportar telemetría (CPU, memoria, apps activas)
- ✅ Recibir nuevas reglas de enforcement
- ✅ Recibir comandos del backend
- ✅ Renovar el unlock token

#### Flujo de Heartbeat

```Device Agent                           Backend
    │                                     │
    │ 1. Genera timestamp ISO 8601       │
    │ 2. Genera nonce (64 hex chars)     │
    │ 3. Crea telemetría                 │
    │                                    │
    │ 4. Payload canónico:              │
    │    device_id | timestamp | nonce | sha256(telemetry)
    │                                    │
    │ 5. Firma con Ed25519              │
    │                                    │
    ├──── POST /api/child-devices/{id}/heartbeat ──────┐
    │    Headers:                                     │
    │      Authorization: Bearer <device_token>      │
    │                                                 │
    │    Body:                                        │
    │    {                                            │
    │      device_id,                                │
    │      timestamp,                                │
    │      nonce,                                    │
    │      device_signature,                        │
    │      telemetry: {                             │
    │        cpu_usage: 45.2,                       │
    │        memory_usage: 62.1,                    │
    │        active_apps: [...]                     │
    │      }                                         │
    │    }                                            │
    │                                 ┌──────────────┘
    │                                 │
    │                      ✅ Valida JWT
    │                      ✅ Verifica timestamp (±60s)
    │                      ✅ Valida nonce formato
    │                      ✅ Chequea nonce replay (5 min)
    │                      ✅ Verifica Ed25519 signature
    │                      ✅ Actualiza heartbeat en DB
    │                      ✅ Genera nuevo unlock token
    │                                 │
    │  Response 200 + new_unlock_token ◄─────
    │  {
    │    heartbeat_id: "hb_xyz",
    │    new_unlock_token: "tok_abc",
    │    rules: [...]
    │  }
    │                                       │
    ▼                                       ▼

```text

```python
from nacl.signing import SigningKey
from nacl.encoding import HexEncoder
import hashlib
import time

class DeviceAgent:
    def __init__(self, ...):
        # Generar Ed25519 keypair
        self.signing_key = SigningKey.generate()
        self.verify_key = self.signing_key.verify_key
        self.public_key_hex = self.verify_key.encode(encoder=HexEncoder).decode()

    def send_heartbeat(self):
        """Envía heartbeat con firma Ed25519."""
        timestamp = datetime.now(timezone.utc).isoformat()
        nonce = secrets.token_hex(32)  # 64 hex chars

        telemetry = {
            'cpu_usage': psutil.cpu_percent(),
            'memory_usage': psutil.virtual_memory().percent,
            'active_apps': get_active_apps(),
        }

        # Crear payload canónico
        telemetry_hash = hashlib.sha256(
            json.dumps(telemetry).encode()
        ).hexdigest()

        canonical_payload = f"{self.device_id} | {timestamp} | {nonce} | {telemetry_hash}"

        # Firmar con Ed25519
        signed = self.signing_key.sign(canonical_payload.encode())
        signature_hex = signed.signature.hex()

        # Enviar heartbeat
        response = requests.post(
            f'{self.backend_url}/api/child-devices/{self.device_id}/heartbeat',
            headers={'Authorization': f'Bearer {self.device_token}'},
            json={
                'device_id': self.device_id,
                'timestamp': timestamp,
                'nonce': nonce,
                'device_signature': signature_hex,
                'telemetry': telemetry,
            },
            timeout=10
        )

        if response.status_code == 200:
            data = response.json()
            self.unlock_token = data.get('new_unlock_token')
            self.enforcement_rules = data.get('rules', [])
            print('✅ Heartbeat successful')
        else:
            print(f'❌ Heartbeat failed: {response.status_code}')

    def start_heartbeat_loop(self, interval_seconds=30):
        """Inicia loop periódico de heartbeats."""
        scheduler = APScheduler()

        scheduler.add_job(
            self.send_heartbeat,
            'interval',
            seconds=interval_seconds,
            id='heartbeat_job'
        )

        scheduler.start()

```text

```typescript
function verifyHeartbeatSignature(
  deviceId: string,
  timestamp: string,
  nonce: string,
  signature: string,
  telemetryHash: string,
  publicKeyHex: string
): boolean {
  // 1. Crear payload canónico
  const canonicalPayload = `${deviceId} | ${timestamp} | ${nonce} | ${telemetryHash}`;

  // 2. Verificar Ed25519 signature
  try {
    const publicKey = nacl.sign.open.keyType(Buffer.from(publicKeyHex, 'hex'));
    const signatureBuffer = Buffer.from(signature, 'hex');

    nacl.sign.detached.verify(Buffer.from(canonicalPayload), signatureBuffer, publicKey);

    return true;
  } catch (err) {
    return false;
  }
}

router.post(
  '/:device_id/heartbeat',
  heartbeatRateLimiter,
  requireDeviceAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const { device_id, timestamp, nonce, device_signature, telemetry } = req.body;

    // 1. Validar timestamp (±60 segundos)
    const now = Date.now();
    const hbTime = new Date(timestamp).getTime();
    if (Math.abs(now - hbTime) > 60000) {
      return res.status(400).json({ message: 'Timestamp skew too large' });
    }

    // 2. Validar nonce formato (64 hex chars)
    if (!/^[0-9a-f]{64}$/i.test(nonce)) {
      return res.status(400).json({ message: 'Invalid nonce format' });
    }

    // 3. Chequear replay (nonce usado en últimos 5 minutos)
    const nonceUsed = await nonceStore.check(nonce);
    if (nonceUsed) {
      return res.status(400).json({ message: 'Nonce already used (replay protection)' });
    }
    await nonceStore.add(nonce, 5 * 60 * 1000); // 5 min window

    // 4. Obtener dispositivo y public key
    const { data: device, error } = await supabaseAdmin
      .from('devices_unified')
      .select('*')
      .eq('device_id', device_id)
      .single();

    if (!device?.public_key) {
      return res.status(401).json({ message: 'Missing public key' });
    }

    // 5. Verificar Ed25519 signature
    const telemetryHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(telemetry))
      .digest('hex');

    const isValid = verifyHeartbeatSignature(
      device_id,
      timestamp,
      nonce,
      device_signature,
      telemetryHash,
      device.public_key
    );

    if (!isValid) {
      return res.status(401).json({ message: 'Invalid signature' });
    }

    // 6. Actualizar heartbeat en DB
    await supabaseAdmin
      .from('devices_unified')
      .update({
        last_heartbeat: timestamp,
        last_telemetry: telemetry,
      })
      .eq('device_id', device_id);

    // 7. Generar nuevo unlock token
    const unlockToken = await issueUnlockToken(device_id);

    // 8. Obtener reglas de enforcement
    const rules = await getEnforcementRules(device_id);

    res.json({
      heartbeat_id: `hb_${nanoid()}`,
      new_unlock_token: unlockToken,
      rules,
    });
  })
);

```text
---

### 3. Commands Flow (Backend → Device)

#### Cómo Backend Envía Comandos al Device

```Parent (Landing UI)                Backend                  Device Agent
    │                                 │                          │
    │  1. Pausa dispositivo            │                          │
    ├──── POST /pause ───────────┐     │                          │
    │                            │     │                          │
    │                    ✅ Enqueue     │                          │
    │                    command        │                          │
    │                            ◄─────┤                          │
    │                                 │  2. Next heartbeat        │
    │                                 │     obtiene comandos      │
    │                                 ◄──────────────────────────┤
    │                                 │                          │
    │                                 │  GET /commands            │
    │                                 │                          │
    │                         Response with:                      │
    │                         [{                                  │
    │                           id: "cmd_xyz",                    │
    │                           type: "pause",                    │
    │                           params: {...}                     │
    │                         }]                                  │
    │                                 ├──────────────────────────►
    │                                 │                          │
    │                                 │  3. Ejecuta comando      │
    │                                 │  4. Reconoce ejecución   │
    │                                 ◄──────────────────────────┤
    │                                 │                          │
    │                                 │  POST /:id/commands/:cid/ack
    │                                 │  { status: "success" }   │
    │                                 │                          │
    │  Response: OK                   │                          │
    │◄──── Status updated ────────────┤                          │
    │                                 │                          │
    ▼                                 ▼                          ▼

```text
---

## Backend ↔ Landing Integration

### Parent Authentication Flow

```Parent (Landing)                     Backend                    Supabase Auth
    │                                    │                             │
    │  1. Ingresa email/password         │                             │
    ├────────── Sign In ─────────────────►│                             │
    │                                    │                             │
    │                                    ├────── authenticate ────────►│
    │                                    │                             │
    │                         ◄──────────────── JWT ────────────────────│
    │                                    │                             │
    │  Response: JWT + refresh_token    │                             │
    │◄─────────────────────────────────┤                             │
    │                                    │                             │
    │  2. Store JWT en cookies/localStorage                           │
    │                                    │                             │
    │  3. Siguiente request:             │                             │
    │     Authorization: Bearer <JWT>   │                             │
    │                                    │                             │
    ▼                                    ▼                             ▼

```text
### Device List & Management Flow

```Parent (Landing)          Backend Express              Supabase DB
    │                         │                             │
    │  GET /list              │                             │
    ├──────────────────────►  │                             │
    │    (With JWT)           │                             │
    │                    ✅ Verify JWT                       │
    │                    ✅ Extract user_id                 │
    │                         │                             │
    │                         ├──── SELECT * FROM devices ──►
    │                         │     WHERE user_id = X       │
    │                         │                             │
    │                         │     (RLS policy ensures    │
    │                         │      solo devices del user) │
    │                    ◄────────── Devices list ─────────│
    │                         │                             │
    │  Response: [device1,    │                             │
    │             device2,    │                             │
    │             device3]    │                             │
    │◄──────────────────────┤                             │
    │                         │                             │
    │  4. Pause device        │                             │
    ├──── POST /:id/pause ───►│                             │
    │                    ✅ Verify JWT                       │
    │                    ✅ Check ownership (RLS)            │
    │                    ✅ Enqueue pause command           │
    │                         │                             │
    │                         ├──── INSERT command ────────►│
    │                         │                             │
    │                    Response: OK                        │
    │◄──────────────────────┤                             │
    │                         │                             │
    ▼                         ▼                             ▼

```text
---

## Complete Flow Diagrams

### Full Registration → Heartbeat → Pause Lifecycle

```╔════════════════════════════════════════════════════════════════════════════╗
║                    ByeBut Complete Device Lifecycle                        ║
╚════════════════════════════════════════════════════════════════════════════╝

T=0: PARENT SETUP
┌─────────────────────────────────────┐
│ Parent logs in to Landing (Next.js) │
│ → Authenticates with Supabase Auth  │
│ → Receives JWT token                │
└─────────────────────────────────────┘
              │
              ▼
T=1: PAIRING CODE GENERATION
┌─────────────────────────────────────────┐
│ Landing → Backend: "Generate pairing"   │
│ Backend creates code (6-char, 30min TTL)│
│ Returns code to parent                   │
└─────────────────────────────────────────┘
              │
              ▼
T=5: DEVICE REGISTRATION
┌──────────────────────────────────────────┐
│ Parent shares code with child             │
│ Child enters code in Device Agent app    │
│                                          │
│ Device Agent:                            │
│ 1. Reads pairing code                    │
│ 2. POSTs /register with code             │
│ 3. Backend validates + creates device    │
│ 4. Returns JWT device_token              │
│ 5. Device stores token securely          │
└──────────────────────────────────────────┘
              │
              ▼
T=10: HEARTBEAT INITIALIZATION
┌──────────────────────────────────────────┐
│ Device Agent starts APScheduler          │
│ Sends heartbeat every 30 seconds         │
│ Includes Ed25519 signature               │
│                                          │
│ Backend:                                 │
│ 1. Validates JWT                         │
│ 2. Checks timestamp skew                 │
│ 3. Verifies Ed25519 signature            │
│ 4. Checks nonce (replay protection)      │
│ 5. Updates last_heartbeat timestamp      │
│ 6. Issues new unlock_token               │
│ 7. Returns enforcement rules             │
└──────────────────────────────────────────┘
              │
              ▼
T=15: PARENT PAUSES DEVICE (via Landing)
┌──────────────────────────────────────────┐
│ Parent clicks "Pause" in Landing UI      │
│ → Landing POSTs /pause with JWT          │
│ → Backend enqueues PAUSE command         │
│ → Sets device status to "paused"         │
└──────────────────────────────────────────┘
              │
              ▼
T=45: DEVICE GETS PAUSE COMMAND
┌──────────────────────────────────────────┐
│ Device sends heartbeat                   │
│ Backend returns PAUSE in commands list   │
│ Device executes pause (blocks network)   │
│ Device ACKs command to backend           │
└──────────────────────────────────────────┘
              │
              ▼
T=50: PARENT UNPAUSES DEVICE
┌──────────────────────────────────────────┐
│ Parent clicks "Resume" in Landing UI     │
│ → Landing POSTs /resume with JWT         │
│ → Backend enqueues RESUME command        │
│ → Sets device status to "active"         │
└──────────────────────────────────────────┘
              │
              ▼
T=80: DEVICE GETS RESUME COMMAND
┌──────────────────────────────────────────┐
│ Device sends heartbeat                   │
│ Backend returns RESUME in commands       │
│ Device executes resume (unblocks network)│
│ Device ACKs command                      │
└──────────────────────────────────────────┘
              │
              ▼
           ✅ ACTIVE
     Device is back online

```text
---

## Security Model

### Multi-Layer Security

```┌─────────────────────────────────────────────────────────────┐
│                   SECURITY LAYERS                           │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│ Layer 1: TRANSPORT SECURITY (HTTPS/TLS)                     │
│ ├─ All communication encrypted in transit                   │
│ └─ Certificate pinning (opcional)                           │
│                                                              │
│ Layer 2: AUTHENTICATION (JWT)                               │
│ ├─ Device: JWT device_token (30-day expiry)                 │
│ ├─ Parent: JWT from Supabase Auth                           │
│ └─ Validation on every request                              │
│                                                              │
│ Layer 3: MESSAGE INTEGRITY (Ed25519 Signatures)             │
│ ├─ Device signs heartbeat payload with Ed25519              │
│ ├─ Backend verifies signature before processing             │
│ └─ Prevents tampering with commands/telemetry              │
│                                                              │
│ Layer 4: REPLAY PROTECTION (Nonce + Timestamp)              │
│ ├─ Each heartbeat includes unique 64-char nonce             │
│ ├─ Nonce must not be reused within 5-minute window          │
│ ├─ Timestamp must be within ±60 seconds                     │
│ └─ Prevents replay attacks                                  │
│                                                              │
│ Layer 5: DATA ISOLATION (RLS - Row-Level Security)          │
│ ├─ Database policies enforce user ownership                 │
│ ├─ Parent1 cannot see/modify Parent2's devices              │
│ ├─ Child cannot modify other children's data                │
│ └─ Policies enforced at database level (guaranteed)         │
│                                                              │
│ Layer 6: RATE LIMITING                                       │
│ ├─ Max 10 heartbeats per 60 seconds per device              │
│ ├─ Prevents DDoS and resource exhaustion                    │
│ └─ Falls back to IP-based limiting if device_id missing     │
│                                                              │
│ Layer 7: INPUT VALIDATION                                    │
│ ├─ All inputs validated against Zod schemas                 │
│ ├─ Prevents SQL injection, XSS, command injection           │
│ └─ Rejects oversized payloads                               │
│                                                              │
└─────────────────────────────────────────────────────────────┘

```text
### Ed25519 Signature Verification Pipeline

```Device Heartbeat Request
    │
    ├─ Step 1: JWT Validation
    │  └─ ✅ Token expires in 30 days, signature valid
    │
    ├─ Step 2: Device ID Matching
    │  └─ ✅ JWT device_id matches URL parameter
    │
    ├─ Step 3: Timestamp Skew Check
    │  └─ ✅ | now - heartbeat_timestamp | ≤ 60 seconds
    │
    ├─ Step 4: Nonce Validation
    │  └─ ✅ Nonce is exactly 64 hex characters
    │
    ├─ Step 5: Nonce Replay Protection
    │  └─ ✅ Nonce not used in last 5 minutes
    │
    ├─ Step 6: Ed25519 Signature Verification
    │  └─ ✅ signature matches canonical_payload
    │     canonical_payload = device_id | timestamp | nonce | sha256(telemetry)
    │
    └─ Step 7: Database Update
       └─ ✅ Heartbeat recorded, new unlock_token issued

    Result: ✅ AUTHORIZED

```text
---

## Configuration & Deployment

### Environment Variables Required

#### Backend (.env)

```env
# Database

DATABASE_URL=postgresql://user:pass@host:5432/byebut

# Supabase

SUPABASE_URL=[https://xxx.supabase.co](https://xxx.supabase.co)
SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...

# JWT Secrets

JWT_SECRET=your-secret-key
DEVICE_JWT_SECRET=device-secret-key

# Redis (optional)

REDIS_URL=redis://localhost:6379

# Backend URL (for device agent)

BACKEND_URL=[http://localhost:3001](http://localhost:3001)

```text
#### Device Agent (device-agent/.env)

```env
# Backend URL

BACKEND_URL=[http://localhost:3001](http://localhost:3001)

# Device config

DEVICE_NAME=My Device
PLATFORM=windows

# Heartbeat interval

HEARTBEAT_INTERVAL=30

```text
### Deployment Checklist

#### Development (Local)

- [ ] PostgreSQL running locally
- [ ] Backend on port 3001
- [ ] Device agent running
- [ ] Supabase local emulator (optional)
- [ ] Redis on port 6379 (optional)

#### Staging

- [ ] PostgreSQL on Supabase
- [ ] Backend on Railway (staging)
- [ ] Landing on Vercel (preview)
- [ ] Redis on Railway
- [ ] SSL/TLS certificates
- [ ] Environment variables configured

#### Production

- [ ] PostgreSQL on Supabase (production)
- [ ] Backend on Railway (production)
- [ ] Landing on Vercel (production)
- [ ] Redis on Railway (production)
- [ ] Certificate pinning enabled
- [ ] Monitoring & alerting configured
- [ ] Disaster recovery plan

---

## Troubleshooting Integration Issues

### Device Cannot Register

**Symptom**: `400 Invalid or expired registration code`

**Solution**:

1. Verify code is valid (max 30 minutes old)
2. Check database has entry with that code
3. Verify backend is reachable from device network

### Heartbeat Failing with "Invalid Signature"

**Symptom**: `401 Unauthorized - Invalid signature`

**Solution**:

1. Verify device's Ed25519 keypair is consistent
2. Check canonical payload format: `device_id | timestamp | nonce | sha256(telemetry)`
3. Ensure backend has device's public_key stored
4. Verify timestamp is within ±60 seconds

### RLS Violations (Parent sees other parent's devices)

**Symptom**: Device list includes devices from other parents

**Solution**:

1. Check RLS policies on `devices_unified` table
2. Verify JWT contains correct `user_id`
3. Ensure `user_id` column exists and is populated
4. Test RLS with `SELECT * FROM devices_unified WHERE user_id = $1`

---

## References

- [ByeBut API Documentation](./API_DEVICES.md)
- [Security Testing](./TESTING_E2E.md#security-tests)
- [E2E Testing Guide](./TESTING_E2E.md)
- [Deployment Playbook](./DEPLOYMENT.md)

---

**Last Updated**: 2026-08-29
**Maintained by**: ByeBut Dev Team
````
