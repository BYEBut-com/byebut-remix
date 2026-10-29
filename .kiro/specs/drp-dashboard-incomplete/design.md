# DRP Dashboard UI — Design Document

## Overview

This design document formalizes the implementation of a complete DRP (Disaster Recovery Protocol) Dashboard UI for the `/ide` development dashboard. The DRP Orchestrator module is fully implemented in Rust (700 lines, compiled and live) with functional REST endpoints (`GET /api/v1/drp/status` and `POST /api/v1/drp/smoke-test`). However, the frontend integration is incomplete or stubbed, preventing developers from visualizing system health status, smoke test results, and recovery orchestration state through the dashboard UI.

The fix involves creating React components that:

1. Consume `/api/v1/drp/status` for real-time health metrics
2. Execute smoke tests via `POST /api/v1/drp/smoke-test`
3. Display health indicators with color-coded status (green/yellow/red)
4. Show smoke test execution UI and formatted results
5. Poll for updates (30-second interval) while the dashboard is active
6. Clean up polling on component unmount to prevent background requests
7. Integrate seamlessly with the existing IDEDashboard layout and Autonomous Development Agent panel
8. Support responsive layout across desktop, tablet, and mobile viewports
9. Handle errors gracefully with fallback UI and user-facing messages

---

## Glossary

- **Bug_Condition (C)**: Navigation to `/ide` dashboard + attempts to view DRP status or execute smoke tests
- **Property (P)**: Complete, functional DRP dashboard components rendering health metrics, smoke test UI, and results
- **Preservation**: Other dashboard panels (explorer, predictions, activity), auth mechanism, API schema, mobile layout, polling cleanup
- **DrpOrchestrator**: Rust module (rust-sidecar/src/modules/drp_orchestrator.rs) managing system health classification and recovery coordination
- **SystemHealth**: Enum representing health levels: `Nominal`, `Warning`, `Critical`, `DisasterRecovery`
- **RecoveryStatus**: JSON response from `GET /api/v1/drp/status` containing health_level, failure_count, current_phase, smoke_passed, estimated_recovery_minutes, timestamp
- **DrpTestResult**: JSON response from `POST /api/v1/drp/smoke-test` containing passed, tests_run, tests_failed, duration_ms, failures, phase, timestamp
- **HealthSnapshot**: Internal sensor reading with express_ok, rust_sidecar_ok, cpu_usage, memory_mb
- **IDEDashboard**: Main dashboard component in landing-next/src/components/ide/IDEDashboard.tsx managing panels, resizable layout, and state
- **Polling**: Periodic `GET /api/v1/drp/status` requests (30-second interval) while component is mounted; stops on unmount or navigation
- **Health Indicator**: Visual component displaying SystemHealth with color (green=Nominal, yellow=Warning, red=Critical/DisasterRecovery)

---

## Bug Details

### Bug Condition

The bug manifests when a developer navigates to the `/ide` route and attempts to:

1. View the DRP status section (missing or stubbed UI)
2. Access real-time system health metrics (CPU, memory, service status not rendered)
3. Execute a smoke test (button does not exist or does not work)
4. See smoke test results (results not displayed or visualized)
5. Observe health status changes as the system state changes

The `IDEDashboard` component currently does not include DRP-specific panel tabs, data fetching, or UI components to consume the `/api/v1/drp/status` and `/api/v1/drp/smoke-test` endpoints.

**Formal Specification:**

```
FUNCTION isBugCondition(input)
  INPUT: input of type DashboardNavigationEvent
  OUTPUT: boolean

  RETURN input.route = "/ide" AND
         (input.action = "view_drp_status" OR
          input.action = "run_smoke_test" OR
          input.action = "refresh_health_metrics")
         AND componentExists("DRPStatusPanel") = false
         AND componentExists("SmokeTestExecutor") = false
END FUNCTION
```

### Examples

**Example 1: Missing DRP Panel**

- Developer navigates to `http://localhost:3000/ide`
- Expected: DRP status panel rendered alongside Predictions panel with health indicator
- Actual: No DRP panel tab; only explorer, search, git, problems, activity, predictions tabs exist

**Example 2: No Smoke Test UI**

- Developer needs to run smoke tests to validate system
- Expected: "Run Smoke Test" button in DRP panel executes tests and displays results (pass/fail, duration, failures)
- Actual: No button or UI to execute smoke tests from dashboard

**Example 3: No Real-Time Health Updates**

- System health changes (CPU spike, service degradation)
- Expected: Health indicator in DRP panel updates to reflect new status (color change, metric update)
- Actual: No polling, no UI updates; developer must manually refresh or use backend API directly

**Example 4: No Integration with IDE Layout**

- Autonomous Development Agent panel is visible alongside other panels
- Expected: DRP panel integrates into same tab bar and layout system without CSS conflicts or overlapping
- Actual: N/A — panel doesn't exist, so layout integration not possible

**Example 5: Mobile Responsiveness Not Tested**

- Developer uses tablet/mobile device to access `/ide`
- Expected: DRP panel adapts to smaller viewport; health metrics and buttons remain usable
- Actual: N/A — panel doesn't exist, but layout patterns must be preserved

---

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**

1. **Other Dashboard Panels**: Explorer, search, git, problems, activity, and predictions panels continue to render and function exactly as before
2. **Authentication**: Existing auth checks protecting `/ide` continue to guard the DRP panel; no new auth flows introduced
3. **Backend API Schema**: DRP endpoints (`/api/v1/drp/status` and `/api/v1/drp/smoke-test`) return unchanged JSON schema and status codes
4. **Layout Integration**: IDEDashboard resizable layout (sidebar, editor, agent panel, terminal) continues to work; DRP panel integrates as a new tab in the same sidebar panel system
5. **Polling Cleanup**: When a user navigates away from `/ide` or closes the component, periodic polling stops immediately and does not continue in background
6. **Mobile Layout**: Responsive design patterns used elsewhere in the dashboard are preserved; DRP panel adapts to mobile viewports without breaking existing media queries
7. **Error Handling**: If DRP endpoints are unreachable or return errors, the UI displays graceful fallback messages without crashing or showing raw error objects
8. **Performance**: Adding the DRP panel does not degrade the performance of IDEDashboard initialization or impact bundle size significantly (Tailwind CSS only, no new heavy dependencies)

**Scope:**
All inputs that do NOT involve viewing/interacting with the DRP dashboard should be completely unaffected by this fix. This includes:

- Editing files in the editor
- Navigating git history
- Viewing activity log
- Running terminal commands
- Using the Rust Autonomous Development Agent
- Any operation outside `/ide` route

---

## Hypothesized Root Cause

Based on the bug description and code review, the most likely issues are:

1. **Missing Component Definition**: The `DRPStatusPanel` React component is not defined in the components/ide/ directory or is not exported
   - Solution: Create DRPStatusPanel.tsx with health status rendering, color-coded indicators, and metric display

2. **No Data Fetching Hook**: IDEDashboard does not include a hook to poll `/api/v1/drp/status` at regular intervals
   - Solution: Create useDRPStatus hook that fetches status, manages polling interval, and cleans up on unmount

3. **No Smoke Test Executor UI**: No React component exists to handle POST /api/v1/drp/smoke-test execution and display results
   - Solution: Create SmokeTestExecutor component with button, loading state, result display, and error handling

4. **Missing Tab Integration**: DRP panel not registered in IDEDashboard's activePanel state and tab rendering logic
   - Solution: Add "drp" to activePanel union type and render tab in sidebar

5. **No Error Handling**: API failures or network issues are not caught; errors may crash the component or display raw error messages
   - Solution: Implement try-catch blocks, error states, and user-friendly fallback messages

6. **No Responsive Design**: UI components not tested on mobile/tablet; may break responsive layout
   - Solution: Use Tailwind CSS utility classes consistent with existing dashboard; test on multiple viewports

7. **No Polling Cleanup**: If polling is implemented without proper useEffect cleanup, requests may continue after component unmount
   - Solution: Use useEffect return function to clear intervals/timers on unmount

---

## Correctness Properties

**Property 1: Bug Condition - DRP Status Panel Rendering**

_For any_ UI navigation event where the bug condition holds (navigation to `/ide` with intent to view DRP status), the fixed IDEDashboard component SHALL render a fully functional DRP status panel with health indicators, smoke test executor, and real-time metric display.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6**

**Property 2: Preservation - Other Panels and Auth**

_For any_ UI navigation event or operation that does NOT involve DRP dashboard (editing files, using other panels, authentication checks), the fixed code SHALL produce exactly the same behavior as the original, preserving all existing functionality.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

---

## Fix Implementation

### Changes Required

**File**: `landing-next/src/components/ide/DRPStatusPanel.tsx` (NEW)

**Purpose**: React component displaying DRP system health status, metrics, and smoke test execution UI.

**Specific Changes**:

1. **Health Indicator Component**:
   - Create a reusable HealthIndicator component that displays SystemHealth level with color-coded badge
   - Map SystemHealth enum values to Tailwind color classes (green for Nominal, yellow for Warning, red for Critical/DisasterRecovery)
   - Display readable health level text (e.g., "Nominal", "Warning", "Critical", "Disaster Recovery")

2. **Metrics Display Section**:
   - Display key metrics from RecoveryStatus: failure_count, current_phase, estimated_recovery_minutes, timestamp
   - Show metric labels and values in a grid or list layout
   - Update metrics when polling returns new data

3. **Smoke Test Executor Component**:
   - Button to trigger `POST /api/v1/drp/smoke-test` request
   - Loading state while test executes (show spinner or disabled button)
   - Display result (passed/failed) with pass/fail icon and message
   - Show test details: tests_run, tests_failed, duration_ms
   - Display any failure messages from the response

4. **Error State Handling**:
   - Catch and display API errors (network, 500, timeout)
   - Show fallback message if DRP endpoints unreachable
   - Log errors to console for debugging

5. **Responsive Layout**:
   - Use Tailwind CSS utility classes for responsive design
   - Adapt metrics grid and buttons for mobile/tablet viewports
   - Ensure readability on screens as small as 320px wide

---

**File**: `landing-next/src/hooks/useDRPStatus.ts` (NEW)

**Purpose**: Custom React hook managing DRP status fetching, polling, and cleanup.

**Specific Changes**:

1. **Initial Status Fetch**:
   - Fetch `/api/v1/drp/status` on component mount
   - Parse response and set state with RecoveryStatus data
   - Handle fetch errors gracefully

2. **Polling Interval**:
   - Set up 30-second interval to re-fetch status
   - Update UI state with latest metrics each poll cycle
   - Allow caller to pause/resume polling if needed

3. **Cleanup on Unmount**:
   - Clear polling interval in useEffect cleanup function
   - Cancel any pending fetch requests
   - Prevent background requests after component unmount

4. **Error Management**:
   - Implement error state in hook return object
   - Distinguish between network errors and API errors
   - Provide error message for UI to display

5. **Type Safety**:
   - Define TypeScript interfaces for RecoveryStatus, SystemHealth, and hook return object
   - Export types for use in other components

---

**File**: `landing-next/src/components/ide/IDEDashboard.tsx` (MODIFIED)

**Purpose**: Integrate DRP panel into existing IDEDashboard.

**Specific Changes**:

1. **Panel Tab Integration**:
   - Add "drp" to activePanel union type: `'explorer' | 'search' | 'git' | 'problems' | 'activity' | 'predictions' | 'drp'`
   - Add DRP tab button in sidebar panel selector, positioned after predictions tab
   - Add click handler to set activePanel to "drp"

2. **Component Rendering**:
   - Import DRPStatusPanel component
   - Render DRPStatusPanel when activePanel === "drp"
   - Pass necessary props (polling interval, error callback)

3. **Layout Preservation**:
   - Ensure DRP panel renders in same container as other panels
   - No CSS conflicts; use existing Tailwind classes and spacing
   - Verify resizable layout continues to work

4. **Optional: Activity Log Entry**:
   - Log "DRP panel loaded" or "Smoke test executed" events to activity panel for traceability

---

**File**: `landing-next/src/types/drp.ts` (NEW)

**Purpose**: TypeScript type definitions for DRP API responses and component state.

**Specific Changes**:

1. **SystemHealth Enum**: Export TypeScript enum matching Rust SystemHealth
   - Nominal, Warning, Critical, DisasterRecovery

2. **RecoveryStatus Interface**: Define shape of GET /api/v1/drp/status response
   - health_level: SystemHealth
   - failure_count: number
   - current_phase: string
   - smoke_passed: boolean
   - core_passed: boolean
   - estimated_recovery_minutes: number
   - timestamp: string
   - message: string
   - local_mode_active: boolean

3. **DrpTestResult Interface**: Define shape of POST /api/v1/drp/smoke-test response
   - passed: boolean
   - tests_run: number
   - tests_failed: number
   - duration_ms: number
   - failures: string[]
   - phase: string
   - timestamp: string
   - message: string

4. **useDRPStatus Hook Return Type**: Define hook return object
   - status: RecoveryStatus | null
   - error: string | null
   - isLoading: boolean
   - lastUpdate: Date | null

---

### Implementation Constraints

1. **No New Major Dependencies**: Use only Tailwind CSS, TypeScript, React hooks, and existing IDEDashboard utilities
2. **Polling Interval Fixed**: 30 seconds; configurable but not exposed to UI
3. **No State Persistence**: Do not cache or store polling data in localStorage; fetch fresh on each mount
4. **Auth Preservation**: Reuse existing Supabase auth context; no new login flows
5. **Error Messages in Spanish/English**: Display user-facing messages in Spanish (matching app pattern); technical logs in English
6. **No Breaking Changes**: DRP panel must integrate as additive feature; no changes to existing panel logic or layout

---

## Testing Strategy

### Validation Approach

The testing strategy follows three phases: first, demonstrate the bug on the unfixed code through exploratory tests; second, verify the fix works correctly by checking that all DRP components render and function properly; third, verify that existing dashboard behavior is preserved without regression.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples that demonstrate the bug BEFORE implementing the fix. Confirm that DRP panel UI is missing or non-functional on current code.

**Test Plan**:

- Navigate to `/ide` route in development environment
- Inspect DOM for DRP panel tab in sidebar
- Attempt to click on DRP panel tab (should not exist or have no effect)
- Check browser console for any errors related to DRP components
- Verify that `GET /api/v1/drp/status` is never called on current IDEDashboard

**Test Cases**:

1. **DRP Panel Tab Missing Test**:
   - Load `/ide` in browser
   - Count visible panel tabs in sidebar (explorer, search, git, problems, activity, predictions)
   - Assert that "drp" tab does not exist
   - Will FAIL on unfixed code (DRP tab missing)

2. **Health Status Not Displayed Test**:
   - Load `/ide` page
   - Search DOM for health indicator elements (color-coded badges, metric displays)
   - Assert that no health metrics are rendered
   - Will FAIL on unfixed code (no metrics)

3. **Smoke Test Button Does Not Exist Test**:
   - Load `/ide` page
   - Search for button text "Run Smoke Test" or similar
   - Assert that no such button exists
   - Will FAIL on unfixed code (no button)

4. **No Polling Requests Test**:
   - Open browser Network tab before loading `/ide`
   - Load `/ide` page
   - Wait 40 seconds (beyond polling interval)
   - Filter network requests for `/api/v1/drp/status`
   - Assert that no polling requests are made
   - Will FAIL on unfixed code (no requests)

**Expected Counterexamples**:

- DOM queries for DRP panel elements return null/undefined
- No network requests to `/api/v1/drp/status` are visible in Network tab
- No DRP-related state or props in IDEDashboard component

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds, the fixed components render correctly and poll for updates.

**Pseudocode:**

```
FOR ALL input WHERE isBugCondition(input) DO
  mount(IDEDashboard)
  click("drp-tab")
  ASSERT visible(DRPStatusPanel) = true
  ASSERT visible(HealthIndicator) = true
  ASSERT visible(MetricsDisplay) = true
  ASSERT visible("Run Smoke Test" button) = true

  waitForPoll(30 seconds)
  ASSERT networkRequest("/api/v1/drp/status") was made
  ASSERT uiState.lastUpdate is recent
END FOR
```

**Test Cases**:

1. **DRP Panel Tab Exists Test**:
   - Load `/ide` page
   - Count panel tabs in sidebar
   - Assert that "drp" tab exists and is clickable
   - Will PASS on fixed code

2. **DRP Panel Renders When Clicked Test**:
   - Load `/ide` page
   - Click "drp" tab
   - Assert that DRPStatusPanel component is visible
   - Assert that health indicator badge is displayed
   - Will PASS on fixed code

3. **Health Metrics Display Test**:
   - Load `/ide` with DRP panel
   - Assert that failure_count metric is visible
   - Assert that health_level is displayed in readable format
   - Assert that timestamp shows current time
   - Will PASS on fixed code

4. **Smoke Test Button Functional Test**:
   - Load `/ide` with DRP panel
   - Click "Run Smoke Test" button
   - Assert that button shows loading state
   - Wait for response (mock or real backend)
   - Assert that test results are displayed
   - Assert that button is no longer in loading state
   - Will PASS on fixed code

5. **Polling Requests Generated Test**:
   - Open Network tab
   - Load `/ide` with DRP panel visible
   - Wait 35 seconds (past first polling interval)
   - Assert that at least one GET /api/v1/drp/status request is visible
   - Wait another 35 seconds
   - Assert that at least two total requests are visible
   - Will PASS on fixed code

6. **Health Indicator Color Changes Test**:
   - Mock `/api/v1/drp/status` to return Nominal health first
   - Load `/ide` with DRP panel
   - Assert that health indicator badge is green
   - Update mock to return Critical health
   - Trigger polling refresh or wait for next poll
   - Assert that health indicator badge is now red
   - Will PASS on fixed code

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold, the fixed code produces the same behavior as the original (no regression).

**Pseudocode:**

```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT originalBehavior(input) = fixedBehavior(input)
END FOR
```

**Testing Approach**: Property-based testing and manual regression tests on existing panels.

**Test Cases**:

1. **Explorer Panel Preservation Test**:
   - Load `/ide` with explorer panel visible
   - Expand a directory
   - Verify directory expands (no changes from original)
   - Load `/ide` after fix applied
   - Repeat steps
   - Assert behavior is identical
   - Will PASS on fixed code

2. **Predictions Panel Preservation Test**:
   - Load `/ide` with predictions panel visible
   - Verify predictions are rendered correctly
   - Load `/ide` after fix applied
   - Repeat
   - Assert predictions render identically
   - Will PASS on fixed code

3. **Auth Check Preservation Test**:
   - Clear session/JWT token
   - Navigate to `/ide`
   - Assert that auth redirect or login prompt appears
   - No changes to auth behavior
   - Will PASS on fixed code

4. **Mobile Layout Preservation Test**:
   - Open `/ide` on mobile-sized viewport (375px wide)
   - Verify existing panels render responsively
   - Click on explorer, search, git panels
   - Verify responsive behavior is unchanged
   - Load `/ide` after fix applied
   - Repeat
   - Assert responsive layout is preserved
   - Will PASS on fixed code

5. **Polling Cleanup Test**:
   - Load `/ide` with DRP panel visible
   - Start Network monitoring
   - Navigate to a different route (e.g., `/dashboard`)
   - Wait 40 seconds
   - Assert that no new GET /api/v1/drp/status requests appear after navigation
   - Will PASS on fixed code

6. **Error Handling Test**:
   - Mock `/api/v1/drp/status` to return 500 error
   - Load `/ide` with DRP panel
   - Assert that UI displays fallback error message (not crash)
   - Assert that console shows error log (not error spam)
   - Load a different panel
   - Assert that error in DRP panel does not affect other panels
   - Will PASS on fixed code

### Unit Tests

- **HealthIndicator component**: Test SystemHealth enum values map to correct color classes (green/yellow/red)
- **MetricsDisplay component**: Test formatting of failure_count, health_level, timestamp values
- **SmokeTestExecutor component**: Test button click triggers POST request, loading state, result display
- **useDRPStatus hook**: Test initial fetch, polling interval setup, cleanup on unmount, error handling

### Property-Based Tests

- **Health Status Polling**: For any sequence of time intervals and mock responses, verify that the UI updates match the most recent response
- **Smoke Test Results**: For any test result (passed/failed, variable failure counts), verify that UI displays results correctly
- **Responsive Layout**: For any viewport size (mobile, tablet, desktop), verify that DRP panel renders without layout breaks

### Integration Tests

- **Full Dashboard Flow**: Load `/ide`, click DRP tab, verify panel renders, wait for poll, verify metrics update, click Run Smoke Test, verify results display
- **Navigation Away**: Load `/ide` with DRP panel active, navigate to `/dashboard`, verify polling stops and no background requests continue
- **Error Recovery**: Mock `/api/v1/drp/status` to fail first, then succeed; verify UI shows error then recovers to show metrics

### E2E Tests (Playwright/Cypress)

- Load `/ide` in full browser, interact with DRP panel, verify all UI elements render and function as expected
- Test on Chrome, Firefox, Safari
- Test on mobile emulator and real tablet device if possible
- Verify performance (no excessive re-renders, smooth animations)

---

## Implementation Notes

### API Response Mapping

**GET /api/v1/drp/status Response** (from rust-sidecar/src/api/esg_drp.rs):

```json
{
  "health_level": "Nominal|Warning|Critical|DisasterRecovery",
  "failure_count": 0,
  "local_mode_active": false,
  "current_phase": "Smoke|Core|Full",
  "smoke_passed": true,
  "core_passed": true,
  "estimated_recovery_minutes": 0,
  "timestamp": "2026-01-15T10:30:45Z",
  "message": "Sistema en estado Nominal. Modo local: INACTIVO."
}
```

**POST /api/v1/drp/smoke-test Response** (from rust-sidecar/src/api/esg_drp.rs):

```json
{
  "passed": true,
  "tests_run": 5,
  "tests_failed": 0,
  "duration_ms": 1234,
  "failures": [],
  "phase": "Smoke",
  "timestamp": "2026-01-15T10:30:50Z",
  "message": "✅ Smoke tests pasaron — sistema operativo"
}
```

### Color Mapping

| SystemHealth     | Tailwind Color  | RGB     | Display     |
| ---------------- | --------------- | ------- | ----------- |
| Nominal          | `bg-green-500`  | #10b981 | ✅ Green    |
| Warning          | `bg-yellow-500` | #eab308 | ⚠️ Yellow   |
| Critical         | `bg-red-500`    | #ef4444 | ❌ Red      |
| DisasterRecovery | `bg-red-700`    | #b91c1c | 🚨 Dark Red |

### Polling Strategy

- **Interval**: 30 seconds (hardcoded, not user-configurable)
- **Trigger**: On component mount (DRPStatusPanel rendered)
- **Stop**: On component unmount or navigation away
- **Error Handling**: If poll fails, retry on next interval; do not stop polling
- **Network Optimization**: Use `If-None-Match` ETag if backend supports 304 Not Modified

### Styling Conventions

- Use Tailwind CSS utility classes (no new CSS files)
- Follow existing IDEDashboard spacing (gap-4, p-4 for padding)
- Use existing color palette (slate, gray, zinc for text; green/yellow/red for status)
- Responsive breakpoints: `sm:`, `md:`, `lg:` prefixes for mobile/tablet/desktop
- No global CSS modifications; all changes scoped to component classes

---

## Conclusion

This design formalizes the DRP Dashboard UI bugfix using the bug condition methodology. The fix is targeted (new components in ide/ directory), minimal (no API schema changes), and preserves existing dashboard functionality. Implementation follows React and TypeScript best practices with comprehensive testing strategy covering bugfix validation, preservation checking, and E2E integration.
