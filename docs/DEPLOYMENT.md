# ByeBut Remix Deployment Guide

> Status: Production-Ready (FASE 2 Complete)  
> Last Updated: 2026-11-07

---

## Quick Start

### Prerequisites

- Docker & Docker Compose
- Rust 1.75+
- Node.js 18+
- PostgreSQL 14+ (via Docker)

### Local Development

```bash
# 1. Install dependencies
cargo build --workspace
npm install --prefix landing-next
npm install --prefix server

# 2. Start services
docker-compose up -d

# 3. Verify all ports
for port in 3000 3002 8080 8083 8084 8087; do
  echo "Port $port: $(curl -s http://localhost:$port/health | jq .status 2>/dev/null || echo 'offline')"
done
```

### Production Deployment

#### Option A: Docker Compose (Recommended for MVP)

```bash
# Build all containers
docker-compose -f docker-compose.prod.yml build

# Start services
docker-compose -f docker-compose.prod.yml up -d

# Verify services
docker-compose -f docker-compose.prod.yml ps
```

#### Option B: Kubernetes (Scale-Out)

```bash
# Create namespace
kubectl create namespace byebut

# Deploy services
kubectl apply -f k8s/ -n byebut

# Check deployment
kubectl get pods -n byebut
```

---

## Microservices Configuration

### 1. Frontend (Next.js) - Port 3000

```env
NEXT_PUBLIC_API_URL=https://api.byebut.com
NEXT_PUBLIC_SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<key>
```

**Start**: `npm run dev --prefix landing-next`

### 2. Backend (Express) - Port 3002

```env
DATABASE_URL=postgresql://user:pass@localhost:5432/byebut
SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
SUPABASE_ANON_KEY=<key>
JWT_SECRET=<secret>
PORT=3002
```

**Start**: `npm start --prefix server`

### 3. Rust Sidecar Core - Port 8080

Orchestration + Blockchain L1

```env
RUST_LOG=info
RUST_SIDECAR_CORE_HOST=0.0.0.0
RUST_SIDECAR_CORE_PORT=8080
```

**Build & Run**:

```bash
cargo run -p rust-sidecar-core --release
```

### 4. Rust Media Sidecar - Port 8083

Fusion Engines (DPG, RDF, EPS, CAG, QSP, DQG, BNF)

```env
RUST_MEDIA_SIDECAR_HOST=0.0.0.0
RUST_MEDIA_SIDECAR_PORT=8083
```

**Build & Run**:

```bash
cargo run -p rust-media-sidecar --release
```

### 5. Rust Autonomous Sidecar - Port 8084

Autonomous agents + Swarm orchestration

```env
RUST_AUTONOMOUS_SIDECAR_HOST=0.0.0.0
RUST_AUTONOMOUS_SIDECAR_PORT=8084
```

**Build & Run**:

```bash
cargo run -p rust-autonomous-sidecar --release
```

### 6. Rust Prediction Sidecar - Port 8087

Prediction engine + Learning loop

```env
RUST_PREDICTION_SIDECAR_HOST=0.0.0.0
RUST_PREDICTION_SIDECAR_PORT=8087
OLLAMA_HOST=http://localhost:11434
```

**Build & Run**:

```bash
cargo run -p rust-prediction-sidecar --release
```

### 7. Core Gateway - Port 4040

Debug gateway + metrics aggregation

```env
RUST_DEV_CORE_GATEWAY_HOST=0.0.0.0
RUST_DEV_CORE_GATEWAY_PORT=4040
```

**Build & Run**:

```bash
cargo run -p rust-dev-core-gateway --release
```

---

## Database Setup

### PostgreSQL

```bash
# Create database
createdb byebut

# Apply migrations
cd supabase/migrations
for f in *.sql; do
  psql byebut < "$f"
done
```

### Supabase

```bash
# Initialize Supabase
supabase init

# Apply migrations
supabase db push

# Check status
supabase status
```

---

## Monitoring & Alerts

### Prometheus Metrics

Metrics available at: `http://localhost:8080/metrics` (all services)

### Key Metrics

- `fusion_optimization_duration_ms` — QSP optimization time
- `blockchain_blocks_validated_total` — Blocks processed
- `predictions_accuracy` — Prediction accuracy by domain
- `autonomous_agent_duration_ms` — Agent execution time

### Alerting Rules

```yaml
# Prometheus alerts
groups:
  - name: byebut_alerts
    rules:
      - alert: HighLatency
        expr: histogram_quantile(0.95, fusion_optimization_duration_ms) > 100
        for: 5m

      - alert: LowValidatorCount
        expr: blockchain_total_validators < 3

      - alert: PredictionAccuracyDrop
        expr: predictions_accuracy < 0.7
```

---

## Health Checks

### Liveness Probe

```bash
curl http://localhost:8080/live
# Response: {"status": "alive"}
```

### Readiness Probe

```bash
curl http://localhost:8080/ready
# Response: {"status": "ready", "timestamp": "..."}
```

### Full Health Check

```bash
curl http://localhost:4040/api/v1/health/comprehensive
# Response: detailed service status
```

---

## Backup & Recovery

### Database Backups

```bash
# PostgreSQL backup
pg_dump byebut > backup_$(date +%Y%m%d).sql

# Restore
psql byebut < backup_20261107.sql

# Supabase backup
supabase db dump > backup.sql
```

### Recovery Procedure

```bash
# 1. Stop services
docker-compose down

# 2. Restore database
psql byebut < backup_latest.sql

# 3. Clear caches (if applicable)
docker volume prune

# 4. Restart services
docker-compose up -d

# 5. Verify health
curl http://localhost:8080/ready
```

---

## Performance Tuning

### Database Indexes

```sql
-- Enable required indexes for blockchain L1
CREATE INDEX idx_blocks_height ON blocks(height);
CREATE INDEX idx_blocks_validator ON blocks(validator);
CREATE INDEX idx_transactions_timestamp ON transactions(timestamp);

-- Analyze
ANALYZE;
```

### Connection Pooling

```env
# Express backend
DATABASE_POOL_MIN=5
DATABASE_POOL_MAX=20

# Rust services
RUST_DATABASE_POOL_SIZE=10
```

### Caching

```env
# Redis cache
REDIS_URL=redis://localhost:6379
CACHE_TTL_SECONDS=3600
```

---

## Security

### Environment Variables

All sensitive data must be in `.env.local` (not committed):

```env
# Never commit these!
SUPABASE_ANON_KEY=...
JWT_SECRET=...
DATABASE_PASSWORD=...
OLLAMA_API_KEY=...
```

### SSL/TLS

```bash
# Generate certificates (self-signed for dev)
openssl req -x509 -newkey rsa:4096 -keyout key.pem -out cert.pem -days 365

# Production: use Let's Encrypt
certbot certonly --standalone -d api.byebut.com
```

### API Security

- All endpoints require JWT authentication (except `/health`)
- Rate limiting: 1000 requests/minute per IP
- CORS: configured for `https://byebut.com`

---

## Troubleshooting

### Port Already in Use

```bash
# Find process using port 8080
lsof -i :8080

# Kill process
kill -9 <PID>
```

### Database Connection Issues

```bash
# Check PostgreSQL is running
psql -U postgres -d byebut -c "SELECT 1;"

# Check Supabase connection
supabase status
```

### Memory Leaks

```bash
# Monitor memory usage
docker stats

# Profile with flamegraph
cargo flamegraph -p rust-sidecar-core
```

### High Latency

```bash
# Check Prometheus metrics
curl http://localhost:8080/metrics | grep duration

# Profile with perf
perf record -p <PID>
perf report
```

---

## Scaling

### Horizontal Scaling

```yaml
# docker-compose.yml
services:
  media-sidecar-1:
    image: byebut/rust-media-sidecar:latest
    ports:
      - '8083:8083'

  media-sidecar-2:
    image: byebut/rust-media-sidecar:latest
    ports:
      - '8084:8083'
    depends_on:
      - media-sidecar-1
```

### Load Balancing

```nginx
upstream fusion_engines {
    server localhost:8083;
    server localhost:8084;
}

server {
    listen 8090;
    location /api/v1/fusion {
        proxy_pass http://fusion_engines;
    }
}
```

---

## CI/CD Pipeline

### GitHub Actions

```yaml
name: Deploy
on:
  push:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Build
        run: cargo build --workspace --release
      - name: Test
        run: cargo test --workspace
      - name: Deploy
        run: docker-compose push
```

---

## Rollback Procedure

```bash
# 1. Check previous version
git log --oneline | head -5

# 2. Revert to previous commit
git revert HEAD

# 3. Rebuild and restart
cargo build --workspace --release
docker-compose down && docker-compose up -d

# 4. Verify
curl http://localhost:8080/ready
```

---

## Support

For issues, check:

- `/docs/TROUBLESHOOTING.md` — Common issues and solutions
- `/logs/` — Service logs
- GitHub Issues: `byebut-remix/issues`

Generated: FASE 2 Production-Ready  
Commit: `feat: complete FASE 2 excelencia & cierre`
