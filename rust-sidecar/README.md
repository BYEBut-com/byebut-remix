# ByeBut Rust Sidecar

## High-performance backend for ByeBut digital wellness platform

[![Rust](https://img.shields.io/badge/rust-1.75%2B-orange.svg)](https://www.rust-lang.org/)
[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red.svg)](LICENSE)

---

## Overview

The ByeBut Rust Sidecar is a high-performance backend service that handles:

1. **Blind Relay** (🔒 NEW): E2E encrypted synchronization between family devices
2. **Curfew Engine**: Time-based blocking rules with timezone support
3. **CO₂ Tracker**: Environmental impact calculations (Scope 2 & 3)
4. **Habit Tracker**: Validation and streak calculation
5. **XP Calculator**: Gamification logic
6. **Sentiment Analyzer**: Local sentiment analysis (future: ONNX models)

**Why Rust?**

- Memory safety (no segfaults, no data races)
- High performance (async with Tokio)
- Small binary size (~5MB compressed)
- Audit-friendly (compile-time guarantees)

---

## Quick Start

### Prerequisites

- Rust 1.75+ ([install](https://rustup.rs/))
- PostgreSQL 14+ (optional, for persistence)

### Installation

```bash
# Clone repository
git clone https://github.com/byebut/rust-sidecar.git
cd rust-sidecar

# Build
cargo build --release

# Run
cargo run --release
```

Server starts on `http://localhost:8080`

### Environment Variables

Create `.env` file:

```bash
# Server
RUST_LOG=info
HOST=127.0.0.1
PORT=8080

# Database (optional)
DATABASE_URL=postgresql://user:password@localhost/byebut_db

# Security
JWT_SECRET=your-secret-key-here
```

The Sidecar binds to loopback by default, including in production. Set `HOST` explicitly only
when another service must reach it; use a trusted private interface and network controls, not
`0.0.0.0` on a publicly reachable service. Direct Sidecar routes are not all JWT-protected.

---

## Architecture

### LocalFirst by Design

ByeBut implements a **blind relay** architecture:

```
Device A (child) ─────E2E────→ Blind Relay ─────E2E────→ Device B (parent)
                                    ↓
                              Can NOT decrypt
```

The relay server:

- ✅ Connects devices in the same family
- ✅ Forwards encrypted messages
- ❌ **CANNOT** read message content
- ❌ **CANNOT** access sensitive data

See [POC_LOCALFIRST_IMPLEMENTACION.md](../docs/POC_LOCALFIRST_IMPLEMENTACION.md) for full details.

---

## API Endpoints

### Blind Relay

```bash
# Create relay session
POST /api/relay/create-session
Content-Type: application/json

{
  "device_ids": ["device_a", "device_b"]
}

# Response
{
  "session_id": "uuid-here"
}

# WebSocket connection
WS /ws/relay

# Get session stats
GET /api/relay/session/:id/stats
```

### Curfew Engine

```bash
POST /api/curfew/validate
Content-Type: application/json

{
  "user_id": "user_123",
  "config_id": "config_456",
  "current_time": "2026-07-22T14:30:00Z"
}

# Response
{
  "is_active": false,
  "remaining_minutes": 0,
  "next_start": "2026-07-22T22:00:00Z",
  "minutes_until_start": 450
}
```

### CO₂ Tracker

```bash
POST /api/co2/calculate-savings
Content-Type: application/json

{
  "screen_time_hours": 2.5,
  "device_type": "smartphone",
  "energy_efficiency": 0.065,
  "carbon_intensity": 0.5
}

# Response
{
  "avoided_kg": 0.081,
  "avoided_tons": 0.000081,
  "equivalent_trees_planted": 0,
  "equivalent_car_km": 0,
  "calculation_method": "IEA 2023 methodology"
}
```

### Health Check

```bash
GET /api/health

# Response
{
  "status": "ok",
  "service": "byebut-sidecar",
  "version": "0.1.0"
}
```

---

## Integration with Node.js/TypeScript

See [INTEGRATION_EXAMPLE.ts](./INTEGRATION_EXAMPLE.ts) for full examples.

### Basic Usage

```typescript
import { RustSidecarBridge } from './services/rustBridge';

const rustBridge = new RustSidecarBridge('http://localhost:8080');

// Create relay session
const { session_id } = await rustBridge.createRelaySession(['device_parent', 'device_child']);

// Calculate CO₂
const co2 = await rustBridge.calculateCO2({
  screen_time_hours: 3.0,
  device_type: 'smartphone',
  energy_efficiency: 0.065,
  carbon_intensity: 0.5,
});
```

---

## Development

### Run Tests

```bash
# All tests
cargo test

# Specific module
cargo test blind_relay

# With output
cargo test -- --nocapture
```

### Run Benchmarks

```bash
cargo bench
```

### Format Code

```bash
cargo fmt
```

### Lint

```bash
cargo clippy
```

---

## Deployment

### Docker

```dockerfile
FROM rust:1.75-alpine as builder
WORKDIR /app
COPY . .
RUN cargo build --release

FROM alpine:latest
RUN apk add --no-cache ca-certificates
COPY --from=builder /app/target/release/byebut-sidecar /usr/local/bin/
EXPOSE 8080
CMD ["byebut-sidecar"]
```

```bash
docker build -t byebut-sidecar .
docker run -p 8080:8080 byebut-sidecar
```

### Fly.io (Recommended)

```bash
fly launch
fly deploy
```

### Railway

```bash
railway init
railway up
```

---

## Privacy & Security

### Data Minimization

This sidecar **does NOT store**:

- Child activity logs (apps, websites, searches)
- Browsing history
- Sentiment analysis results
- Location history
- Screenshots

All sensitive data stays on family devices (LocalFirst).

### Blind Relay Guarantees

1. **Zero Knowledge**: Relay cannot decrypt message payloads
2. **No Persistence**: Messages are forwarded in real-time, never stored
3. **Session Isolation**: Devices can only communicate within their session
4. **Security**: Code follows enterprise security best practices

See [ARQUITECTURA_LOCALFIRST_TECNICA.md](../docs/ARQUITECTURA_LOCALFIRST_TECNICA.md) for technical specification.

---

## Development Team

ByeBut Rust sidecar is developed by an internal team. External contributions are not accepted.

For partnership inquiries, contact: partnerships@byebut.com

### Code Standards

- Follow Rust conventions (use `cargo fmt` and `cargo clippy`)
- Write tests for new features
- Document public APIs
- Update internal documentation

---

## License

ByeBut Proprietary License - All Rights Reserved

This software is the proprietary and confidential property of ByeBut.
Unauthorized copying, distribution, modification, or use is strictly prohibited.

For licensing inquiries: licensing@byebut.com

---

## Support

- **Documentation**: [docs/](../docs/)
- **Support**: support@byebut.com
- **Security**: security@byebut.com (for vulnerability reports)
- **Email**: dev@byebut.com

---

## Roadmap

### ✅ Completed

- [x] Curfew engine with timezone support
- [x] CO₂ tracker (Scope 2 & 3)
- [x] Blind relay WebSocket server
- [x] Session management
- [x] Integration examples

### 🚧 In Progress

- [ ] E2E encryption with libsodium (Q3 2026)
- [ ] ONNX runtime for sentiment analysis
- [ ] PostgreSQL persistence layer
- [ ] Metrics and observability (Prometheus)

### 📋 Planned

- [ ] Multi-language sentiment models
- [ ] Redis caching layer
- [ ] gRPC API (alternative to HTTP)
- [ ] Rate limiting per device
- [ ] Webhook notifications

---

**Built with ❤️ in Uruguay by the ByeBut team**
