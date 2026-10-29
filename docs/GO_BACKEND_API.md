# Go Backend API Documentation

**Service:** Carbon Engine (Go Backend) - Add-on ESG/Impacto
**Port:** 8081
**Version:** 1.0.0
**Last Updated:** August 17, 2026

**⚠️ VISIÓN OFICIAL (17 Agosto 2026):**
Este es un módulo add-on de impacto, NO el producto principal. NO genera carbon credits ni transacciones de compensación. La jerarquía de negocio oficial es: Empresas/Oficinas → Familias → Escuelas/Colegios → Carbon/ESG (add-on). Ver `docs/PRODUCT_VISION.md` para visión completa.

---

## Overview

The Go Backend serves as the **Carbon Engine** for ByeBut Remix, responsible for:

- **Carbon Footprint Calculation**: Real-time CO₂ emissions tracking and energy savings computation
- **ESG Scoring**: Environmental, Social, and Governance metrics for organizations
- **Impact Metrics**: Digital footprint and environmental impact measurement
- **Real-time Data Processing**: High-throughput ingestion of device activity signals
- **Reporting**: ESG compliance and sustainability reporting for organizations

### Architecture Position

````Frontend (Next.js) → Node.js Backend (3002) → Go Backend (8081) → PostgreSQL (Supabase)
                                            ↓
                                        Rust Sidecar (8080)

```text
### Technology Stack

- **Language:** Go 1.21
- **HTTP Framework:** gorilla/mux
- **Database:** PostgreSQL (lib/pq driver)
- **Deployment:** Docker (multi-stage build)
- **Connection Pool:** 25 max connections, 5 idle

---

## Quick Start

### Local Development

```bash
cd go-backend

# Set environment variables

export DATABASE_URL="postgresql://user:pass@host:5432/dbname?sslmode=disable"
export PORT="8081"

# Run with Go

go run main.go

# Or build and run

go build -o byebut-go-backend
./byebut-go-backend

```text
### Docker

```bash
# Build

docker build -t byebut-go-backend .

# Run

docker run -p 8081:8081 \
  -e DATABASE_URL="postgresql://..." \
  byebut-go-backend

```text
### Health Check

```bash
curl [http://localhost:8081/health](http://localhost:8081/health)
curl [http://localhost:8081/api/v1/health](http://localhost:8081/api/v1/health)

```text
**Response:**

```json
{
  "status": "healthy",
  "timestamp": "2026-08-17T10:30:00Z",
  "version": "1.0.0",
  "uptime": "1h30m45s",
  "go_version": "go1.21.0"
}

```text
---

## Environment Variables

| Variable         | Default                  | Description                                           |
| ---------------- | ------------------------ | ----------------------------------------------------- |
| `PORT`           | `8081`                   | HTTP server port                                      |
| `DATABASE_URL`   | -                        | PostgreSQL connection string (preferred for Supabase) |
| `DB_HOST`        | `localhost`              | Database host (fallback if DATABASE_URL not set)      |
| `DB_PORT`        | `5432`                   | Database port                                         |
| `DB_USER`        | `postgres`               | Database user                                         |
| `DB_PASSWORD`    | -                        | Database password                                     |
| `DB_NAME`        | `byebut`                 | Database name                                         |
| `DB_SSLMODE`     | `disable`                | SSL mode for database connection                      |
| `REDIS_URL`      | `redis://localhost:6379` | Redis connection URL                                  |
| `JWT_SECRET`     | -                        | JWT secret for authentication                         |
| `ENABLE_METRICS` | `true`                   | Enable metrics endpoint                               |
| `ENABLE_TRACING` | `true`                   | Enable distributed tracing                            |
| `LOG_LEVEL`      | `info`                   | Logging level                                         |

---

## API Endpoints

### Health & Status

#### `GET /health`

Health check endpoint with basic service information.

**Response:**

```json
{
  "status": "healthy",
  "timestamp": "2026-08-17T10:30:00Z",
  "version": "1.0.0",
  "uptime": "1h30m45s",
  "go_version": "go1.21.0"
}

```text
#### `GET /api/v1/health`

Alias for `/health`.

#### `GET /api/v1/ws/status`

WebSocket status endpoint showing active device streams.

**Response:**

```json
{
  "active_devices": 5,
  "streams": {
    "device-001": {
      "device_id": "device-001",
      "user_id": "user-123",
      "organization_id": "org-456",
      "last_update": "2026-08-17T10:29:55Z",
      "is_active": true,
      "metrics_count": 127
    }
  },
  "timestamp": "2026-08-17T10:30:00Z"
}

```text
#### `GET /metrics` (if `ENABLE_METRICS=true`)

Server metrics including uptime, goroutines, and memory usage.

**Response:**

```json
{
  "uptime_seconds": 5425.5,
  "goroutines": 12,
  "memory_alloc": 2048576,
  "heap_objects": 1024
}

```text
---

### Device Activity & Heartbeats

#### `POST /api/v1/heartbeat`

Receive device heartbeat signals.

**Request Body:**

```json
{
  "device_id": "device-001",
  "user_id": "user-123",
  "timestamp": "2026-08-17T10:30:00Z",
  "battery_level": 85.5,
  "is_charging": false,
  "screen_on": true,
  "network_status": "wifi",
  "app_version": "1.2.3"
}

```text
**Response:**

```json
{
  "status": "received",
  "device_id": "device-001",
  "timestamp": "2026-08-17T10:30:00Z"
}

```text
#### `POST /api/v1/activity`

Receive single activity signal from devices.

**Request Body:**

```json
{
  "device_id": "device-001",
  "user_id": "user-123",
  "event_type": "app_open",
  "app_name": "Instagram",
  "timestamp": "2026-08-17T10:30:00Z",
  "duration_ms": 5000,
  "metadata": {
    "category": "social"
  }
}

```text
**Response:**

```json
{
  "status": "received",
  "signal_id": "1723871400000000000"
}

```text
#### `POST /api/v1/activity/batch`

Receive multiple activity signals in batch.

**Request Body:**

```json
[
  {
    "device_id": "device-001",
    "user_id": "user-123",
    "event_type": "app_open",
    "timestamp": "2026-08-17T10:30:00Z"
  },
  {
    "device_id": "device-001",
    "user_id": "user-123",
    "event_type": "screen_off",
    "timestamp": "2026-08-17T10:35:00Z"
  }
]

```text
**Response:**

```json
{
  "status": "received",
  "count": 2
}

```text
---

### Carbon Metrics

#### `POST /api/v1/carbon`

Receive single carbon metric.

**Request Body:**

```json
{
  "device_id": "device-001",
  "user_id": "user-123",
  "timestamp": "2026-08-17T10:30:00Z",
  "co2_grams": 125.5,
  "source": "screen_time",
  "metadata": {
    "app_name": "Instagram"
  }
}

```text
**Response:**

```json
{
  "status": "received",
  "metric_id": "1723871400000000000"
}

```text
#### `POST /api/v1/carbon/batch`

Receive multiple carbon metrics in batch.

**Request Body:**

```json
[
  {
    "device_id": "device-001",
    "user_id": "user-123",
    "timestamp": "2026-08-17T10:30:00Z",
    "co2_grams": 125.5,
    "source": "screen_time"
  },
  {
    "device_id": "device-001",
    "user_id": "user-123",
    "timestamp": "2026-08-17T10:35:00Z",
    "co2_grams": 85.0,
    "source": "network"
  }
]

```text
**Response:**

```json
{
  "status": "received",
  "count": 2
}

```text
---

### Carbon Engine 🌍

#### `POST /api/v1/carbon/calculate`

Calculate comprehensive carbon footprint from device metrics.

**Request Body:**

```json
{
  "device_id": "device-001",
  "user_id": "user-123",
  "organization_id": "org-456",
  "timestamp": "2026-08-17T10:30:00Z",
  "screen_time_reduction_kwh": 2.5,
  "battery_optimization_kwh": 1.2,
  "network_efficiency_kwh": 0.8,
  "device_lifetime_extended_days": 30,
  "productivity_hours_saved": 5.0,
  "metadata": {
    "period": "daily"
  }
}

```text
**Response:**

```json
{
  "status": "calculated",
  "metrics": {
    "device_id": "device-001",
    "user_id": "user-123",
    "organization_id": "org-456",
    "timestamp": "2026-08-17T10:30:00Z",
    "total_energy_saved_kwh": 4.5,
    "co2_saved_grams": 2025.0,
    "co2_equivalent_tonnes": 0.002025,
    "device_lifetime_extended_days": 30,
    "e_waste_reduced_kg": 9.86,
    "productivity_hours_saved": 5.0,
    "productivity_value_usd": 125.0
  },
  "metric_id": "1723871400000000000"
}

```text
**Calculation Constants:**

- Carbon intensity: 450g CO₂ per kWh
- Battery manufacturing CO₂: 75kg per battery
- Device manufacturing CO₂: 300kg per device
- Average device lifetime: 1095 days (3 years)
- Cost per kWh: $0.14 USD
- Average hourly wage: $25.0 USD

#### `GET /api/v1/carbon/organization/{organizationId}`

Get aggregated carbon metrics for an organization.

**Response:**

```json
{
  "organization_id": "org-456",
  "period": {
    "start": "2026-07-17",
    "end": "2026-08-17"
  },
  "total_energy_saved_kwh": 15678.5,
  "total_co2_saved_tonnes": 7.055,
  "total_impact_records": 14,
  "active_records": 12,
  "used_records": 2,
  "device_count": 245,
  "employee_count": 180,
  "carbon_intensity_avg": 39.2,
  "energy_efficiency_score": 85.5,
  "wellness_score": 78.0,
  "esg_compliance": true,
  "certification_level": "silver",
  "monetary_value_usd": 2195.0,
  "productivity_value_usd": 45000.0,
  "total_value_usd": 47195.0
}

```text
#### `POST /api/v1/carbon/aggregate`

Aggregate raw carbon metrics by time period.

**Request Body:**

```json
{
  "organization_id": "org-456",
  "period_start": "2026-07-01T00:00:00Z",
  "period_end": "2026-08-01T00:00:00Z",
  "period_type": "monthly"
}

```text
**Response:**

```json
{
  "status": "aggregated",
  "organization_id": "org-456",
  "period_type": "monthly",
  "period_start": "2026-07-01T00:00:00Z",
  "period_end": "2026-08-01T00:00:00Z"
}

```text
#### `GET /api/v1/carbon/aggregated/{organizationId}`

Get aggregated metrics by period type.

**Query Parameters:**

- `period_type` (optional): `daily`, `weekly`, `monthly`, `quarterly`, `yearly` (default: `monthly`)

**Response:**

```json
{
  "organization_id": "org-456",
  "period_type": "monthly",
  "metrics": [
    {
      "organization_id": "org-456",
      "period_start": "2026-07-01T00:00:00Z",
      "period_end": "2026-08-01T00:00:00Z",
      "period_type": "monthly",
      "total_energy_saved_kwh": 15678.5,
      "total_co2_saved_tonnes": 7.055,
      "device_count": 245,
      "employee_count": 180
    }
  ],
  "count": 1
}

```text
---

### Carbon Credits ⚠️ (NO GENERA CRÉDITOS COMERCIALES)

**Estado:** Sistema de medición interna, NO marketplace de compensación. La API genera registros de impacto para reporting ESG, no créditos comerciables.

#### `POST /api/v1/carbon/credits/generate`

Generate impact records for ESG reporting (not commercial carbon credits).

**Request Body:**

```json
{
  "organization_id": "org-456",
  "period_start": "2026-07-01T00:00:00Z",
  "period_end": "2026-08-01T00:00:00Z",
  "certification_level": "pro"
}

```text
**Response:**

```json
{
  "status": "generated",
  "credits": {
    "credit_id": "CARBON-1723871400000000000",
    "organization_id": "org-456",
    "co2_grams": 500000.0,
    "co2_tonnes": 0.5,
    "energy_saved_kwh": 1111.0,
    "issued_at": "2026-08-17T10:30:00Z",
    "expires_at": "2027-08-17T10:30:00Z",
    "status": "active",
    "certification_id": "CERT-1723871400000000000",
    "certification_level": "pro",
    "verification_data": {
      "method": "byebut-verified",
      "period_start": "2026-07-01T00:00:00Z",
      "period_end": "2026-08-01T00:00:00Z",
      "certification_level": "pro",
      "verified_at": "2026-08-17T10:30:00Z"
    }
  }
}

```text
**Nota:** Estos "credits" son registros internos para reporting ESG, no compensaciones comerciables en mercados de carbono.

#### `GET /api/v1/carbon/credits/{creditId}`

Get details of a specific carbon credit.

**Response:**

```json
{
  "id": "1",
  "credit_id": "CARBON-1723871400000000000",
  "organization_id": "org-456",
  "co2_grams": 500000.0,
  "co2_tonnes": 0.5,
  "energy_saved_kwh": 1111.0,
  "issued_at": "2026-08-17T10:30:00Z",
  "expires_at": "2027-08-17T10:30:00Z",
  "status": "active",
  "certification_id": "CERT-1723871400000000000",
  "certification_level": "pro"
}

```text
#### `GET /api/v1/carbon/credits/organization/{organizationId}`

Get all active carbon credits for an organization.

**Response:**

```json
{
  "organization_id": "org-456",
  "credits": [
    {
      "credit_id": "CARBON-1723871400000000000",
      "organization_id": "org-456",
      "co2_tonnes": 0.5,
      "status": "active",
      "expires_at": "2027-08-17T10:30:00Z"
    }
  ],
  "count": 1
}

```text
#### `POST /api/v1/carbon/credits/{creditId}/use`

Mark a carbon credit as used.

**Request Body:**

```json
{
  "used_at": "2026-08-17T10:30:00Z"
}

```text
**Response:**

```json
{
  "credit_id": "CARBON-1723871400000000000",
  "status": "used",
  "used_at": "2026-08-17T10:30:00Z"
}

```text
#### `GET /api/v1/carbon/credits/summary/{organizationId}`

Get summary of carbon credits for an organization.

**Response:**

```json
{
  "organization_id": "org-456",
  "summary": {
    "active_credits": 12,
    "used_credits": 2,
    "expired_credits": 0,
    "active_co2_tonnes": 6.0,
    "used_co2_tonnes": 1.0,
    "active_energy_kwh": 13332.0
  }
}

```text
---

### ESG Scoring 📊

#### `GET /api/v1/esg/score/{organizationId}`

Get ESG score for an organization. Calculates if not exists.

**Response:**

```json
{
  "organization_id": "org-456",
  "score": 78.5,
  "environmental": 85.0,
  "social": 72.0,
  "governance": 78.0,
  "calculated_at": "2026-08-17T10:30:00Z",
  "carbon_intensity": 125.5,
  "energy_efficiency": 89.2,
  "waste_reduction": 45.8,
  "wellness_score": 82.0,
  "esg_compliance": true,
  "certification_level": "silver"
}

```text
**Certification Levels:**

- `platinum`: Score ≥ 90
- `gold`: Score ≥ 80
- `silver`: Score ≥ 70
- `basic`: Score ≥ 60
- `developing`: Score < 60

#### `POST /api/v1/esg/calculate`

Calculate ESG score for an organization.

**Request Body:**

```json
{
  "organization_id": "org-456",
  "period_start": "2026-07-01T00:00:00Z",
  "period_end": "2026-08-01T00:00:00Z"
}

```text
**Response:**

```json
{
  "organization_id": "org-456",
  "score": 78.5,
  "environmental": 85.0,
  "social": 72.0,
  "governance": 78.0,
  "calculated_at": "2026-08-17T10:30:00Z",
  "carbon_intensity": 125.5,
  "energy_efficiency": 89.2,
  "waste_reduction": 45.8,
  "wellness_score": 82.0,
  "esg_compliance": true,
  "certification_level": "silver"
}

```text
---

### Carbon Certifications

#### `POST /api/v1/carbon/certifications/generate`

Generate ESG certification for an organization.

**Request Body:**

```json
{
  "organization_id": "org-456",
  "certification_level": "silver",
  "certification_type": "carbon-positive"
}

```text
**Response:**

```json
{
  "id": "1",
  "certification_id": "CERT-1723871400000000000",
  "organization_id": "org-456",
  "certification_level": "silver",
  "certification_type": "carbon-positive",
  "esg_score": 78.5,
  "environmental_score": 85.0,
  "social_score": 72.0,
  "governance_score": 78.0,
  "issued_at": "2026-08-17T10:30:00Z",
  "valid_from": "2026-08-17T10:30:00Z",
  "valid_until": "2027-08-17T10:30:00Z",
  "verification_method": "automatic",
  "verification_status": "verified",
  "verified_by": "system",
  "verified_at": "2026-08-17T10:30:00Z",
  "created_at": "2026-08-17T10:30:00Z",
  "updated_at": "2026-08-17T10:30:00Z"
}

```text
**Certification Types:**

- `carbon-positive`: Net carbon reduction
- `esg-compliant`: Meets ESG standards
- `sustainability-leader`: Top-tier sustainability performance

#### `GET /api/v1/carbon/certifications/{organizationId}`

Get active certifications for an organization.

**Response:**

```json
{
  "organization_id": "org-456",
  "certifications": [
    {
      "certification_id": "CERT-1723871400000000000",
      "organization_id": "org-456",
      "certification_level": "silver",
      "certification_type": "carbon-positive",
      "esg_score": 78.5,
      "valid_until": "2027-08-17T10:30:00Z",
      "verification_status": "verified"
    }
  ],
  "count": 1
}

```text
---

### Marketplace Operations 🏪 (NO IMPLEMENTADO - NO PRIORIDAD)

**Estado:** ⚠️ Marketplace de carbon credits NO está implementado y NO es prioridad del roadmap actual. La visión oficial es Carbon/ESG como módulo add-on de medición, no marketplace de compensación.

#### `GET /api/v1/marketplace/credits`

List all available credits in the marketplace.

**Estado:** NO IMPLEMENTADO - Mock/futuro si se requiere marketplace interno.

#### `POST /api/v1/marketplace/credits/list`

List a carbon credit for sale.

**Estado:** NO IMPLEMENTADO - NO PRIORIDAD actual.

#### `POST /api/v1/marketplace/credits/buy`

Buy a carbon credit from the marketplace.

**Estado:** NO IMPLEMENTADO - NO PRIORIDAD actual.

#### `POST /api/v1/marketplace/transfer`

Transfer a carbon credit between organizations.

**Estado:** NO IMPLEMENTADO - NO PRIORIDAD actual.

#### `GET /api/v1/marketplace/transactions/{organizationId}`

Get marketplace transactions for an organization.

**Estado:** NO IMPLEMENTADO - NO PRIORIDAD actual.

---

### Anti-Tampering Events

#### `POST /api/v1/anti-tampering`

Receive anti-tampering security events from devices.

**Request Body:**

```json
{
  "device_id": "device-001",
  "user_id": "user-123",
  "event_type": "root_detected",
  "timestamp": "2026-08-17T10:30:00Z",
  "severity": "high",
  "description": "Device rooted detected",
  "metadata": {
    "method": "su_binary"
  }
}

```text
**Response:**

```json
{
  "status": "received",
  "event_id": "1723871400000000000"
}

```text
**Event Types:**

- `root_detected`: Device root access detected
- `time_manipulation`: System time manipulation
- `vpn_detected`: VPN usage detected

**Severity Levels:**

- `low`: Minor security concern
- `medium`: Moderate security concern
- `high`: Significant security concern
- `critical`: Severe security threat

---

## Integration Notes

### Frontend Integration (Next.js)

The Next.js frontend integrates with the Go backend via API routes:

```typescript
const GO_BACKEND_URL = process.env.GO_BACKEND_URL || '[http://localhost:8081';](http://localhost:8081';)

// Example: Get ESG score
const response = await fetch(`${GO_BACKEND_URL}/api/v1/esg/score/${organizationId}`, {
  method: 'GET',
  headers: { 'Content-Type': 'application/json' },
  cache: 'no-store',
});

```text
**Integrated Routes:**

- `/api/carbon/aggregate` → `/api/v1/carbon/aggregate`
- `/api/esg/score/[organizationId]` → `/api/v1/esg/score/{organizationId}`
- `/api/carbon/organization/[organizationId]` → `/api/v1/carbon/organization/{organizationId}`
- `/api/carbon/credits/generate` → `/api/v1/carbon/credits/generate` (solo registros internos ESG)
- `/api/carbon/certifications/[organizationId]` → `/api/v1/carbon/certifications/{organizationId}`

**NOTA:** Marketplace endpoints (`/api/v1/marketplace/*`) NO están integrados en frontend actual - NO prioridad del roadmap.

### Authentication

**Current Status:** No authentication middleware is implemented.

All endpoints are publicly accessible. In production, consider adding:

- JWT token validation
- API key authentication
- Rate limiting
- IP whitelisting

### CORS

CORS is enabled with permissive settings:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type, Authorization`

### Middleware Stack

1. **Logging Middleware**: Logs all requests with method, path, and duration
2. **CORS Middleware**: Handles cross-origin requests
3. **Recovery Middleware**: Catches panics and returns 500 errors

---

## Database Schema

### Required Tables

The Go backend expects the following PostgreSQL tables:

#### `carbon_metrics`

```sql
CREATE TABLE carbon_metrics (
  id SERIAL PRIMARY KEY,
  device_id VARCHAR(255) NOT NULL,
  user_id VARCHAR(255) NOT NULL,
  organization_id VARCHAR(255),
  screen_time_reduction_kwh DECIMAL(10,4),
  battery_optimization_kwh DECIMAL(10,4),
  network_efficiency_kwh DECIMAL(10,4),
  total_energy_saved_kwh DECIMAL(10,4),
  co2_saved_grams DECIMAL(15,4),
  co2_equivalent_tonnes DECIMAL(15,6),
  device_lifetime_extended_days INTEGER,
  e_waste_reduced_kg DECIMAL(10,4),
  productivity_hours_saved DECIMAL(10,2),
  productivity_value_usd DECIMAL(15,2),
  metadata JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

```text
#### `carbon_credits`

```sql
CREATE TABLE carbon_credits (
  id SERIAL PRIMARY KEY,
  credit_id VARCHAR(255) UNIQUE NOT NULL,
  organization_id VARCHAR(255) NOT NULL,
  co2_grams DECIMAL(15,4),
  co2_tonnes DECIMAL(15,6),
  energy_saved_kwh DECIMAL(10,4),
  status VARCHAR(50) DEFAULT 'active',
  issued_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP,
  used_at TIMESTAMP,
  certification_id VARCHAR(255),
  certification_level VARCHAR(50),
  verification_data JSONB,
  metadata JSONB,
  updated_at TIMESTAMP DEFAULT NOW()
);

```text
#### `esg_scores`

```sql
CREATE TABLE esg_scores (
  organization_id VARCHAR(255) PRIMARY KEY,
  score DECIMAL(5,2),
  environmental DECIMAL(5,2),
  social DECIMAL(5,2),
  governance DECIMAL(5,2),
  carbon_intensity DECIMAL(10,2),
  energy_efficiency DECIMAL(10,2),
  waste_reduction DECIMAL(10,2),
  wellness_score DECIMAL(5,2),
  esg_compliance BOOLEAN,
  certification_level VARCHAR(50),
  calculation_metadata JSONB,
  calculated_at TIMESTAMP DEFAULT NOW()
);

```text
#### `carbon_aggregated_metrics`

```sql
CREATE TABLE carbon_aggregated_metrics (
  id SERIAL PRIMARY KEY,
  organization_id VARCHAR(255) NOT NULL,
  period_start TIMESTAMP NOT NULL,
  period_end TIMESTAMP NOT NULL,
  period_type VARCHAR(50) NOT NULL,
  total_energy_saved_kwh DECIMAL(15,4),
  total_co2_saved_tonnes DECIMAL(15,6),
  total_co2_saved_grams DECIMAL(15,4),
  device_count INTEGER,
  employee_count INTEGER,
  monetary_value_usd DECIMAL(15,2),
  productivity_value_usd DECIMAL(15,2),
  total_value_usd DECIMAL(15,2),
  carbon_credit_market_value DECIMAL(15,2),
  carbon_intensity_avg DECIMAL(10,2),
  energy_efficiency_score DECIMAL(5,2),
  wellness_score DECIMAL(5,2),
  total_credits_issued INTEGER,
  active_credits INTEGER,
  used_credits INTEGER,
  expired_credits INTEGER,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(organization_id, period_start, period_end, period_type)
);

```text
#### `carbon_certifications`

```sql
CREATE TABLE carbon_certifications (
  id SERIAL PRIMARY KEY,
  certification_id VARCHAR(255) UNIQUE NOT NULL,
  organization_id VARCHAR(255) NOT NULL,
  certification_level VARCHAR(50) NOT NULL,
  certification_type VARCHAR(100) NOT NULL,
  esg_score DECIMAL(5,2),
  environmental_score DECIMAL(5,2),
  social_score DECIMAL(5,2),
  governance_score DECIMAL(5,2),
  issued_at TIMESTAMP DEFAULT NOW(),
  valid_from TIMESTAMP DEFAULT NOW(),
  valid_until TIMESTAMP,
  revoked_at TIMESTAMP,
  revocation_reason TEXT,
  verification_method VARCHAR(50),
  verification_status VARCHAR(50),
  verified_by VARCHAR(255),
  verified_at TIMESTAMP,
  certificate_url TEXT,
  report_url TEXT,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

```text
#### `carbon_credit_transactions`

```sql
CREATE TABLE carbon_credit_transactions (
  id SERIAL PRIMARY KEY,
  transaction_id VARCHAR(255) UNIQUE NOT NULL,
  from_credit_id VARCHAR(255),
  to_credit_id VARCHAR(255),
  from_organization_id VARCHAR(255),
  to_organization_id VARCHAR(255),
  transaction_type VARCHAR(50) NOT NULL,
  co2_tonnes DECIMAL(15,6),
  price_usd DECIMAL(15,2),
  status VARCHAR(50) DEFAULT 'pending',
  marketplace_id VARCHAR(255),
  listing_price_usd DECIMAL(15,2),
  sold_price_usd DECIMAL(15,2),
  transaction_metadata JSONB,
  initiated_at TIMESTAMP DEFAULT NOW(),
  completed_at TIMESTAMP
);

```text
---

## Real-time Processing

### Stream Processor

The Go backend includes a real-time carbon stream processor that:

- Buffers metrics in memory (configurable size, default: 100)
- Flushes to database periodically (default: 30 seconds)
- Tracks active device streams
- Provides status via `/api/v1/ws/status`

**Configuration:**

```go
streamProcessor = NewCarbonStreamProcessor(100, 30*time.Second)

```text
**Active Stream Criteria:**

- Last update within 5 minutes
- Metrics count > 0
- Device marked as active

---

## Testing

### Manual Test Scripts

The repository includes PowerShell test scripts:

```bash
# Test carbon calculation

.\test_carbon.ps1

# Test carbon credits generation

.\test_carbon_credits.ps1

# Test ESG score calculation

.\test_esg_score.ps1

# Test certification generation

.\test_certification.ps1

# Test manual aggregation

.\test_manual.ps1

```text
### Example Test

```powershell
# test_carbon.json

{
  "device_id": "test-device-001",
  "user_id": "test-user-123",
  "organization_id": "test-org-456",
  "timestamp": "2026-08-17T10:30:00Z",
  "screen_time_reduction_kwh": 2.5,
  "battery_optimization_kwh": 1.2,
  "network_efficiency_kwh": 0.8,
  "device_lifetime_extended_days": 30,
  "productivity_hours_saved": 5.0
}

```text
```powershell
# Run test

$body = Get-Content test_carbon.json -Raw
Invoke-RestMethod -Uri '[http://localhost:8081/api/v1/carbon/calculate'](http://localhost:8081/api/v1/carbon/calculate') -Method Post -ContentType 'application/json' -Body $body

```text
---

## Deployment

### Docker Deployment

The service includes a multi-stage Dockerfile optimized for:

- **Final Image Size:** ~10 MB
- **Base Image:** scratch (minimal)
- **Security:** Non-root user (limited in scratch)
- **Health Check:** Built-in Docker health check

**Build Command:**

```bash
docker build -t byebut-go-backend .

```text
**Run Command:**

```bash
docker run -p 8081:8081 \
  -e DATABASE_URL="postgresql://..." \
  -e PORT="8081" \
  byebut-go-backend

```text
### Railway Deployment

The service can be deployed to Railway with:

1. Connect PostgreSQL database
2. Set `DATABASE_URL` environment variable
3. Set `PORT` to `8081`
4. Deploy from Dockerfile

### Supabase Integration

The service is designed to work with Supabase PostgreSQL:

- Use `DATABASE_URL` for connection
- SSL mode configurable via `DB_SSLMODE`
- Connection pooling optimized for Supabase

---

## Limitations & Known Issues

### Current Limitations

1. **No Authentication**: All endpoints are publicly accessible
2. **Mock Calculations**: ESG scoring and carbon credit generation use mock data
3. **No Rate Limiting**: Vulnerable to abuse
4. **Basic Error Handling**: Limited error recovery
5. **No Input Validation**: Minimal request validation
6. **Single Database**: No read replica support
7. **No Caching**: Every request hits the database
8. **No Monitoring**: No Prometheus/OpenTelemetry integration

### Database Fallback

If database connection fails, the service:

- Logs warning but continues running
- Falls back to mock data for some endpoints
- Continues accepting requests (mock mode)

### Production Recommendations

Before production deployment:

1. Add JWT authentication middleware
2. Implement rate limiting
3. Add comprehensive input validation
4. Set up monitoring and alerting
5. Configure database read replicas
6. Add Redis caching layer
7. Implement proper error handling
8. Add request/response logging
9. Set up automated backups
10. Configure SSL/TLS for database connections

---

## Troubleshooting

### Database Connection Issues

**Symptom:** "Database initialization failed" warning

**Solution:**

1. Verify `DATABASE_URL` is correct
2. Check database is accessible
3. Verify SSL mode settings
4. Check database credentials

### Port Already in Use

**Symptom:** "Failed to start server: address already in use"

**Solution:**

```bash
# Kill process on port 8081 (Windows)

netstat -ano | findstr :8081
taskkill /PID <PID> /F

# Or use different port

export PORT="8082"

```text
### Missing Tables

**Symptom:** Error inserting carbon metrics

**Solution:**
Run database migration scripts to create required tables (see Database Schema section).

---

## Performance Characteristics

### Throughput

- **Single Request:** < 10ms (in-memory)
- **Database Query:** 50-200ms (depends on network)
- **Batch Processing:** Handles 100+ metrics per batch

### Resource Usage

- **Memory:** ~50 MB idle, ~100 MB under load
- **CPU:** < 5% idle, 10-20% under load
- **Connections:** 25 max database connections

### Scaling

- **Horizontal:** Deploy multiple instances behind load balancer
- **Vertical:** Increase CPU/memory allocation
- **Database:** Use read replicas for read-heavy workloads

---

## Summary

**What this service actually does:**

1. **Carbon Footprint Calculation**: Receives device metrics, calculates CO₂ savings using scientific constants (450g CO₂/kWh)
2. **ESG Scoring**: Calculates environmental, social, and governance scores for organizations
3. **Carbon Credits**: Generates, tracks, and manages carbon credits with 1-year validity
4. **Marketplace**: Provides marketplace functionality for buying/selling carbon credits
5. **Real-time Processing**: Buffers and processes device metrics in real-time
6. **Data Aggregation**: Aggregates metrics by time periods (daily, weekly, monthly, etc.)
7. **Certifications**: Issues ESG certifications with automatic verification

**Health Check Status:** ✅ **IMPLEMENTED**

Endpoints:

- `GET /health`
- `GET /api/v1/health`

Both return service status, version, uptime, and Go version information.

**Integration Points:**

- Next.js frontend (via API routes)
- PostgreSQL/Supabase database
- Device agents (activity signals)
- Rust sidecar (complementary service)

**Current State:** Functional but requires production hardening (authentication, rate limiting, monitoring).
````
