# Device Heartbeat E2E Verification Missing

## Introduction

Device heartbeat routes (`POST /devices/heartbeat`, `POST /api/v1/devices/heartbeat`) are implemented and functional in development. The backend receives heartbeats, updates device status in Redis, and (asynchronously) writes to Postgres. However, **no comprehensive E2E tests verify the complete flow** from device agent registration through heartbeat transmission, database persistence, timeout detection, and reconnection scenarios. This creates a gap in verification and leaves DRP (Disaster Recovery Protocol) unable to detect when critical heartbeat flows fail.

The bugfix ensures E2E test coverage for:

- Device registration → heartbeat → DB update lifecycle
- Offline detection when device fails to send heartbeat (60s timeout)
- Device reconnection restoring online status
- Heartbeat failure impact on DRP status monitoring

---

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN a device sends a valid heartbeat after registration THEN the endpoint responds with 200 OK but **no E2E test verifies that the heartbeat actually persisted to the database**

1.2 WHEN a device fails to send heartbeats for more than 60 seconds THEN **there is no E2E test that verifies the device is marked as offline in the database**

1.3 WHEN a device that was offline sends a new heartbeat THEN **there is no E2E test that verifies the device status changes back to online**

1.4 WHEN a critical device heartbeat fails (e.g., 401 or 500 error) THEN **there is no E2E test that verifies DRP detects this failure and adjusts system health status**

1.5 WHEN the E2E test suite runs in CI/CD THEN **heartbeat E2E scenarios are either missing or do not execute**

### Expected Behavior (Correct)

2.1 WHEN a device sends a valid heartbeat after registration THEN the heartbeat is persisted to `devices_unified.last_heartbeat` column and can be verified via database query before the E2E test completes

2.2 WHEN a device fails to send heartbeats for 60+ seconds THEN the device status is marked as `offline` in `devices_unified.status` column (either by background job or immediate update) and E2E test can query and verify this state

2.3 WHEN a device that was offline sends a new heartbeat with valid authentication THEN the device status changes from `offline` back to `online` in the database and E2E test can verify this transition

2.4 WHEN a critical device heartbeat fails with 401 or 500 error THEN DRP orchestrator detects this via `/api/v1/drp/status` endpoint and marks the heartbeat flow as `CRITICAL` or `DEGRADED` and E2E test can verify DRP status reflects the failure

2.5 WHEN `npm run test:e2e` is executed THEN all heartbeat E2E scenarios run successfully and pass without timeout or flakiness

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a device sends a heartbeat with valid JWT and valid payload THEN the endpoint response remains 200 OK with `device.status` and `cached: true` fields in the JSON response (existing contract)

3.2 WHEN a device sends a heartbeat with an invalid or expired JWT THEN the endpoint responds with 401 Unauthorized (existing contract)

3.3 WHEN a device sends a heartbeat with invalid battery_level (e.g., > 100 or < 0) THEN the endpoint responds with 400 Bad Request and validation error message (existing validation)

3.4 WHEN a device sends a heartbeat with a timestamp skew > 60 seconds THEN the endpoint rejects it (existing anti-replay mechanism)

3.5 WHEN multiple devices in the same account send concurrent heartbeats THEN each is processed independently without cross-device interference (existing isolation)

3.6 WHEN Redis is unavailable THEN the heartbeat endpoint still succeeds by falling back to direct Postgres write (existing resilience pattern)

---

## Acceptance Criteria Checklist

- [ ] E2E test: Device registration → heartbeat → DB verification (`last_heartbeat` column updated)
- [ ] E2E test: Device offline detection (60s+ without heartbeat → status = "offline")
- [ ] E2E test: Device reconnection (offline → send heartbeat → status = "online")
- [ ] E2E test: DRP detects critical heartbeat failure (401/500 scenarios)
- [ ] E2E test: Concurrent heartbeats from multiple devices (isolation verification)
- [ ] All heartbeat E2E tests run in CI/CD (`npm run test:e2e` green)
- [ ] No regression: existing heartbeat endpoint behavior unchanged
- [ ] Timeout scenarios tested with deterministic wait/trigger (not flaky)
