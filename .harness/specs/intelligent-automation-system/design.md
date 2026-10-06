# Design Document: Intelligent Automation System

## Introduction

The Intelligent Automation System (IAS) is a rule-based security automation subsystem for ByeBut that enables automatic device policy adjustments in response to external security events (CVEs, security advisories). The system operates without Large Language Models, using deterministic pattern matching and predefined rules to trigger security policy changes across family devices.

This document defines the technical architecture, component design, data models, API contracts, and correctness properties for IAS implementation.

## Architecture Overview

### System Components

The IAS consists of five primary components integrated into the existing ByeBut Express.js backend:

```
┌─────────────────────────────────────────────────────────────────┐
│                    External Security Feeds                       │
│         (NVD RSS, CERT APIs, Webhook Providers)                 │
└────────────────┬────────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  Event_Collector                                                 │
│  - RSS/API polling (5min intervals)                             │
│  - Webhook receiver                                              │
│  - Deduplication logic                                           │
│  - Stores to: security_events table                             │
└────────────────┬────────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  Pattern_Matcher                                                 │
│  - Rule evaluation engine (regex, exact match)                  │
│  - Event → Rule matching                                         │
│  - Multi-rule trigger support                                    │
└────────────────┬────────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  Automation_Engine                                               │
│  - Device selection by scope                                     │
│  - Policy JSONB updates (devices_unified.metadata)              │
│  - Offline device queueing (Redis TTL=7d)                       │
│  - Validation (Zod schemas)                                      │
└────────────────┬────────────────────────────────────────────────┘
                 │
                 ├─────────────────┐
                 ▼                 ▼
┌──────────────────────┐  ┌──────────────────────┐
│  Audit_Logger        │  │  Dashboard_Service   │
│  - Execution records │  │  - Stats API         │
│  - Policy diffs      │  │  - Audit query API   │
│  - Error logging     │  │  - Redis caching     │
└──────────────────────┘  └──────────────────────┘
```

### Data Flow: CVE Event to Policy Update

```
1. External Feed → Event_Collector
   ├─ RSS poll OR webhook POST
   ├─ Deduplicate by source_id + 24h window
   └─ Insert to security_events (processed=false)

2. security_events table → Pattern_Matcher (triggered on INSERT)
   ├─ Load all active automation_rules WHERE user_id owns affected devices
   ├─ Evaluate each rule condition (regex, severity, source)
   ├─ Rules executed in creation timestamp order
   └─ Matched rules → Automation_Engine

3. Automation_Engine → devices_unified
   ├─ SELECT devices WHERE user_id = rule.user_id AND device_type IN rule.scope
   ├─ FOR EACH device:
   │   ├─ IF online: UPDATE devices_unified.metadata JSONB immediately
   │   └─ IF offline: LPUSH to Redis queue (key: device_id, TTL: 7d)
   └─ Transaction: Update + Audit_Logger.log() in single commit

4. Device Heartbeat → Policy Delivery
   ├─ POST /devices/heartbeat (device JWT)
   ├─ Redis.LPOP(device_id) → get queued policy changes
   ├─ Response includes updated metadata JSONB
   └─ Device agent applies policy locally

5. Audit_Logger → automation_audit table
   ├─ Record: rule_id, event_id, device_ids[], action_taken, policy_diff
   └─ Tag with user_id for RLS filtering
```

## Component Design

### 1. Event_Collector

**Responsibility:** Ingest security events from external sources and store in normalized format.

**Implementation Location:** `server/services/automation/eventCollector.ts`

**Key Functions:**

```typescript
interface EventCollector {
  // RSS/API polling (scheduled via node-cron)
  pollFeeds(): Promise<void>;

  // Webhook receiver
  handleWebhook(req: Request, res: Response): Promise<void>;

  // Deduplication check
  isDuplicate(sourceId: string, receivedAt: Date): Promise<boolean>;

  // Persist event
  storeEvent(event: SecurityEvent): Promise<void>;
}

interface SecurityEvent {
  id: string; // UUID
  source: string; // "NVD", "CERT", "GitHub-Advisory"
  event_type: string; // "CVE", "advisory", "threat-intel"
  payload: object; // Raw event JSON
  received_at: Date;
  processed: boolean; // false initially, true after Pattern_Matcher runs
}
```

**Configuration:**

```typescript
// Environment variable: AUTOMATION_FEEDS_CONFIG (JSON string)
interface FeedConfig {
  type: 'RSS' | 'REST' | 'WEBHOOK';
  url: string;
  poll_interval_minutes?: number; // Default 5
  auth_header?: string; // Optional Bearer token
}

// Example:
// AUTOMATION_FEEDS_CONFIG='[{"type":"RSS","url":"https://nvd.nist.gov/feeds/xml/cve/misc/nvd-rss.xml"}]'
```

**Error Handling:**

- Feed unreachable > 15min: Log warning, continue polling
- Invalid feed data: Log error, skip event, continue
- Database insert failure: Log error with event payload for manual recovery

**Performance Targets:**

- Webhook processing: < 2 seconds from receipt to DB insert
- Memory usage: < 512MB sustained
- CPU usage: < 10% on 2-core server

---

### 2. Pattern_Matcher

**Responsibility:** Evaluate incoming security events against user-defined automation rules.

**Implementation Location:** `server/services/automation/patternMatcher.ts`

**Key Functions:**

```typescript
interface PatternMatcher {
  // Main evaluation function (called after security_event INSERT)
  evaluateEvent(eventId: string): Promise<MatchResult[]>;

  // Rule condition evaluation
  matchesCondition(event: SecurityEvent, condition: RuleCondition): boolean;

  // Multi-rule handling
  executeMatchedRules(matches: MatchResult[]): Promise<void>;
}

interface AutomationRule {
  id: string; // UUID
  user_id: string; // FK to auth.users
  name: string;
  active: boolean;
  conditions: RuleCondition[];
  actions: RuleAction[];
  created_at: Date;
  version: number;
}

interface RuleCondition {
  field: 'source' | 'event_type' | 'severity' | 'affected_software';
  operator: 'equals' | 'contains' | 'regex' | 'gte' | 'lte';
  value: string | number;
}

interface RuleAction {
  type: 'block_app' | 'enable_filter' | 'set_time_limit' | 'trigger_alert';
  target_devices: 'all' | 'children_only' | 'device_type[]';
  parameters: Record<string, any>; // Action-specific params
}

interface MatchResult {
  rule_id: string;
  event_id: string;
  matched_at: Date;
  actions: RuleAction[];
}
```

**Evaluation Algorithm:**

```typescript
async function evaluateEvent(eventId: string): Promise<MatchResult[]> {
  const event = await db.query('SELECT * FROM security_events WHERE id = $1', [eventId]);
  const rules = await db.query(
    'SELECT * FROM automation_rules WHERE active = true ORDER BY created_at ASC'
  );

  const matches: MatchResult[] = [];

  for (const rule of rules) {
    const allConditionsMet = rule.conditions.every((condition) =>
      matchesCondition(event, condition)
    );

    if (allConditionsMet) {
      matches.push({
        rule_id: rule.id,
        event_id: eventId,
        matched_at: new Date(),
        actions: rule.actions,
      });
    }
  }

  // Execute all matched rules in order
  for (const match of matches) {
    await automationEngine.execute(match);
  }

  // Mark event as processed
  await db.query('UPDATE security_events SET processed = true WHERE id = $1', [eventId]);

  return matches;
}

function matchesCondition(event: SecurityEvent, condition: RuleCondition): boolean {
  const fieldValue = extractField(event, condition.field);

  switch (condition.operator) {
    case 'equals':
      return fieldValue === condition.value;
    case 'contains':
      return String(fieldValue).includes(String(condition.value));
    case 'regex':
      return new RegExp(condition.value as string).test(String(fieldValue));
    case 'gte':
      return Number(fieldValue) >= Number(condition.value);
    case 'lte':
      return Number(fieldValue) <= Number(condition.value);
    default:
      return false;
  }
}
```

**Performance Targets:**

- Single event evaluation: < 3 seconds for all active rules
- 100 rules vs 1 event: < 500ms
- Throughput: 500 rule evaluations/second sustained

**Error Handling:**

- Invalid regex in rule: Log error, skip rule, continue with remaining rules
- Database query timeout: Log error, mark event as unprocessed for retry
- Rule evaluation exception: Log stack trace, skip rule, continue

---

### 3. Automation_Engine

**Responsibility:** Execute policy changes on affected devices based on matched rules.

**Implementation Location:** `server/services/automation/automationEngine.ts`

**Key Functions:**

```typescript
interface AutomationEngine {
  // Main execution function
  execute(match: MatchResult): Promise<ExecutionResult>;

  // Device selection
  selectAffectedDevices(userId: string, targetSpec: string): Promise<Device[]>;

  // Policy update
  updateDevicePolicy(deviceId: string, action: RuleAction): Promise<PolicyDiff>;

  // Offline device queueing
  queuePolicyChange(deviceId: string, action: RuleAction): Promise<void>;

  // Policy validation
  validatePolicy(metadata: DeviceMetadata): boolean;
}

interface Device {
  id: string; // UUID
  device_id: string; // Agent identifier
  user_id: string;
  device_type: 'phone' | 'tablet' | 'computer' | 'smart_tv' | 'console';
  metadata: DeviceMetadata;
  updated_at: Date;
}

interface DeviceMetadata {
  blocked_apps?: string[]; // ["chrome.exe", "tiktok.apk"]
  content_filter_level?: number; // 0-5
  time_limits?: Record<string, number>; // {"weekday": 120, "weekend": 180} minutes
  alerts?: Alert[];
}

interface PolicyDiff {
  device_id: string;
  before: DeviceMetadata;
  after: DeviceMetadata;
  changed_fields: string[];
}

interface ExecutionResult {
  execution_id: string; // Unique UUID for idempotency
  rule_id: string;
  event_id: string;
  devices_affected: number;
  policy_diffs: PolicyDiff[];
  success: boolean;
  error?: string;
}
```

**Policy Update Implementation:**

```typescript
async function updateDevicePolicy(deviceId: string, action: RuleAction): Promise<PolicyDiff> {
  // Acquire PostgreSQL advisory lock to prevent concurrent modifications
  await db.query('SELECT pg_advisory_lock($1)', [hashString(deviceId)]);

  try {
    const device = await db.query('SELECT * FROM devices_unified WHERE device_id = $1 FOR UPDATE', [
      deviceId,
    ]);
    const before = { ...device.metadata };

    // Apply action to metadata
    const after = applyAction(device.metadata, action);

    // Validate updated policy against Zod schema
    const validation = DeviceMetadataSchema.safeParse(after);
    if (!validation.success) {
      throw new Error(`Policy validation failed: ${validation.error.message}`);
    }

    // Check if device is online (heartbeat within last 5 minutes)
    const isOnline = Date.now() - device.last_heartbeat.getTime() < 300000;

    if (isOnline) {
      // Update immediately
      await db.query(
        'UPDATE devices_unified SET metadata = $1, updated_at = NOW() WHERE device_id = $2',
        [JSON.stringify(after), deviceId]
      );
    } else {
      // Queue in Redis for delivery on next heartbeat
      await redis.lpush(`policy_queue:${deviceId}`, JSON.stringify(action));
      await redis.expire(`policy_queue:${deviceId}`, 604800); // 7 days TTL
    }

    return {
      device_id: deviceId,
      before,
      after,
      changed_fields: Object.keys(after).filter((k) => !deepEqual(before[k], after[k])),
    };
  } finally {
    // Release advisory lock
    await db.query('SELECT pg_advisory_unlock($1)', [hashString(deviceId)]);
  }
}

function applyAction(metadata: DeviceMetadata, action: RuleAction): DeviceMetadata {
  const updated = { ...metadata };

  switch (action.type) {
    case 'block_app':
      updated.blocked_apps = [...(updated.blocked_apps || []), action.parameters.app_name];
      break;
    case 'enable_filter':
      updated.content_filter_level = Math.max(
        updated.content_filter_level || 0,
        action.parameters.level
      );
      break;
    case 'set_time_limit':
      updated.time_limits = {
        ...updated.time_limits,
        [action.parameters.day_type]: action.parameters.minutes,
      };
      break;
    case 'trigger_alert':
      updated.alerts = [
        ...(updated.alerts || []),
        {
          message: action.parameters.message,
          severity: action.parameters.severity,
          created_at: new Date(),
        },
      ];
      break;
  }

  return updated;
}
```

**Batch Performance Optimization:**

For bulk updates (e.g., 50 devices), use connection pooling and parallel execution:

```typescript
async function executeBatch(match: MatchResult): Promise<ExecutionResult> {
  const devices = await selectAffectedDevices(match.user_id, match.actions[0].target_devices);

  // Limit concurrency to prevent database connection exhaustion
  const BATCH_SIZE = 10;
  const diffs: PolicyDiff[] = [];

  for (let i = 0; i < devices.length; i += BATCH_SIZE) {
    const batch = devices.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((device) => updateDevicePolicy(device.device_id, match.actions[0]))
    );
    diffs.push(...results);
  }

  return {
    execution_id: uuidv4(),
    rule_id: match.rule_id,
    event_id: match.event_id,
    devices_affected: diffs.length,
    policy_diffs: diffs,
    success: true,
  };
}
```

**Performance Targets:**

- Single device update: < 200ms
- 50 device batch: < 10 seconds
- Validation overhead: < 10ms per policy

---

### 4. Audit_Logger

**Responsibility:** Record all automation executions with complete audit trail.

**Implementation Location:** `server/services/automation/auditLogger.ts`

**Key Functions:**

```typescript
interface AuditLogger {
  // Log successful execution
  logExecution(result: ExecutionResult): Promise<void>;

  // Log failed execution
  logFailure(match: MatchResult, error: Error): Promise<void>;

  // Query audit history
  queryAuditLog(userId: string, filters: AuditFilters): Promise<AuditEntry[]>;
}

interface AuditEntry {
  id: string; // UUID
  execution_id: string; // For idempotency tracking
  user_id: string; // FK to auth.users
  rule_id: string; // FK to automation_rules
  event_id: string; // FK to security_events
  device_ids: string[]; // Array of affected device_ids
  action_taken: string; // Human-readable summary
  policy_diff: PolicyDiff[]; // Complete before/after state
  success: boolean;
  error_message?: string;
  stack_trace?: string;
  executed_at: Date;
}
```

**Implementation:**

```typescript
async function logExecution(result: ExecutionResult): Promise<void> {
  const startTime = Date.now();

  const entry: AuditEntry = {
    id: uuidv4(),
    execution_id: result.execution_id,
    user_id: await getUserIdFromRule(result.rule_id),
    rule_id: result.rule_id,
    event_id: result.event_id,
    device_ids: result.policy_diffs.map((d) => d.device_id),
    action_taken: summarizeAction(result),
    policy_diff: result.policy_diffs,
    success: result.success,
    error_message: result.error,
    executed_at: new Date(),
  };

  await db.query(
    `
    INSERT INTO automation_audit 
    (id, execution_id, user_id, rule_id, event_id, device_ids, action_taken, policy_diff, success, error_message, executed_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
  `,
    [
      entry.id,
      entry.execution_id,
      entry.user_id,
      entry.rule_id,
      entry.event_id,
      entry.device_ids,
      entry.action_taken,
      JSON.stringify(entry.policy_diff),
      entry.success,
      entry.error_message,
      entry.executed_at,
    ]
  );

  const duration = Date.now() - startTime;
  if (duration > 100) {
    logger.warn(`Audit log write exceeded 100ms: ${duration}ms`);
  }
}

async function logFailure(match: MatchResult, error: Error): Promise<void> {
  await logExecution({
    execution_id: uuidv4(),
    rule_id: match.rule_id,
    event_id: match.event_id,
    devices_affected: 0,
    policy_diffs: [],
    success: false,
    error: error.message,
  });

  logger.error('Automation execution failed', {
    rule_id: match.rule_id,
    event_id: match.event_id,
    error: error.message,
    stack: error.stack,
  });
}
```

**Data Retention:**

- Active logs: 365 days in `automation_audit` table
- Archived logs: After 365 days, move to `automation_audit_archive` (cold storage)
- Retention policy enforced via PostgreSQL scheduled job (pg_cron)

**Performance Targets:**

- Log write: < 100ms
- Query with filters: < 200ms (with indexes)

---

### 5. Training_Module

**Responsibility:** Provide API for creating, testing, and managing automation rules.

**Implementation Location:** `server/routes/automation/rules.ts`

**API Endpoints:**

```typescript
// Create new rule
POST /automation/rules
Body: {
  name: string;
  conditions: RuleCondition[];
  actions: RuleAction[];
  active: boolean; // Default false for testing
}
Response: { rule_id: string; version: number; }

// Update existing rule
PATCH /automation/rules/:ruleId
Body: Partial<AutomationRule>
Response: { rule_id: string; version: number; }

// Simulate rule execution (dry-run)
POST /automation/simulate
Body: {
  rule_id: string;
  test_event: SecurityEvent; // User-provided test payload
}
Response: {
  matched: boolean;
  affected_devices: number;
  device_ids: string[];
  proposed_changes: PolicyDiff[];
}

// Activate/deactivate rule
PATCH /automation/rules/:ruleId/status
Body: { active: boolean; }
Response: { success: boolean; }

// List user's rules
GET /automation/rules
Query: ?active=true&page=1&limit=20
Response: {
  rules: AutomationRule[];
  total: number;
  page: number;
}

// Delete rule (soft delete - preserves audit history)
DELETE /automation/rules/:ruleId
Response: { success: boolean; }
```

**Rule Validation Schema:**

```typescript
import { z } from 'zod';

const RuleConditionSchema = z.object({
  field: z.enum(['source', 'event_type', 'severity', 'affected_software']),
  operator: z.enum(['equals', 'contains', 'regex', 'gte', 'lte']),
  value: z.union([z.string(), z.number()]),
});

const RuleActionSchema = z.object({
  type: z.enum(['block_app', 'enable_filter', 'set_time_limit', 'trigger_alert']),
  target_devices: z.union([
    z.literal('all'),
    z.literal('children_only'),
    z.array(z.enum(['phone', 'tablet', 'computer', 'smart_tv', 'console'])),
  ]),
  parameters: z.record(z.any()),
});

const AutomationRuleSchema = z.object({
  name: z.string().min(3).max(100),
  conditions: z.array(RuleConditionSchema).min(1).max(10),
  actions: z.array(RuleActionSchema).min(1).max(5),
  active: z.boolean().default(false),
});

// Validation example
app.post('/automation/rules', authenticateJWT, async (req, res) => {
  const validation = AutomationRuleSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      error: 'Invalid rule definition',
      details: validation.error.errors,
    });
  }

  const rule = validation.data;
  const userId = req.user.id; // From JWT

  // Store with versioning
  const result = await db.query(
    `
    INSERT INTO automation_rules (id, user_id, name, conditions, actions, active, version, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, 1, NOW())
    RETURNING id, version
  `,
    [
      uuidv4(),
      userId,
      rule.name,
      JSON.stringify(rule.conditions),
      JSON.stringify(rule.actions),
      rule.active,
    ]
  );

  res.json({ rule_id: result.rows[0].id, version: result.rows[0].version });
});
```

**Simulation Implementation:**

```typescript
async function simulateRule(
  ruleId: string,
  testEvent: SecurityEvent,
  userId: string
): Promise<SimulationResult> {
  // Load rule (verify ownership)
  const rule = await db.query('SELECT * FROM automation_rules WHERE id = $1 AND user_id = $2', [
    ruleId,
    userId,
  ]);
  if (!rule.rows.length) {
    throw new Error('Rule not found or unauthorized');
  }

  // Evaluate conditions without affecting production
  const matched = rule.conditions.every((condition) =>
    patternMatcher.matchesCondition(testEvent, condition)
  );

  if (!matched) {
    return { matched: false, affected_devices: 0, device_ids: [], proposed_changes: [] };
  }

  // Select devices (read-only query)
  const devices = await automationEngine.selectAffectedDevices(
    userId,
    rule.actions[0].target_devices
  );

  // Generate proposed changes WITHOUT persisting
  const proposedChanges: PolicyDiff[] = devices.map((device) => {
    const before = device.metadata;
    const after = applyAction(device.metadata, rule.actions[0]);
    return {
      device_id: device.device_id,
      before,
      after,
      changed_fields: Object.keys(after).filter((k) => !deepEqual(before[k], after[k])),
    };
  });

  return {
    matched: true,
    affected_devices: devices.length,
    device_ids: devices.map((d) => d.device_id),
    proposed_changes: proposedChanges,
  };
}
```

---

### 6. Dashboard_Service

**Responsibility:** Expose automation metrics and audit logs to parent dashboard UI.

**Implementation Location:** `server/routes/automation/dashboard.ts`

**API Endpoints:**

```typescript
// Get automation statistics
GET /automation/stats
Response: {
  total_events_processed: number;
  total_rules_triggered: number;
  total_devices_updated: number;
  last_24h_activity: {
    events: number;
    rules_triggered: number;
    devices_updated: number;
  };
  cache_timestamp: Date;
}

// Get recent automation executions
GET /automation/recent
Query: ?page=1&limit=20
Response: {
  executions: AuditEntry[];
  total: number;
  page: number;
}

// Get detailed audit entry
GET /automation/audit/:executionId
Response: AuditEntry & {
  event_payload: SecurityEvent;
  rule_definition: AutomationRule;
}
```

**Redis Caching Strategy:**

```typescript
async function getStats(userId: string): Promise<AutomationStats> {
  const cacheKey = `automation:stats:${userId}`;
  const cached = await redis.get(cacheKey);

  if (cached) {
    return JSON.parse(cached);
  }

  // Cache miss - compute from database
  const stats = await computeStats(userId);

  // Cache for 60 seconds
  await redis.setex(cacheKey, 60, JSON.stringify(stats));

  return stats;
}

async function computeStats(userId: string): Promise<AutomationStats> {
  const [events, triggers, devices] = await Promise.all([
    db.query('SELECT COUNT(*) FROM security_events WHERE processed = true'),
    db.query('SELECT COUNT(*) FROM automation_audit WHERE user_id = $1', [userId]),
    db.query(
      `
      SELECT COUNT(DISTINCT unnest(device_ids)) 
      FROM automation_audit 
      WHERE user_id = $1
    `,
      [userId]
    ),
  ]);

  const last24h = await db.query(
    `
    SELECT 
      COUNT(*) as total_triggers,
      COUNT(DISTINCT unnest(device_ids)) as devices_updated
    FROM automation_audit
    WHERE user_id = $1 AND executed_at > NOW() - INTERVAL '24 hours'
  `,
    [userId]
  );

  return {
    total_events_processed: parseInt(events.rows[0].count),
    total_rules_triggered: parseInt(triggers.rows[0].count),
    total_devices_updated: parseInt(devices.rows[0].count),
    last_24h_activity: {
      events: 0, // Not user-specific
      rules_triggered: parseInt(last24h.rows[0].total_triggers),
      devices_updated: parseInt(last24h.rows[0].devices_updated),
    },
    cache_timestamp: new Date(),
  };
}
```

**Performance Targets:**

- Stats query with cache hit: < 10ms
- Stats query with cache miss: < 200ms
- Recent executions query: < 200ms (paginated)

---

## Database Schema

### New Tables

```sql
-- Security events from external feeds
CREATE TABLE security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL, -- "NVD", "CERT", "GitHub-Advisory"
  source_identifier TEXT NOT NULL, -- External event ID for deduplication
  event_type TEXT NOT NULL, -- "CVE", "advisory", "threat-intel"
  payload JSONB NOT NULL, -- Raw event data
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed BOOLEAN NOT NULL DEFAULT false,
  processed_at TIMESTAMPTZ,
  CONSTRAINT unique_event UNIQUE(source, source_identifier, received_at)
);

CREATE INDEX idx_security_events_processed ON security_events(processed, received_at) WHERE NOT processed;
CREATE INDEX idx_security_events_dedup ON security_events(source, source_identifier, received_at);

-- User-defined automation rules
CREATE TABLE automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  conditions JSONB NOT NULL, -- RuleCondition[]
  actions JSONB NOT NULL, -- RuleAction[]
  active BOOLEAN NOT NULL DEFAULT false,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ -- Soft delete for audit preservation
);

CREATE INDEX idx_automation_rules_active_user ON automation_rules(user_id, active) WHERE deleted_at IS NULL;
CREATE INDEX idx_automation_rules_created ON automation_rules(created_at) WHERE active = true;

-- Automation execution audit log
CREATE TABLE automation_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id UUID NOT NULL UNIQUE, -- For idempotency
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rule_id UUID NOT NULL REFERENCES automation_rules(id),
  event_id UUID NOT NULL REFERENCES security_events(id),
  device_ids TEXT[] NOT NULL, -- Array of device_id strings
  action_taken TEXT NOT NULL, -- Human-readable summary
  policy_diff JSONB NOT NULL, -- PolicyDiff[]
  success BOOLEAN NOT NULL,
  error_message TEXT,
  stack_trace TEXT,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_automation_audit_user_time ON automation_audit(user_id, executed_at DESC);
CREATE INDEX idx_automation_audit_execution_id ON automation_audit(execution_id);
CREATE INDEX idx_automation_audit_rule ON automation_audit(rule_id);

-- Archived audit logs (cold storage, >365 days)
CREATE TABLE automation_audit_archive (
  LIKE automation_audit INCLUDING ALL
);
```

### Row-Level Security (RLS) Policies

```sql
-- automation_rules: Users see only their own rules
ALTER TABLE automation_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY automation_rules_user_isolation ON automation_rules
  FOR ALL
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- automation_audit: Users see only their own audit logs
ALTER TABLE automation_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY automation_audit_user_isolation ON automation_audit
  FOR SELECT
  USING (user_id = auth.uid());

-- security_events: No RLS (internal service access only, not exposed to frontend)
-- automation_audit_archive: Same policy as automation_audit
ALTER TABLE automation_audit_archive ENABLE ROW LEVEL SECURITY;

CREATE POLICY automation_audit_archive_user_isolation ON automation_audit_archive
  FOR SELECT
  USING (user_id = auth.uid());
```

### Migration Scripts

**Migration:** `supabase/migrations/20260109000000_intelligent_automation_system.sql`

```sql
-- Create tables
\i create_security_events.sql
\i create_automation_rules.sql
\i create_automation_audit.sql

-- Enable RLS
\i enable_rls_policies.sql

-- Create indexes
\i create_performance_indexes.sql

-- Schedule archive job (pg_cron)
SELECT cron.schedule(
  'archive-old-audit-logs',
  '0 2 * * *', -- Daily at 2 AM
  $$
    INSERT INTO automation_audit_archive
    SELECT * FROM automation_audit
    WHERE executed_at < NOW() - INTERVAL '365 days';

    DELETE FROM automation_audit
    WHERE executed_at < NOW() - INTERVAL '365 days';
  $$
);
```

**Rollback Migration:** `supabase/migrations/20260109000000_intelligent_automation_system_rollback.sql`

```sql
-- Drop cron job
SELECT cron.unschedule('archive-old-audit-logs');

-- Drop tables (cascade deletes dependent objects)
DROP TABLE IF EXISTS automation_audit_archive CASCADE;
DROP TABLE IF EXISTS automation_audit CASCADE;
DROP TABLE IF EXISTS automation_rules CASCADE;
DROP TABLE IF EXISTS security_events CASCADE;
```

---

## API Routes

### Authentication Middleware

All automation endpoints require valid Supabase Auth JWT:

```typescript
import { authenticateJWT } from '../middleware/auth';

router.use('/automation/*', authenticateJWT);
```

### Route Mounting

```typescript
// server/index.ts
import automationRoutes from './routes/automation';

app.use('/automation', authenticateJWT, automationRoutes);
```

### Endpoint Summary

| Method | Path                    | Purpose                    | Auth Required              |
| ------ | ----------------------- | -------------------------- | -------------------------- |
| POST   | `/automation/rules`     | Create new automation rule | Yes (JWT)                  |
| GET    | `/automation/rules`     | List user's rules          | Yes (JWT)                  |
| GET    | `/automation/rules/:id` | Get rule details           | Yes (JWT + ownership)      |
| PATCH  | `/automation/rules/:id` | Update rule                | Yes (JWT + ownership)      |
| DELETE | `/automation/rules/:id` | Soft delete rule           | Yes (JWT + ownership)      |
| POST   | `/automation/simulate`  | Dry-run rule execution     | Yes (JWT)                  |
| GET    | `/automation/stats`     | Get automation stats       | Yes (JWT)                  |
| GET    | `/automation/recent`    | Get recent executions      | Yes (JWT)                  |
| GET    | `/automation/audit/:id` | Get audit detail           | Yes (JWT + ownership)      |
| POST   | `/automation/webhook`   | Receive external webhook   | **No** (validated by HMAC) |
| GET    | `/automation/health`    | Health check               | No                         |

### Error Response Format

```typescript
interface ErrorResponse {
  error: string; // Human-readable message
  code: string; // Machine-readable error code
  details?: any; // Optional validation errors or stack trace
  request_id: string; // For distributed tracing
}

// Example
{
  "error": "Rule validation failed",
  "code": "VALIDATION_ERROR",
  "details": [
    { "field": "conditions[0].value", "message": "Invalid regex pattern" }
  ],
  "request_id": "req_abc123xyz"
}
```

---

## Integration Points

### 1. Integration with Device Agent (Python)

**Existing Heartbeat Endpoint:** `POST /devices/heartbeat`

**Current Behavior:**

```python
# device-agent/main.py
def send_heartbeat():
    response = requests.post(
        f"{API_URL}/devices/heartbeat",
        headers={"Authorization": f"Bearer {device_jwt}"},
        json={
            "device_id": DEVICE_ID,
            "status": "online",
            "telemetry": collect_telemetry()
        }
    )
    return response.json()
```

**Enhanced Behavior (with IAS integration):**

```typescript
// server/routes/devices.ts
app.post('/devices/heartbeat', authenticateDeviceJWT, async (req, res) => {
  const { device_id } = req.body;

  // Update last_heartbeat timestamp
  await db.query('UPDATE devices_unified SET last_heartbeat = NOW() WHERE device_id = $1', [
    device_id,
  ]);

  // Check for queued policy changes in Redis
  const queueKey = `policy_queue:${device_id}`;
  const queuedActions = await redis.lrange(queueKey, 0, -1);

  if (queuedActions.length > 0) {
    // Load current metadata
    const device = await db.query('SELECT metadata FROM devices_unified WHERE device_id = $1', [
      device_id,
    ]);
    let updatedMetadata = device.rows[0].metadata;

    // Apply all queued actions
    for (const actionJson of queuedActions) {
      const action = JSON.parse(actionJson);
      updatedMetadata = applyAction(updatedMetadata, action);
    }

    // Persist updated metadata
    await db.query('UPDATE devices_unified SET metadata = $1 WHERE device_id = $2', [
      JSON.stringify(updatedMetadata),
      device_id,
    ]);

    // Clear queue
    await redis.del(queueKey);

    // Return updated policy in response
    return res.json({
      status: 'ok',
      policy_updated: true,
      metadata: updatedMetadata,
    });
  }

  res.json({ status: 'ok', policy_updated: false });
});
```

**Device Agent Update:**

```python
# device-agent/main.py
def send_heartbeat():
    response = requests.post(
        f"{API_URL}/devices/heartbeat",
        headers={"Authorization": f"Bearer {device_jwt}"},
        json={
            "device_id": DEVICE_ID,
            "status": "online",
            "telemetry": collect_telemetry()
        }
    )

    data = response.json()

    # Check for policy updates from IAS
    if data.get('policy_updated'):
        apply_policy_changes(data['metadata'])
        logger.info(f"Applied automation policy update: {data['metadata']}")

    return data

def apply_policy_changes(metadata):
    # Block apps
    if 'blocked_apps' in metadata:
        for app in metadata['blocked_apps']:
            block_application(app)

    # Apply content filter
    if 'content_filter_level' in metadata:
        set_content_filter(metadata['content_filter_level'])

    # Enforce time limits
    if 'time_limits' in metadata:
        configure_time_limits(metadata['time_limits'])
```

---

### 2. Integration with Existing Redis

**Redis Keys Used by IAS:**

```
policy_queue:{device_id}    - List of queued RuleAction JSON strings (TTL: 7 days)
automation:stats:{user_id}  - Cached stats JSON (TTL: 60 seconds)
event:dedup:{source}:{source_id}  - Deduplication marker (TTL: 24 hours)
```

**Redis Client Initialization:**

```typescript
// server/services/redis.ts (existing)
import Redis from 'ioredis';

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

redis.on('error', (err) => {
  logger.error('Redis connection error', { error: err.message });
});

export default redis;
```

**Graceful Degradation (if Redis unavailable):**

```typescript
async function queuePolicyChange(deviceId: string, action: RuleAction): Promise<void> {
  try {
    await redis.lpush(`policy_queue:${deviceId}`, JSON.stringify(action));
    await redis.expire(`policy_queue:${deviceId}`, 604800);
  } catch (error) {
    logger.warn('Redis unavailable, falling back to synchronous policy update', {
      device_id: deviceId,
      error: error.message,
    });

    // Fallback: Mark device for immediate update on next heartbeat via DB flag
    await db.query(
      `
      UPDATE devices_unified 
      SET metadata = jsonb_set(metadata, '{pending_update}', 'true'::jsonb)
      WHERE device_id = $1
    `,
      [deviceId]
    );
  }
}
```

---

### 3. Integration with Supabase Auth

**JWT Validation Middleware (existing):**

```typescript
// server/middleware/auth.ts
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

export async function authenticateJWT(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }

  const token = authHeader.substring(7);

  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    req.user = { id: user.id, email: user.email };
    next();
  } catch (error) {
    logger.error('JWT validation error', { error: error.message });
    res.status(500).json({ error: 'Authentication service unavailable' });
  }
}
```

**Device JWT Validation (existing):**

```typescript
// server/middleware/deviceAuth.ts
import jwt from 'jsonwebtoken';

export async function authenticateDeviceJWT(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing device token' });
  }

  const token = authHeader.substring(7);

  try {
    const payload = jwt.verify(token, process.env.DEVICE_JWT_SECRET!) as {
      device_id: string;
      user_id: string;
    };

    req.device = payload;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid device token' });
  }
}
```

---

### 4. Webhook Security (HMAC Validation)

For external webhook providers (e.g., GitHub Security Advisories):

```typescript
// server/routes/automation/webhook.ts
import crypto from 'crypto';

app.post('/automation/webhook', async (req, res) => {
  const signature = req.headers['x-hub-signature-256'] as string;
  const payload = JSON.stringify(req.body);

  // Validate HMAC signature (if provider supports it)
  if (signature) {
    const expectedSignature =
      'sha256=' +
      crypto.createHmac('sha256', process.env.WEBHOOK_SECRET!).update(payload).digest('hex');

    if (signature !== expectedSignature) {
      logger.warn('Webhook signature validation failed', {
        received_signature: signature,
        expected_signature: expectedSignature,
      });
      return res.status(401).json({ error: 'Invalid signature' });
    }
  }

  // Process webhook
  await eventCollector.handleWebhook(req, res);
});
```

---

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

### Property 1: Webhook Processing Latency

_For any_ valid webhook notification received by Event_Collector, the processing from receipt to database insertion SHALL complete within 2 seconds.

**Validates: Requirements 1.2**

---

### Property 2: Event Storage Completeness

_For any_ security event generated by external feeds, when stored in the security_events table, the entry SHALL contain all required columns (id, source, event_type, payload, received_at, processed) with non-null values.

**Validates: Requirements 1.5**

---

### Property 3: Event Deduplication

_For any_ security event with a given source identifier, if the same event is received twice within a 24-hour window, only one entry SHALL be stored in the security_events table.

**Validates: Requirements 1.6**

---

### Property 4: Rule Evaluation Timeliness

_For any_ security event stored in the security_events table, the Pattern_Matcher SHALL complete evaluation of all active automation rules within 3 seconds of the event's insertion.

**Validates: Requirements 2.1**

---

### Property 5: Multi-Rule Execution Order

_For any_ security event that matches multiple automation rules, the Pattern_Matcher SHALL execute all matching rules in ascending order of their creation timestamps.

**Validates: Requirements 2.3**

---

### Property 6: Pattern Matching Performance

_For any_ set of 100 automation rules and any single security event, the Pattern_Matcher SHALL complete evaluation of all rules against that event in under 500 milliseconds.

**Validates: Requirements 2.6**

---

### Property 7: Device Selection Correctness

_For any_ automation rule with a defined scope (user_id, device_type), when the rule triggers, the Automation_Engine SHALL identify and return only devices that match ALL scope criteria specified in the rule.

**Validates: Requirements 3.1**

---

### Property 8: Offline Device Queueing

_For any_ policy update targeting an offline device (last_heartbeat > 5 minutes ago), the Automation_Engine SHALL queue the policy change in Redis with a 7-day TTL instead of immediately updating the database.

**Validates: Requirements 3.4**

---

### Property 9: Queued Policy Delivery

_For any_ device with queued policy changes in Redis, when the device sends a heartbeat, the Automation_Engine SHALL deliver all queued changes and return the updated metadata in the response within 2 seconds.

**Validates: Requirements 3.5**

---

### Property 10: Policy Validation Enforcement

_For any_ policy change applied by the Automation_Engine, the updated DeviceMetadata JSONB SHALL be validated against the Zod schema before being persisted to the database, and invalid updates SHALL be rejected.

**Validates: Requirements 3.6**

---

### Property 11: Batch Update Performance

_For any_ automation execution affecting up to 50 devices, the Automation_Engine SHALL complete all policy updates (including database writes) in under 10 seconds.

**Validates: Requirements 3.7**

---

### Property 12: Rule Syntax Validation

_For any_ rule definition submitted via the Training_Module API, the rule SHALL be validated against the Zod schema before storage, and invalid rules SHALL be rejected with a 400 status code and detailed error information.

**Validates: Requirements 4.2**

---

### Property 13: Rule Ownership Enforcement (RLS)

_For any_ automation rule stored in the automation_rules table, when queried by a user, the PostgreSQL RLS policy SHALL ensure only rules where user_id matches the authenticated user's ID are returned.

**Validates: Requirements 4.3**

---

### Property 14: Simulation Non-Interference

_For any_ rule simulation request from an Admin_User, the Training_Module SHALL compute proposed policy changes without modifying any live device metadata in the devices_unified table.

**Validates: Requirements 4.4**

---

### Property 15: Simulation Output Completeness

_For any_ successful rule simulation, the response SHALL include all of: matched rules list, affected device count, device IDs array, and proposed policy changes (PolicyDiff objects).

**Validates: Requirements 4.5**

---

### Property 16: Deactivated Rule Exclusion

_For any_ automation rule with active=false, the Pattern_Matcher SHALL exclude it from evaluation against new security events, while the Audit_Logger SHALL preserve all historical execution logs for that rule.

**Validates: Requirements 4.6**

---

### Property 17: Audit Entry Completeness

_For any_ automation rule execution (successful or failed), the Audit_Logger SHALL create an entry in the automation_audit table containing all required fields: rule_id, event_id, device_ids, action_taken, policy_diff, success, executed_at.

**Validates: Requirements 5.1**

---

### Property 18: Policy Diff Capture

_For any_ device policy update performed by the Automation_Engine, the Audit_Logger SHALL capture the complete before and after state of the DeviceMetadata in the policy_diff JSONB column.

**Validates: Requirements 5.2**

---

### Property 19: Error Audit Logging

_For any_ automation action that fails with an exception, the Audit_Logger SHALL record an audit entry with success=false, error_message containing the exception message, and stack_trace containing the full error stack.

**Validates: Requirements 5.4**

---

### Property 20: Audit User Tagging

_For any_ audit entry created by the Audit_Logger, the entry SHALL include the user_id field populated with the owner of the triggered automation rule, enabling RLS filtering.

**Validates: Requirements 5.5**

---

### Property 21: Audit Write Performance

_For any_ audit log write operation, the Audit_Logger SHALL complete the database INSERT within 100 milliseconds, and SHALL log a warning if this threshold is exceeded.

**Validates: Requirements 5.6**

---

### Property 22: Concurrent Update Protection

_For any_ two concurrent attempts to update the same device's policy, the Automation_Engine SHALL use PostgreSQL advisory locks to ensure only one update transaction proceeds at a time, preventing race conditions.

**Validates: Requirements 8.1**

---

### Property 23: Transaction Rollback on Failure

_For any_ policy update transaction that encounters an error, the Automation_Engine SHALL rollback all changes and log the error without attempting a retry, preserving data integrity.

**Validates: Requirements 8.2**

---

### Property 24: Execution ID Uniqueness

_For any_ two automation rule executions, each SHALL be assigned a unique execution_id (UUID), and no two executions SHALL share the same execution_id value.

**Validates: Requirements 8.3**

---

### Property 25: Duplicate Event Skipping

_For any_ duplicate security event detected via the deduplication mechanism, the IAS SHALL skip processing entirely and record a reference to the original execution_id in the audit log.

**Validates: Requirements 8.4**

---

### Property 26: Post-Update Validation

_For any_ device policy update committed to the database, the Automation_Engine SHALL immediately validate the persisted JSONB structure against the Zod DeviceMetadata schema to detect corruption.

**Validates: Requirements 8.5**

---

### Property 27: JWT Authentication Requirement

_For any_ API request to Training_Module endpoints (except /webhook and /health), the server SHALL require a valid Supabase Auth JWT in the Authorization header, and SHALL reject requests with 401 status if the JWT is missing or invalid.

**Validates: Requirements 9.1**

---

### Property 28: User ID Ownership Verification

_For any_ write operation (CREATE, UPDATE, DELETE) on an automation rule, the Training_Module SHALL verify that the user_id extracted from the JWT matches the user_id field in the rule record before allowing the operation.

**Validates: Requirements 9.2**

---

### Property 29: Dashboard RLS Enforcement

_For any_ query to the Dashboard_Service for audit logs, the PostgreSQL RLS policy SHALL ensure the authenticated user receives only automation_audit entries where the user_id field matches their JWT user_id.

**Validates: Requirements 9.3**

---

### Property 30: Input Validation Against Injection

_For any_ JSON input received by Training_Module or Automation_Engine endpoints, the input SHALL be validated against the corresponding Zod schema, and requests with invalid structure SHALL be rejected with 400 status, preventing injection attacks.

**Validates: Requirements 9.6**

---

### Property 31: Error Condition Logging

_For any_ error encountered by IAS components (Event_Collector feed fetch failure, Pattern_Matcher regex error, Automation_Engine policy update failure), the system SHALL log an error entry with context including component name, error type, error message, and relevant identifiers (feed URL, rule_id, device_id).

**Validates: Requirements 12.1, 12.2, 12.3**

---

## Sequence Diagrams (Text Format)

### Use Case 1: CVE Published → Auto-block Chrome

```
Actor: External CVE Feed (NVD RSS)
System: ByeBut IAS

1. [Every 5 minutes] Event_Collector polls NVD RSS feed
   GET https://nvd.nist.gov/feeds/xml/cve/misc/nvd-rss.xml

2. Event_Collector receives new CVE: CVE-2026-1234 (Chrome vulnerability, HIGH severity)

3. Event_Collector checks deduplication
   Redis.exists("event:dedup:NVD:CVE-2026-1234") → FALSE

4. Event_Collector stores event
   INSERT INTO security_events (id, source, source_identifier, event_type, payload, received_at, processed)
   VALUES ('evt_123', 'NVD', 'CVE-2026-1234', 'CVE', {...}, NOW(), false)

5. Event_Collector marks deduplication
   Redis.setex("event:dedup:NVD:CVE-2026-1234", 86400, "true")

6. [Database trigger] Pattern_Matcher receives event notification

7. Pattern_Matcher loads active rules for all users
   SELECT * FROM automation_rules WHERE active = true ORDER BY created_at ASC

8. Pattern_Matcher evaluates Rule #42: "IF source='NVD' AND severity='HIGH' AND affected_software CONTAINS 'Chrome' THEN block Chrome"
   - source='NVD' ✓
   - payload.severity='HIGH' ✓
   - payload.affected_software.includes('Chrome') ✓
   → Rule matches!

9. Pattern_Matcher triggers Automation_Engine
   automationEngine.execute({
     rule_id: 'rule_42',
     event_id: 'evt_123',
     actions: [{ type: 'block_app', target_devices: 'children_only', parameters: { app_name: 'chrome.exe' } }]
   })

10. Automation_Engine selects affected devices
    SELECT * FROM devices_unified
    WHERE user_id = 'user_abc' AND device_type IN ('phone', 'tablet')
    → Returns 3 devices: tablet_1, tablet_2, phone_1

11. Automation_Engine updates device policies (in parallel batches)
    For tablet_1:
      a. Acquire lock: SELECT pg_advisory_lock(hash('tablet_1'))
      b. Read current metadata: { blocked_apps: ['tiktok.apk'] }
      c. Apply action: { blocked_apps: ['tiktok.apk', 'chrome.exe'] }
      d. Validate with Zod: ✓
      e. Check online status: last_heartbeat = 3 minutes ago → ONLINE
      f. UPDATE devices_unified SET metadata = {...}, updated_at = NOW() WHERE device_id = 'tablet_1'
      g. Release lock: SELECT pg_advisory_unlock(hash('tablet_1'))

    (Repeat for tablet_2, phone_1)

12. Audit_Logger records execution
    INSERT INTO automation_audit (
      execution_id, user_id, rule_id, event_id, device_ids,
      action_taken, policy_diff, success, executed_at
    ) VALUES (
      'exec_xyz', 'user_abc', 'rule_42', 'evt_123', ['tablet_1', 'tablet_2', 'phone_1'],
      'Blocked chrome.exe on 3 devices',
      [{before: {...}, after: {...}, changed_fields: ['blocked_apps']}, ...],
      true, NOW()
    )

13. Pattern_Matcher marks event as processed
    UPDATE security_events SET processed = true, processed_at = NOW() WHERE id = 'evt_123'

14. [Later] Device tablet_1 sends heartbeat
    POST /devices/heartbeat
    Headers: { Authorization: 'Bearer <device_jwt>' }
    Body: { device_id: 'tablet_1', status: 'online', telemetry: {...} }

15. Backend checks Redis queue (empty in this case, policy already applied)
    Redis.lrange('policy_queue:tablet_1', 0, -1) → []

16. Backend responds with policy status
    Response: { status: 'ok', policy_updated: false }

17. Device agent reads updated metadata from periodic sync
    GET /devices/tablet_1 → { metadata: { blocked_apps: ['tiktok.apk', 'chrome.exe'] } }

18. Device agent applies block
    block_application('chrome.exe')
    → Chrome no longer launches on tablet_1
```

---

### Use Case 2: Admin Creates and Tests New Rule

```
Actor: Admin User (Parent)
System: ByeBut Frontend + Backend IAS

1. Admin navigates to dashboard automation section
   Frontend: GET /automation/rules
   Backend:
     a. Verify JWT from request headers
     b. Extract user_id from JWT: 'user_abc'
     c. Query: SELECT * FROM automation_rules WHERE user_id = 'user_abc' AND deleted_at IS NULL
     d. Response: { rules: [...], total: 5 }

2. Admin clicks "Create New Rule" button
   Frontend displays rule creation form

3. Admin fills form:
   - Name: "Block TikTok on CERT Advisories"
   - Condition: source='CERT' AND event_type='advisory' AND affected_software CONTAINS 'TikTok'
   - Action: enable_filter level=3 on all children_only devices
   - Active: false (for testing)

4. Admin clicks "Save Rule"
   Frontend: POST /automation/rules
   Headers: { Authorization: 'Bearer <user_jwt>' }
   Body: {
     name: "Block TikTok on CERT Advisories",
     conditions: [
       { field: "source", operator: "equals", value: "CERT" },
       { field: "event_type", operator: "equals", value: "advisory" },
       { field: "affected_software", operator: "contains", value: "TikTok" }
     ],
     actions: [
       { type: "enable_filter", target_devices: "children_only", parameters: { level: 3 } }
     ],
     active: false
   }

5. Backend validates request
   Training_Module:
     a. Authenticate JWT → user_id = 'user_abc'
     b. Validate rule with Zod:
        const result = AutomationRuleSchema.safeParse(req.body)
        → result.success = true
     c. INSERT INTO automation_rules (id, user_id, name, conditions, actions, active, version)
        VALUES ('rule_789', 'user_abc', 'Block TikTok...', [...], [...], false, 1)
     d. Response: { rule_id: 'rule_789', version: 1 }

6. Frontend shows success message: "Rule created (inactive)"

7. Admin clicks "Test Rule with Sample Event"
   Frontend displays test event form

8. Admin provides test event payload:
   {
     "source": "CERT",
     "event_type": "advisory",
     "payload": {
       "title": "TikTok Privacy Vulnerability",
       "affected_software": "TikTok",
       "severity": "MEDIUM"
     }
   }

9. Admin clicks "Run Simulation"
   Frontend: POST /automation/simulate
   Body: {
     rule_id: 'rule_789',
     test_event: { ... }
   }

10. Backend simulates rule execution
    Training_Module:
      a. Load rule: SELECT * FROM automation_rules WHERE id = 'rule_789' AND user_id = 'user_abc'
      b. Evaluate conditions against test_event:
         - source='CERT' ✓
         - event_type='advisory' ✓
         - payload.affected_software.includes('TikTok') ✓
         → All conditions met, rule matches!
      c. Select affected devices (read-only):
         SELECT * FROM devices_unified WHERE user_id = 'user_abc' AND device_type IN ('phone', 'tablet')
         → Returns: [tablet_1, phone_1]
      d. Generate proposed changes WITHOUT persisting:
         For tablet_1:
           before: { content_filter_level: 1 }
           after:  { content_filter_level: 3 }
         For phone_1:
           before: { content_filter_level: 2 }
           after:  { content_filter_level: 3 }
      e. Response: {
           matched: true,
           affected_devices: 2,
           device_ids: ['tablet_1', 'phone_1'],
           proposed_changes: [
             { device_id: 'tablet_1', before: {...}, after: {...}, changed_fields: ['content_filter_level'] },
             { device_id: 'phone_1', before: {...}, after: {...}, changed_fields: ['content_filter_level'] }
           ]
         }

11. Frontend displays simulation results:
    "✓ Rule matched test event
     2 devices would be affected: tablet_1, phone_1
     Changes:
       - tablet_1: content_filter_level 1 → 3
       - phone_1: content_filter_level 2 → 3"

12. Admin reviews results and decides to activate rule
    Admin clicks "Activate Rule"

13. Frontend: PATCH /automation/rules/rule_789
    Body: { active: true }

14. Backend activates rule
    Training_Module:
      a. Verify ownership: SELECT * FROM automation_rules WHERE id = 'rule_789' AND user_id = 'user_abc'
      b. UPDATE automation_rules SET active = true, updated_at = NOW() WHERE id = 'rule_789'
      c. Response: { success: true }

15. Frontend shows success message: "Rule activated and monitoring events"

16. [Future] When a real CERT advisory about TikTok arrives:
    → Event_Collector stores event
    → Pattern_Matcher evaluates rule_789
    → Rule matches → Automation_Engine applies content_filter_level=3 to devices
    → Audit_Logger records execution
```

---

## Technical Decisions & Justifications

### Decision 1: No LLM Dependency

**Rationale:** LLMs introduce unpredictable latency, API costs, and potential service outages. For a security-critical system, deterministic rule evaluation using regex and exact matching provides:

- Predictable performance (< 3s evaluation guarantee)
- Zero external API dependencies
- Transparent debugging (inspect exact match logic)
- Compliance-friendly audit trail (no "black box" decisions)

**Trade-off:** Users must define explicit rules rather than using natural language queries. This is acceptable because the target users (parents/IT admins) prefer precise control over automation behavior.

---

### Decision 2: PostgreSQL Advisory Locks for Concurrency

**Rationale:** Device policy updates must be atomic to prevent race conditions where two rules simultaneously modify the same device's metadata. Advisory locks provide:

- Session-scoped locking (automatically released on connection close)
- No deadlock risk (using deterministic lock IDs via hash)
- Better performance than row-level locks (no lock escalation)

**Alternative Considered:** Optimistic locking with version fields. Rejected because it requires retry logic and still allows temporary inconsistency.

---

### Decision 3: Redis for Offline Device Queueing

**Rationale:** Offline devices cannot receive policy updates immediately. Redis provides:

- Fast in-memory queue (LPUSH/LPOP operations)
- Built-in TTL (7-day expiration for stale policies)
- Separation of concerns (transient queues vs. persistent DB state)

**Fallback Strategy:** If Redis is unavailable, fall back to database-flagged synchronous updates on next heartbeat (see Integration section).

---

### Decision 4: JSONB for Device Metadata

**Rationale:** Device policies have flexible schema (blocked apps vary by device type, content filters have nested settings). JSONB provides:

- Schema flexibility without migrations
- Native PostgreSQL indexing (GIN indexes for queries)
- Zod validation enforces structure at application layer

**Trade-off:** Queries on nested JSONB fields are slower than indexed columns. Acceptable because most queries filter by user_id (indexed) and metadata updates are infrequent.

---

### Decision 5: Soft Delete for Automation Rules

**Rationale:** Deleting rules would break historical audit trail (foreign key references in automation_audit). Soft delete via `deleted_at` timestamp:

- Preserves audit integrity
- Allows rule "undelete" for accidental deletions
- Simplifies RLS policies (single WHERE deleted_at IS NULL filter)

---

### Decision 6: Rule Versioning

**Rationale:** When a rule is updated, historical audit logs should reference the rule definition that was active at execution time. Versioning provides:

- Audit compliance (provable "what rule triggered this action?")
- Rollback capability (revert to previous rule version)
- Change history for debugging

**Implementation:** Each UPDATE increments version field. Historical versions stored in separate `automation_rules_history` table (not shown for brevity).

---

### Decision 7: Separate Event_Collector Process

**Rationale:** RSS/API polling should not block request handling. Options considered:

1. Background jobs in main Express process (node-cron)
2. Separate worker process (Bull queue)
3. Serverless functions (AWS Lambda)

**Selected:** Option 1 (node-cron in Express) because:

- Simplest deployment (no additional processes)
- Low polling frequency (every 5 minutes)
- Total events/day < 1000 (within single-process capacity)

**Future Migration:** If event volume exceeds 10K/day, migrate to Bull queue with dedicated worker processes.

---

### Decision 8: Zod for Schema Validation

**Rationale:** Runtime validation is critical for JSON inputs and JSONB database fields. Zod provides:

- Type safety (TypeScript inference from schemas)
- Detailed error messages for debugging
- Composable schemas (reuse RuleCondition in multiple endpoints)

**Alternative Considered:** Joi, Yup. Zod selected for superior TypeScript integration.

---

## Performance Considerations

### Bottleneck Analysis

**1. Pattern_Matcher Rule Evaluation**

- **Workload:** 10,000 active rules × 100 events/day = 1M evaluations/day
- **Optimization:** Index automation_rules(active, created_at) to minimize query time
- **Caching:** Load all active rules into memory on startup, refresh every 60 seconds

**2. Automation_Engine Database Writes**

- **Workload:** 50 devices/rule × 10 triggered rules/day = 500 writes/day
- **Optimization:** Batch updates in groups of 10 (parallel execution)
- **Connection Pooling:** Max 20 DB connections (prevents exhaustion)

**3. Audit_Logger Insertion Rate**

- **Workload:** Same as Automation_Engine (500 inserts/day)
- **Optimization:** Use COPY for bulk inserts if batch size > 100
- **Partitioning:** Archive old logs (> 365 days) to separate table monthly

---

### Scaling Projections

| Users | Devices | Rules/User | Events/Day | DB Load | Redis Load | Action                                    |
| ----- | ------- | ---------- | ---------- | ------- | ---------- | ----------------------------------------- |
| 1K    | 5K      | 5          | 100        | Low     | Low        | Current setup sufficient                  |
| 10K   | 50K     | 10         | 500        | Medium  | Medium     | Add read replica for Dashboard queries    |
| 100K  | 500K    | 15         | 2K         | High    | High       | Migrate to Bull queue + dedicated workers |

---

## Testing Strategy

### Unit Tests (Vitest/Jest)

**Pattern_Matcher Tests:**

```typescript
describe('PatternMatcher.matchesCondition', () => {
  test('exact match condition', () => {
    const event = { source: 'NVD', payload: { severity: 'HIGH' } };
    const condition = { field: 'source', operator: 'equals', value: 'NVD' };
    expect(matchesCondition(event, condition)).toBe(true);
  });

  test('regex match condition', () => {
    const event = { payload: { affected_software: 'Google Chrome 120.0.6099' } };
    const condition = { field: 'affected_software', operator: 'regex', value: 'Chrome \\d+' };
    expect(matchesCondition(event, condition)).toBe(true);
  });

  test('no match when condition fails', () => {
    const event = { source: 'CERT' };
    const condition = { field: 'source', operator: 'equals', value: 'NVD' };
    expect(matchesCondition(event, condition)).toBe(false);
  });
});
```

**Automation_Engine Tests:**

```typescript
describe('AutomationEngine.applyAction', () => {
  test('block_app adds to blocked_apps array', () => {
    const metadata = { blocked_apps: ['tiktok.apk'] };
    const action = { type: 'block_app', parameters: { app_name: 'chrome.exe' } };
    const result = applyAction(metadata, action);
    expect(result.blocked_apps).toEqual(['tiktok.apk', 'chrome.exe']);
  });

  test('enable_filter increases content_filter_level', () => {
    const metadata = { content_filter_level: 1 };
    const action = { type: 'enable_filter', parameters: { level: 3 } };
    const result = applyAction(metadata, action);
    expect(result.content_filter_level).toBe(3);
  });
});
```

---

### Integration Tests (Supertest)

**Training_Module API Tests:**

```typescript
describe('POST /automation/rules', () => {
  test('creates rule with valid payload', async () => {
    const response = await request(app)
      .post('/automation/rules')
      .set('Authorization', `Bearer ${validJWT}`)
      .send({
        name: 'Test Rule',
        conditions: [{ field: 'source', operator: 'equals', value: 'NVD' }],
        actions: [
          { type: 'block_app', target_devices: 'all', parameters: { app_name: 'test.exe' } },
        ],
        active: false,
      });

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('rule_id');
    expect(response.body).toHaveProperty('version', 1);
  });

  test('rejects rule with invalid condition', async () => {
    const response = await request(app)
      .post('/automation/rules')
      .set('Authorization', `Bearer ${validJWT}`)
      .send({
        name: 'Invalid Rule',
        conditions: [{ field: 'invalid_field', operator: 'equals', value: 'test' }],
        actions: [],
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('Invalid rule definition');
  });
});
```

---

### Property-Based Tests (fast-check)

**Property 1: Deduplication Correctness**

```typescript
import fc from 'fast-check';

test('property: duplicate events within 24h are deduplicated', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.record({
        source: fc.constantFrom('NVD', 'CERT', 'GitHub'),
        source_identifier: fc.uuid(),
        event_type: fc.constantFrom('CVE', 'advisory'),
        payload: fc.object(),
      }),
      async (event) => {
        // First insertion should succeed
        const firstId = await eventCollector.storeEvent(event);
        expect(firstId).toBeDefined();

        // Second insertion within 24h should be skipped
        const secondId = await eventCollector.storeEvent(event);
        expect(secondId).toBeNull(); // Deduplicated

        // Verify only one event in DB
        const count = await db.query(
          'SELECT COUNT(*) FROM security_events WHERE source = $1 AND source_identifier = $2',
          [event.source, event.source_identifier]
        );
        expect(parseInt(count.rows[0].count)).toBe(1);
      }
    ),
    { numRuns: 100 }
  );
});
```

**Property 2: Audit Log Completeness**

```typescript
test('property: all successful executions create audit entries', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.record({
        rule_id: fc.uuid(),
        event_id: fc.uuid(),
        device_ids: fc.array(fc.uuid(), { minLength: 1, maxLength: 10 }),
        action_taken: fc.string(),
        policy_diff: fc.array(fc.object()),
        success: fc.constant(true),
      }),
      async (executionResult) => {
        await auditLogger.logExecution(executionResult);

        // Verify audit entry exists
        const audit = await db.query('SELECT * FROM automation_audit WHERE execution_id = $1', [
          executionResult.execution_id,
        ]);

        expect(audit.rows.length).toBe(1);
        expect(audit.rows[0].rule_id).toBe(executionResult.rule_id);
        expect(audit.rows[0].success).toBe(true);
      }
    ),
    { numRuns: 100 }
  );
});
```

---

### Smoke Tests

**Health Check:**

```bash
#!/bin/bash
# scripts/smoke_test_automation.sh

echo "Testing IAS health endpoint..."
HEALTH=$(curl -s http://localhost:3002/automation/health)
if [[ $(echo $HEALTH | jq -r '.status') == "ok" ]]; then
  echo "✓ Health check passed"
else
  echo "✗ Health check failed"
  exit 1
fi

echo "Testing database connectivity..."
DB_STATUS=$(echo $HEALTH | jq -r '.database')
if [[ $DB_STATUS == "connected" ]]; then
  echo "✓ Database connected"
else
  echo "✗ Database connection failed"
  exit 1
fi

echo "Testing Redis connectivity..."
REDIS_STATUS=$(echo $HEALTH | jq -r '.redis')
if [[ $REDIS_STATUS == "connected" ]]; then
  echo "✓ Redis connected"
else
  echo "⚠ Redis unavailable (fallback mode active)"
fi
```

---

## Deployment Checklist

### Pre-Deployment

- [ ] Run migrations: `supabase db push`
- [ ] Verify RLS policies enabled: `psql -c "SELECT tablename FROM pg_tables WHERE rowsecurity = true"`
- [ ] Set `AUTOMATION_FEEDS_CONFIG` environment variable in Railway
- [ ] Verify `DEVICE_JWT_SECRET` is set (reuse existing value)
- [ ] Run smoke test suite: `npm run test:smoke:automation`
- [ ] Run type check: `npm run type-check`
- [ ] Run linter: `npm run lint`
- [ ] Verify test coverage ≥ 80%: `npm run test:coverage`

### Post-Deployment

- [ ] Monitor health endpoint: `GET /automation/health` returns 200
- [ ] Verify Event_Collector polling: Check logs for "Polling feed: <URL>"
- [ ] Create test rule via API: `POST /automation/rules`
- [ ] Simulate test rule: `POST /automation/simulate`
- [ ] Verify Dashboard_Service stats: `GET /automation/stats`
- [ ] Check audit log: `GET /automation/recent` returns entries
- [ ] Monitor error logs for 24 hours
- [ ] Verify no performance regression (Datadog/Prometheus metrics)

---

## Monitoring & Observability

### Metrics to Track

**Event Collection:**

- `ias.event_collector.feeds_polled` (count)
- `ias.event_collector.events_received` (count)
- `ias.event_collector.events_deduplicated` (count)
- `ias.event_collector.feed_errors` (count)

**Pattern Matching:**

- `ias.pattern_matcher.events_evaluated` (count)
- `ias.pattern_matcher.rules_matched` (count)
- `ias.pattern_matcher.evaluation_duration_ms` (histogram)

**Automation Execution:**

- `ias.automation_engine.devices_updated` (count)
- `ias.automation_engine.policies_queued` (count)
- `ias.automation_engine.update_duration_ms` (histogram)
- `ias.automation_engine.validation_failures` (count)

**Audit Logging:**

- `ias.audit_logger.entries_created` (count)
- `ias.audit_logger.write_duration_ms` (histogram)

### Alerting Rules

```yaml
# alerts.yml (Prometheus AlertManager)
groups:
  - name: ias_alerts
    rules:
      - alert: IASEventCollectorDown
        expr: rate(ias_event_collector_feeds_polled[10m]) == 0
        for: 15m
        annotations:
          summary: 'Event Collector has not polled feeds in 15 minutes'

      - alert: IASPatternMatcherSlowdown
        expr: histogram_quantile(0.95, ias_pattern_matcher_evaluation_duration_ms) > 3000
        for: 5m
        annotations:
          summary: 'Pattern Matcher 95th percentile latency exceeds 3s'

      - alert: IASAutomationFailureSpike
        expr: rate(ias_automation_engine_validation_failures[5m]) > 10
        for: 2m
        annotations:
          summary: 'High rate of automation validation failures'
```

---

## Documentation Deliverables

1. **API Reference** (`docs/automation/API.md`): OpenAPI spec for all endpoints
2. **Rule Syntax Guide** (`docs/automation/RULES.md`): How to write automation rules with examples
3. **Deployment Runbook** (`docs/automation/DEPLOYMENT.md`): Step-by-step deployment instructions
4. **Troubleshooting Guide** (`docs/automation/TROUBLESHOOTING.md`): Common errors and solutions
5. **Architecture Decision Records** (`docs/automation/ADR/`): Detailed reasoning for each technical decision

---

**Document Version:** 1.0  
**Last Updated:** 2026-01-09  
**Status:** Design Complete - Ready for Implementation Review
