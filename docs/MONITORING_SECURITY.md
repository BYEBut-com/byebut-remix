# Monitoring Endpoints Security Guide

## Overview

ByeBut provides monitoring endpoints for health checks and metrics collection. These endpoints are split into two levels:

1. **Public endpoints** - Limited information for load balancers and monitoring tools
2. **Admin endpoints** - Detailed internal metrics for operations and debugging

## Public Endpoints (No Authentication Required)

### GET /api/health

**Purpose:** Basic health check for load balancers, Kubernetes, Docker Swarm

**Public Information Returned:**

````json
{
  "status": "healthy | degraded",
  "timestamp": "2026-01-15T10:30:45.123Z",
  "sidecar": "up | down",
  "services": {
    "node": {
      "status": "up",
      "version": "v18.19.0",
      "uptime": 3600.5
    },
    "database": {
      "status": "healthy | unhealthy"
    },
    "rust": {
      "status": "ok | unhealthy"
    }
  }
}

```text
**Use Cases:**

- Kubernetes liveness probe: `curl [http://localhost:3102/api/health`](http://localhost:3102/api/health`)
- Docker Compose health check
- External load balancer monitoring
- Uptime monitoring services
- Incident alerting (PagerDuty, etc.)

**Response Codes:**

- `200 OK` - System is healthy
- `503 Service Unavailable` - System is degraded or down

### GET /api/metrics

**Purpose:** Aggregated metrics for monitoring and alerting

**Public Information Returned:**

```json
{
  "timestamp": "2026-01-15T10:30:45.123Z",
  "rust_sidecar": {
    "sidecar_unreachable": 0,
    "status": "operational"
  },
  "node": {
    "uptime": 3600.5
  }
}

```text
**Use Cases:**

- Prometheus scraping
- Grafana dashboards
- External APM tools
- Datadog agent collection
- Generic monitoring systems

**Why Limited Info?**

- Prevents information disclosure about internal infrastructure
- Hides memory/CPU details that could aid attackers
- Hides database pool statistics (connection count, idle connections)
- Hides detailed Rust sidecar metrics

## Admin Endpoints (Authentication Required)

### GET /api/health/admin

**Authentication:** Bearer token in Authorization header

**Example Request:**

```bash
curl -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  [http://localhost:3102/api/health/admin](http://localhost:3102/api/health/admin)

```text
**Detailed Information Returned:**

```json
{
  "status": "healthy | degraded",
  "timestamp": "2026-01-15T10:30:45.123Z",
  "sidecar": "up | down",
  "services": {
    "node": {
      "status": "up",
      "version": "v18.19.0",
      "uptime": 3600.5,
      "memory": {
        "rss": 104857600,
        "heapTotal": 67108864,
        "heapUsed": 33554432,
        "external": 1048576,
        "arrayBuffers": 0
      },
      "cpuUsage": {
        "user": 1234567,
        "system": 987654
      }
    },
    "database": {
      "status": "healthy | unhealthy",
      "pool": {
        "totalCount": 10,
        "idleCount": 8,
        "waitingCount": 0
      }
    },
    "rust": {
      "status": "ok | unhealthy",
      "version": "1.0.0",
      "metrics": { ... }
    }
  }
}

```text
**Use Cases:**

- Operations team debugging
- Auto-scaling policies (HPA in Kubernetes)
- Performance analysis
- Capacity planning
- Incident response

### GET /api/metrics/admin

**Authentication:** Bearer token in Authorization header

**Example Request:**

```bash
curl -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  [http://localhost:3102/api/metrics/admin](http://localhost:3102/api/metrics/admin)

```text
**Detailed Metrics Returned:**

```json
{
  "timestamp": "2026-01-15T10:30:45.123Z",
  "rust_sidecar": {
    "requestsProcessed": 12345,
    "averageLatency": 45.2,
    "p95Latency": 150.5,
    "p99Latency": 250.3,
    "errorsCount": 12,
    "sidecarUnreachableCount": 0
  },
  "node": {
    "memory": {
      "rss": 104857600,
      "heapTotal": 67108864,
      "heapUsed": 33554432,
      "external": 1048576,
      "arrayBuffers": 0
    },
    "uptime": 3600.5,
    "cpuUsage": {
      "user": 1234567,
      "system": 987654
    }
  },
  "database": {
    "pool": {
      "totalCount": 10,
      "idleCount": 8,
      "waitingCount": 0,
      "createdCount": 10,
      "acquiredCount": 9
    }
  }
}

```text
**Use Cases:**

- Prometheus scraping (for internal monitoring)
- Grafana dashboards (for ops team)
- Alert threshold configuration
- Performance trending
- Capacity planning

## Configuration

### Setting Admin Token

The admin token is configured via environment variable:

```bash
# In .env or deployment secrets

ADMIN_HEALTH_TOKEN="your-secure-token-here"

```text
### Generating a Secure Token

```bash
# Generate a random 32-byte hex token

node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Or using openssl

openssl rand -hex 32

```text
### For Docker/Kubernetes

Store as a Kubernetes secret:

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: byebut-health-token
type: Opaque
stringData:
  token: 'your-secure-token-here'
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: byebut-remix
spec:
  template:
    spec:
      containers:

        - name: backend
          env:

            - name: ADMIN_HEALTH_TOKEN
              valueFrom:
                secretKeyRef:
                  name: byebut-health-token
                  key: token

```text
## Use Cases & Configuration Examples

### Kubernetes Liveness/Readiness Probes

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: byebut-remix
spec:
  template:
    spec:
      containers:

        - name: backend
          livenessProbe:
            httpGet:
              path: /api/health
              port: 3001
            initialDelaySeconds: 10
            periodSeconds: 10
            timeoutSeconds: 5

          readinessProbe:
            httpGet:
              path: /api/health
              port: 3001
            initialDelaySeconds: 5
            periodSeconds: 5
            timeoutSeconds: 3

```text
**Note:** Public endpoint - no auth token needed

### Prometheus Scraping (Public Metrics)

```yaml
# prometheus.yml

global:
  scrape_interval: 15s

scrape_configs:

  - job_name: 'byebut-remix'
    static_configs:

      - targets: ['localhost:3102']
    metrics_path: '/api/metrics'
    # Public endpoint - no auth

```text
### Prometheus Scraping (Admin Metrics)

```yaml
# prometheus.yml - for internal ops monitoring only

scrape_configs:

  - job_name: 'byebut-remix-admin'
    static_configs:

      - targets: ['localhost:3102']
    metrics_path: '/api/metrics/admin'
    # Admin endpoint - requires auth
    bearer_token: 'your-admin-token-here'

```text
### Grafana Dashboard

**Public Dashboard (Embedding/Sharing):**

```Query: GET /api/health
Visualize: Service status gauge
Share: Can be embedded or shared publicly

```text
**Admin Dashboard (Operations Only):**

```Query: GET /api/health/admin
Add Authorization header with token
Visualize: Memory, CPU, database pool statistics
Share: Restricted to operations team only

```text
## Security Considerations

### What Information is Safe to Expose Publicly

✅ **Can expose:**

- Overall status (healthy/degraded)
- Sidecar status (up/down)
- Database status (healthy/unhealthy)
- Process uptime (seconds since startup)
- Node.js version (already in HTTP headers)
- Simple count metrics (requests, errors)

❌ **Must NOT expose:**

- Memory usage details (reveals attack surface)
- CPU usage details (reveals computational capacity)
- Database pool statistics (reveals connection limits)
- Request latencies (can indicate bottlenecks)
- Detailed error rates (reveals vulnerability patterns)
- Internal service details (version numbers, configurations)

### Authentication Security

**Admin Token Security:**

1. Generate with cryptographic randomness (32+ bytes)
2. Store as environment variable or secret
3. Never commit to version control
4. Rotate regularly (e.g., quarterly)
5. Monitor for unauthorized use
6. Use HTTPS in production

**Bearer Token Format:**

```Authorization: Bearer <32-byte-hex-token>

```text
### Rate Limiting

Both public and admin endpoints are covered by standard API rate limiting:

- **General limit:** 100 requests/minute per IP
- **No special treatment** for monitoring endpoints
- **Protects against:** Metrics scraping DoS attacks

### Compliance

- **GDPR:** No personal data exposed
- **PCI-DSS:** Database stats don't reveal cardholder data
- **SOC2:** Separation of public and admin metrics
- **HIPAA:** N/A (health check data is not PHI)

## Troubleshooting

### "Unauthorized" on Admin Endpoints

**Symptoms:**

```HTTP 401
{
  "error": "UNAUTHORIZED",
  "message": "Admin token required for detailed health check"
}

```text
**Causes:**

1. Token not provided: Missing `Authorization: Bearer ...` header
2. Token is incorrect: Check token matches `ADMIN_HEALTH_TOKEN`
3. Token is expired: Rotate if needed
4. Token is malformed: Should be `Bearer <token>`, not just `<token>`

**Solution:**

```bash
# Verify token in request

curl -v -H "Authorization: Bearer YOUR_TOKEN" \
  [http://localhost:3102/api/health/admin](http://localhost:3102/api/health/admin)

# Check server logs for mismatches

grep "UNAUTHORIZED" /var/log/byebut/backend.log

```text
### Missing Data in Admin Endpoints

**Symptoms:** Null or missing fields in response

**Causes:**

1. Rust sidecar not running
2. Database pool not initialized
3. Monitoring middleware not loaded

**Solution:**

1. Check Rust sidecar is running: `curl [http://localhost:8080/health`](http://localhost:8080/health`)
2. Check database connectivity: `psql $DATABASE_URL -c "SELECT 1"`
3. Restart backend service

## Related Documentation

- `server/index.ts` - Endpoint implementations
- `.env.example` - Configuration example
- `server/middleware/rateLimiter.ts` - Rate limiting policy
- `docs/ARCHITECTURE_BACKEND.md` - System architecture

## Checklist for Deployment

- [ ] Generate secure `ADMIN_HEALTH_TOKEN`
- [ ] Set token in production environment
- [ ] Verify public endpoints work without auth
- [ ] Verify admin endpoints require correct token
- [ ] Configure Kubernetes probes to use public `/api/health`
- [ ] Configure monitoring to use appropriate endpoint
- [ ] Test load balancer health checks
- [ ] Monitor for unauthorized admin endpoint access
- [ ] Document token management procedures
- [ ] Plan quarterly token rotation
````
