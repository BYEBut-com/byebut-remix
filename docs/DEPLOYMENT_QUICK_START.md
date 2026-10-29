# ByeBut Staging Deployment - Quick Start Guide

**Last Updated**: 2026-08-27
**Environment**: Staging
**Time to Deploy**: ~30-45 minutes

---

## 🎯 Pre-Deployment Checklist

Before starting, ensure:

- [ ] You have Docker and Docker Compose installed
- [ ] `.env` file is created with all required variables (see `.env.example`)
- [ ] Supabase project is set up and ready
- [ ] PostgreSQL and Redis access configured
- [ ] You have ~30 GB free disk space (Docker images)

---

## 📋 Step 1: Verify Pre-Deployment Requirements

Run the pre-staging checklist to ensure all P0 gaps are fixed:

````bash
# Make script executable

chmod +x scripts/validation/pre-staging-checklist.sh

# Run checklist

./scripts/validation/pre-staging-checklist.sh

```text
**Expected Output:**

```✅ All checks passed! Ready for staging deployment.

```text
If there are failures, fix them before proceeding.

---

## 🚀 Step 2: Deploy Services

Deploy all services using the staging deployment script:

```bash

chmod +x scripts/deployment/staging-deploy.sh

# Verify configuration (dry-run)

./scripts/deployment/staging-deploy.sh --verify-only

# Deploy to staging

./scripts/deployment/staging-deploy.sh --build

```text
**What this does:**

1. ✅ Validates prerequisites (Docker, .env, Supabase)
2. ✅ Checks configuration validity
3. ✅ Builds Docker images (if `--build` flag used)
4. ✅ Starts services with docker-compose
5. ✅ Waits for services to be ready
6. ✅ Runs health checks
7. ✅ Executes smoke tests

**Typical Timeline:**

- Verify config: ~2 seconds
- Build images: ~5-10 minutes (first time)
- Start services: ~30 seconds
- Health checks: ~10-15 seconds
- Smoke tests: ~30 seconds

**Total: ~15-20 minutes**

---

## ✅ Step 3: Verify Services Are Running

Check that all services are running:

```bash
# List running containers

docker-compose ps

#
# NAME                 STATUS
# byebut-postgres      Up 2 minutes (healthy)
# byebut-redis         Up 2 minutes (healthy)
# byebut-rust-sidecar  Up 1 minute
# byebut-go-backend    Up 1 minute (healthy)
# byebut-backend       Up 1 minute (healthy)

```text
Check service health endpoints:

```bash
# Backend health

curl [http://localhost:3002/api/health](http://localhost:3002/api/health)
# Expected: { "status": "healthy", ... }

# Rust sidecar health

curl [http://localhost:8080/health](http://localhost:8080/health)
# Expected: { "status": "ok", ... }

# Go backend health (optional)

curl [http://localhost:8081/health](http://localhost:8081/health)

```text
---

## 🧪 Step 4: Run E2E Tests

### 4.1 Heartbeat E2E Test

Test the complete heartbeat flow (device registration → JWT → heartbeat → storage mode):

```bash
# Run heartbeat tests

npm run test:heartbeat

#
npx tsx scripts/testing/heartbeat-e2e.ts

```text
**Expected Tests:**

```✅ Device Registration
✅ Generate Device JWT
✅ Heartbeat Submission
✅ Heartbeat Offline Status
✅ Storage Mode Switch to Local
✅ Storage Mode Switch to Cloud
✅ Invalid JWT Should Fail
✅ Missing Authorization Should Fail
✅ Get Device Details
✅ Heartbeat Timestamp Progression

🎉 All heartbeat E2E tests passed!

```text
### 4.2 RLS (Row Level Security) Verification

Test that users can only see their own devices:

```bash
# Run RLS tests

npm run test:rls

#
npx tsx scripts/testing/rls-verification.ts

```text
**Expected Tests:**

```✅ User A registers device A
✅ User B registers device B
✅ User A lists devices (should see only device A)
✅ User B lists devices (should see only device B)
✅ User A tries to access User B device (should be denied)
✅ User B tries to access User A device (should be denied)
✅ User A tries to update User B device (should be denied)
✅ User A tries to delete User B device (should be denied)
✅ User A can update their own device
✅ User A can delete their own device

🎉 All RLS tests passed! Device isolation is working correctly.

```text
### 4.3 Smoke Tests

Quick health check of all endpoints:

```bash
# Run smoke tests

npm run test:smoke

#
npx tsx scripts/testing/smoke-test.ts

```text
**Expected Output:**

```✅ Backend Health Check
✅ Backend Metrics Endpoint
✅ Rust Sidecar Health Check
✅ Rust Sidecar Swarm Status
✅ Frontend Accessibility
✅ Child Devices API Endpoint
✅ Screen Time API Endpoint

🎉 All smoke tests passed! System is operational.

```text
---

## 📊 Step 5: Set Up Monitoring (Optional)

### 5.1 Add Prometheus & Grafana to Docker Compose

See `docs/MONITORING_SETUP.md` for detailed instructions.

### 5.2 Access Grafana

1. Open browser: `[http://localhost:3001`](http://localhost:3001`)
2. Login: admin / admin (default)
3. Add Prometheus datasource: `[http://prometheus:9090`](http://prometheus:9090`)
4. Import dashboards from `monitoring/grafana-dashboards/`

### 5.3 View Metrics

- Backend metrics: `[http://localhost:3002/api/monitoring/metrics`](http://localhost:3002/api/monitoring/metrics`)
- Rust sidecar: `[http://localhost:8080/metrics`](http://localhost:8080/metrics`)
- Prometheus UI: `[http://localhost:9090`](http://localhost:9090`)

---

## 🔧 Common Operations

### View Logs

```bash
# All services

docker-compose logs -f

# Specific service

docker-compose logs -f backend
docker-compose logs -f rust-sidecar
docker-compose logs -f db

```text
### Restart Services

```bash
# Restart all

docker-compose restart

# Restart specific service

docker-compose restart backend

```text
### Stop Services

```bash
# Stop all (containers remain)

docker-compose stop

# Stop and remove containers

docker-compose down

# Stop and remove everything (volumes too)

docker-compose down -v

```text
### Scale Backend (for load testing)

```bash
# Start 3 backend instances

docker-compose up -d --scale backend=3

```text
---

## 🚨 Troubleshooting

### Services not starting

```bash
# Check Docker daemon

docker ps

# Validate docker-compose.yml

docker-compose config

# Build without cache

docker-compose build --no-cache

```text
### Database connection errors

```bash
# Check PostgreSQL

docker-compose exec db psql -U postgres -d byebut_staging -c "SELECT 1"

# Check connection string in .env

cat .env | grep DATABASE_URL

# Run migrations manually

npm run migrate:db

```text
### Redis connection errors

```bash
# Check Redis

docker-compose exec redis redis-cli ping
# Expected: PONG

# Check Redis URL in .env

cat .env | grep REDIS_URL

```text
### JWT validation failures

```bash
# Verify DEVICE_JWT_SECRET is set

cat .env | grep DEVICE_JWT_SECRET

# Check that it's 64+ characters

echo $DEVICE_JWT_SECRET | wc -c

# Regenerate if needed

openssl rand -base64 48

```text
### RLS policy errors

```bash
# Check RLS is enabled in Supabase

SELECT * FROM information_schema.tables
WHERE table_name = 'devices_unified';

# Verify policies exist

SELECT * FROM pg_policies
WHERE tablename = 'devices_unified';

```text
---

## 📈 Performance Verification

### Measure Heartbeat Latency

```bash
# Run heartbeat test and measure

time npm run test:heartbeat

# Expected: p95 latency < 500ms

```text
### Test with Concurrent Devices

```bash
# Create 10 devices concurrently

for i in {1..10}; do
  npm run test:heartbeat &
done
wait

# Check no errors occurred

docker-compose logs backend | grep -i error

```text
### Monitor Resource Usage

```bash
# Watch Docker stats

docker stats --no-stream

#
# - Backend: < 500MB RAM
# - Rust: < 300MB RAM
# - PostgreSQL: < 1GB RAM
# - Redis: < 256MB RAM (configured max)

```text
---

## 🎉 Success Criteria

Your staging deployment is successful when:

✅ All docker containers are running (healthy)
✅ All health endpoints return 200 OK
✅ Heartbeat E2E tests pass (all 10 tests)
✅ RLS verification tests pass (all 10 tests)
✅ Smoke tests pass (all 7 tests)
✅ Metrics endpoints respond (200 OK)
✅ No error logs in the past 5 minutes
✅ Heartbeat latency (p95) < 500ms
✅ JWT validation < 10ms
✅ RLS evaluation < 50ms per query

---

## 📚 Documentation References

| Document                          | Purpose                                     |
| --------------------------------- | ------------------------------------------- |
| `docs/STAGING_DEPLOYMENT_PLAN.md` | Detailed deployment planning & architecture |
| `docs/MONITORING_SETUP.md`        | Prometheus, Grafana, alerting setup         |
| `docs/SOURCE_OF_TRUTH.md`         | Architecture overview & stack               |
| `docs/TROUBLESHOOTING.md`         | Common issues and solutions                 |
| `.env.example`                    | Environment variable template               |

---

## 📞 Support

If deployment fails:

1. **Check logs**: `docker-compose logs -f`
2. **Verify .env**: All required variables present and correct
3. **Check docs**: `docs/TROUBLESHOOTING.md`
4. **Manual checklist**: Run `./scripts/validation/pre-staging-checklist.sh`

---

## ⏱️ Time Breakdown

| Phase          | Duration      | Description                 |
| -------------- | ------------- | --------------------------- |
| Prerequisites  | 2-5 min       | Verify config, check .env   |
| Build & Deploy | 10-20 min     | Docker build, compose up    |
| Health Checks  | 1-2 min       | Endpoint verification       |
| E2E Tests      | 3-5 min       | Heartbeat, RLS, smoke tests |
| **Total**      | **16-32 min** | **Typical: ~25 minutes**    |

---

## 🔒 Security Notes

- **DEVICE_JWT_SECRET**: Keep separate from JWT_SECRET
- **Redis password**: Configured in docker-compose.yml
- **Database credentials**: In .env (never commit)
- **RLS policies**: Verified to prevent cross-user access
- **HTTPS**: Not required for staging (use staging domain)

---

**Last Updated**: 2026-08-27
**Next Review**: 2026-08-31 (Pre-demo verification)
````
