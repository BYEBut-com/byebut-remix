# ByeBut Backend (Node.js/Express)

**Backend API server for ByeBut digital wellness platform**

---

## Overview

This is a production-ready Node.js/Express backend that:

1. **Proxies heavy computations** to Rust sidecar (CO₂, curfew, sentiment)
2. **Manages authentication** via Supabase Auth (JWT + session management)
3. **Handles user/device CRUD** with PostgreSQL (Supabase)
4. **Coordinates blind relay sessions** (proxies to Rust)
5. **Cloudflare R2 Storage** (S3-compatible file storage: avatars, images, attachments)
6. **Mercado Pago integration** (payments, subscriptions, webhooks)
7. **Notification system** (email via SendGrid/AWS SES)
8. **Rate limiting & security** (Helmet, CORS, rate limiters)
9. **Audit logging** (GDPR compliance)
10. **Organization management** (multi-tenant support)

**Architecture:**
```
Frontend (React, port 3000)
    ↓
Backend (Express, port 3001) ← YOU ARE HERE
    ↓
Rust Sidecar (port 8080) ← Heavy computation
    ↓
PostgreSQL (port 5432) ← Data storage
```

---

## Quick Start

### Prerequisites

- Node.js 18+ 
- Rust sidecar running on port 8080
- PostgreSQL (optional, for auth)

### Installation

```bash
# From project root
npm install

# Copy environment file
cp server/.env.example server/.env

# Edit server/.env with your configuration
```

### Run Development Server

```bash
# Backend only
npm run dev:server

# Backend + Frontend + Rust (all 3)
npm run dev:all  # (requires concurrently)
```

Server starts on `http://localhost:3002`

---

## API Endpoints

### Health Check

```bash
GET /api/health

Response:
{
  "status": "healthy",
  "timestamp": "2026-07-22T14:30:00Z",
  "services": {
    "node": {
      "status": "up",
      "version": "v18.0.0",
      "uptime": 123.45
    },
    "rust": {
      "status": "ok",
      "service": "byebut-sidecar",
      "version": "0.1.0"
    }
  }
}
```

### Metrics

```bash
GET /api/metrics

Response:
{
  "timestamp": "2026-07-22T14:30:00Z",
  "rust_sidecar": {
    "totalRequests": 150,
    "successfulRequests": 145,
    "failedRequests": 5,
    "fallbackRequests": 3,
    "averageLatencyMs": 23.5,
    "successRate": 96.67,
    "fallbackRate": 2.0
  },
  "node": {
    "memory": {...},
    "uptime": 123.45
  }
}
```

### Cloudflare R2 Storage

```bash
# Health check del storage R2
GET /api/health/r2

Response:
{
  "service": "r2-storage",
  "status": "ok" | "unconfigured" | "error",
  "bucket": "byebut",
  "accountId": "3855e5c720be5faa832a4e663172a56e",
  "endpoint": "https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com"
}

# Config del storage R2 (sin secretos)
GET /api/r2/config

Response:
{
  "bucket": "byebut",
  "accountId": "3855e5c720be5faa832a4e663172a56e",
  "endpoint": "https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com",
  "isConfigured": true
}
```

**Servicio:** `server/services/storageR2.ts`
**Variables de entorno:**

| Variable | Descripción |
|---|---|
| `R2_ACCOUNT_ID` | ID de cuenta Cloudflare |
| `R2_ACCESS_KEY_ID` | Access Key ID (S3 API) |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key (S3 API) |
| `R2_BUCKET` | Nombre del bucket (ej: `byebut`) |
| `R2_ENDPOINT` | Endpoint S3 (ej: `https://<account>.r2.cloudflarestorage.com`) |
| `R2_PUBLIC_BASE_URL` | (opcional) URL pública del bucket |

### Blind Relay

```bash
# Create relay session
POST /api/relay/session
Content-Type: application/json

{
  "device_ids": ["device_parent_phone", "device_child_tablet"]
}

Response:
{
  "session_id": "uuid-here"
}

# Get session stats
GET /api/relay/session/:id/stats

Response:
{
  "session_id": "uuid-here",
  "created_at": "2026-07-22T14:00:00Z",
  "device_count": 2,
  "messages_relayed": 42
}
```

### CO₂ Tracking

```bash
POST /api/co2/calculate
Content-Type: application/json

{
  "screen_time_hours": 2.5,
  "device_type": "smartphone",
  "energy_efficiency": 0.065,
  "carbon_intensity": 0.5
}

Response:
{
  "avoided_kg": 0.081,
  "avoided_tons": 0.000081,
  "equivalent_trees_planted": 0,
  "equivalent_car_km": 0,
  "calculation_method": "IEA 2023 methodology"
}
```

### Authentication (Supabase Auth)

```bash
POST /api/auth/register
POST /api/auth/login
GET /api/auth/me
POST /api/auth/logout
POST /api/auth/refresh
```

✅ **Implemented** with Supabase Auth SDK:
- User registration with email confirmation
- Login with JWT tokens
- Session management (refresh tokens)
- Profile management
- Audit logging for security events

---

## Project Structure

```
server/
├── index.ts              # Main server file
├── services/
│   ├── rustBridge.ts     # Rust sidecar integration
│   ├── supabaseClient.ts # Supabase client & auth
│   ├── mercadoPago.ts    # Mercado Pago payments
│   ├── notifications.ts  # Email notifications
│   ├── storageR2.ts      # Cloudflare R2 storage
│   └── deviceCommandService.ts # Device command queue
├── routes/
│   ├── auth.ts           # Authentication endpoints (Supabase)
│   ├── payments.ts      # Mercado Pago payments
│   ├── organizations.ts  # Organization management
│   ├── devices.ts        # Device management
│   ├── relay.ts          # Blind relay proxy
│   └── co2.ts            # CO₂ calculation proxy
├── middleware/
│   ├── auth.ts           # JWT authentication
│   ├── rateLimiter.ts    # Rate limiting
│   └── errorHandler.ts   # Error handling
└── README.md             # This file
```

---

## Configuration

See `server/.env.example` for all available options.

Key variables:
- `PORT` - Server port (default: 3001)
- `RUST_SIDECAR_URL` - Rust sidecar address (default: http://localhost:8080)
- `DATABASE_URL` - PostgreSQL connection string
- `JWT_SECRET` - Secret for JWT signing
- `FRONTEND_URL` - Frontend URL for CORS (default: http://localhost:3000)
- `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` - Cloudflare R2 credenciales
- `R2_BUCKET` / `R2_ENDPOINT` - Cloudflare R2 bucket y endpoint

---

## Deployment

### Railway

```bash
railway init
railway add postgresql
railway up
```

### Render

1. Connect GitHub repository
2. Create Web Service
3. Build command: `npm install`
4. Start command: `npm run dev:server`
5. Add environment variables

### Docker

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY server/ ./server/
EXPOSE 3001
CMD ["node", "server/index.js"]
```

---

## Implementation Status

### ✅ Completed (60%+ Complete)

**Core Infrastructure:**
- [x] Basic Express server with TypeScript
- [x] Rust sidecar integration with health checks
- [x] PostgreSQL connection pooling (Supabase)
- [x] Cloudflare R2 storage integration
- [x] Error handling & logging middleware
- [x] Rate limiting (auth, general, webhooks)
- [x] CORS configuration
- [x] Security headers (Helmet)

**Authentication & Authorization:**
- [x] Supabase Auth integration
- [x] User registration & login
- [x] JWT token management
- [x] Session refresh mechanism
- [x] Profile management
- [x] Audit logging for security events
- [x] Organization-based access control

**Payment System:**
- [x] Mercado Pago SDK integration
- [x] Subscription plan creation
- [x] Checkout preference generation
- [x] Webhook processing with idempotency
- [x] Payment status reconciliation
- [x] Tier pricing system
- [x] Webhook signature validation

**Device Management:**
- [x] Device CRUD operations
- [x] Command queue system
- [x] Device authentication (nonces)
- [x] Real-time command execution
- [x] Child device management
- [x] Enforcement rules

**Data & Analytics:**
- [x] CO₂ calculation proxy
- [x] Carbon credits tracking
- [x] Health data synchronization
- [x] Blind relay session management
- [x] Analytics endpoints

**Notifications:**
- [x] Email service integration (SendGrid/AWS SES)
- [x] Notification templates
- [x] Audit logging

### 🚧 In Progress / Future Enhancements

**Advanced Features:**
- [ ] WebSocket support for real-time updates
- [ ] Advanced metrics dashboard
- [ ] Automated alerting system
- [ ] Multi-region deployment
- [ ] Advanced RBAC (role-based access control)

**Testing:**
- [ ] Comprehensive unit test coverage
- [ ] Integration test suite
- [ ] E2E test automation

**Performance:**
- [ ] Redis caching layer
- [ ] Database query optimization
- [ ] CDN integration for static assets

---

## Testing

```bash
# Unit tests
npm test

# Mercado Pago tests
npm test -- server/tests/mercadoPago.test.ts

# Integration tests
npm run test:integration

# Manual testing with curl
curl http://localhost:3002/api/health
curl http://localhost:3002/api/payments/config
```

---

## Troubleshooting

### "Rust sidecar unavailable"

**Problem:** Backend can't connect to Rust sidecar

**Solution:**
1. Check Rust sidecar is running: `curl http://localhost:8080/api/health`
2. Verify `RUST_SIDECAR_URL` in `.env`
3. Check firewall rules

### "CORS error from frontend"

**Problem:** Frontend (port 3000) can't call backend (port 3001)

**Solution:**
1. Verify `FRONTEND_URL` in `.env` matches your frontend URL
2. Check CORS middleware in `server/index.ts`

### "Database connection failed"

**Problem:** Can't connect to PostgreSQL

**Solution:**
1. Check PostgreSQL is running: `psql -h localhost -U postgres`
2. Verify `DATABASE_URL` in `.env`
3. Apply migrations: `psql < migrations/001_initial_schema.sql`

---

## Development Team

ByeBut backend is developed by an internal team. External contributions are not accepted.

For partnership inquiries, contact: partnerships@byebut.com

---

## License

ByeBut Proprietary License - All Rights Reserved

This software is the proprietary and confidential property of ByeBut.
Unauthorized copying, distribution, modification, or use is strictly prohibited.

For licensing inquiries: licensing@byebut.com

---

## Support

- **Documentation**: [docs/](../docs/)
- **Issues**: GitHub Issues
- **Email**: dev@byebut.com

---

**Built with ❤️ in Uruguay by the ByeBut team**
