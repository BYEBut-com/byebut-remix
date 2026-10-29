# GraphQL Subscriptions Not Implemented - Bugfix Design

## Overview

GraphQL subscriptions are defined in the schema but throw "Subscriptions not yet implemented" errors when called. The critical subscription `realTimeMetricsUpdated` needs to deliver live updates for device status changes and screen time metrics over WebSocket with sub-500ms latency.

The existing codebase has:

- A functional WebSocket server (`websocketServer.ts`) running on port 8082 with message routing infrastructure
- A complete GraphQL schema with subscription type definitions
- Empty subscription resolvers that throw NotImplemented errors
- No event publishing mechanism from mutations/services

This bugfix implements the missing GraphQL subscription lifecycle: WebSocket connection handling, subscription resolver integration, and event publishing from mutations.

## Glossary

- **Bug_Condition (C)**: When a GraphQL client subscribes to `realTimeMetricsUpdated` or any other subscription
- **Property (P)**: The subscription is accepted, maintained, and receives events when mutations trigger data changes
- **Preservation**: Existing Query and Mutation resolvers continue to work exactly as before; WebSocket server remains functional for other use cases
- **WebSocket Server**: The FamilyChatWebSocket instance in `services/websocketServer.ts` that manages client connections
- **Subscription Resolver**: The GraphQL resolver function that initiates a subscription and returns an async iterable of events
- **Event Emitter**: A mechanism to publish events from mutations/services that are received by active subscriptions
- **Latency Budget**: Time from event trigger to delivery to client: <500ms p95

## Bug Details

### Bug Condition

The bug manifests when any GraphQL client attempts to subscribe using the subscription defined in `server/graphql/schema.ts`:

```graphql
subscription {
  realTimeMetricsUpdated(organizationId: "org-123") {
    organizationId
    timestamp
    activeUsers
    totalDevices
    averageProductivity
    totalBurnoutAlerts
    currentESGScore
    carbonGeneratedToday
  }
}
```

Currently, the subscription resolver at `server/graphql/resolvers.ts:281` immediately throws:

```typescript
throw new Error('Subscriptions not yet implemented');
```

Additionally, the GraphQL handler in `server/graphql/handler.ts` only supports Query and Mutation operations via HTTP POST. It does not handle subscription protocol upgrades or WebSocket connections.

**Formal Specification:**

```
FUNCTION isBugCondition(input)
  INPUT: input of type GraphQLSubscriptionRequest
  OUTPUT: boolean

  RETURN input.operationType == "subscription"
         AND input.fieldName IN ["realTimeMetricsUpdated", "deviceStatusChange", "screenTimeUpdate"]
         AND input.connectionProtocol == "websocket"
         AND subscriptionActiveInResolver(input.fieldName) == false
END FUNCTION
```

### Examples

**Example 1: deviceStatusChange Subscription**

- User subscribes: `subscription { deviceStatusChange(organizationId: "org-1") { deviceId, isActive, timestamp } }`
- Expected: Connection accepted, client receives real-time device status updates
- Actual: Immediate error "Subscriptions not yet implemented"

**Example 2: screenTimeUpdate Subscription**

- User subscribes: `subscription { screenTimeUpdate(organizationId: "org-1", userId: "user-1") { appName, minutesAdded, timestamp } }`
- Expected: Connection accepted, client receives screen time events <500ms after mutations record new events
- Actual: Immediate error "Subscriptions not yet implemented"

**Example 3: realTimeMetricsUpdated with Pending Mutation**

- User subscribes to `realTimeMetricsUpdated(organizationId: "org-1")`
- Meanwhile, a mutation (`invalidateOrganizationCache`) triggers new metrics calculation
- Expected: Subscription receives updated metrics payload within 500ms
- Actual: Subscription never established; mutation has no way to notify subscribers

**Edge Case: Multiple Simultaneous Subscribers**

- 10 clients subscribe to `realTimeMetricsUpdated` for the same organization
- Expected: All 10 receive the same event payload within 500ms of mutation trigger
- Actual: Only HTTP-based queries work; subscriptions fail

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**

- Query resolvers (`productivityMetrics`, `burnoutMetrics`, `esgMetrics`, `realTimeMetrics`, `organization`, `user`, `device`, etc.) continue to work exactly as before via HTTP POST
- Mutation resolvers (`invalidateOrganizationCache`, `invalidateUserCache`) continue to work exactly as before via HTTP POST
- WebSocket server for family chat messages (`websocketServer.ts` with message types: `message`, `typing`, `read_receipt`, `presence`, `storage_migration`, `metrics_update`, `burnout_alert`, `esg_update`) continues to function unchanged
- Existing HTTP GraphQL endpoint remains unchanged; no breaking changes to API contract

**Scope:**
All inputs that are NOT GraphQL subscriptions should be completely unaffected by this fix. This includes:

- HTTP POST queries and mutations to `/graphql`
- WebSocket-based family chat connections
- Device registration and management flows
- All existing dashboard analytics queries

## Hypothesized Root Cause

Based on the bug description and code review, the root causes are:

1. **Missing Subscription Resolver Implementation**: The `Subscription` object in `resolvers.ts` only defines `realTimeMetricsUpdated` but it immediately throws NotImplemented. No other subscriptions (`deviceStatusChange`, `screenTimeUpdate`) are defined at all in the resolver.

2. **No WebSocket Protocol Handler in GraphQL**: The current `graphqlHandler` in `handler.ts` only accepts HTTP POST and handles Query/Mutation. It has no logic to detect WebSocket upgrade requests or handle the GraphQL subscriptions protocol (graphql-ws or graphql-sse).

3. **No Event Emitter/Publisher**: Mutations like `invalidateOrganizationCache` that should trigger subscription events have no mechanism to publish those events. There's no event bus, PubSub instance, or subscription context registry.

4. **No Connection Context in Subscriptions**: Subscription resolvers need context (client ID, organization ID, user ID, WebSocket send method) to maintain the subscription lifecycle and emit events, but the current resolver signature doesn't provide WebSocket connection context.

5. **Latency Not Budgeted**: No instrumentation exists to measure event-to-client delivery latency or ensure the <500ms budget is met.

## Correctness Properties

Property 1: Bug Condition - GraphQL Subscriptions Connect and Receive Events

_For any_ GraphQL subscription request (deviceStatusChange, screenTimeUpdate, realTimeMetricsUpdated) over WebSocket from an authenticated client, the fixed subscription resolver SHALL accept the subscription, maintain the connection, and deliver events to the client when mutations trigger data changes, with delivery latency <500ms p95.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

Property 2: Preservation - Queries and Mutations Unchanged

_For any_ HTTP POST request containing a Query or Mutation operation to `/graphql`, the fixed code SHALL produce exactly the same behavior as the original code, preserving all existing Query and Mutation functionality and response payloads.

**Validates: Requirements 3.1, 3.2, 3.3**

Property 3: Preservation - Family Chat WebSocket Unchanged

_For any_ WebSocket client connection to the family chat server (port 8082) with message types in {message, typing, read_receipt, presence, storage_migration, metrics_update, burnout_alert, esg_update}, the fixed code SHALL produce exactly the same behavior as the original code, preserving all existing real-time chat functionality.

**Validates: Requirements 3.4, 3.5**

## Fix Implementation

### Changes Required

Assuming our root cause analysis is correct, the following changes are necessary:

**File 1**: `server/graphql/resolvers.ts`

**Function**: `resolvers.Subscription` (entire object replacement)

**Specific Changes**:

1. **Add Event Emitter Infrastructure**:
   - Import or create a simple EventEmitter to track subscriptions
   - Create a global subscription registry: `Map<subscriptionId, SubscriptionContext>`
   - Each context stores: { organizationId, userId, sendMessage, clientId }

2. **Implement Subscription Resolvers for Three Critical Subscriptions**:
   - `realTimeMetricsUpdated(organizationId)`: async generator that yields RealTimeMetrics updates
   - `deviceStatusChange(organizationId)`: async generator that yields Device update events
   - `screenTimeUpdate(organizationId, userId)`: async generator that yields ScreenTime update events

3. **Subscription Lifecycle Pattern**:
   - Each resolver registers itself in the subscription registry on subscribe
   - Each resolver yields initial event (optional) to confirm subscription
   - Each resolver waits for events published from mutations via event emitter
   - Each resolver yields events as they arrive
   - Resolver cleans up subscription registry on completion/error

4. **Event Publishing Helper**:
   - Create `publishSubscriptionEvent(type: string, payload: any)` function
   - This function loops through subscription registry and calls `sendMessage` on matching subscriptions
   - Ensures latency tracking: log start time, event publish time, and delivery time

---

**File 2**: `server/graphql/handler.ts`

**Function**: `graphqlHandler` and `executeGraphQL` (modifications)

**Specific Changes**:

1. **Detect WebSocket Upgrade Requests**:
   - Add logic to detect when query contains a `subscription` keyword
   - Identify subscription type and arguments from parsed query

2. **WebSocket Connection Context**:
   - Extract user context from auth header (existing code does this already)
   - Create subscription context with: { organizationId, userId, user, sendMessage callback }
   - Pass context to subscription resolver via third argument

3. **Create sendMessage Callback**:
   - For WebSocket subscriptions, create a callback that pushes messages to the client via a message queue or direct WebSocket send
   - This callback becomes part of the subscription context

4. **Async Generator Handling**:
   - Modify `executeGraphQL` to detect if resolver returns an async iterable
   - For subscriptions, iterate over the async generator
   - For each yielded value, wrap in GraphQL response and send to client
   - Measure latency: record timestamp of event yield vs. send time

---

**File 3**: `server/routes/graphql.ts` (new or modification)

**Purpose**: Mount GraphQL subscription endpoint

**Specific Changes**:

1. **Create GraphQL Subscription Route Handler**:
   - Detect HTTP Upgrade header
   - Upgrade to WebSocket
   - Parse GraphQL subscription from incoming JSON message
   - Call subscription resolver
   - Iterate over async generator and send updates

2. **Error Handling**:
   - Catch subscription errors (auth, invalid args, DB failures)
   - Send GraphQL error response over WebSocket
   - Close connection cleanly

---

**File 4**: `server/graphql/resolvers.ts` - Mutation modifications

**Functions**: `invalidateOrganizationCache`, `invalidateUserCache`

**Specific Changes**:

1. **Add Event Publishing After Successful Mutation**:
   - After cache invalidation succeeds, call `publishSubscriptionEvent('METRICS_UPDATED', { organizationId })`
   - This triggers subscription resolvers to fetch new metrics and yield to clients

2. **Latency Instrumentation**:
   - Record mutation start time
   - Record event publish time
   - Log duration to ensure <500ms budget

---

**File 5**: `server/index.ts`

**Function**: Server initialization (modifications)

**Specific Changes**:

1. **Enable WebSocket Server**:
   - Uncomment `initializeWebSocketServer()` (currently disabled on line 488)
   - Or create a separate GraphQL-specific WebSocket listener on port 8083 (to avoid port conflict with family chat)

2. **GraphQL Subscription Endpoint**:
   - Mount subscription handler at `/graphql/subscriptions` (WebSocket)
   - Separate from existing HTTP `/graphql` (POST)

---

### Implementation Strategy

1. **Phase 1 - Event Infrastructure**:
   - Add simple EventEmitter/subscription registry to `resolvers.ts`
   - Add `publishSubscriptionEvent` helper

2. **Phase 2 - Subscription Resolvers**:
   - Implement three subscription resolvers (realTimeMetricsUpdated, deviceStatusChange, screenTimeUpdate)
   - Each returns async generator
   - Each yields initial confirmation and waits for events

3. **Phase 3 - WebSocket Handler**:
   - Modify or create GraphQL WebSocket handler
   - Implement protocol: upgrade detection, message parsing, async generator iteration, error handling

4. **Phase 4 - Mutation Integration**:
   - Add event publishing to mutation resolvers
   - Ensure each event payload contains necessary data for subscribers

5. **Phase 5 - Testing & Latency Validation**:
   - Write unit tests for event emission
   - Write integration tests for subscription lifecycle
   - Measure and verify <500ms latency budget

## Testing Strategy

### Validation Approach

The testing strategy follows a two-phase approach: first, surface counterexamples that demonstrate the bug on unfixed code (subscriptions fail immediately), then verify the fix works correctly (subscriptions connect, receive events) and preserves existing behavior (queries/mutations unaffected).

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples that demonstrate the bug BEFORE implementing the fix. Confirm that subscription resolvers throw errors.

**Test Plan**: Write tests that connect to GraphQL subscription endpoint and attempt to subscribe to each of the three subscription types. Run these tests on the UNFIXED code to observe the NotImplemented error and understand the failure mode.

**Test Cases**:

1. **deviceStatusChange Subscription Test**: Subscribe to `deviceStatusChange(organizationId: "test-org")` over WebSocket (will fail on unfixed code with NotImplemented error)
2. **screenTimeUpdate Subscription Test**: Subscribe to `screenTimeUpdate(organizationId: "test-org", userId: "test-user")` over WebSocket (will fail on unfixed code with NotImplemented error)
3. **realTimeMetricsUpdated Subscription Test**: Subscribe to `realTimeMetricsUpdated(organizationId: "test-org")` over WebSocket (will fail on unfixed code with NotImplemented error)
4. **Subscription Persistence Test**: Keep subscription open for 10 seconds and trigger a mutation, expect to receive no updates (will fail on unfixed code as subscription fails to connect)

**Expected Counterexamples on Unfixed Code**:

- WebSocket connection is accepted but subscription immediately returns error: "Subscriptions not yet implemented"
- Client receives GraphQL error response and connection closes
- Mutations continue to execute but have no way to notify subscribers of changes

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds (subscription requests), the fixed code produces the expected behavior (subscriptions connect and receive events).

**Pseudocode:**

```
FOR ALL subscription_request IN {deviceStatusChange, screenTimeUpdate, realTimeMetricsUpdated} DO
  connection := subscribeToGraphQL(subscription_request)
  ASSERT connection.status == "connected"

  trigger_mutation()
  event := awaitEventWithTimeout(500ms)
  ASSERT event IS NOT NULL
  ASSERT event.timestamp <= 500ms_after_mutation_trigger

  connection.close()
  ASSERT connection.status == "closed"
END FOR
```

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold (Query/Mutation requests), the fixed code produces the same result as the original code.

**Pseudocode:**

```
FOR ALL query_or_mutation IN {Query.*, Mutation.*} DO
  result_original := executeGraphQL_original(query_or_mutation)
  result_fixed := executeGraphQL_fixed(query_or_mutation)

  ASSERT result_original == result_fixed
  ASSERT query_or_mutation_latency < 200ms
END FOR
```

**Testing Approach**: Property-based testing is recommended for preservation checking because:

- It generates many query/mutation combinations automatically
- It catches edge cases (missing args, wrong types) that manual tests might miss
- It provides strong guarantees that HTTP POST queries/mutations are unaffected

**Test Plan**: Observe existing Query/Mutation behavior on current code (baseline), then write property-based tests generating random queries and mutations and asserting they produce same results on fixed code.

**Test Cases**:

1. **Query Preservation - productivityMetrics**: Execute existing query with various organizationIds, verify response structure and values are unchanged
2. **Query Preservation - device**: Execute device query, verify fields (id, deviceName, deviceType, isActive, currentApp) are unchanged
3. **Mutation Preservation - invalidateOrganizationCache**: Execute mutation, verify it returns boolean true/false correctly, cache is cleared
4. **Mutation Preservation - invalidateUserCache**: Execute mutation with organizationId and userId, verify cache is cleared correctly
5. **WebSocket Preservation - Family Chat**: Ensure existing chat messages/typing/read_receipt continue to work on port 8082

### Unit Tests

- Test event emitter registration and cleanup
- Test subscription resolver argument validation
- Test async generator yield timing
- Test latency measurement and logging
- Test error handling (invalid organizationId, auth failure, DB error during event fetch)
- Test concurrent subscriptions to same organization

### Property-Based Tests

- Generate random subscription parameters and verify subscriptions connect (for valid org/user IDs)
- Generate random mutations and verify they trigger subscription events
- Generate random queries and mutations and verify they remain unchanged vs. original behavior
- Test latency across 1000 subscription/event cycles, verify p95 < 500ms

### Integration Tests

- Full subscription lifecycle: connect → receive initial event → trigger mutation → receive update event → disconnect
- Multiple subscribers to same organization receive same event
- Cross-organization isolation: org A subscriber does not receive org B events
- Error handling: disconnect on invalid organization, reconnect succeeds
- Latency validation: publish time stamps, measure wall-clock time from mutation to client
