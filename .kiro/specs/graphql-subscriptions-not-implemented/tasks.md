# GraphQL Subscriptions Not Implemented - Implementation Tasks

## Implementation Plan

### Phase 1: Exploratory Bug Condition Validation (Before Fix)

- [ ] 1. Write bug condition exploration test - Subscriptions fail with NotImplemented error
  - **Property 1: Bug Condition** - Subscriptions throw NotImplemented errors on unfixed code
  - **CRITICAL**: Write this property-based test BEFORE implementing the fix
  - **GOAL**: Surface counterexamples that demonstrate subscriptions are not implemented
  - **Scoped PBT Approach**: Scope property to concrete failing cases (deviceStatusChange, screenTimeUpdate, realTimeMetricsUpdated subscriptions)
  - Test that any subscription request immediately returns GraphQL error with message "Subscriptions not yet implemented"
  - Run test on UNFIXED code - expect FAILURE (confirms bug exists: subscriptions cannot connect)
  - Document counterexamples found (e.g., "WebSocket upgrade accepted but subscription resolver throws, error message contains 'not yet implemented'")
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [ ] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Queries and Mutations work unchanged on unfixed code
  - **IMPORTANT**: Follow observation-first methodology
  - Observe: Query.productivityMetrics returns metrics object with fields {organizationId, timestamp, metrics}
  - Observe: Mutation.invalidateOrganizationCache returns boolean true on success
  - Write property-based test: for all valid Query operations (Query.realTimeMetrics, Query.device, etc.), responses contain expected field structure and types
  - Write property-based test: for all valid Mutation operations (invalidateOrganizationCache, invalidateUserCache), they return success/error responses identically to current behavior
  - Verify tests PASS on UNFIXED code (baseline behavior)
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

---

### Phase 2: Event Infrastructure & Subscription Registry (Implementation)

- [ ] 3. Setup GraphQL subscription event emitter and registry
  - Create `server/services/subscriptionManager.ts` with:
    - EventEmitter instance for managing subscription events
    - Global subscription registry: `Map<subscriptionId, SubscriptionContext>` where context = { organizationId, userId, clientId, sendMessage }
    - `registerSubscription(id, context)` function
    - `unregisterSubscription(id)` function
    - `publishEvent(type, payload)` function that broadcasts to matching subscriptions
  - Export from `server/index.ts`
  - Import in `server/graphql/resolvers.ts`
  - _Requirements: 2.1, 2.2_

- [ ] 4. Create subscription context types and interfaces
  - Define `ISubscriptionContext` interface: { organizationId, userId, clientId, sendMessage, subscriptionId }
  - Define `SubscriptionEvent` type: { type, payload, timestamp }
  - Define `SubscriptionPayload` types for each event: DeviceStatusChangePayload, ScreenTimeUpdatePayload, RealTimeMetricsPayload
  - Add to `server/graphql/types.ts`
  - _Requirements: 2.1_

- [ ] 5. Implement `publishSubscriptionEvent` helper with latency instrumentation
  - Create `server/graphql/subscriptionPublisher.ts` with:
    - `publishSubscriptionEvent(type: string, payload: any, metadata: { organizationId?, userId? })` function
    - Query subscription registry for matching subscriptions
    - For each matching subscription, call `sendMessage(wrappedEvent)`
    - Record timestamps: event_published_time, event_sent_to_client_time
    - Log latency: `(event_sent_time - event_published_time)` in milliseconds
    - Ensure latency < 500ms, warn if exceeding budget
  - Add logging via winston with latency metrics
  - _Requirements: 2.2, 2.3_

---

### Phase 3: WebSocket Protocol Handler & Connection Management

- [ ] 6. Create GraphQL WebSocket protocol handler
  - Create `server/graphql/websocketHandler.ts` with:
    - `handleGraphQLWebSocketConnection(socket, request)` function
    - Parse HTTP Upgrade header to detect WebSocket protocol
    - Extract Authorization header and validate JWT (reuse existing auth middleware)
    - Create subscription context: { organizationId from JWT, userId from JWT, clientId from socket.id, sendMessage callback }
    - Implement message queue or direct WebSocket write callback for `sendMessage`
    - Handle incoming subscription messages: { type: 'subscription', operationName, query, variables }
  - _Requirements: 2.1, 2.4_

- [ ] 7. Implement WebSocket upgrade detection in GraphQL handler
  - Modify `server/graphql/handler.ts`:
    - Add logic to detect `Connection: Upgrade` and `Upgrade: websocket` headers
    - Add logic to parse incoming message and detect `subscription` operation type
    - Route subscription requests to `websocketHandler.handleGraphQLWebSocketConnection()`
    - Keep existing HTTP POST logic for Query/Mutation
  - _Requirements: 2.1_

- [ ] 8. Setup GraphQL WebSocket route and server initialization
  - Create `server/routes/subscriptions.ts` with GET/POST handler for `/api/graphql/subscriptions`
  - In `server/index.ts`:
    - Create separate HTTP upgrade handler for subscriptions (avoid port conflict with family chat on 8082)
    - Mount subscription handler on same Express app as `/graphql` but with WebSocket protocol support
    - Initialize subscription manager on server startup
    - Ensure WebSocket server listens on port 8083 or same port 3002 with upgrade handling
  - _Requirements: 2.1, 2.4_

---

### Phase 4: Subscription Resolver Implementations

- [ ] 9. Implement `deviceStatusChange` subscription resolver
  - In `server/graphql/resolvers.ts`, replace stub resolver:
    - Function signature: `async *deviceStatusChange(parent, args: {organizationId: string}, context: ISubscriptionContext)`
    - Validate organizationId (user must have access)
    - Register subscription in registry: `subscriptionManager.registerSubscription(uuid(), context)`
    - Yield initial event: { organizationId, devices: [], timestamp }
    - Loop: await events from event emitter for type `DEVICE_STATUS_CHANGE` matching organizationId
    - For each event: yield device status payload with { deviceId, isActive, timestamp, metadata }
    - On completion/error: unregister subscription, close WebSocket connection
  - Implement error handling: auth failures, invalid org, DB errors
  - _Requirements: 2.1, 2.2, 2.3_

- [ ] 10. Implement `screenTimeUpdate` subscription resolver
  - In `server/graphql/resolvers.ts`:
    - Function signature: `async *screenTimeUpdate(parent, args: {organizationId: string, userId?: string}, context: ISubscriptionContext)`
    - Validate organizationId and userId (if provided)
    - Register subscription: `subscriptionManager.registerSubscription(uuid(), context)`
    - Yield initial event: { organizationId, userId, appName: "", minutesAdded: 0, timestamp }
    - Loop: await events from event emitter for type `SCREEN_TIME_UPDATE` matching organizationId AND userId (if provided)
    - For each event: yield screen time payload with { appName, minutesAdded, timestamp, userId }
    - On completion/error: unregister subscription, close WebSocket connection
  - Implement error handling: auth failures, invalid org/user, DB errors
  - _Requirements: 2.1, 2.2, 2.3_

- [ ] 11. Implement `realTimeMetricsUpdated` subscription resolver (replace stub)
  - In `server/graphql/resolvers.ts`, replace existing stub:
    - Function signature: `async *realTimeMetricsUpdated(parent, args: {organizationId: string}, context: ISubscriptionContext)`
    - Validate organizationId (user must have access)
    - Register subscription: `subscriptionManager.registerSubscription(uuid(), context)`
    - Yield initial metrics: fetch from DB and return current metrics for org (query RealTimeMetrics, EsgMetrics tables)
    - Loop: await events from event emitter for type `METRICS_UPDATED` matching organizationId
    - For each event: fetch fresh metrics from DB and yield with { organizationId, timestamp, activeUsers, totalDevices, averageProductivity, totalBurnoutAlerts, currentESGScore, carbonGeneratedToday }
    - On completion/error: unregister subscription, close WebSocket connection
  - Implement error handling: auth failures, invalid org, DB errors
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

---

### Phase 5: Mutation Integration & Event Publishing

- [ ] 12. Add event publishing to `invalidateOrganizationCache` mutation
  - In `server/graphql/resolvers.ts`, modify `Mutation.invalidateOrganizationCache`:
    - After successful cache invalidation, call: `publishSubscriptionEvent('METRICS_UPDATED', { organizationId: args.organizationId }, { organizationId: args.organizationId })`
    - Record timestamp before event publish
    - Record timestamp after event publish
    - Log duration: `duration_ms = after_time - before_time`
    - Warn if duration > 100ms (event publishing overhead)
    - Ensure mutation return value unchanged (still returns boolean true/false)
  - _Requirements: 2.2, 2.3_

- [ ] 13. Add event publishing to device status change flows
  - Identify all places where device status changes (isActive flag updated):
    - `server/services/deviceService.ts` → `updateDeviceStatus()` method
    - `server/routes/devices.ts` → `PUT /api/devices/:id` endpoint
  - After successful status update:
    - Call: `publishSubscriptionEvent('DEVICE_STATUS_CHANGE', { deviceId, isActive, timestamp }, { organizationId })`
    - Record latency (timestamp before vs after)
  - _Requirements: 2.2, 2.3_

- [ ] 14. Add event publishing to screen time tracking flows
  - Identify all places where screen time is recorded:
    - `server/services/screenTimeService.ts` → `recordScreenTime()` method
    - Device agent → telemetry endpoint
  - After successful screen time recording:
    - Call: `publishSubscriptionEvent('SCREEN_TIME_UPDATE', { appName, minutesAdded, userId, timestamp }, { organizationId, userId })`
    - Record latency (timestamp before vs after)
  - _Requirements: 2.2, 2.3_

---

### Phase 6: Latency Instrumentation & Monitoring

- [ ] 15. Implement latency tracking middleware for subscriptions
  - Create `server/middleware/subscriptionLatencyTracker.ts` with:
    - Middleware function that wraps subscription message send
    - Record start time when subscription event published
    - Record end time when event sent to client
    - Calculate latency_ms = end - start
    - Log with winston: `{ level: 'info', context: 'subscription_latency', latency_ms, event_type, organizationId, p95_target: 500 }`
    - Track running p95 calculation (sliding window of last 1000 events)
    - Alert if p95 > 500ms
  - _Requirements: 2.3, 2.4_

- [ ] 16. Add subscription metrics to monitoring/logging
  - In `server/services/metricsService.ts`:
    - Add counters: `subscriptions_opened`, `subscriptions_closed`, `subscriptions_failed`
    - Add gauges: `active_subscriptions_count`, `subscription_latency_p50`, `subscription_latency_p95`
    - Update counters in subscription manager when subscribe/unsubscribe/error
    - Export metrics via Prometheus endpoint `/metrics`
  - _Requirements: 2.4_

---

### Phase 7: Test Verification (After Fix)

- [ ] 17. Verify bug condition exploration test now passes
  - **Property 1: Expected Behavior** - Subscriptions connect and receive events
  - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
  - Run exploration test from step 1 on FIXED code
  - **EXPECTED OUTCOME**: Test now PASSES (confirms subscriptions are implemented and working)
  - Assert: subscription connects successfully within 100ms
  - Assert: subscription receives initial event within 500ms
  - Assert: subsequent events received after mutations within 500ms
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [ ] 18. Verify preservation tests still pass (no regressions)
  - **Property 2: Preservation** - Queries and Mutations work identically
  - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
  - Run preservation property tests on FIXED code
  - **EXPECTED OUTCOME**: Tests still PASS (confirms no regressions to Query/Mutation functionality)
  - Assert: all Query responses identical to before fix
  - Assert: all Mutation responses identical to before fix
  - Assert: Query/Mutation latency unchanged (no performance regression)
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

---

### Phase 8: Unit & Integration Tests

- [ ] 19. Write unit tests for subscription event emitter and registry
  - Test file: `server/graphql/__tests__/subscriptionManager.test.ts`
  - Test cases:
    - `registerSubscription()` adds subscription to registry
    - `unregisterSubscription()` removes subscription from registry
    - `publishEvent()` broadcasts to all matching subscriptions
    - Concurrent subscriptions don't interfere with each other
    - Error in one subscription doesn't crash others
  - Coverage: ≥90% for subscriptionManager.ts
  - _Requirements: 2.1, 2.2_

- [ ] 20. Write unit tests for subscription resolvers (async generators)
  - Test file: `server/graphql/__tests__/subscriptionResolvers.test.ts`
  - Test cases:
    - `deviceStatusChange` resolver yields initial event
    - `deviceStatusChange` resolver yields events on DEVICE_STATUS_CHANGE
    - `screenTimeUpdate` resolver yields initial event
    - `screenTimeUpdate` resolver yields events on SCREEN_TIME_UPDATE filtered by userId
    - `realTimeMetricsUpdated` resolver yields initial metrics from DB
    - `realTimeMetricsUpdated` resolver yields new metrics on METRICS_UPDATED
    - All resolvers throw on invalid organizationId (auth failure)
    - All resolvers cleanup subscription on generator return/throw
  - Coverage: ≥85% for resolver implementation
  - _Requirements: 2.1, 2.2, 2.3_

- [ ] 21. Write integration tests for WebSocket subscription lifecycle
  - Test file: `server/__tests__/integration/websocketSubscriptions.integration.test.ts`
  - Test cases:
    - Client connects to `/api/graphql/subscriptions` (WebSocket handshake)
    - Client sends subscription query, receives confirmation message
    - Client receives initial event payload within 100ms
    - Trigger mutation (e.g., invalidateOrganizationCache), subscription receives event within 500ms
    - Multiple subscribers to same org all receive same event
    - Subscriber for org A does not receive events for org B (isolation)
    - Subscriber receives error if organizationId is invalid
    - Subscriber receives error if JWT is expired
    - Connection closes cleanly after unsubscribe
  - Test with real Express server and mock WebSocket client
  - Coverage: ≥80% for websocket lifecycle
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [ ] 22. Write latency benchmarks and property-based latency tests
  - Test file: `server/__tests__/benchmarks/subscriptionLatency.benchmark.ts`
  - Benchmark cases:
    - Measure: event publish → client receive latency for 1000 events (single subscriber)
    - Measure: latency with 10 concurrent subscribers to same org
    - Measure: latency with 100 concurrent subscribers across 10 orgs
    - Calculate p50, p95, p99 latencies
    - Assert: p95 < 500ms for all scenarios
    - Assert: no events delivered after 1 second (timeout)
  - Property-based test: for any number of subscribers (1-100), latency p95 < 500ms
  - _Requirements: 2.3, 2.4_

---

### Phase 9: E2E Tests

- [ ] 23. Write E2E test for complete subscription workflow
  - Test file: `e2e/graphql-subscriptions.e2e.test.ts`
  - Scenario: E2E test - Subscribe → Receive Initial Event → Trigger Mutation → Receive Update
    - Setup: Create test org and user via API
    - Step 1: Client A authenticates and subscribes to realTimeMetricsUpdated
    - Step 2: Assert subscription connected (receive graphql-init message)
    - Step 3: Assert initial metrics event received within 500ms
    - Step 4: Client B authenticates and calls invalidateOrganizationCache mutation
    - Step 5: Assert Client A receives metrics_updated event within 500ms
    - Step 6: Assert metrics payload contains fresh data (new timestamp)
    - Step 7: Client A unsubscribes
    - Step 8: Assert connection closed cleanly
    - Duration goal: entire E2E < 3 seconds, event delivery < 500ms
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [ ] 24. Write E2E test for multiple concurrent subscriptions
  - Test file: `e2e/graphql-subscriptions-concurrent.e2e.test.ts`
  - Scenario: Multiple subscribers receive same events
    - Setup: Create test org with 10 concurrent subscriber clients
    - Step 1: All 10 clients subscribe to realTimeMetricsUpdated(organizationId)
    - Step 2: Assert all 10 receive connection confirmation
    - Step 3: Trigger mutation on organization
    - Step 4: Assert all 10 clients receive event within 500ms
    - Step 5: Assert event payload is identical across all 10 clients
    - Assertion: No client receives cross-org events (org isolation test)
  - Duration goal: event delivery < 500ms for all 10 clients
  - _Requirements: 2.2, 2.3, 2.4_

- [ ] 25. Write E2E test for cross-platform device status subscription
  - Test file: `e2e/graphql-subscriptions-device-status.e2e.test.ts`
  - Scenario: Device status changes propagate to subscribers
    - Setup: Create test org with 3 devices
    - Step 1: Client subscribes to deviceStatusChange(organizationId)
    - Step 2: Update device 1 status via device agent heartbeat (isActive: true → false)
    - Step 3: Assert subscriber receives event within 500ms with deviceId and new isActive state
    - Step 4: Update device 2 status (isActive: false → true)
    - Step 5: Assert subscriber receives event within 500ms
    - Step 6: Update device 3 status
    - Step 7: Verify all 3 status change events received in correct order
  - Duration goal: each status change event delivered < 500ms
  - _Requirements: 2.1, 2.3, 2.4_

---

### Phase 10: CI/CD Integration & Deployment

- [ ] 26. Add subscription tests to CI/CD pipeline
  - Modify `.github/workflows/test-and-build.yml`:
    - Add step: `npm run test -- --testPathPattern=subscriptionManager`
    - Add step: `npm run test -- --testPathPattern=subscriptionResolvers`
    - Add step: `npm run test:integration -- --testPathPattern=websocketSubscriptions`
    - Add coverage threshold: ≥80% for subscription code
    - Fail build if coverage < 80%
  - Modify `.github/workflows/e2e.yml`:
    - Add step: `npm run test:e2e -- e2e/graphql-subscriptions.e2e.test.ts`
    - Add step: `npm run test:e2e -- e2e/graphql-subscriptions-concurrent.e2e.test.ts`
    - Add step: `npm run test:e2e -- e2e/graphql-subscriptions-device-status.e2e.test.ts`
    - Fail build if any E2E test fails
  - _Requirements: All_

- [ ] 27. Add latency monitoring to CI/CD and production
  - Modify deployment scripts:
    - Add Prometheus exporter for subscription metrics
    - Add CloudWatch alarms (if AWS):
      - Alert if `subscription_latency_p95 > 500ms`
      - Alert if `subscriptions_failed > 100 per minute`
      - Alert if `active_subscriptions_count > 10000`
    - Add datadog/NewRelic integration if applicable
  - Add to post-deployment smoke tests:
    - Subscribe to realTimeMetricsUpdated
    - Trigger mutation
    - Assert event received within 500ms
    - Assert no errors in logs
  - _Requirements: 2.3, 2.4_

- [ ] 28. Add GraphQL subscription documentation to API docs
  - Create `docs/graphql-subscriptions.md`:
    - WebSocket protocol: URL, handshake, message format
    - Subscription operations: realTimeMetricsUpdated, deviceStatusChange, screenTimeUpdate
    - Arguments and return types for each subscription
    - Example subscription queries
    - Latency SLA: <500ms p95
    - Error handling: expected error messages
    - Troubleshooting: common issues (auth failure, org isolation, connection timeouts)
  - Add to `server/README.md` under "Subscriptions" section
  - Add to API schema documentation (if using Apollo GraphQL Docs)
  - _Requirements: All_

---

### Phase 11: Checkpoint & Verification

- [ ] 29. Checkpoint - Verify all tests pass and latency budgets met
  - Run all unit tests: `npm run test`
  - Run all integration tests: `npm run test:integration`
  - Run all E2E tests: `npm run test:e2e`
  - Run latency benchmarks: `npm run test:bench -- subscriptionLatency`
  - Verify:
    - [ ] All unit tests pass (coverage ≥80%)
    - [ ] All integration tests pass (coverage ≥80%)
    - [ ] All E2E tests pass (< 3 seconds each)
    - [ ] Latency p95 < 500ms for all scenarios
    - [ ] No performance regressions in Query/Mutation tests
    - [ ] No cross-org data leakage in any test
    - [ ] WebSocket connections cleanup properly (no open handles after test)
  - If any test fails: debug, fix, re-run
  - Document any findings or issues in `.kiro/specs/graphql-subscriptions-not-implemented/CHECKPOINT.md`
  - _Requirements: All_

---

## Summary

**Total Tasks**: 29 granular tasks spanning:

- **Phase 1**: Bug exploration (2 tasks - Property-based tests)
- **Phase 2**: Event infrastructure (3 tasks)
- **Phase 3**: WebSocket handler (3 tasks)
- **Phase 4**: Subscription resolvers (3 tasks)
- **Phase 5**: Mutation integration (3 tasks)
- **Phase 6**: Latency instrumentation (2 tasks)
- **Phase 7**: Test verification (2 tasks)
- **Phase 8**: Unit/integration tests (4 tasks)
- **Phase 9**: E2E tests (3 tasks)
- **Phase 10**: CI/CD integration (3 tasks)
- **Phase 11**: Final checkpoint (1 task)

**Key Properties**:

- **Property 1: Bug Condition** - Subscriptions throw NotImplemented on unfixed code; connect and receive events on fixed code
- **Property 2: Preservation** - Queries and Mutations work identically before/after fix

**Latency Budget**: All subscription events delivered within 500ms p95 from mutation trigger to client receive

**Test Coverage**: ≥80% for all subscription code (manager, resolvers, WebSocket handler, middleware)

**E2E Scenarios**: 3 comprehensive E2E tests covering subscription lifecycle, concurrent subscribers, and device status propagation

**CI/CD**: Integrated into build pipeline with automated testing, latency verification, and post-deployment smoke tests
