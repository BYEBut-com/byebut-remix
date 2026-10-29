# Tampering Detection & Reporting System

## Overview

ByeBut implements a comprehensive tampering detection system that:

1. **Detects** unauthorized modifications and attacks in real-time
2. **Reports** events immediately to the backend
3. **Alerts** organization admins of critical incidents
4. **Logs** all events for audit trail and forensic analysis

## Architecture

````┌─────────────────────────────────────────────────┐
│ Device Agent (Windows/Mac/Linux)                │
│ ┌───────────────────────────────────────────┐   │
│ │ Anti-Tampering Watchdog (Thread)         │   │
│ │ - Check file integrity (SHA256)           │   │
│ │ - Monitor process (prevent termination)  │   │
│ │ - Detect suspicious processes            │   │
│ │ - Monitor registry (Windows)              │   │
│ └───────────────────────────────────────────┘   │
│              ↓                                   │
│ ┌───────────────────────────────────────────┐   │
│ │ Event Detection                           │   │
│ │ - file_modified, file_deleted             │   │
│ │ - process_terminated                      │   │
│ │ - suspicious_process                      │   │
│ └───────────────────────────────────────────┘   │
│              ↓                                   │
│ ┌───────────────────────────────────────────┐   │
│ │ HTTP Report (async, non-blocking)        │   │
│ │ POST /api/agent/tampering-report         │   │
│ └───────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘
         ↓
┌─────────────────────────────────────────────────┐
│ ByeBut Backend (Node.js)                        │
│ ┌───────────────────────────────────────────┐   │
│ │ Tampering Report Handler                 │   │
│ │ - Validate report (device, token)         │   │
│ │ - Store in database (audit trail)         │   │
│ │ - Check severity level                    │   │
│ └───────────────────────────────────────────┘   │
│              ↓                                   │
│ ┌───────────────────────────────────────────┐   │
│ │ Alert System (if critical/high)          │   │
│ │ - Email to organization admins            │   │
│ │ - In-app notifications                    │   │
│ │ - SMS/Push (if configured)                │   │
│ │ - Webhooks to external systems            │   │
│ └───────────────────────────────────────────┘   │
│              ↓                                   │
│ ┌───────────────────────────────────────────┐   │
│ │ Database (Supabase PostgreSQL)            │   │
│ │ Table: tampering_events                   │   │
│ └───────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘

```text
## Tampering Detection Methods

### 1. File Integrity Monitoring

**Critical files monitored:**

- `main.py` (device agent main file)
- `windows_enforcement.py` (enforcement module)
- `screen_time_tracker.py` (tracking module)
- `agent_state.json` (device state and credentials)

**Detection mechanism:**

- Calculate SHA-256 hash at agent startup
- Recalculate hash every 10 seconds in watchdog loop
- Compare with stored hash
- Detect: file modification, file deletion

**Event:** `file_modified` or `file_deleted` (severity: high/critical)

### 2. Process Termination Prevention

**Detection:**

- Watchdog checks if agent PID still exists
- Detects if process was killed/terminated
- Logs as tampering attempt

**Event:** `process_terminated` (severity: high)

**Mitigation:**

- Windows: Set agent process as "critical" (requires admin to kill)
- Mac/Linux: Monitor and restart if killed

### 3. Suspicious Process Detection

**Suspicious processes monitored:**

- Debuggers: `cheatengine`, `x64dbg`, `ollydbg`, `ida`, `ghidra`
- Network analyzers: `wireshark`, `fiddler`, `burpsuite`
- Process monitors: `processhacker`, `taskmgr`

**Detection mechanism:**

- Enumerate running processes every check interval
- Compare against blacklist
- Log suspicious process

**Event:** `suspicious_process` (severity: medium)

**Response:**

- Log for alerting (but don't kill process - could crash device)
- Alert to parent/admin

### 4. Registry Monitoring (Windows)

**Monitored registry keys:**

- `HKEY_LOCAL_MACHINE\SOFTWARE\ByeBut`
- `HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\Run`

**Detection:**

- Check if registry keys were modified/deleted
- Detect unauthorized Run keys pointing to ByeBut

**Event:** `registry_modified` (severity: high)

## Event Types & Severity

| Event Type           | Severity | Description                   | Response                        |
| -------------------- | -------- | ----------------------------- | ------------------------------- |
| `file_modified`      | HIGH     | Critical file was modified    | Revert, block device, alert     |
| `file_deleted`       | CRITICAL | Critical file was deleted     | Block device immediately, alert |
| `process_terminated` | HIGH     | Agent process was killed      | Restart, alert, investigate     |
| `suspicious_process` | MEDIUM   | Debugger/hacker tool detected | Log, alert, monitor             |
| `registry_modified`  | HIGH     | Registry was tampered with    | Log, revert, alert              |

## Report Flow

### Device Agent → Backend

```typescript
// device-agent/anti_tampering.py
POST /api/agent/tampering-report
Authorization: Bearer {device_token}
X-Device-ID: {device_id}

{
  "device_id": "dev-123",
  "event_type": "file_modified",
  "severity": "high",
  "details": "Critical file modified: main.py",
  "timestamp": "2026-01-15T10:30:45.123Z",
  "agent_pid": 1234,
  "platform": "win32",
  "user": "john.doe",
  "hostname": "DEVICE-001"
}

```text
### Backend Response

```json
{
  "success": true,
  "message": "Tampering event reported successfully",
  "correlation_id": "tamper-1705322445123",
  "status": "alert_triggered"
}

```text
### Database Schema

```sql
CREATE TABLE tampering_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id UUID NOT NULL REFERENCES child_devices(id),
  organization_id UUID NOT NULL,
  event_type VARCHAR(50) NOT NULL,
  severity VARCHAR(20) NOT NULL, -- low, medium, high, critical
  details TEXT,
  timestamp TIMESTAMPTZ NOT NULL,
  agent_pid INTEGER,
  platform VARCHAR(50),
  user VARCHAR(255),
  hostname VARCHAR(255),
  reported_at TIMESTAMPTZ NOT NULL,
  correlation_id VARCHAR(100),
  alert_sent BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),

  INDEX idx_device_timestamp (device_id, timestamp DESC),
  INDEX idx_organization_severity (organization_id, severity),
  INDEX idx_correlation (correlation_id)
);

```text
## Alert Rules

### Critical Events

Trigger **immediate alerts** for:

- `file_deleted` (any critical file)
- `process_terminated` (agent killed)

Alert channels:

1. Email to organization admins
2. SMS to organization primary contact
3. In-app urgent notification
4. Webhook to external alerting (if configured)

### High Severity Events

Trigger **standard alerts** for:

- `file_modified` (critical files)
- `registry_modified`

Alert channels:

1. In-app notification
2. Daily digest email
3. Webhook to logging system

### Medium Severity Events

Log for monitoring:

- `suspicious_process`

Triggers email if 5+ events in 1 hour.

## Implementation Details

### Device Agent (Python)

```python
# device-agent/anti_tampering.py

class AntiTampering:
    def __init__(self, agent_pid, critical_files,
                 backend_url, device_id, device_token):
        self.backend_url = backend_url
        self.device_id = device_id
        self.device_token = device_token
        self.report_timeout = 5  # seconds

    def _report_tampering(self, event_type, severity, details):
        """Report to backend (async, non-blocking)"""
        event = TamperingEvent(...)
        self.tampering_events.append(event)

        # Start async report thread
        report_thread = threading.Thread(
            target=self._report_to_backend,
            args=(event,)
        )
        report_thread.start()

    def _report_to_backend(self, event):
        """POST report to backend"""
        response = requests.post(
            f"{self.backend_url}/api/agent/tampering-report",
            json=payload,
            headers={'Authorization': f'Bearer {self.device_token}'},
            timeout=5
        )

```text
### Backend (Node.js/Express)

```typescript
// server/routes/tampering.ts
router.post(
  '/tampering-report',
  authenticateDeviceToken,
  validateTamperingReport,
  async (req, res) => {
    // 1. Validate device exists
    // 2. Store in database
    // 3. Send alerts (if critical/high)
    // 4. Log for audit trail
  }
);

```text
## API Endpoints

### Report Tampering Event

```POST /api/agent/tampering-report
Authorization: Bearer {device_token}
X-Device-ID: {device_id}
Content-Type: application/json

{
  "device_id": "...",
  "event_type": "file_modified | file_deleted | process_terminated | suspicious_process | registry_modified",
  "severity": "low | medium | high | critical",
  "details": "Description of what was detected",
  "timestamp": "ISO 8601 timestamp",
  "agent_pid": 1234,
  "platform": "win32 | darwin | linux",
  "user": "username",
  "hostname": "computer-name"
}

```text
**Response (201 Created):**

```json
{
  "success": true,
  "message": "Tampering event reported successfully",
  "correlation_id": "tamper-1705322445123",
  "status": "alert_triggered" // or "logged"
}

```text
### Get Tampering Events

```GET /api/agent/tampering-events?device_id=...&severity=high&hours=24&limit=100
Authorization: Bearer {device_token}
X-Device-ID: {device_id}

```text
**Response (200 OK):**

```json
{
  "events": [
    {
      "id": "...",
      "device_id": "...",
      "event_type": "file_modified",
      "severity": "high",
      "details": "...",
      "timestamp": "...",
      "platform": "win32",
      "user": "john.doe",
      "hostname": "DEVICE-001",
      "reported_at": "...",
      "correlation_id": "..."
    }
  ],
  "total": 5,
  "device_id": "...",
  "correlation_id": "..."
}

```text
## Monitoring & Alerting

### Organization Dashboard

- Real-time tampering event feed
- Timeline view of events per device
- Event severity breakdown
- Alert history and responses

### Email Alerts

**Subject:** `[URGENT] Tampering Detected - Device: iPad de Juan`

```A critical tampering event has been detected on your device.

Event: File Deleted
Severity: CRITICAL
Device: iPad de Juan (dev-123)
Timestamp: 2026-01-15 10:30:45 UTC
Details: Critical file deleted: main.py

Please login to the ByeBut dashboard to investigate.

```text
### In-App Notifications

- Red banner alert for critical events
- Notification center entries
- Link to event details and logs

## Security Considerations

### Defense in Depth

1. **Client-side detection** (device agent)
   - Immediate local response
   - No network dependency

1. **Backend validation** (server)
   - Verify device token
   - Verify device exists
   - Log correlation ID for audit trail

1. **Alert escalation** (admin)
   - Multiple notification channels
   - Time-sensitive delivery
   - Action items

### Limitations

- **Local privilege escalation:** Admin user can bypass detection
  - Mitigated by Windows "critical process" setting
  - Mitigated by app signing and code integrity

- **Network attacks:** Can't detect attacks that compromise device completely
  - Mitigated by end-to-end encryption
  - Mitigated by secure boot and attestation (future)

## Testing

### Test Tampering Detection

```bash
# From device-agent directory

python anti_tampering.py

```text
Expected output:

```[TEST] Testing file modification detection...
[TEST] Original hash: abc123...
[TEST] Modified hash: def456...
[TEST] ✓ File modification detected

```text
### Test Report Delivery

1. Ensure backend is running
2. Configure device agent with backend URL and credentials
3. Trigger tampering (e.g., modify main.py)
4. Check server logs for report receipt
5. Verify event in Supabase `tampering_events` table

## Troubleshooting

### Reports Not Received

**Symptoms:** Tampering events detected locally but not reaching backend

**Causes:**

- Backend URL misconfigured
- Device token expired or invalid
- Network connectivity issue
- Backend service down

**Solution:**

- Check device agent logs for HTTP errors
- Verify backend is running and accessible
- Confirm device token is valid
- Check network connectivity

### Missing Database Table

**Symptoms:** `tampering_events` table not found

**Solution:**

- Run database migrations
- Create table manually (see schema above)

### Alerts Not Sending

**Symptoms:** Events logged but admins not notified

**Solution:**

- Check notification service configuration
- Verify admin email addresses
- Check webhook endpoint accessibility
- Review alert rules in database

## Related Files

- `device-agent/anti_tampering.py` - Detection implementation
- `device-agent/main.py` - Integration with device agent
- `server/routes/tampering.ts` - Backend report handling
- `server/index.ts` - Route registration
- `docs/DPAPI_ENCRYPTION.md` - File protection via encryption

## Future Enhancements

- [ ] Automatic device lock on critical tampering
- [ ] Forensic data collection (memory dump, logs)
- [ ] Machine learning for anomaly detection
- [ ] Incident response automation
- [ ] Third-party SIEM integration (Splunk, ELK)
- [ ] Hardware-based attestation (TPM)
- [ ] Code signing and integrity verification
````
