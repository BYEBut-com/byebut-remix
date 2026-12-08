# P0-5: Redis Required Check (Startup Health Verification)

**Date**: 2026-08-27
**Status**: ✅ COMPLETE
**Modified File**: `server/index.ts`

---

## Overview

Added explicit Redis health check at server startup with **fail-fast** behavior:

- ✅ Production: Redis MUST be available or server exits (code 1)
- ✅ Development: Redis is optional, logs warnings if unavailable
- ✅ Clear error messages indicating what's wrong and how to fix it

---

## Implementation Details

### Location

**File**: `server/index.ts` (in `startServer()` function)

### Behavior

#### Production Environment (`NODE_ENV=production`)

````typescript
if (process.env.NODE_ENV === 'production' || process.env.REDIS_REQUIRED === 'true') {
  if (redisHealthAtStartup.status !== 'healthy') {
    logger.error('🚨 CRITICAL: Redis health check failed at startup');
    process.exit(1); // ← FAIL-FAST
  }
}

```text
**Result**: Server WILL NOT start without healthy Redis

#### Development Environment (`NODE_ENV=development`)

```typescript
if (redisHealthAtStartup.status === 'healthy') {
  logger.info('✅ Redis is healthy and ready for use');
} else if (redisHealthAtStartup.configured) {
  logger.warn('⚠️  Redis is configured but not healthy...');
} else {
  logger.info('ℹ️  Redis is not configured. System will work without caching.');
}

```text
**Result**: Server starts normally, but logs warnings

---

## Error Messages

### When Redis is Required but Unavailable

```🚨 CRITICAL: Redis health check failed at startup
  status: degraded
  message: Redis connection failed: ECONNREFUSED 127.0.0.1:6379
  configured: true
  environment: production

❌ Redis is REQUIRED for this environment. Cannot proceed without a healthy Redis connection.
   Environment: production
   REDIS_URL: ✓ set

(Process exits with code 1)

```text
### When Redis is Optional and Missing

```ℹ️  Redis is not configured. System will work without caching.
  message: REDIS_URL not configured. Redis is optional - system works without caching.

```text
### When Redis is Healthy

```✅ Redis health check passed at startup
  status: healthy
  latencyMs: 2

```text
---

## Configuration

### Enable Fail-Fast in Development (Optional)

```bash
export REDIS_REQUIRED=true
npm run dev:server

```text
This forces fail-fast Redis check even in development.

### Environment Variables

| Variable         | Default       | Behavior                                    |
| ---------------- | ------------- | ------------------------------------------- |
| `NODE_ENV`       | `development` | Controls fail-fast (prod) vs graceful (dev) |
| `REDIS_REQUIRED` | `false`       | Override fail-fast behavior                 |
| `REDIS_URL`      | Not set       | If set, Redis is required to be healthy     |

---

## Startup Sequence (Updated)

```text
1. Load environment variables (.env)
2. Initialize Secret Manager
3. ✨ NEW: Check Redis health
   - Production: Fail-fast if unhealthy
   - Development: Log warning if unhealthy
1. Initialize Database Pool
2. Load OAuth tokens
3. Start Cron Jobs
   - Backup
   - Retention
   - Dunning
   - NFT Yield Distribution
1. Start Express server on port 3002
2. Initialize WebSocket server on port 8082

```text
---

## Verification Checklist

### Local Development

```bash
# 1. Start Redis (if using Docker)

docker run -d -p 6379:6379 redis:latest

# 2. Start backend (development mode - Redis optional)

npm run dev:server
# Output should show: ✅ Redis is healthy and ready for use

# 3. Test without Redis (kill Redis container)

docker kill $(docker ps | grep redis | awk '{print $1}')
npm run dev:server
# Output should show: ⚠️  Redis is configured but not healthy...
# Server should STILL START (graceful degradation)

# 4. Force fail-fast in development

REDIS_REQUIRED=true npm run dev:server
# Output should show: 🚨 CRITICAL: Redis health check failed at startup
# Server should EXIT with code 1

```text
### Staging/Production

```bash
# Health check after deployment

curl -s [http://localhost:3102/api/health](http://localhost:3102/api/health) | jq .services.redis

#
{
  "status": "healthy",
  "configured": true,
  "latencyMs": 3,
  "message": "Redis connection responsive"
}

#
{
  "status": "degraded",
  "timestamp": "2026-08-27T15:30:00Z",
  ...
  "redis": {
    "status": "degraded",
    "configured": true,
    "message": "Redis health check returned non-healthy status"
  }
}

```text
---

## Related Functions

### `checkRedisHealth()` (in `server/services/redisCheck.ts`)

Returns detailed Redis status:

```typescript
interface RedisHealthResult {
  status: 'healthy' | 'unhealthy' | 'not_configured' | 'degraded';
  latencyMs?: number;
  message?: string;
  configured: boolean;
}

```text
**Logic**:

1. Check if `REDIS_URL` is set
2. If not set → return `not_configured`
3. If set → try PING command
4. If PING succeeds → `healthy`
5. If PING fails → `degraded`

### Health Endpoints

- `GET /health` — Basic health check (no Redis required)
- `GET /api/health` — System health (Redis status included but not required)
- `GET /api/health/admin` — Detailed health (requires admin token)
- `GET /api/health/redis` — Redis-specific health check

---

## Benefits

| Aspect              | Before                       | After                        |
| ------------------- | ---------------------------- | ---------------------------- |
| Redis Startup Check | ❌ None                      | ✅ Explicit fail-fast        |
| Error Visibility    | ⚠️ Implicit (caching fails)  | ✅ Explicit error message    |
| Production Safety   | ❌ Could start without Redis | ✅ Forced to validate Redis  |
| Dev Flexibility     | ✅ Works without Redis       | ✅ Still works without Redis |
| Debugging           | ❌ Hard to troubleshoot      | ✅ Clear error output        |

---

## Troubleshooting

### Redis connection refused after startup

**Scenario**: Server starts fine, but later Redis connection fails

**Solution**: System will mark Redis as degraded in health check, but continue operating. Check:

```bash
# Check Redis is running

redis-cli ping
# Should output: PONG

# Check REDIS_URL is correct

echo $REDIS_URL

# Check Redis logs

docker logs $(docker ps | grep redis | awk '{print $1}')

```text
### Server won't start (production mode)

**Error**:

```🚨 CRITICAL: Redis health check failed at startup
❌ Redis is REQUIRED for this environment

```text
**Solution**:

1. Verify Redis is running: `docker ps`
2. Verify REDIS_URL is correct: `echo $REDIS_URL`
3. Test Redis connection: `redis-cli -u $REDIS_URL ping`
4. If using remote Redis, check network connectivity

### Server starts but Redis health says degraded

**Check environment**:

- Development: This is fine, system works without Redis
- Production: This indicates a problem, logs will show details

**Fix**:

```bash
# For development, optionally force Redis requirement

REDIS_REQUIRED=true npm run dev:server

# For production, must fix Redis connection or rollback
# Check REDIS_URL and verify Redis is running

```text
---

## P0-5 Completion Summary

✅ **P0-5: Redis Required Check** COMPLETE

- ✅ Added Redis health check at startup
- ✅ Production: Fail-fast if Redis unavailable
- ✅ Development: Graceful degradation with warnings
- ✅ Clear error messages with troubleshooting tips
- ✅ Documented environment variables
- ✅ Verification procedures provided

**Files Modified**:

- `server/index.ts` (added Redis health check in `startServer()`)

**Documentation**:

- `docs/P0-5-REDIS-REQUIRED-CHECK.md` (this file)

**Next Task**: P0-6 Add DEVICE_JWT_SECRET

---

**Last Updated**: 2026-08-27 15:15 UTC
**Ready for Staging**: Yes ✅
````
