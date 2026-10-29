# Bugfix Requirements Document: GraphQL Subscriptions Not Implemented

## Introduction

GraphQL Subscriptions endpoint is defined in the schema but resolver implementations throw "not implemented" errors when clients attempt to subscribe to real-time events. This prevents real-time communication between the backend and clients (Dashboard, device agents, connected devices), blocking critical features like device status push notifications and screen time metric updates.

**Impact**: Dashboard cannot display live device status changes, device agents miss real-time updates, and investors/admins cannot see real-time ESG metrics or DRP health status.

---

## Bug Analysis

### Current Behavior (Defect)

**1.1** WHEN a client sends a GraphQL subscription request for `deviceStatusChange` via WebSocket THEN the resolver throws an error message "not implemented" and the WebSocket connection fails to establish the subscription

**1.2** WHEN a client sends a GraphQL subscription request for `screenTimeUpdate` via WebSocket THEN the resolver throws an error message "not implemented" and the WebSocket connection fails to establish the subscription

**1.3** WHEN a device connects/disconnects or screen time metrics are updated via mutations THEN the backend does not publish events to any active subscriptions (no real-time push to subscribers)

**1.4** WHEN the Dashboard attempts to display real-time device status via subscription THEN it receives an error instead of live updates

**1.5** WHEN device agents attempt to listen for real-time updates via subscription THEN they receive an error and cannot react to backend state changes

### Expected Behavior (Correct)

**2.1** WHEN a client sends a GraphQL subscription request for `deviceStatusChange` via WebSocket THEN the WebSocket connection establishes successfully and the resolver registers the subscription without errors

**2.2** WHEN a client sends a GraphQL subscription request for `screenTimeUpdate` via WebSocket THEN the WebSocket connection establishes successfully and the resolver registers the subscription without errors

**2.3** WHEN a device connects (heartbeat received) THEN the backend SHALL publish a `deviceStatusChange` event to all active subscribers with payload `{ id: string, status: "online"|"offline", timestamp: datetime }`

**2.4** WHEN a device disconnects (heartbeat timeout or explicit disconnect) THEN the backend SHALL publish a `deviceStatusChange` event to all active subscribers with payload `{ id: string, status: "offline", timestamp: datetime }`

**2.5** WHEN new screen time metrics are recorded (via mutation `recordScreenTime`) THEN the backend SHALL publish a `screenTimeUpdate` event to all active subscribers with payload `{ device_id: string, duration_ms: number, app: string, timestamp: datetime }`

**2.6** WHEN the Dashboard opens a subscription for `deviceStatusChange` THEN it SHALL receive real-time events and display updated device status within 500ms of the event being published

**2.7** WHEN a device agent opens a subscription for `screenTimeUpdate` THEN it SHALL receive real-time events and can update local caches/state within 500ms of the event being published

### Unchanged Behavior (Regression Prevention)

**3.1** WHEN a client sends a GraphQL query (non-subscription) THEN the system SHALL CONTINUE TO execute it normally over HTTP without WebSocket involvement

**3.2** WHEN a client sends a GraphQL mutation (non-subscription) THEN the system SHALL CONTINUE TO execute it normally over HTTP without WebSocket involvement

**3.3** WHEN a device sends a heartbeat via HTTP (POST /devices/heartbeat) THEN the system SHALL CONTINUE TO update device status in the database without disruption from subscription logic

**3.4** WHEN a client disconnects from the WebSocket THEN the system SHALL CONTINUE TO function normally for other connected clients and background jobs

**3.5** WHEN the GraphQL schema is queried (introspection query) THEN the system SHALL CONTINUE TO return the full schema definition including subscription types without changes

**3.6** WHEN device credentials or user authentication is checked THEN the system SHALL CONTINUE TO enforce RLS/authorization at the database layer without changes to auth flow

**3.7** WHEN no clients are subscribed to an event THEN the backend SHALL CONTINUE TO process device connections and screen time recordings normally without publishing (no-op for publishing)

---

## Bug Condition Derivation

### Bug Condition Function

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type SubscriptionRequest = {
    subscriptionType: "deviceStatusChange" | "screenTimeUpdate",
    clientId: string,
    transportMode: "websocket"
  }
  OUTPUT: boolean

  RETURN (
    subscriptionType ∈ {"deviceStatusChange", "screenTimeUpdate"} AND
    transportMode = "websocket" AND
    resolverImplementation = "throw Error('not implemented')"
  )
END FUNCTION
```

### Fix Checking Property (Property Verification for Buggy Inputs)

```pascal
// Property: Buggy Subscriptions Now Resolve
FOR ALL X WHERE isBugCondition(X) DO
  result ← F'(X)  // Fixed resolver implementation

  ASSERT result.status = "established"
  ASSERT result.errorMessage = null
  ASSERT subscriptionIsActive(X.clientId, X.subscriptionType) = true
END FOR
```

### Preservation Checking Property (Non-Buggy Inputs Unchanged)

```pascal
// Property: HTTP Queries/Mutations Unaffected
FOR ALL X WHERE (transportMode = "http") DO
  ASSERT F(X) = F'(X)  // Behavior identical before and after fix
END FOR

// Property: Event Publishing Only When Subscribers Exist
FOR ALL X WHERE (subscriptionCount = 0) DO
  result ← publishEvent(X)
  ASSERT performanceOverhead < 5ms  // No-op publishing is negligible
END FOR
```

---

## Key Definitions

| Term                         | Definition                                                                |
| ---------------------------- | ------------------------------------------------------------------------- |
| **WebSocket Connection**     | Bidirectional persistent connection for real-time event delivery          |
| **Subscription Resolver**    | GraphQL resolver function that registers a client to receive events       |
| **Event Publisher**          | Backend service that broadcasts events to all registered subscribers      |
| **F**                        | Original (unfixed) resolver code - throws "not implemented"               |
| **F'**                       | Fixed resolver code - properly handles subscriptions and publishes events |
| **isBugCondition(X)**        | Identifies subscription requests that trigger the bug                     |
| **Real-time Latency Budget** | Maximum 500ms from event publication to client reception                  |
