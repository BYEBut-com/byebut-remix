# ByeBut System Architecture

Documentación visual y técnica de la arquitectura del sistema ByeBut.

## System Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                       ByeBut System Architecture                         │
└─────────────────────────────────────────────────────────────────────────┘

                     ┌──────────────────────────────┐
                     │     Parent/Child Users       │
                     │    (Various Devices)         │
                     └──────────────┬───────────────┘
                                    │
                ┌───────────────────┼───────────────────┐
                │                   │                   │
                ▼                   ▼                   ▼
         ┌──────────────┐   ┌──────────────┐   ┌──────────────┐
         │Landing UI    │   │Device Agent  │   │Device Agent  │
         │(Next.js)     │   │(Python)      │   │(Mobile)      │
         │Parents       │   │Windows/Mac   │   │iOS/Android   │
         │(React)       │   │              │   │              │
         └────────┬─────┘   └────────┬─────┘   └────────┬─────┘
                  │                  │                   │
                  │ REST/JSON        │ REST/JSON         │ REST/JSON
                  │ HTTPS            │ HTTPS             │ HTTPS
                  │                  │                   │
                  └──────────────────┼───────────────────┘
                                     │
                          ┌──────────▼──────────┐
                          │   CloudFlare CDN   │
                          │  (DDOS Protection)  │
                          └──────────┬──────────┘
                                     │
                                     ▼
                    ┌────────────────────────────────┐
                    │   Backend API Gateway          │
                    │   (Express.js + Middleware)    │
                    │                                │
                    │  - Authentication (JWT)        │
                    │  - Authorization (RLS)         │
                    │  - Rate Limiting               │
                    │  - Request Validation          │
                    │  - Error Handling              │
                    └───────────────┬────────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    │               │               │
                    ▼               ▼               ▼
            ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
            │Auth Routes  │ │Device Routes│ │Command Route│
            │             │ │             │ │             │
            │- Login      │ │- Register   │ │- Enqueue    │
            │- Logout     │ │- Heartbeat  │ │- Fetch      │
            │- Signup     │ │- Enforcement│ │- Acknowledge│
            │- Session    │ │- Rules      │ │             │
            └──────┬──────┘ └──────┬──────┘ └──────┬──────┘
                   │               │               │
                   └───────────────┼───────────────┘
                                   │
                    ┌──────────────▼──────────────┐
                    │  Service Layer              │
                    │                             │
                    │- Supabase Client            │
                    │- Device Manager             │
                    │- Command Dispatcher         │
                    │- Nonce Store (Redis)        │
                    │- Unlock Token Manager       │
                    │- RLS Policy Enforcement     │
                    └──────────────┬──────────────┘
                                   │
                    ┌──────────────┼──────────────┐
                    │              │              │
                    ▼              ▼              ▼
            ┌─────────────┐ ┌─────────────┐ ┌──────────┐
            │Supabase Postgre│Redis Cache  │ │ Datadog  │
            │SQL Database    │ (Sessions)  │ │ Monitoring
            │                │             │ │          │
            │- devices_      │- Nonce store│ │- Logs    │
            │  unified       │- Hotcache   │ │- Metrics │
            │- commands      │- Temp data  │ │- Alerts  │
            │- heartbeats    │             │ │          │
            │- unlock_tokens │             │ │          │
            │- migrations    │             │ │          │
            │                │             │ │          │
            │RLS Policies:   │             │ │          │
            │- User owns data│             │ │          │
            │- Child see own │             │ │          │
            │- Parent manage │             │ │          │
            └─────────────────┴─────────────┘ └──────────┘
```

## Component Architecture

### Backend Express.js

```
┌──────────────────────────────────────────────────┐
│            Express.js Backend Server             │
├──────────────────────────────────────────────────┤
│                                                  │
│  index.ts (Entry Point)                          │
│  ├─ Load env variables                           │
│  ├─ Initialize Supabase client                   │
│  ├─ Setup middleware stack                       │
│  └─ Start HTTP server (port 3001)                │
│                                                  │
│  Middleware Stack (in order):                    │
│  ├─ CORS                                         │
│  ├─ Rate Limiter                                 │
│  ├─ Body Parser                                  │
│  ├─ Request Logger                               │
│  ├─ Auth Middleware                              │
│  │  ├─ requireAuth (parent users)                │
│  │  └─ requireDeviceAuth (device agents)         │
│  ├─ Request Validator (Zod schemas)              │
│  └─ Error Handler                                │
│                                                  │
│  Route Handlers:                                 │
│  ├─ /api/auth/*                                  │
│  ├─ /api/child-devices/*                         │
│  ├─ /api/enforcement/rules                       │
│  ├─ /health                                      │
│  └─ /metrics (Prometheus)                        │
│                                                  │
│  Services:                                       │
│  ├─ SupabaseClient                               │
│  ├─ DeviceManager                                │
│  ├─ CommandService                               │
│  ├─ NonceStore (Redis)                           │
│  ├─ UnlockTokenService                           │
│  ├─ Logger (Winston)                             │
│  └─ Analytics                                    │
│                                                  │
│  Database (Supabase Postgres):                   │
│  ├─ devices_unified                              │
│  ├─ commands                                     │
│  ├─ heartbeats (append-only log)                 │
│  ├─ unlock_tokens                                │
│  ├─ auth.users (Supabase Auth)                   │
│  └─ RLS Policies (enforced at DB)                │
│                                                  │
│  Cache (Redis):                                  │
│  ├─ nonce_store (5 min TTL, replay protection)   │
│  ├─ session_cache (24h TTL)                      │
│  ├─ rule_cache (1h TTL)                          │
│  └─ command_queue (until acknowledged)           │
│                                                  │
└──────────────────────────────────────────────────┘
```

### Device Agent (Python)

```
┌──────────────────────────────────────────────────┐
│         Python Device Agent (main.py)            │
├──────────────────────────────────────────────────┤
│                                                  │
│  DeviceAgent Class:                              │
│  ├─ __init__(backend_url, device_name, platform)│
│  │  ├─ Generate Ed25519 keypair                  │
│  │  ├─ Load device_token from local storage      │
│  │  └─ Initialize telemetry collector            │
│  │                                               │
│  ├─ register(pairing_code)                       │
│  │  ├─ POST /api/child-devices/register          │
│  │  ├─ Receive device_token JWT                  │
│  │  ├─ Save token securely (~/.byebut/device.json│
│  │  └─ Start heartbeat scheduler                 │
│  │                                               │
│  ├─ send_heartbeat()                             │
│  │  ├─ Collect telemetry (CPU, memory, apps)     │
│  │  ├─ Create canonical payload                  │
│  │  ├─ Sign with Ed25519                         │
│  │  ├─ POST /api/child-devices/{id}/heartbeat    │
│  │  ├─ Receive new unlock_token & rules          │
│  │  └─ Update enforcement (pause/resume)         │
│  │                                               │
│  ├─ get_pending_commands()                       │
│  │  └─ GET /api/child-devices/{id}/commands      │
│  │                                               │
│  ├─ ack_command(command_id, status)              │
│  │  └─ POST /api/child-devices/{id}/commands/ack │
│  │                                               │
│  ├─ apply_enforcement(rules)                     │
│  │  ├─ For pause rule: Block network (iptables)  │
│  │  ├─ For resume rule: Restore network access   │
│  │  └─ For new rules: Update firewall             │
│  │                                               │
│  └─ start_heartbeat_loop(interval_seconds=30)    │
│     └─ APScheduler job (runs every 30 seconds)   │
│                                                  │
│  Telemetry Collector:                            │
│  ├─ CPU Usage (psutil.cpu_percent())             │
│  ├─ Memory Usage (psutil.virtual_memory().percent│
│  ├─ Active Apps (platform-specific)              │
│  │  ├─ Windows: tasklist.exe                     │
│  │  ├─ Mac: ps aux                               │
│  │  └─ Android/iOS: native APIs                  │
│  └─ Battery Level (if available)                 │
│                                                  │
│  Enforcement Modules:                            │
│  ├─ windows_enforcement.py                       │
│  │  ├─ Windows Firewall integration              │
│  │  └─ Registry-based blocking                   │
│  │                                               │
│  ├─ mac_enforcement.py                           │
│  │  └─ pfctl firewall integration                │
│  │                                               │
│  └─ linux_enforcement.py                         │
│     └─ iptables integration                      │
│                                                  │
│  Local Storage:                                  │
│  └─ ~/.byebut/device.json                        │
│     ├─ device_id (UUID)                          │
│     ├─ device_token (JWT)                        │
│     ├─ public_key (Ed25519 hex)                  │
│     ├─ private_key (Ed25519 hex, encrypted)      │
│     └─ registered_at (ISO8601)                   │
│                                                  │
└──────────────────────────────────────────────────┘
```

### Landing UI (Next.js)

```
┌──────────────────────────────────────────────────┐
│       Next.js Landing App (App Router)           │
├──────────────────────────────────────────────────┤
│                                                  │
│  Pages:                                          │
│  ├─ app/page.tsx                                 │
│  │  └─ Home / Landing                            │
│  │                                               │
│  ├─ app/auth/login/page.tsx                      │
│  │  ├─ Email input                               │
│  │  ├─ Supabase.auth.signInWithPassword()        │
│  │  └─ Store JWT in localStorage                │
│  │                                               │
│  ├─ app/dashboard/page.tsx                       │
│  │  ├─ Device list (fetch from /api/list)        │
│  │  ├─ Real-time updates (Supabase realtime)     │
│  │  └─ Pause/Resume/Delete buttons               │
│  │                                               │
│  └─ app/settings/page.tsx                        │
│     └─ Parent settings                           │
│                                                  │
│  API Routes (Next.js):                           │
│  ├─ app/api/child-devices/[id]/route.ts          │
│  │  ├─ Proxy to backend for flexibility          │
│  │  ├─ Add CORS headers                          │
│  │  └─ Log analytics                             │
│  │                                               │
│  └─ app/api/auth/route.ts                        │
│     └─ Auth endpoints (if needed)                │
│                                                  │
│  Components:                                     │
│  ├─ DeviceCard.tsx                               │
│  │  ├─ Display device name, platform, status    │
│  │  ├─ Show CPU/memory usage                     │
│  │  └─ Pause/Resume/Delete buttons               │
│  │                                               │
│  ├─ DeviceList.tsx                               │
│  │  ├─ Fetch from backend                        │
│  │  └─ Render DeviceCard for each device         │
│  │                                               │
│  └─ PairingCode.tsx                              │
│     ├─ Generate pairing code (POST /pair)        │
│     ├─ Display QR code or text code              │
│     └─ Copy to clipboard                         │
│                                                  │
│  State Management:                               │
│  ├─ Context API (auth, theme)                    │
│  ├─ TanStack Query (server state)                │
│  └─ zustand (optional, local state)              │
│                                                  │
│  Styling:                                        │
│  ├─ Tailwind CSS                                 │
│  ├─ shadcn/ui components                         │
│  └─ Custom CSS for animations                    │
│                                                  │
└──────────────────────────────────────────────────┘
```

## Data Flow Diagrams

### Device Registration Flow

```
Device                 Backend                Database
  │                      │                        │
  │─── POST /register ──>│                        │
  │   (device_name,      │                        │
  │    platform,         │                        │
  │    pairing_code)     │                        │
  │                      ├─ Verify code ────────>│
  │                      │<─ user_id ────────────│
  │                      │                        │
  │                      ├─ Create device ──────>│
  │                      │  (device_id,          │
  │                      │   device_uuid,        │
  │                      │   user_id,            │
  │                      │   platform)           │
  │                      │<─ device row ─────────│
  │                      │                        │
  │                      ├─ Generate JWT         │
  │                      │ (device_token)        │
  │                      │                        │
  │<─ 201 + device_token─│                        │
  │                      │                        │
  └─ Save token locally  │                        │
     ~/.byebut/device.json                        │
```

### Heartbeat with Ed25519 Signature

```
Device                 Backend                Database
  │                      │                        │
  │─ Create payload:     │                        │
  │  timestamp           │                        │
  │  nonce (unique)      │                        │
  │  telemetry_hash      │                        │
  │                      │                        │
  │─ Sign with Ed25519   │                        │
  │  Private Key         │                        │
  │                      │                        │
  │─ POST /heartbeat ───>│                        │
  │  (device_id,         │                        │
  │   timestamp,         │                        │
  │   nonce,             │                        │
  │   device_signature,  │                        │
  │   telemetry)         │                        │
  │  Header:             │                        │
  │  Authorization:      │                        │
  │  Bearer <JWT>        │                        │
  │                      ├─ Validate JWT         │
  │                      ├─ Check timestamp ±60s │
  │                      ├─ Validate nonce format│
  │                      │                        │
  │                      ├─ Check nonce replay ──>│
  │                      │<─ OK (not used) ──────│
  │                      │                        │
  │                      ├─ Get public_key ─────>│
  │                      │<─ public_key hex ─────│
  │                      │                        │
  │                      ├─ Verify Ed25519 sig   │
  │                      │ (verify(payload,      │
  │                      │  signature,           │
  │                      │  public_key))         │
  │                      │                        │
  │                      ├─ Update heartbeat ───>│
  │                      │ last_heartbeat        │
  │                      │ last_telemetry        │
  │                      │<─ OK ──────────────────│
  │                      │                        │
  │                      ├─ Issue new token      │
  │                      │ (unlock_token)        │
  │                      │                        │
  │<─ 200 + new_token ───│                        │
  │   + rules            │                        │
  │                      │                        │
  └─ Store unlock_token  │                        │
     Apply rules         │                        │
```

## Security Layers

```
┌─────────────────────────────────────────────────────┐
│             Multi-Layer Security Model              │
├─────────────────────────────────────────────────────┤
│                                                     │
│ Layer 1: TRANSPORT SECURITY                         │
│ ├─ HTTPS/TLS encryption (CloudFlare)                │
│ ├─ TLS 1.3 minimum                                  │
│ └─ OCSP stapling, HSTS enabled                      │
│                                                     │
│ Layer 2: REQUEST AUTHENTICATION                     │
│ ├─ JWT device_token (30-day expiry)                 │
│ ├─ JWT parent_token (1-day expiry)                  │
│ ├─ Supabase Auth integration                        │
│ └─ Token validation on every request                │
│                                                     │
│ Layer 3: MESSAGE INTEGRITY                          │
│ ├─ Ed25519 signature on heartbeats                  │
│ ├─ Canonical payload format (deterministic)        │
│ └─ Signature verification before processing        │
│                                                     │
│ Layer 4: REPLAY ATTACK PROTECTION                   │
│ ├─ Unique nonce per heartbeat (64-char hex)        │
│ ├─ Nonce stored in Redis (5-min window)            │
│ ├─ Timestamp validation (±60 seconds)              │
│ └─ Duplicate detection at database level           │
│                                                     │
│ Layer 5: ACCESS CONTROL (RLS)                       │
│ ├─ Database-level row filtering                    │
│ ├─ User owns devices (user_id check)               │
│ ├─ Child cannot modify other children's data       │
│ └─ Policies enforced by PostgreSQL, not app        │
│                                                     │
│ Layer 6: INPUT VALIDATION                           │
│ ├─ Zod schema validation on all inputs             │
│ ├─ Type checking (TypeScript)                       │
│ ├─ Size limits (prevent buffer overflow)           │
│ └─ Reject invalid UTF-8, special characters        │
│                                                     │
│ Layer 7: RATE LIMITING & DDoS                       │
│ ├─ Per-device rate limit (10 req/60s)              │
│ ├─ Per-IP rate limit fallback                      │
│ ├─ CloudFlare DDoS protection (Layer 7)            │
│ └─ Graceful degradation under load                 │
│                                                     │
└─────────────────────────────────────────────────────┘
```

## Database Schema

```
┌─────────────────────────────────────────────────────┐
│          Supabase PostgreSQL Schema                 │
├─────────────────────────────────────────────────────┤
│                                                     │
│ auth.users (Supabase built-in)                     │
│ ├─ id (UUID)                                        │
│ ├─ email                                            │
│ ├─ role ('authenticated' | 'service_role')         │
│ └─ created_at                                       │
│                                                     │
│ devices_unified                                     │
│ ├─ device_id (UUID, PK)                             │
│ ├─ device_uuid (UUID)                               │
│ ├─ user_id (FK → auth.users)                        │
│ ├─ device_name (VARCHAR)                            │
│ ├─ platform (ENUM: windows|mac|android|ios)        │
│ ├─ device_type (VARCHAR)                            │
│ ├─ status (ENUM: active|paused|offline)             │
│ ├─ locked (BOOLEAN)                                 │
│ ├─ public_key (VARCHAR, 128 chars, hex)             │
│ ├─ last_heartbeat (TIMESTAMP)                       │
│ ├─ last_telemetry (JSONB)                           │
│ ├─ registration_code (VARCHAR, unique, TTL 30min)   │
│ ├─ created_at (TIMESTAMP)                           │
│ ├─ updated_at (TIMESTAMP)                           │
│ └─ RLS: SELECT/UPDATE where user_id = auth.uid()   │
│                                                     │
│ commands                                            │
│ ├─ id (UUID, PK)                                    │
│ ├─ device_id (FK → devices_unified)                 │
│ ├─ type (ENUM: pause|resume|update_rules|restart)  │
│ ├─ params (JSONB)                                   │
│ ├─ status (ENUM: pending|executing|executed|failed)│
│ ├─ created_at (TIMESTAMP)                           │
│ ├─ executed_at (TIMESTAMP)                          │
│ ├─ retry_count (INTEGER)                            │
│ ├─ last_error (TEXT)                                │
│ └─ RLS: (SELECT via device, UPDATE via user_id)    │
│                                                     │
│ heartbeats (append-only log)                        │
│ ├─ id (UUID, PK)                                    │
│ ├─ device_id (FK → devices_unified)                 │
│ ├─ timestamp (TIMESTAMP)                            │
│ ├─ nonce (VARCHAR, 64 chars)                        │
│ ├─ telemetry (JSONB)                                │
│ ├─ received_at (TIMESTAMP DEFAULT now())            │
│ └─ RLS: SELECT where device.user_id = auth.uid()   │
│                                                     │
│ unlock_tokens                                       │
│ ├─ id (UUID, PK)                                    │
│ ├─ device_id (FK → devices_unified)                 │
│ ├─ token (VARCHAR)                                  │
│ ├─ expires_at (TIMESTAMP)                           │
│ ├─ created_at (TIMESTAMP)                           │
│ └─ RLS: SELECT/UPDATE via device.user_id           │
│                                                     │
└─────────────────────────────────────────────────────┘
```

## Deployment Architecture

```
┌───────────────────────────────────────────────────────────┐
│           Production Deployment Architecture             │
├───────────────────────────────────────────────────────────┤
│                                                           │
│  Users                                                    │
│   │                                                       │
│   └─── Cloudflare CDN (Global, DDOS Protection)          │
│         │                                                 │
│         ├──── api.byebut.com ──────────┐                  │
│         │                              │                  │
│         └──── byebut.com ───────────┐  │                  │
│                                     │  │                  │
│         ┌───────────────────────────┘  │                  │
│         │                              │                  │
│         ▼                              ▼                  │
│    ┌─────────────┐            ┌─────────────┐            │
│    │   Vercel    │            │  Railway    │            │
│    │ (Next.js)   │            │ (Express)   │            │
│    │             │            │             │            │
│    │- Landing UI │            │- API Routes │            │
│    │- Auth flow  │            │- Services   │            │
│    │- Dashboards │            │- Middlewares│            │
│    └─────────────┘            └──────┬──────┘            │
│                                      │                   │
│                        ┌─────────────┼─────────────┐     │
│                        │             │             │     │
│                        ▼             ▼             ▼     │
│                   ┌──────────┐ ┌──────────┐ ┌──────────┐ │
│                   │Supabase  │ │  Railway │ │Datadog   │ │
│                   │Postgres  │ │  Redis   │ │Monitoring
│                   │ Database │ │   Cache  │ │ & Logs   │ │
│                   └──────────┘ └──────────┘ └──────────┘ │
│                                                           │
│                    Backup & Recovery:                     │
│                   ├─ Daily database backups               │
│                   ├─ 30-day retention                     │
│                   ├─ Point-in-time recovery               │
│                   └─ Disaster recovery plan tested        │
│                                                           │
└───────────────────────────────────────────────────────────┘
```

---

## References

- [Integration Guide](./INTEGRATION_GUIDE.md)
- [API Documentation](./API_DEVICES.md)
- [Deployment Playbook](./DEPLOYMENT.md)
- [Testing Guide](./TESTING_E2E.md)

---

**Last Updated**: 2026-08-29  
**Architecture Version**: 1.0  
**Maintained by**: ByeBut Technical Team
