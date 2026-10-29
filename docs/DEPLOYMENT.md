# ByeBut Deployment Playbook

Guía step-by-step para desplegar ByeBut en desarrollo, staging y producción.

## Table of Contents

1. [Environment Overview](#environment-overview)
2. [Development Setup](#development-setup)
3. [Staging Deployment](#staging-deployment)
4. [Production Deployment](#production-deployment)
5. [Post-Deployment Verification](#post-deployment-verification)
6. [Rollback Procedures](#rollback-procedures)
7. [Monitoring & Alerting](#monitoring--alerting)

---

## Environment Overview

### Architecture

````┌────────────────────────────────────────────────────────────┐
│                   ByeBut Environments                      │
├────────────────────────────────────────────────────────────┤
│                                                             │
│  DEVELOPMENT (Local)                                       │
│  ├─ Backend: localhost:3001                               │
│  ├─ Landing: localhost:3000                               │
│  ├─ Database: PostgreSQL local                            │
│  ├─ Redis: localhost:6379                                 │
│  └─ Supabase: Local emulator or dev project               │
│                                                             │
│  STAGING (Railway + Vercel Preview)                        │
│  ├─ Backend: staging-api.byebut.com                       │
│  ├─ Landing: staging.byebut.com                           │
│  ├─ Database: Supabase staging project                    │
│  ├─ Redis: Railway (staging)                              │
│  └─ SSL: Let's Encrypt certificates                       │
│                                                             │
│  PRODUCTION (Railway + Vercel)                             │
│  ├─ Backend: api.byebut.com                               │
│  ├─ Landing: byebut.com                                   │
│  ├─ Database: Supabase production project                 │
│  ├─ Redis: Railway (production)                           │
│  └─ SSL: Wildcard certificate                             │
│                                                             │
└────────────────────────────────────────────────────────────┘

```text
### Service Providers

| Component  | Service    | Plan                     | Region  |
| ---------- | ---------- | ------------------------ | ------- |
| Backend    | Railway    | Hobby (dev) → Pro (prod) | us-west |
| Landing    | Vercel     | Pro                      | us-east |
| Database   | Supabase   | Pro                      | us-east |
| Redis      | Railway    | Addon                    | us-west |
| DNS        | Cloudflare | Pro                      | Global  |
| Monitoring | Datadog    | Pro                      | us-east |

---

## Development Setup

### Prerequisites

- Node.js v18+ y npm
- PostgreSQL 15+ instalado localmente
- Git configurado
- Editor (VS Code recomendado)

### Step-by-Step Setup

#### 1. Clone Repository

```bash
git clone [https://github.com/byebut/byebut-remix.git](https://github.com/byebut/byebut-remix.git)
cd byebut-remix

```text
#### 2. Install Dependencies

```bash
# Root

npm install

# Backend (if not installed via root)

cd server && npm install && cd ..

# Landing (if not installed via root)

cd landing-next && npm install && cd ..

# Device Agent

cd device-agent && pip install -r requirements.txt && cd ..

```text
#### 3. Setup Environment Variables

```bash
# Copy template

cp .env.example .env.local

# Edit con tus valores

nano .env.local

```text
Contenido mínimo de `.env.local`:

```env
# Backend

NODE_ENV=development
PORT=3001
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/byebut_dev
JWT_SECRET=dev-secret-key-change-in-prod
DEVICE_JWT_SECRET=device-dev-secret-key

# Supabase (local or dev project)

SUPABASE_URL=[http://localhost:54321](http://localhost:54321)
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# Redis (optional)

REDIS_URL=redis://localhost:6379

# Landing

NEXT_PUBLIC_API_URL=[http://localhost:3001](http://localhost:3001)


BACKEND_URL=[http://localhost:3001](http://localhost:3001)
DEVICE_PLATFORM=windows
HEARTBEAT_INTERVAL=30

```text
#### 4. Setup Database

```bash
# Crear DB

createdb byebut_dev

# Ejecutar migraciones

npm run migrate:db

# Seed data (opcional)

npm run seed:db

```text
#### 5. Start Services

**Terminal 1 - Backend:**

```bash
npm run dev:server
# Output: Server running on [http://localhost:3001](http://localhost:3001)

```text
**Terminal 2 - Landing:**

```bash
cd landing-next
npm run dev
# Output: ▲ Next.js 14.0.0
#         - Local:        [http://localhost:3000](http://localhost:3000)

```text
**Terminal 3 - Device Agent (optional):**

```bash
cd device-agent
python main.py --device-name "Dev Device" --platform windows
# Output: ✅ Device registered: UUID
#         ✅ Sending heartbeats every 30 seconds

```text
#### 6. Run Tests Locally

```bash
# Unit tests

npm run test

# E2E tests (requiere backend running)

npm run test:e2e:unified

# Security tests

npm run test:e2e:security

```text
### Local Development Workflow

```bash
# 1. Create feature branch

git checkout -b feature/new-endpoint

# 2. Make changes
# ...

# 3. Run linters

npm run lint:fix

# 4. Run tests

npm run test
npm run test:e2e:security

# 5. Commit

git add .
git commit -m "feat: add new endpoint"

# 6. Push

git push origin feature/new-endpoint

# 7. Create PR
# → GitHub PR is created automatically
# → CI/CD runs tests
# → After approval, merge to develop

```text
---

## Staging Deployment


- Railway CLI installed
- Railway account with staging project
- Vercel CLI installed
- Vercel account with staging project
- Supabase account with staging project

### Step 1: Prepare Staging Databases

```bash
# Create staging Supabase project
# 1. Go to supabase.com
# 2. Create new project: "byebut-staging"
# 3. Note the project URL and keys

# Run migrations on staging DB

npm run migrate:db -- staging

# Seed staging data (optional)

npm run seed:db -- staging

```text
### Step 2: Configure Environment Variables (Staging)

```bash
# Create staging env file

cp .env.example .env.staging

# Edit staging config

nano .env.staging

```text
Staging `.env.staging`:

```env
NODE_ENV=staging
PORT=3001
DATABASE_URL=postgresql://...@staging-db.supabase.co:5432/postgres
JWT_SECRET=staging-secret-key-change-later
DEVICE_JWT_SECRET=staging-device-secret

SUPABASE_URL=[https://abc123.supabase.co](https://abc123.supabase.co)
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...

REDIS_URL=redis://staging-redis.railway.app:6379

NEXT_PUBLIC_API_URL=[https://staging-api.byebut.com](https://staging-api.byebut.com)

# Monitoring (optional)

DATADOG_API_KEY=...

```text
### Step 3: Deploy Backend to Railway (Staging)

```bash
# Login to Railway

railway login

# Link project

railway link staging-byebut-backend

# Deploy

git push heroku main  # or railway branch:deploy

# Verify deployment

curl [https://staging-api.byebut.com/health](https://staging-api.byebut.com/health)
# Response: { "status": "ok" }

# View logs

railway logs

```text
### Step 4: Deploy Landing to Vercel (Staging)

```bash
# Login to Vercel

vercel login

# Deploy preview

cd landing-next
vercel --prod

# OR use GitHub integration (automatic on PR)

```text
### Step 5: Post-Staging Checks

```bash
# 1. Test device registration

curl -X POST [https://staging-api.byebut.com/api/child-devices/register](https://staging-api.byebut.com/api/child-devices/register) \
  -H "Content-Type: application/json" \
  -d '{
    "device_name": "Staging Test",
    "platform": "windows",
    "registration_code": "STAGE001"
  }'

# 2. Run E2E tests against staging

BACKEND_URL=[https://staging-api.byebut.com](https://staging-api.byebut.com) npm run test:e2e:unified

# 3. Verify database

supabase db pull  # Pull schema from staging

# 4. Check monitoring
# Go to Datadog dashboard and verify metrics

# 5. Manual testing
# - Open [https://staging.byebut.com](https://staging.byebut.com)
# - Try complete workflow: login, create device, send heartbeat

```text
---

## Production Deployment


- ⚠️ All staging tests passing
- ⚠️ Security audit completed
- ⚠️ Backup of production database
- ⚠️ Monitoring and alerting configured
- ⚠️ Rollback plan tested

### Step 1: Pre-Production Checklist

```bash
# ✅ Run all tests

npm run test:all

# ✅ Run security tests

npm run test:e2e:security

# ✅ Check code quality

npm run lint

# ✅ Verify no secrets in code

git log --all --full-history -- "*.env*"
# Should return nothing (env files are gitignored)

# ✅ Review deployment diff

git diff staging..main
# Review all changes carefully

# ✅ Backup production database

npm run backup:create production
# Verify backup exists

npm run backup:list

```text
### Step 2: Create Production Environment

```bash
# Setup production Supabase project
# 2. Create new project: "byebut-production"

# Setup production Redis
# 1. Go to Railway
# 2. Add Redis addon to production project
# 3. Configure backup retention: 30 days

# Configure DNS
# 1. Go to Cloudflare
#
#    api.byebut.com → Railway IP
#    byebut.com → Vercel IP
# 3. Enable auto HTTPS

# Setup monitoring
# 1. Configure Datadog
# 2. Setup uptime monitoring
# 3. Configure alert thresholds

```text
### Step 3: Deploy Backend to Production

```bash
# ⚠️ PRODUCTION DEPLOYMENT - Take your time!

# 1. Verify current state

git status  # Should be clean
git log -1  # Verify last commit

# 2. Tag release

git tag -a v1.0.0 -m "Release version 1.0.0"
git push origin v1.0.0

# 3. Deploy to Railway production

railway link production-byebut-backend
git push railway main:main

# 4. Monitor deployment

railway logs --live

# 5. Verify health

curl [https://api.byebut.com/health](https://api.byebut.com/health)
# Should respond: { "status": "ok" }

# 6. Test critical endpoints

npm run test:e2e:backend -- --grep "registration"

```text
### Step 4: Deploy Landing to Production

```bash
# 1. Verify landing changes

cd landing-next
npm run build

# 2. Deploy to Vercel

vercel --prod

# 3. Verify deployment

curl [https://byebut.com](https://byebut.com)
# Should return HTML homepage

# 4. Test in browser
# Open [https://byebut.com](https://byebut.com)
# Try login flow

```text
### Step 5: Post-Production Verification

```bash
# ✅ Run smoke tests

npm run test:smoke

# ✅ Test complete workflow
# 1. Parent logs in
# 2. Generates pairing code
# 3. Child registers device
# 4. Device sends heartbeat
# 5. Parent sees device in dashboard

# ✅ Monitor logs and metrics
# Go to Datadog
# - Check error rates < 0.1%
# - Check response times < 200ms
# - Check heartbeat success rate > 99%

# ✅ Verify database backups

npm run backup:verify production

# ✅ Check monitoring alerts
# Verify no active alerts

```text
---

## Post-Deployment Verification

### Automated Checks

```bash
# Run full verification suite

npm run verify:phase4

# Specific verifications

npm run test:heartbeat          # Device heartbeat flow
npm run test:rls                # Row-level security
npm run test:validation         # Code validation
npm run test:all:staging        # All staging tests

```text
### Manual Verification Checklist

#### Backend Health

- [ ] `curl [https://api.byebut.com/health`](https://api.byebut.com/health`) returns 200
- [ ] Database connections healthy
- [ ] Redis connection working
- [ ] All migrations applied
- [ ] No pending database changes

#### Frontend Accessibility

- [ ] `[https://byebut.com`](https://byebut.com`) loads correctly
- [ ] Landing page renders properly
- [ ] Authentication flow works
- [ ] Device list displays correctly
- [ ] Can pause/resume devices

#### Device Agent Integration

- [ ] Device can register with pairing code
- [ ] Device sends heartbeats successfully
- [ ] Backend receives heartbeats
- [ ] Unlock tokens are renewed
- [ ] Commands are executed

#### Security

- [ ] JWT validation working
- [ ] Ed25519 signatures verified
- [ ] Nonce replay protection active
- [ ] Rate limiting enforced
- [ ] RLS policies blocking unauthorized access

#### Monitoring & Logging

- [ ] Error logs visible in Datadog
- [ ] Metrics being collected
- [ ] Alerts configured
- [ ] No unexpected error spikes

---

## Rollback Procedures

### Quick Rollback (Last 30 Minutes)

```bash
#
# 1. Check what's broken

railway logs --tail=100

# 2. Revert to previous release

railway redeploy <previous-release-id>

# 3. Verify rollback

curl [https://api.byebut.com/health](https://api.byebut.com/health)
# Should respond after ~2 minutes

# 4. Notify team
# Post in Slack #deployments: "@all Rolled back to previous version"

```text
### Full Rollback (Within 24 Hours)

```bash
#
# 1. Restore database from backup

npm run backup:restore production --date=2026-08-28

# 2. Revert code to previous tag

git checkout v1.0.0

# 3. Redeploy

railway redeploy <version-id>

# 4. Verify all components

npm run verify:phase4

# 5. Post-mortem
# Schedule: What went wrong? How do we prevent it?

```text
### Database Rollback (Emergency)

```bash
#
# ⚠️ LAST RESORT - Will lose recent data

# 1. Stop all services

railway pause

# 2. Restore from backup

npm run backup:restore production --date=2026-08-27

# 3. Verify restore

npm run backup:verify production

# 4. Restart services

railway resume

# 5. Check data integrity

npm run verify:phase4

# 6. Investigation
# Review what caused corruption
# Implement safeguards

```text
---

## Monitoring & Alerting

### Key Metrics

```Backend Performance:
├─ Response time: p95 < 200ms
├─ Error rate: < 0.1%
├─ Heartbeat success rate: > 99%
├─ Database connection pool: < 80% utilized
└─ Redis memory: < 80% utilized

Device Agent Health:
├─ Registration success rate: > 99%
├─ Heartbeat success rate: > 99%
├─ Command execution rate: > 95%
└─ Average heartbeat latency: < 100ms

Frontend Performance:
├─ Time to First Contentful Paint: < 1s
├─ Time to Interactive: < 2s
├─ Page load error rate: < 0.1%
└─ Auth flow completion rate: > 99%

```text
### Alert Thresholds

| Alert                             | Threshold | Action                                     |
| --------------------------------- | --------- | ------------------------------------------ |
| High Error Rate                   | > 1%      | Page on-call engineer immediately          |
| Database Connection Pool Critical | > 90%     | Investigate slow queries                   |
| Redis Memory Critical             | > 90%     | Clear old cache, investigate memory leaks  |
| API Response Time p95             | > 1000ms  | Check database, investigate slow endpoints |
| Heartbeat Success Rate            | < 95%     | Check device agent deployment, network     |
| Zero Heartbeats in 5min           | -         | Critical alert, escalate immediately       |

### Monitoring Setup (Datadog)

```bash
# Configure monitoring

npm run setup:monitoring

# Verify metrics collection
# 1. Go to Datadog
# 2. Check Infrastructure → Hosts
# 3. Verify Railroad services showing metrics
# 4. Check custom metrics for heartbeats/commands

# Setup dashboards
# 1. Create main dashboard
#    - Request rate
#    - Error rate
#    - Response time
#    - Device heartbeats
# 2. Create alert dashboard
#    - Alert status
#    - Recent incidents

```text
---

## Deployment Runbook

### Standard Release Process

```text
1. PLANNING PHASE
   └─ Review PRs, plan release date

1. TESTING PHASE (2 days before)
   ├─ Merge all PRs to develop branch
   ├─ Run full test suite
   ├─ Deploy to staging
   └─ Manual testing in staging

1. APPROVAL PHASE (1 day before)
   ├─ Get approval from tech lead
   ├─ Create release notes
   └─ Notify team of deployment time

1. DEPLOYMENT PHASE (Production)
   ├─ Create git tag
   ├─ Deploy backend to Railway
   ├─ Deploy landing to Vercel
   ├─ Verify health checks
   └─ Manual smoke tests

1. MONITORING PHASE (24 hours after)
   ├─ Monitor error rates
   ├─ Check user reports
   ├─ Monitor performance metrics
   └─ Respond to any issues

1. CLOSURE PHASE
   └─ Post-deployment review, document lessons learned

```text
### Emergency Hotfix Process

```text
1. INCIDENT REPORTED
   └─ Page on-call engineer

1. TRIAGE
   ├─ Confirm issue affecting users
   ├─ Determine severity (P0/P1/P2)
   └─ Decide: fix or rollback?

1. IF FIX NEEDED
   ├─ Create hotfix branch from main
   ├─ Implement fix
   ├─ Test in staging
   ├─ Get approval (can be verbal)
   └─ Deploy to production

1. VERIFICATION
   ├─ Confirm issue resolved
   ├─ Monitor for side effects
   └─ Notify affected users

1. FOLLOW-UP
   ├─ Schedule post-mortem
   ├─ Implement prevention
   └─ Document incident

```text
---

## References

- [Integration Guide](./INTEGRATION_GUIDE.md)
- [API Documentation](./API_DEVICES.md)
- [Testing Guide](./TESTING_E2E.md)
- [Troubleshooting](./TROUBLESHOOTING.md)

---

**Last Updated**: 2026-08-29
**Deployment Frequency**: Weekly (Tuesdays)
**On-Call Rotation**: See Pagerduty schedule
**Maintained by**: ByeBut DevOps Team
````
