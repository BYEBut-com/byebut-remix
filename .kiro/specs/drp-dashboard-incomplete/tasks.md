# Implementation Tasks: DRP Dashboard Incomplete

**Feature**: DRP (Disaster Recovery Protocol) Dashboard UI Integration  
**Spec Reference**: See `bugfix.md` (Bug Condition §1, Expected Behavior §2, Preservation §3)  
**Status**: Ready for implementation  
**Priority**: High (Blocks developer visibility into system health)  
**Timeline**: 5-7 business days

---

## Overview

This task list implements a complete Next.js frontend for the DRP Orchestrator backend. The backend (`DrpOrchestrator`, 700 lines, Rust) is live on port 8080 with two operational endpoints:

- `GET /api/v1/drp/status` — System health snapshot (CPU, memory, service status, health_state)
- `POST /api/v1/drp/smoke-test` — Execute orchestration smoke tests, return results

**Acceptance Criteria (ALL must pass)**:

1. ✅ DRP Status Panel renders on `/ide` dashboard without errors
2. ✅ System health metrics display (CPU %, memory %, health_state: healthy|degraded|critical)
3. ✅ "Run Smoke Test" button executes `POST /api/v1/drp/smoke-test` and displays results
4. ✅ Health status updates periodically (every 30s) without breaking other dashboard components
5. ✅ Color-coded health indicators (green=healthy, yellow=degraded, red=critical)
6. ✅ Mobile-responsive layout (tablet, phone)
7. ✅ All tests pass (unit, integration, E2E)
8. ✅ No regressions in existing dashboard components, auth, or mobile layout

---

## Phase 1: Setup & Verification (1.0 days)

### Task 1.1: Verify Backend Endpoints Live

**Time Budget**: 30 minutes  
**Owner**: Engineer  
**Acceptance**:

- [-] Run curl/Postman test: `GET http://localhost:8080/api/v1/drp/status`
- [~] Verify response schema:
  ```json
  {
    "health_state": "healthy|degraded|critical",
    "cpu_usage_percent": 45.2,
    "memory_usage_percent": 67.8,
    "services": [...],
    "last_update_timestamp": "2026-10-01T12:34:56Z",
    "uptime_seconds": 86400
  }
  ```
- [~] Confirm response status code = 200
- [~] Document endpoint schema in `docs/DRP_API.md`
- [~] _Requirements: 2.2_

**Checklist**:

- [~] Port 8080 accessible from localhost
- [~] Rust sidecar running (`cargo run --release` or `systemctl status rust-sidecar`)
- [~] Express backend port 3002 accessible
- [~] Next.js port 3000 accessible

---

### Task 1.2: Verify Smoke Test Endpoint

**Time Budget**: 30 minutes  
**Owner**: Engineer  
**Acceptance**:

- [~] Run curl/Postman test: `POST http://localhost:8080/api/v1/drp/smoke-test` with body:
  ```json
  { "duration_seconds": 5 }
  ```
- [ ] Verify response schema:
  ```json
  {
    "test_id": "uuid-string",
    "status": "passed|failed|timeout",
    "execution_time_ms": 5234,
    "test_results": [
      {
        "test_name": "heartbeat_check",
        "passed": true,
        "message": "All services responding"
      }
    ],
    "summary": "2/2 tests passed"
  }
  ```
- [~] Confirm response status code = 200 or 202
- [~] Document in `docs/DRP_API.md`
- [~] _Requirements: 2.3, 2.4_

**Checklist**:

- [~] Endpoint responds in <10 seconds
- [~] Response JSON is parseable
- [~] `test_results` array populated
- [~] `execution_time_ms` > 0

---

### Task 1.3: Create DRP API Type Definitions

**Time Budget**: 45 minutes  
**Owner**: Engineer  
**File**: `landing-next/src/types/drp.ts`  
**Acceptance**:

- [~] Export TypeScript interfaces:
  - `DRPHealthState` (enum: 'healthy' | 'degraded' | 'critical')
  - `DRPStatusResponse` (includes health_state, metrics, services array)
  - `DRPSmokeTestRequest` (duration_seconds)
  - `DRPTestResult` (test_name, passed, message, duration_ms)
  - `DRPSmokeTestResponse` (test_id, status, execution_time_ms, test_results, summary)
- [~] Add JSDoc comments for each interface
- [~] Ensure Zod schema export for validation
- [~] No `any` types
- [~] TypeScript strict mode passes
- [~] _Requirements: 2.2, 2.3, 2.4_

**Checklist**:

- [~] File created at exact path
- [~] All 5 interfaces exported
- [~] Zod schema validation available
- [~] `npm run type-check` passes

---

### Task 1.4: Create DRP API Client Service

**Time Budget**: 1 hour  
**Owner**: Engineer  
**File**: `landing-next/src/lib/drp-client.ts`  
**Acceptance**:

- [~] Implement `DRPClient` class with methods:
  - `getStatus(): Promise<DRPStatusResponse>` — Calls `GET /api/v1/drp/status` via Express proxy
  - `runSmokeTest(duration: number): Promise<DRPSmokeTestResponse>` — Calls `POST /api/v1/drp/smoke-test`
- [~] Add error handling with typed errors: `DRPClientError`
- [~] Add retry logic: 3 retries on network error with exponential backoff
- [~] Add request timeout: 30 seconds
- [~] Add logging: info on success, error on failure
- [~] Response validation using Zod schema
- [~] _Requirements: 2.2, 2.3_

**Implementation Details**:

```typescript
class DRPClient {
  private baseURL: string;
  private retries = 3;
  private timeout = 30000; // ms

  async getStatus(): Promise<DRPStatusResponse> {
    // GET /api/v1/drp/status (proxied via Express)
    // Validate response with Zod
    // Log result
    // Retry on network error
  }

  async runSmokeTest(duration: number): Promise<DRPSmokeTestResponse> {
    // POST /api/v1/drp/smoke-test
    // With retries and timeout
  }
}
```

**Checklist**:

- [~] File created with DRPClient export
- [~] Both methods implemented
- [~] Error handling with try-catch
- [~] Retry logic working (test with network mock)
- [ ] TypeScript strict mode passes
- [~] Unit tests cover success + 2 error cases

---

## Phase 2: Express Proxy Endpoints (1.5 days)

### Task 2.1: Create DRP Proxy Route in Express

**Time Budget**: 1 hour  
**Owner**: Engineer  
**File**: `server/routes/drp.ts`  
**Acceptance**:

- [~] Create `GET /api/v1/drp/status` endpoint
  - Calls Rust sidecar at `http://localhost:8080/api/v1/drp/status`
  - Validates response schema
  - Returns same schema to frontend
  - Status code: 200 on success, 502 on sidecar error
  - Logs request/response (with correlation ID)
- [~] Create `POST /api/v1/drp/smoke-test` endpoint
  - Calls Rust sidecar at `http://localhost:8080/api/v1/drp/smoke-test`
  - Accepts `{ duration_seconds: number }` body
  - Returns test results to frontend
  - Status code: 200 on success, 202 on async, 502 on sidecar error
- [~] Add authentication check: user must be authenticated
- [~] Add rate limiting: max 1 smoke test per 10 seconds per user
- [~] Add error logging with request ID
- [ ] _Requirements: 2.2, 2.3_

**Route Signature**:

```typescript
router.get('/api/v1/drp/status', authMiddleware, async (req, res) => {
  // Forward to sidecar, validate, return
});

router.post('/api/v1/drp/smoke-test', authMiddleware, rateLimitMiddleware, async (req, res) => {
  // Forward to sidecar, validate, return
});
```

**Checklist**:

- [~] Routes mounted in `server/index.ts` or included via `app.use()`
- [~] Both endpoints respond with correct status codes
- [~] Error responses include `error` field
- [~] Logs include timestamp and request ID
- [~] Rate limiting works (test with rapid requests)

---

### Task 2.2: Add Express Proxy Error Handling

**Time Budget**: 45 minutes  
**Owner**: Engineer  
**Acceptance**:

- [~] Wrap sidecar calls in try-catch
- [~] Return 502 Bad Gateway if sidecar unreachable
- [~] Return 504 Gateway Timeout if sidecar timeout (>30s)
- [~] Return 400 Bad Request if body validation fails
- [~] Include error message in response: `{ error: "...", request_id: "..." }`
- [~] Log all errors with severity level (error, warn, info)
- [~] Add request ID correlation for debugging
- [~] _Requirements: 2.3, 3.2_

**Error Response Format**:

```json
{
  "error": "Sidecar unreachable",
  "request_id": "uuid",
  "status_code": 502
}
```

**Checklist**:

- [~] 502 error on network failure
- [~] 504 error on timeout
- [~] 400 error on bad request
- [~] Correlation ID in response
- [~] Logs include error stack trace

---

### Task 2.3: Add CORS Headers for Frontend

**Time Budget**: 30 minutes  
**Owner**: Engineer  
**Acceptance**:

- [~] Enable CORS for DRP endpoints from Next.js origin
- [~] Allow credentials (if using session-based auth)
- [~] Verify frontend can fetch from `/api/v1/drp/*`
- [~] No preflight errors in browser console
- [~] _Requirements: 3.1_

**Checklist**:

- [~] CORS middleware configured
- [~] Access-Control-Allow-Origin set to Next.js URL
- [~] Access-Control-Allow-Credentials: true
- [~] Test with actual frontend fetch call

---

## Phase 3: Frontend Components (2.0 days)

### Task 3.1: Create DRPStatusPanel Component

**Time Budget**: 2 hours  
**Owner**: Engineer  
**File**: `landing-next/src/components/ide/DRPStatusPanel.tsx`  
**Acceptance**:

- [~] React functional component with hooks
- [~] Display health status with color-coded indicator:
  - Green circle + "Healthy" for `health_state === "healthy"`
  - Yellow circle + "Degraded" for `health_state === "degraded"`
  - Red circle + "Critical" for `health_state === "critical"`
- [~] Display metrics in grid layout:
  - CPU Usage: `{cpu_usage_percent}%` with progress bar
  - Memory Usage: `{memory_usage_percent}%` with progress bar
  - Last Update: `{timestamp}` human-readable format (e.g., "2 minutes ago")
  - Uptime: `{uptime_seconds}` formatted (e.g., "1d 3h 45m")
- [~] Display services list (if available in response):
  - Service name, status (up/down), last check time
- [~] Loading state: skeleton loader while fetching
- [~] Error state: error card with retry button
- [~] Mobile responsive: stack vertically on <768px
- [~] _Requirements: 2.1, 2.2, 2.5, 2.6_

**Component Structure**:

```typescript
export const DRPStatusPanel: React.FC<{ onError?: (err: Error) => void }> = () => {
  const [status, setStatus] = useState<DRPStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  useEffect(() => {
    // Fetch status on mount
    // Set up 30s interval for updates
    // Cleanup on unmount
  }, []);

  if (loading) return <DRPStatusPanelSkeleton />;
  if (error) return <DRPStatusPanelError error={error} onRetry={...} />;

  return (
    <div className="drp-status-panel">
      {/* Health indicator */}
      {/* Metrics grid */}
      {/* Services list */}
    </div>
  );
};
```

**Checklist**:

- [~] Component renders without errors
- [~] All 4 metrics display
- [~] Color coding works for all 3 health states
- [~] Loading state shows skeleton
- [~] Error state shows retry button
- [~] Mobile layout tested (DevTools)
- [ ] TypeScript strict mode passes

---

### Task 3.2: Create DRPSmokeTestPanel Component

**Time Budget**: 2 hours  
**Owner**: Engineer  
**File**: `landing-next/src/components/ide/DRPSmokeTestPanel.tsx`  
**Acceptance**:

- [~] React functional component
- [~] "Run Smoke Test" button (primary style, disabled while running)
- [~] Input field: duration in seconds (default 5, min 1, max 60)
- [~] Test running state: show spinner + "Running tests..."
- [~] Test results display after completion:
  - Test ID (UUID, copiable)
  - Overall status: "✓ Passed" (green) or "✗ Failed" (red)
  - Execution time: "{execution_time_ms}ms"
  - Individual test results in table:
    - Test Name | Status | Message | Duration
  - Summary: "{X}/{Y} tests passed"
- [~] Error state: error message + retry button
- [~] Previous test results: show last 3 test runs in collapsible history
- [ ] Mobile responsive: stack vertically on <768px
- [~] _Requirements: 2.3, 2.4, 2.5_

**Component Structure**:

```typescript
export const DRPSmokeTestPanel: React.FC = () => {
  const [duration, setDuration] = useState(5);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<DRPSmokeTestResponse | null>(null);
  const [history, setHistory] = useState<DRPSmokeTestResponse[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function handleRunTest() {
    setRunning(true);
    // Call drp-client.runSmokeTest(duration)
    // Update result, history, error
    // Set running = false
  }

  return (
    <div className="drp-smoke-test-panel">
      {/* Duration input + Run button */}
      {/* Results display */}
      {/* History */}
    </div>
  );
};
```

**Checklist**:

- [ ] Component renders without errors
- [~] Button executes test and shows results
- [~] Loading state works (spinner + disabled button)
- [~] All test results fields display
- [~] History shows last 3 results
- [~] Mobile layout tested
- [ ] TypeScript strict mode passes

---

### Task 3.3: Integrate DRP Panels into IDEDashboard

**Time Budget**: 1.5 hours  
**Owner**: Engineer  
**File**: `landing-next/src/components/ide/IDEDashboard.tsx` (modify)  
**Acceptance**:

- [~] Import DRPStatusPanel and DRPSmokeTestPanel
- [~] Add DRP section to dashboard layout:
  - Position: After PredictionsPanel or in dedicated sidebar
  - Layout: Two columns on desktop, stacked on mobile
  - Container: light gray background card with border
  - Spacing: consistent with other panels (use Tailwind `gap-4`, `p-6`)
- [~] Add collapse/expand toggle for each DRP panel (optional)
- [~] Add "System Health" section header with icon
- [~] Ensure layout doesn't break other dashboard sections
- [~] Test on mobile, tablet, desktop
- [~] _Requirements: 2.1, 3.1, 3.4_

**Layout Integration**:

```typescript
// In IDEDashboard.tsx render()
<div className="drp-section">
  <h2 className="text-xl font-semibold">System Health</h2>
  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
    <DRPStatusPanel />
    <DRPSmokeTestPanel />
  </div>
</div>
```

**Checklist**:

- [~] Both panels render in IDEDashboard
- [~] Layout doesn't overlap other components
- [~] Mobile layout verified (no horizontal scroll)
- [~] Responsive breakpoints work (tablet + phone)
- [~] No console errors

---

### Task 3.4: Add Responsive Design & CSS Styling

**Time Budget**: 1 hour  
**Owner**: Engineer  
**File**: `landing-next/src/components/ide/ide.module.css` (new) or use Tailwind in components  
**Acceptance**:

- [~] DRP panels styled with consistent design:
  - Border: 1px solid #e5e7eb (light gray)
  - Background: #ffffff
  - Padding: 1.5rem (24px)
  - Border-radius: 8px
  - Box-shadow: 0 1px 3px rgba(0,0,0,0.1)
- [~] Progress bars styled:
  - Height: 8px
  - Border-radius: 4px
  - Background: #e5e7eb
  - Fill colors: green (#10b981) for <70%, yellow (#f59e0b) for 70-85%, red (#ef4444) for >85%
- [~] Health indicator circle:
  - Width: 20px, height: 20px
  - Green: #10b981, Yellow: #f59e0b, Red: #ef4444
- [~] Mobile (<768px): all panels stack vertically, full width
- [~] Tablet (768px-1024px): 2-column grid with wrapping
- [~] Desktop (>1024px): flexible layout with fixed widths
- [~] Hover effects: cards slightly lift on hover
- [~] _Requirements: 2.5, 3.6_

**Checklist**:

- [~] All colors match spec
- [~] Progress bars animate smoothly
- [~] Mobile layout is readable and tappable (min 44px button height)
- [~] Desktop layout has appropriate max-widths
- [~] No layout shift on data load (skeleton prevents CLS)

---

## Phase 4: Real-Time Updates & Polling (1.5 days)

### Task 4.1: Implement Periodic Health Status Polling

**Time Budget**: 1 hour  
**Owner**: Engineer  
**File**: `landing-next/src/hooks/useDRPStatus.ts` (new)  
**Acceptance**:

- [~] Create custom hook `useDRPStatus()`
- [~] Poll `/api/v1/drp/status` every 30 seconds when component is mounted
- [~] Stop polling when component unmounts or user navigates away
- [~] Update state only if data changed (prevent unnecessary re-renders)
- [~] Implement exponential backoff on errors (retry at 5s, 10s, 20s)
- [~] Max retries: 3 before showing error state
- [~] Return: `{ status, loading, error, lastUpdate, refresh }`
- [~] `refresh()` method for manual refresh (before next scheduled poll)
- [~] _Requirements: 2.6, 3.5_

**Hook Implementation**:

```typescript
export const useDRPStatus = () => {
  const [status, setStatus] = useState<DRPStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const retryCountRef = useRef(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const fetchStatus = useCallback(async () => {
    // Call drp-client.getStatus()
    // Update state
    // Handle errors with backoff
  }, []);

  useEffect(() => {
    // Fetch on mount
    fetchStatus();
    // Set up 30s interval
    intervalRef.current = setInterval(fetchStatus, 30000);
    // Cleanup on unmount
    return () => clearInterval(intervalRef.current!);
  }, [fetchStatus]);

  return { status, loading, error, lastUpdate, refresh: fetchStatus };
};
```

**Checklist**:

- [~] Hook polls every 30 seconds
- [~] Cleanup happens on unmount
- [~] Exponential backoff works
- [~] Manual refresh works (updates before next interval)
- [~] State updates don't trigger re-renders if data unchanged
- [ ] TypeScript strict mode passes

---

### Task 4.2: Add Visibility API Integration (Stop Polling When Hidden)

**Time Budget**: 45 minutes  
**Owner**: Engineer  
**File**: Modify `landing-next/src/hooks/useDRPStatus.ts`  
**Acceptance**:

- [~] Listen for `visibilitychange` event on document
- [~] Pause polling when tab is hidden (document.hidden = true)
- [~] Resume polling when tab is visible again
- [~] Fetch fresh status immediately upon visibility (don't wait for next interval)
- [~] Clean up event listener on component unmount
- [ ] _Requirements: 2.6, 3.5_

**Implementation**:

```typescript
useEffect(() => {
  const handleVisibilityChange = () => {
    if (document.hidden) {
      // Pause polling: clear interval
      clearInterval(intervalRef.current!);
    } else {
      // Resume: fetch immediately, then set interval
      fetchStatus();
      intervalRef.current = setInterval(fetchStatus, 30000);
    }
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
}, [fetchStatus]);
```

**Checklist**:

- [~] Event listener added on mount
- [~] Event listener removed on unmount
- [~] Polling pauses when tab is hidden
- [~] Polling resumes and fetches fresh data on visibility
- [~] No memory leaks (test with React DevTools Profiler)

---

### Task 4.3: Add "Last Updated" Time Display

**Time Budget**: 30 minutes  
**Owner**: Engineer  
**File**: Modify `landing-next/src/components/ide/DRPStatusPanel.tsx`  
**Acceptance**:

- [~] Display human-readable last update time:
  - Format: "Updated 2 minutes ago" or "Updated just now"
  - Use relative time library (e.g., `date-fns` `formatDistanceToNow`)
- [~] Update timestamp on each poll
- [~] Show loading spinner while fetching
- [~] Show "Updating..." text during fetch
- [~] Display last successful update time even if current fetch fails
- [~] _Requirements: 2.2, 2.6_

**Checklist**:

- [~] Timestamp updates on each poll
- [~] Relative time formats correctly
- [~] Loading state displays "Updating..."
- [~] Works on mobile (not cut off)

---

## Phase 5: Integration Tests (1.0 days)

### Task 5.1: Write Exploratory Test for Bug Condition

**Time Budget**: 1.5 hours  
**Owner**: Engineer  
**File**: `landing-next/__tests__/drp-dashboard.exploratory.test.ts`  
**Acceptance**:

- [~] **Property 1: Bug Condition** - DRP Dashboard Missing
- [~] **CRITICAL**: Write this test BEFORE implementing the fix
- [~] **GOAL**: Surface counterexamples that demonstrate the bug exists
- [~] Test navigates to `/ide` route and attempts to view DRP status
- [~] Assert that without fix:
  - DRP status panel element does NOT exist (or is stub)
  - Smoke test button does NOT exist (or is stub)
  - No API calls to `/api/v1/drp/status` are made
- [~] Run test on UNFIXED code — expect FAILURE (this confirms the bug exists)
- [~] Document counterexample: "User navigates to /ide, expects to see DRP status panel, but component is missing or stubbed"
- [~] _Requirements: 1.1, 1.2, 1.3_

**Test Structure**:

```typescript
describe('DRP Dashboard - Bug Condition (Exploratory)', () => {
  it('should confirm DRP status panel is missing on /ide route (BUG)', async () => {
    const { page } = await setupE2E();
    await page.goto('http://localhost:3000/ide');

    // Assert DRP status panel DOES NOT exist
    const statusPanel = await page.$('.drp-status-panel');
    expect(statusPanel).toBeNull();

    // Assert smoke test button DOES NOT exist
    const smokeTestButton = await page.$('[data-testid="run-smoke-test-btn"]');
    expect(smokeTestButton).toBeNull();

    // Assert no API call to DRP status
    const networkLogs = captureNetworkLogs();
    expect(networkLogs).not.toContainEqual(
      expect.objectContaining({ url: /\/api\/v1\/drp\/status/ })
    );
  });
});
```

**Checklist**:

- [~] Test file created
- [~] Test runs and FAILS on unfixed code (expected)
- [~] Failure message is clear ("element not found", etc.)
- [~] Test is ready for re-run after implementation (should PASS)

---

### Task 5.2: Write Preservation Tests (Before Fix)

**Time Budget**: 1.5 hours  
**Owner**: Engineer  
**File**: `landing-next/__tests__/drp-dashboard.preservation.test.ts`  
**Acceptance**:

- [~] **Property 2: Preservation** - Non-DRP Dashboard Behavior Unchanged
- [~] **IMPORTANT**: Follow observation-first methodology
- [~] Observe behavior on UNFIXED code:
  - Other dashboard panels render (PredictionsPanel, etc.)
  - Navigation works (can go to /dashboard, /auth, etc.)
  - Auth middleware still enforces login
  - Mobile layout still responsive
- [~] Write property-based tests that assert observed behavior patterns from Preservation Requirements (§3 in bugfix.md):
  - 3.1: Other dashboard panels render unchanged
  - 3.2: Backend DRP endpoints respond with same schema
  - 3.3: Auth checks still protect /ide route
  - 3.4: PredictionsPanel renders without layout conflicts
  - 3.5: Cleanup behavior: polling stops on navigation away
  - 3.6: Mobile layout responsive
- [~] Use property-based test framework (e.g., fast-check for comprehensive input generation)
- [~] Verify tests PASS on UNFIXED code (confirms baseline behavior to preserve)
- [~] _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

**Test Structure**:

```typescript
describe('DRP Dashboard - Preservation Tests', () => {
  it('should preserve other dashboard panels rendering', async () => {
    const { page } = await setupE2E();
    await page.goto('http://localhost:3000/ide');

    // Assert PredictionsPanel exists
    const predictionsPanel = await page.$('[data-testid="predictions-panel"]');
    expect(predictionsPanel).toBeTruthy();

    // Assert no layout shifts
    // (use Cumulative Layout Shift API or screenshot comparison)
  });

  it('should preserve auth checks on /ide route', async () => {
    // Clear session cookie
    // Try to access /ide
    // Expect redirect to /auth
  });

  it('should preserve mobile responsive layout', async () => {
    await page.setViewportSize({ width: 375, height: 667 }); // iPhone
    await page.goto('http://localhost:3000/ide');
    // Assert all content is visible (no horizontal overflow)
    // Assert elements stack vertically
  });

  it('should stop polling on navigation away', async () => {
    const { page } = await setupE2E();
    await page.goto('http://localhost:3000/ide');

    // Start monitoring network
    const networkRequests = [];
    page.on('request', (req) => networkRequests.push(req.url()));

    // Count DRP status requests in first 2 minutes
    const initialRequests = networkRequests.filter((url) =>
      url.includes('/api/v1/drp/status')
    ).length;

    // Navigate away
    await page.goto('http://localhost:3000/dashboard');

    // Wait 60s (should be 0 new DRP requests)
    await page.waitForTimeout(60000);

    const finalRequests = networkRequests.filter((url) =>
      url.includes('/api/v1/drp/status')
    ).length;

    expect(finalRequests).toBe(initialRequests); // No new requests after navigation
  });
});
```

**Checklist**:

- [ ] Test file created
- [~] All 6 preservation tests written
- [~] Tests run and PASS on unfixed code (confirms baseline)
- [~] Tests cover both desktop and mobile viewports
- [~] Tests ready for re-run after implementation (should still PASS)

---

### Task 5.3: Write Unit Tests for DRP Components

**Time Budget**: 2 hours  
**Owner**: Engineer  
**File**:

- `landing-next/src/components/ide/__tests__/DRPStatusPanel.test.tsx`
- `landing-next/src/components/ide/__tests__/DRPSmokeTestPanel.test.tsx`

**Acceptance**:

- [~] DRPStatusPanel tests:
  - Render with loading state (skeleton shows)
  - Render with success data (all metrics display)
  - Render with error state (error message + retry button)
  - Color coding: green for healthy, yellow for degraded, red for critical
  - Progress bars display correct percentages
  - Mobile layout: elements stack vertically on <768px
  - Last update time formats correctly
- [~] DRPSmokeTestPanel tests:
  - Render with initial state (input + button)
  - Run smoke test: button disabled during execution
  - Display test results after completion
  - Show history of last 3 tests
  - Render error state on API failure
  - Duration input validates (min 1, max 60)
  - Mobile layout stacks vertically
- [~] All tests mock `drp-client.ts` API calls (use Jest mocks)
- [~] Coverage target: ≥85% for both components
- [~] _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

**Mock Setup**:

```typescript
jest.mock('@/lib/drp-client', () => ({
  DRPClient: {
    getStatus: jest.fn(() =>
      Promise.resolve({
        health_state: 'healthy',
        cpu_usage_percent: 45.2,
        memory_usage_percent: 67.8,
        // ...
      })
    ),
    runSmokeTest: jest.fn(() =>
      Promise.resolve({
        test_id: 'uuid',
        status: 'passed',
        // ...
      })
    ),
  },
}));
```

**Checklist**:

- [~] Both test files created
- [~] 7+ tests per component
- [~] All mocks set up correctly
- [~] `npm run test -- drp` passes
- [~] Coverage ≥85% (use `npm run test -- --coverage`)
- [~] No warnings or errors

---

### Task 5.4: Write Integration Tests with Express Proxy

**Time Budget**: 1.5 hours  
**Owner**: Engineer  
**File**: `server/__tests__/drp-proxy.integration.test.ts`  
**Acceptance**:

- [~] Test Express `GET /api/v1/drp/status` route:
  - Mock Rust sidecar response
  - Verify Express forwards request correctly
  - Verify response schema matches
  - Verify error handling (502 on sidecar error, 504 on timeout)
- [~] Test Express `POST /api/v1/drp/smoke-test` route:
  - Mock Rust sidecar response
  - Verify Express forwards request with body
  - Verify rate limiting (max 1 test per 10s)
  - Verify error handling
- [~] Test auth middleware: requests without auth token rejected (401)
- [~] Test CORS headers: response includes correct CORS headers
- [~] Coverage target: ≥80% for proxy routes
- [~] _Requirements: 2.2, 2.3, 2.1_

**Test Setup**:

```typescript
describe('DRP Proxy Routes', () => {
  let app: Express.Application;
  let sidecarMock: nock.Scope;

  beforeAll(() => {
    app = setupTestApp(); // Express app with DRP routes
  });

  it('GET /api/v1/drp/status should forward to sidecar', async () => {
    sidecarMock = nock('http://localhost:8080').get('/api/v1/drp/status').reply(200, {
      health_state: 'healthy',
      cpu_usage_percent: 45.2,
      // ...
    });

    const response = await request(app)
      .get('/api/v1/drp/status')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(response.body.health_state).toBe('healthy');
    expect(sidecarMock.isDone()).toBe(true);
  });

  it('should return 502 if sidecar unreachable', async () => {
    sidecarMock = nock('http://localhost:8080')
      .get('/api/v1/drp/status')
      .replyWithError('ECONNREFUSED');

    const response = await request(app)
      .get('/api/v1/drp/status')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(502);

    expect(response.body.error).toBeDefined();
  });

  it('should enforce rate limiting on smoke test', async () => {
    // Call smoke test 2x rapidly
    // First call should succeed (200/202)
    // Second call should be rate limited (429)
  });
});
```

**Checklist**:

- [~] Test file created with Express app mock
- [~] At least 8 integration tests
- [~] Sidecar mocking works (use `nock` or `supertest`)
- [~] `npm run test -- drp-proxy` passes
- [~] Coverage ≥80%
- [~] No flaky tests (run 3x to verify)

---

## Phase 6: E2E Tests (1.0 days)

### Task 6.1: Write End-to-End Test: Full DRP Flow

**Time Budget**: 2 hours  
**Owner**: Engineer  
**File**: `landing-next/e2e/drp-dashboard.e2e.spec.ts` (using Playwright or Cypress)  
**Acceptance**:

- [~] E2E test flow:
  1. User logs in at `/auth`
  2. User navigates to `/ide`
  3. DRP Status Panel loads and displays health metrics
  4. DRP Smoke Test Panel displays
  5. User clicks "Run Smoke Test"
  6. Test runs (3-10 seconds)
  7. Results display with pass/fail status
  8. Health status auto-updates (wait 35s, verify new data)
  9. User navigates to `/dashboard`
  10. Polling stops (verify no DRP API calls for 60s)
- [~] Test runs against live servers (Next.js 3000, Express 3002, Rust Sidecar 8080)
- [~] Screenshots captured at each step
- [~] Test validates all requirements from §2 of bugfix.md
- [~] _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.4, 3.5_

**Test Outline** (Playwright):

```typescript
import { test, expect } from '@playwright/test';

test('DRP Dashboard E2E: Full Flow', async ({ page }) => {
  // 1. Login
  await page.goto('http://localhost:3000/auth?mode=login');
  await page.fill('input[name="email"]', 'test@example.com');
  await page.fill('input[name="password"]', 'password123');
  await page.click('button[type="submit"]');
  await page.waitForURL('http://localhost:3000/dashboard');

  // 2. Navigate to /ide
  await page.goto('http://localhost:3000/ide');

  // 3. Verify DRP panels load
  const statusPanel = await page.$('.drp-status-panel');
  expect(statusPanel).toBeTruthy();

  const smokeTestPanel = await page.$('.drp-smoke-test-panel');
  expect(smokeTestPanel).toBeTruthy();

  // 4. Verify health metrics display
  const cpuUsage = await page.textContent('[data-testid="cpu-usage"]');
  expect(cpuUsage).toMatch(/\d+%/);

  // 5. Run smoke test
  await page.click('button:has-text("Run Smoke Test")');
  await page.waitForSelector('[data-testid="test-running"]');

  // 6. Wait for results
  await page.waitForSelector('[data-testid="test-results"]', { timeout: 15000 });
  const testResult = await page.textContent('[data-testid="test-status"]');
  expect(testResult).toMatch(/passed|failed/i);

  // 7. Verify auto-update (wait 35s for next poll)
  const initialTimestamp = await page.textContent('[data-testid="last-update"]');
  await page.waitForTimeout(35000);
  const updatedTimestamp = await page.textContent('[data-testid="last-update"]');
  expect(updatedTimestamp).not.toBe(initialTimestamp);

  // 8. Navigate away and verify polling stops
  await page.goto('http://localhost:3000/dashboard');
  const networkMonitor = new Set();
  page.on('response', (res) => {
    if (res.url().includes('/api/v1/drp')) {
      networkMonitor.add(res.url());
    }
  });

  await page.waitForTimeout(60000);
  expect(networkMonitor.size).toBe(0); // No new DRP API calls
});
```

**Checklist**:

- [~] Test file created with Playwright syntax
- [~] Test runs successfully against live servers
- [~] Screenshots captured at key steps (saved to `test-results/`)
- [~] All 9 steps execute without errors
- [~] Test takes <2 minutes to run
- [~] Test is repeatable (can run multiple times without flaking)

---

### Task 6.2: Write E2E Test: Mobile Responsiveness

**Time Budget**: 1 hour  
**Owner**: Engineer  
**File**: `landing-next/e2e/drp-dashboard-mobile.e2e.spec.ts`  
**Acceptance**:

- [~] Test on mobile viewports (iPhone 12: 390x844, iPhone SE: 375x667)
- [~] Test on tablet viewport (iPad: 768x1024)
- [~] Verify DRP panels stack vertically (no horizontal scroll)
- [~] Verify buttons are tappable (min 44px height)
- [~] Verify text is readable (no cutoff, appropriate font size)
- [~] Verify form inputs are accessible (not too small)
- [~] Test touch interactions: tap "Run Smoke Test" button
- [~] _Requirements: 3.6_

**Test Outline**:

```typescript
test.describe('DRP Dashboard Mobile Responsiveness', () => {
  test('should render correctly on iPhone', async ({ page }) => {
    page.setViewportSize({ width: 390, height: 844 });
    await page.goto('http://localhost:3000/ide');

    // Verify no horizontal scroll
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
    const viewportWidth = 390;
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth);

    // Verify buttons are tappable (≥44px height)
    const runBtn = await page.$('button:has-text("Run Smoke Test")');
    const boundingBox = await runBtn.boundingBox();
    expect(boundingBox.height).toBeGreaterThanOrEqual(44);

    // Tap button and verify response
    await runBtn.tap();
    await page.waitForSelector('[data-testid="test-running"]');
  });

  test('should render correctly on iPad', async ({ page }) => {
    page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('http://localhost:3000/ide');

    // Verify layout (can be 2-column on tablet)
    const statusPanel = await page.$('.drp-status-panel');
    const smokePanel = await page.$('.drp-smoke-test-panel');
    expect(statusPanel).toBeTruthy();
    expect(smokePanel).toBeTruthy();
  });
});
```

**Checklist**:

- [ ] Test file created
- [~] Tests run on 3+ device viewports
- [~] All assertions pass
- [~] Test takes <1 minute to run

---

## Phase 7: Verification & Acceptance (1.0 days)

### Task 7.1: Verify All Tests Pass (Exploratory → Expected Behavior)

**Time Budget**: 1 hour  
**Owner**: Engineer  
**Acceptance**:

- [~] Re-run exploratory test from Task 5.1: **MUST NOW PASS** (bug is fixed)
  - DRP status panel exists
  - Smoke test button exists
  - API calls are made
- [~] Re-run preservation tests from Task 5.2: **MUST STILL PASS** (no regressions)
  - Other dashboard panels render
  - Auth still enforced
  - Mobile layout responsive
  - Polling stops on navigation
- [~] Run all unit tests: `npm run test -- drp` **MUST PASS** with ≥85% coverage
- [~] Run integration tests: `npm run test -- drp-proxy` **MUST PASS** with ≥80% coverage
- [~] Run E2E tests: `npm run test:e2e -- drp` **MUST PASS**
- [~] No console errors or warnings
- [~] _Requirements: ALL_

**Command Sequence**:

```bash
# Unit + Integration tests
npm run test -- drp --coverage

# E2E tests
npm run test:e2e -- drp-dashboard.e2e.spec.ts

# Type checking
npm run type-check

# Linting
npm run lint
```

**Checklist**:

- [~] All unit tests pass
- [~] All integration tests pass
- [~] All E2E tests pass
- [~] Coverage reports generated (check `coverage/` directory)
- [~] No TS errors
- [~] No lint errors

---

### Task 7.2: Performance Verification

**Time Budget**: 1 hour  
**Owner**: Engineer  
**Acceptance**:

- [~] Measure First Contentful Paint (FCP) on `/ide`:
  - Target: <2.5 seconds
  - Baseline (without DRP): measure before implementation
  - With DRP: should add <500ms overhead
- [~] Measure Time to Interactive (TTI):
  - Target: <5 seconds
- [~] Measure bundle size impact:
  - DRP components should add <50KB (gzipped)
  - Run `npm run build` and check `.next/static/chunks/`
- [~] Verify no memory leaks:
  - Open DevTools Memory tab
  - Take heap snapshot on page load
  - Wait 2 minutes (multiple polls)
  - Take second heap snapshot
  - Compare: memory should not grow by >20MB
- [~] Verify polling doesn't block UI:
  - Run while polling, interact with dashboard
  - No lag or janky animations
- [~] _Requirements: 2.6, Performance Budget_

**Commands**:

```bash
npm run build
npm run start  # Start production build locally

# Measure with Lighthouse CI
npm run lighthouse:ci -- --url=http://localhost:3000/ide

# Check bundle size
npm run analyze
```

**Checklist**:

- [~] FCP <2.5s
- [~] TTI <5s
- [~] Bundle size impact <50KB
- [~] No memory leak (heap snapshot diff)
- [~] No UI blocking during polling

---

### Task 7.3: Documentation & Handoff

**Time Budget**: 1 hour  
**Owner**: Engineer  
**Files**:

- `docs/DRP_DASHBOARD.md` (new)
- `landing-next/src/components/ide/README.md` (update)

**Acceptance**:

- [~] Create user guide: `docs/DRP_DASHBOARD.md`
  - Overview: what is DRP dashboard, why it matters
  - Features: health status, smoke tests, periodic updates
  - Usage: how to interpret health metrics, run tests, understand results
  - Troubleshooting: common issues and solutions
- [~] Update component README: `landing-next/src/components/ide/README.md`
  - List all DRP components (DRPStatusPanel, DRPSmokeTestPanel)
  - Document props and hooks (useDRPStatus)
  - Explain integration with IDEDashboard
  - Document API contract with backend
- [~] Add JSDoc comments to all exported functions/components
- [~] Add links to backend docs (DRP Orchestrator, Rust sidecar)
- [~] _Requirements: Documentation_

**Checklist**:

- [~] `docs/DRP_DASHBOARD.md` created with 4 sections
- [~] `landing-next/src/components/ide/README.md` updated
- [~] All components have JSDoc comments
- [~] Markdown files are readable and well-organized
- [~] Links to backend docs work

---

### Task 7.4: Final Smoke Test (Manual)

**Time Budget**: 30 minutes  
**Owner**: Product / QA  
**Acceptance**:

- [~] Manually navigate to `/ide` on desktop, tablet, mobile
- [~] Verify DRP Status Panel displays correctly:
  - Health indicator is color-coded
  - All metrics (CPU, memory, uptime) are visible
  - "Last updated X minutes ago" displays
- [~] Manually click "Run Smoke Test":
  - Button is disabled during execution
  - Results appear after 5-10 seconds
  - Test ID, status, results table all visible
- [~] Verify auto-update works:
  - Last update time changes every 30 seconds
  - Metrics update periodically
- [~] Verify no layout issues on all viewports
- [~] Verify auth still works (log out, try to access `/ide`, redirected to `/auth`)
- [~] Verify cleanup (navigate to `/dashboard`, then wait 60s — no DRP API calls after)
- [ ] _Requirements: ALL_

**Test Devices**:

- [~] Desktop (Chrome 1920x1080)
- [~] Tablet (iPad landscape)
- [~] Mobile (iPhone portrait)

**Checklist**:

- [~] Manual testing complete
- [~] All features working as expected
- [~] No bugs found
- [~] Ready for production

---

## Acceptance Criteria (Final Checklist)

✅ **Code Quality**:

- [~] All code passes TypeScript strict mode
- [~] All code passes ESLint
- [~] No `any` types (except in test mocks)
- [~] All functions documented with JSDoc

✅ **Testing**:

- [~] Unit tests: ≥85% coverage for components
- [~] Integration tests: ≥80% coverage for proxy routes
- [~] E2E tests: full user flow validated
- [~] All tests pass (unit, integration, E2E)
- [~] Exploration test PASSES after fix (was failing before)
- [~] Preservation tests PASS before and after fix

✅ **Features**:

- [~] DRP Status Panel renders with all metrics
- [~] DRP Smoke Test Panel renders with button
- [~] Health status auto-updates every 30s
- [~] Smoke test execution works and displays results
- [~] Color-coded health indicators
- [~] Mobile responsive layout
- [~] Polling stops on navigation away
- [~] Error handling with retry

✅ **Performance**:

- [ ] FCP <2.5s
- [ ] TTI <5s
- [ ] Bundle size impact <50KB
- [~] No memory leaks

✅ **Documentation**:

- [~] User guide created (`docs/DRP_DASHBOARD.md`)
- [~] Component docs updated
- [~] JSDoc comments added
- [~] API contract documented

✅ **Regression Prevention**:

- [~] Other dashboard panels unaffected
- [~] Auth mechanism unchanged
- [~] API endpoints return same schema
- [~] Mobile layout patterns preserved
- [~] Cleanup behavior maintained

---

## Time Budget Summary

| Phase     | Task                      | Hours        | Status |
| --------- | ------------------------- | ------------ | ------ |
| **1**     | Setup & Verification      | 2.0          | ⏳     |
| **2**     | Express Proxy             | 2.75         | ⏳     |
| **3**     | Frontend Components       | 6.5          | ⏳     |
| **4**     | Real-Time Updates         | 2.25         | ⏳     |
| **5**     | Integration Tests         | 6.0          | ⏳     |
| **6**     | E2E Tests                 | 3.0          | ⏳     |
| **7**     | Verification & Acceptance | 3.5          | ⏳     |
| **TOTAL** |                           | **26 hours** | ⏳     |

**Realistic Timeline**: 5-7 business days (4-5 hours/day)

---

## Ownership & Sign-Off

| Role                | Owner                  | Status      |
| ------------------- | ---------------------- | ----------- |
| Backend Proxy       | Engineer               | ⏳ To Start |
| Frontend Components | Engineer               | ⏳ To Start |
| Unit Tests          | Engineer               | ⏳ To Start |
| Integration Tests   | Engineer               | ⏳ To Start |
| E2E Tests           | QA / Engineer          | ⏳ To Start |
| Performance         | DevOps / Engineer      | ⏳ To Start |
| Documentation       | Tech Writer / Engineer | ⏳ To Start |
| Final Review        | Product                | ⏳ To Start |

---

## Notes

- **Dependencies**: All three servers (Next.js 3000, Express 3002, Rust Sidecar 8080) must be running for E2E tests
- **Environment**: Tests use `.env.test` with mock credentials
- **Rollback**: If critical bugs found post-implementation, revert to commit before DRP merge and re-plan
- **Continuation**: Link to follow-up specs (e.g., DRP Dashboard Analytics, Advanced Smoke Tests)

**STATUS**: Ready for implementation phase. All tasks are granular, time-budgeted, and have clear acceptance criteria.

---

_Last Updated: 2026-10-01_  
_Spec Version: 1.0_  
_Created by: Subagent (Bugfix Requirements-First Workflow)_
