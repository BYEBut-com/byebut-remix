# Unlock Token Implementation - Testing Instructions

This document provides instructions for testing the Unlock Token mechanism for device enforcement in the ByeBut project.

## Overview

The Unlock Token mechanism implements a robust heartbeat-based enforcement system where:

- Devices must send heartbeats every 15-20 seconds
- Each successful heartbeat returns a new short-lived token (60s TTL)
- If the backend locks the device, heartbeats return `{ status: "locked" }`
- Devices auto-block network access after 3 failed heartbeats (fail-closed)
- Tokens are stored as SHA-256 hashes only (never plaintext)

## Prerequisites

1. **Database Migration**: Run the migration to create the `device_unlock_tokens` table

   ```bash
   # Using Supabase CLI
   supabase db push migrations/058_device_unlock_tokens.sql

   # Or via backend API (if migration endpoint exists)
   POST /api/migrations/run
   ```

2. **Backend Running**: Ensure the Node.js backend is running on port 3001

   ```bash
   cd server
   npm start
   ```

3. **Environment Variables**: Ensure these are set in `.env`:
   ```
   DEVICE_JWT_SECRET=your-secret-key
   JWT_SECRET=your-secret-key
   SUPABASE_URL=your-supabase-url
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ```

## Testing Flow

### Step 1: Register a Device

Start the device agent to register a new device:

```bash
cd device-agent
python main.py --device-name "Test Device" --platform windows --backend-url http://localhost:3002
```

Expected output:

- Device registered successfully
- Registration code displayed (e.g., `ABC123`)

### Step 2: Link Device to Parent Account

1. Open the parent dashboard
2. Navigate to device management
3. Enter the registration code to link the device
4. Verify device appears as "linked" and "active"

### Step 3: Verify Heartbeat Mechanism

Watch the device agent logs. You should see:

```
[INFO] Heartbeat sent successfully
[DEBUG] Unlock token renewed successfully
```

The device should send heartbeats every 15 seconds.

### Step 4: Test Device Lock via Backend

#### Option A: Pause Device via API

```bash
curl -X POST http://localhost:3002/api/child-devices/{device_id}/pause \
  -H "Authorization: Bearer {parent_jwt_token}"
```

Expected behavior:

- Device agent logs: `Device locked by backend: Device is paused by parent`
- Device agent executes network blocking
- Network access is blocked on the device

#### Option B: Simulate Swarm LOCK_DEVICE Decision

For testing, you can manually insert a LOCK_DEVICE decision into the swarm decision store:

```typescript
// In your backend code or a test script
import { appendDecisions } from './services/swarmDecisionStore.js';

appendDecisions('user-id', [
  {
    decision_id: 'test-lock-1',
    tenant_id: 'user-id',
    agent_role: 'CurfewAgent',
    action_proposed: 'LOCK_DEVICE test-device-id',
    rationale: 'Test lock decision',
    confidence: 0.95,
    autonomy_level: 'full',
    was_executed: true,
    approved: true,
    created_at_ms: Date.now(),
  },
]);
```

Expected behavior:

- Next heartbeat returns `{ status: "locked", reason: "..." }`
- Device agent blocks network access

### Step 5: Verify Fail-Closed Mechanism

1. Stop the backend server:

   ```bash
   # Ctrl+C in the backend terminal
   ```

2. Watch the device agent logs. After ~45 seconds (3 failed heartbeats):

   ```
   [ERROR] Max failed heartbeats reached (3), auto-blocking network
   [WARNING] Blocking network access. Reason: Fail-closed: Too many failed heartbeats
   ```

3. Verify network is blocked on the device

4. Restart the backend:

   ```bash
   cd server
   npm start
   ```

5. Resume the device (unblock):
   ```bash
   curl -X POST http://localhost:3002/api/child-devices/{device_id}/resume \
     -H "Authorization: Bearer {parent_jwt_token}"
   ```

Expected behavior:

- Device agent receives new token on next heartbeat
- Network access is restored

### Step 6: Test Token Expiration

1. Temporarily modify the heartbeat interval in `device-agent/main.py` to test expiration:

   ```python
   self.heartbeat_interval = 70  # Set to > 60s TTL
   ```

2. Restart the device agent

3. Observe that the token expires and is renewed on the next heartbeat

4. Restore the original interval:
   ```python
   self.heartbeat_interval = 15
   ```

### Step 7: Verify Rate Limiting

Send rapid heartbeat requests to test rate limiting (10 requests per minute):

```bash
for i in {1..15}; do
  curl -X POST http://localhost:3002/api/child-devices/{device_id}/heartbeat \
    -H "Authorization: Bearer {device_token}" \
    -H "Content-Type: application/json" \
    -d '{"status":"online","current_token_hash":""}'
  echo "Request $i"
  sleep 2
done
```

Expected behavior:

- First 10 requests succeed
- Requests 11-15 return `429 Too Many Requests`

### Step 8: Verify Audit Logs

Check the audit log table for unlock token events:

```sql
SELECT * FROM audit_log
WHERE event_type IN ('unlock_token_issued', 'unlock_token_invalidated', 'device_heartbeat_success')
ORDER BY event_timestamp DESC
LIMIT 20;
```

Expected entries:

- `unlock_token_issued` when tokens are created
- `unlock_token_invalidated` when devices are paused
- `device_heartbeat_success` for each successful heartbeat

## Security Verification

### Verify Token Hashing

1. Check the database directly:

   ```sql
   SELECT * FROM device_unlock_tokens WHERE device_id = 'your-device-id';
   ```

2. Verify that `token_hash` is a SHA-256 hash (64 hex characters)
3. Verify that no plaintext token is stored anywhere

### Verify TTL Enforcement

1. Issue a token with 30-second TTL:

   ```typescript
   const token = await issueUnlockToken(deviceId, 30);
   ```

2. Wait 35 seconds
3. Try to use the token - it should be rejected

## Cleanup

After testing, clean up test data:

```sql
-- Delete test tokens
DELETE FROM device_unlock_tokens WHERE device_id = 'test-device-id';

-- Delete test device (optional)
DELETE FROM child_devices WHERE device_id = 'test-device-id';
```

## Troubleshooting

### Device not receiving tokens

- Check that the device is properly registered and linked
- Verify the device token is valid
- Check backend logs for errors in `unlockTokenService.ts`

### Network blocking not working

- On Windows: Run as Administrator for firewall rules
- On macOS/Linux: Run with sudo for firewall/iptables commands
- Check platform-specific implementation in `device-agent/main.py`

### Heartbeat failing

- Verify backend is accessible from the device
- Check network connectivity
- Verify device token has not expired
- Check rate limiting is not blocking requests

### Token not expiring

- Verify the cleanup function is being called (should run periodically)
- Check system time is correct on both device and backend
- Manually run cleanup:
  ```typescript
  await cleanupExpiredTokens();
  ```

## Integration with Swarm

To integrate with the actual Swarm LOCK_DEVICE decisions:

1. When the Swarm Orchestrator executes a LOCK_DEVICE decision, call:

   ```typescript
   import { onLockDeviceDecisionExecuted } from './services/swarmDecisionStore.js';

   await onLockDeviceDecisionExecuted(tenantId, deviceId);
   ```

2. This will automatically invalidate the device's unlock token
3. The next heartbeat will return `{ status: "locked" }`
4. The device agent will block network access

## Performance Considerations

- **Token cleanup**: Run `cleanupExpiredTokens()` periodically (e.g., every 5 minutes)
- **Database indexes**: The migration creates indexes for fast token lookup
- **Rate limiting**: Adjust limits in `server/routes/childDevices.ts` if needed
- **Heartbeat interval**: Balance between security (shorter) and load (longer)

## Next Steps

1. Deploy the database migration to production
2. Update device agents to the new version with unlock token support
3. Monitor audit logs for token-related events
4. Set up alerts for excessive failed heartbeats
5. Integrate with Swarm decision execution for automatic token invalidation
