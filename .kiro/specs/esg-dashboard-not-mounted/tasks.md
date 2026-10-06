# ESG Dashboard Not Mounted - Implementation Tasks

**Spec**: esg-dashboard-not-mounted  
**Workflow Type**: Bugfix Requirements-First  
**Created**: 2026-01-15  
**Status**: Ready for Implementation

---

## Overview

Implementation plan for fixing the missing `/dashboard/esg` route. Tasks follow the bugfix exploratory workflow: **Explore** the bug condition first, **Preserve** existing behavior, then **Implement** the fix with full verification.

**Total Tasks**: 15 granular tasks  
**Estimated Duration**: 8-10 hours  
**Dependencies**: All tasks depend on task 1 (verification setup) completing first.

---

## Phase 0: Prerequisites & Verification Setup

- [ ] 0.1 Verify environment and dependencies
  - **Duration**: 15 min
  - **Prerequisites**: None
  - **Actions**:
    1. Confirm `landing-next/package.json` has `next@14+`, `react@18+`, `recharts@3.9.2`, `tailwindcss@3+`
    2. Run `npm run type-check` in landing-next (should pass)
    3. Verify Rust Sidecar is running: `curl http://localhost:8080/api/v1/esg/demo` should return valid JSON
    4. Verify Express backend is running on port 3002: `curl http://localhost:3002/api/v1/esg/report/demo`
    5. Confirm Next.js dev server runs without errors: `npm run dev` in landing-next
  - **Acceptance Criteria**:
    - [ ] All dependencies installed
    - [ ] No TypeScript errors in landing-next
    - [ ] Rust Sidecar responds with ESG demo data
    - [ ] Express backend routes ESG endpoint correctly
    - [ ] Next.js dev server starts on port 3000
  - **Time Budget**: 15 min

---

## Phase 1: Exploratory Bug Condition Tests (Confirm Bug Exists)

- [ ] 1.1 Write bug condition exploration test
  - **Duration**: 30 min
  - **Property 1: Bug Condition** - Route `/dashboard/esg` does not exist
  - **Prerequisites**: Task 0.1 (environment verified)
  - **Important**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **Goal**: Surface the bug by attempting navigation to non-existent route
  - **Test Approach** (Scoped PBT):
    - Test case: Navigate to `/dashboard/esg` when route is not mounted
    - Expected behavior from Bug Condition in design: HTTP 404 or blank page (defect)
    - Counterexample: `GET /dashboard/esg` returns 404 (proves route missing)
  - **Implementation**:
    ```typescript
    // landing-next/__tests__/e2e/esg-dashboard-bug.test.ts
    // Use Playwright or Jest + jsdom

    describe('Bug: ESG Dashboard Not Mounted', () => {
      it('SHOULD fail: navigating to /dashboard/esg returns 404', async ({ page }) => {
        // This test confirms the bug exists on unfixed code
        await page.goto('http://localhost:3000/dashboard/esg');
        // Expect: 404 or blank page
        const status = page.response()?.status();
        expect([404, 200]).toContain(status); // 200 = blank fallback
        // If we get here on unfixed code, verify page is truly blank/broken
        const title = await page.title();
        expect(title).not.toContain('ESG Dashboard'); // Confirms bug
      });

      it('SHOULD fail: backend data exists but frontend has no page', () => {
        // Confirm Rust Sidecar is working
        const response = await fetch('http://localhost:8080/api/v1/esg/demo');
        const data = await response.json();
        expect(data.esg_score).toBeDefined();
        expect(data.total_co2_saved_tonnes).toBeDefined();
        // But frontend has no page to show this data
      });
    });
    ```
  - **Expected Outcome on Unfixed Code**: FAIL (this is correct - confirms bug exists)
  - **Documentation**:
    - Counterexample found: Route `/dashboard/esg` not mounted in Next.js
    - Root cause: Directory `landing-next/src/app/dashboard/esg/` and `page.tsx` do not exist
    - Backend data is complete and auditable, but unreachable from UI
  - **Requirements Met**: 1.1, 1.2, 1.3 (Bug Analysis from bugfix.md)
  - **Test File**: Create `landing-next/__tests__/e2e/esg-dashboard-bug.test.ts`
  - **Acceptance Criteria**:
    - [ ] Test written and saved
    - [ ] Test runs and FAILS on unfixed code (confirms bug)
    - [ ] Failure message is clear: "Route not found" or "404"
    - [ ] Counterexamples documented in test comments
  - **Time Budget**: 30 min

- [ ] 1.2 Write preservation property tests (Observe existing behavior)
  - **Duration**: 45 min
  - **Property 2: Preservation** - Existing dashboard routes continue to work
  - **Prerequisites**: Task 0.1 (environment verified), Task 1.1 (bug confirmed)
  - **Important**: Follow observation-first methodology on UNFIXED code
  - **Test Approach**:
    - Observe: Other dashboard routes (`/dashboard/devices`, `/dashboard/esg-certificates`, `/dashboard/billing`) render correctly on unfixed code
    - Preserve: After fix, these routes should still work identically
    - Non-bug condition: Any request to routes OTHER than `/dashboard/esg`
  - **Implementation**:
    ```typescript
    // landing-next/__tests__/e2e/dashboard-preservation.test.ts

    describe('Preservation: Existing Dashboard Routes Unaffected', () => {
      const existingRoutes = [
        '/dashboard/devices',
        '/dashboard/esg-certificates',
        '/dashboard/billing',
      ];

      existingRoutes.forEach((route) => {
        it(`SHOULD preserve: ${route} renders correctly on unfixed code`, async ({ page }) => {
          await page.goto(`http://localhost:3000${route}`);
          const status = page.response()?.status();
          expect(status).toBe(200); // Confirm page loads on unfixed code
          // Observe actual behavior
          const content = await page.content();
          expect(content.length).toBeGreaterThan(0); // Has content
        });
      });

      it('SHOULD preserve: DashboardShell layout unchanged', async ({ page }) => {
        await page.goto('http://localhost:3000/dashboard/devices');
        // Verify header, nav, auth guard present
        const header = await page.locator('header');
        const nav = await page.locator('nav');
        expect(await header.count()).toBeGreaterThan(0);
        expect(await nav.count()).toBeGreaterThan(0);
      });

      it('SHOULD preserve: Auth guard redirects unauthenticated users', async ({ page }) => {
        // Navigate without session
        await page.context().clearCookies(); // Clear auth cookies
        await page.goto('http://localhost:3000/dashboard/devices');
        // Should redirect to /auth or login page
        expect(page.url()).toContain('auth');
      });
    });
    ```
  - **Expected Outcome on Unfixed Code**: PASS (baseline behavior observed)
  - **Expected Outcome on Fixed Code**: PASS (behavior preserved, no regressions)
  - **Requirements Met**: 3.1, 3.2, 3.3, 3.4 (Unchanged Behavior from bugfix.md)
  - **Test File**: Create `landing-next/__tests__/e2e/dashboard-preservation.test.ts`
  - **Acceptance Criteria**:
    - [ ] Tests written and saved
    - [ ] All preservation tests PASS on unfixed code (baseline established)
    - [ ] After fix, all preservation tests still PASS (no regressions)
    - [ ] Observed baseline behavior documented in test comments
  - **Time Budget**: 45 min

---

## Phase 2: Implementation

### Phase 2A: Directory and File Structure

- [ ] 2.1 Create ESG dashboard directory structure
  - **Duration**: 10 min
  - **Prerequisites**: Task 0.1 (environment verified)
  - **Dependencies**: None (can run in parallel with Phase 1)
  - **Actions**:
    1. Create directory: `landing-next/src/app/dashboard/esg/`
    2. Create subdirectory: `landing-next/src/app/dashboard/esg/components/`
    3. Create subdirectory: `landing-next/src/app/dashboard/esg/hooks/`
    4. Verify structure matches file layout from design.md
  - **Acceptance Criteria**:
    - [ ] Directory exists: `landing-next/src/app/dashboard/esg/`
    - [ ] Subdirectories created: `components/`, `hooks/`
    - [ ] File tree matches design architecture
  - **Edge Cases**: None
  - **Time Budget**: 10 min

### Phase 2B: Custom Hooks for Data Fetching

- [ ] 2.2 Implement useEsgData hook
  - **Duration**: 40 min
  - **Prerequisites**: Task 0.1, Task 2.1
  - **Dependencies**: None (independent)
  - **File**: `landing-next/src/app/dashboard/esg/hooks/useEsgData.ts`
  - **Responsibilities**:
    1. Fetch ESG data from `GET /api/v1/esg/report/demo`
    2. Manage loading, error, and success states
    3. Handle network errors gracefully
    4. Cache data to avoid redundant requests (optional: use React Query or manual caching)
    5. Return typed EsgReport data
  - **Implementation Details**:
    ```typescript
    // landing-next/src/app/dashboard/esg/hooks/useEsgData.ts
    import { useState, useEffect } from 'react';

    export interface EsgReport {
      esg_score: number;
      esg_rating: string;
      total_co2_saved_tonnes: number;
      total_kwh_avoided: number;
      equivalent_trees: number;
      merkle_root: string;
      events_verified: number;
      key_achievements: string[];
      is_auditable: boolean;
      report_hash: string;
      generated_at: string;
    }

    interface UseEsgDataReturn {
      data: EsgReport | null;
      loading: boolean;
      error: string | null;
      refetch: () => Promise<void>;
    }

    export function useEsgData(): UseEsgDataReturn {
      const [data, setData] = useState<EsgReport | null>(null);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState<string | null>(null);

      const fetchData = async () => {
        try {
          setLoading(true);
          const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3002';
          const response = await fetch(`${backendUrl}/api/v1/esg/report/demo`, {
            headers: {
              'Content-Type': 'application/json',
            },
          });

          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }

          const result = await response.json();
          setData(result);
          setError(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unknown error');
          setData(null);
        } finally {
          setLoading(false);
        }
      };

      useEffect(() => {
        fetchData();
      }, []);

      return { data, loading, error, refetch: fetchData };
    }
    ```
  - **Tests**:
    - Unit test: Hook fetches data on mount
    - Unit test: Hook handles network error
    - Unit test: Refetch function works
  - **Acceptance Criteria**:
    - [ ] Hook created and exported
    - [ ] Fetches from correct endpoint
    - [ ] Manages loading state correctly
    - [ ] Error handling works
    - [ ] TypeScript compiles without errors
    - [ ] Hook tested with 80%+ coverage
  - **Time Budget**: 40 min

### Phase 2C: Reusable Chart Components

- [ ] 2.3 Implement Co2TrendChart component
  - **Duration**: 35 min
  - **Prerequisites**: Task 0.1, Task 2.1
  - **Dependencies**: None (independent)
  - **File**: `landing-next/src/app/dashboard/esg/components/Co2TrendChart.tsx`
  - **Responsibilities**:
    1. Render LineChart using recharts showing CO2 saved over time
    2. Generate synthetic trend data from API response
    3. Handle responsive sizing (mobile, tablet, desktop)
    4. Display loading skeleton when data not ready
    5. Handle rendering errors gracefully
  - **Implementation Details**:
    - Chart displays 90-day trend (or available data)
    - X-axis: Days, Y-axis: CO2 saved (kg)
    - Line color: emerald-500
    - Tooltip on hover with formatted values
    - Legend visible at bottom
    - Responsive container: 100% width, 300px height (mobile), 350px (desktop)
  - **Props**:
    ```typescript
    interface Co2TrendChartProps {
      total_co2_saved_tonnes: number;
      events_verified: number;
      loading?: boolean;
    }
    ```
  - **Tests**:
    - Unit test: Chart renders with data
    - Unit test: Handles loading state
    - Unit test: Responsive sizing works
  - **Acceptance Criteria**:
    - [ ] LineChart renders with synthetic CO2 trend data
    - [ ] Tooltip displays formatted values
    - [ ] Loading state shows skeleton/spinner
    - [ ] No console errors or recharts warnings
    - [ ] Chart responsive on mobile/tablet/desktop
    - [ ] Component tested with 80%+ coverage
  - **Time Budget**: 35 min

- [ ] 2.4 Implement MetricsComparisonChart component
  - **Duration**: 30 min
  - **Prerequisites**: Task 0.1, Task 2.1
  - **Dependencies**: None (independent)
  - **File**: `landing-next/src/app/dashboard/esg/components/MetricsComparisonChart.tsx`
  - **Responsibilities**:
    1. Render BarChart or ComposedChart showing kWh avoided vs tree equivalents
    2. Display two metrics side by side for visual comparison
    3. Handle responsive sizing
    4. Display loading state
    5. Show legend and axis labels
  - **Implementation Details**:
    - Chart type: BarChart with two bars (kWh avoided, tree equivalents)
    - X-axis: Metric names, Y-axis: Values (normalized scale)
    - Colors: blue for kWh, green for trees
    - Height: 300px (mobile), 350px (desktop)
    - Width: 100% responsive
  - **Props**:
    ```typescript
    interface MetricsComparisonChartProps {
      total_kwh_avoided: number;
      equivalent_trees: number;
      loading?: boolean;
    }
    ```
  - **Tests**:
    - Unit test: Chart renders with data
    - Unit test: Both metrics visible
  - **Acceptance Criteria**:
    - [ ] BarChart renders with kWh and tree data
    - [ ] Two bars visible with correct colors
    - [ ] Responsive sizing works
    - [ ] No recharts errors
    - [ ] Component tested with 80%+ coverage
  - **Time Budget**: 30 min

### Phase 2D: Metrics Display Components

- [ ] 2.5 Implement EsgMetricsGrid component
  - **Duration**: 40 min
  - **Prerequisites**: Task 0.1, Task 2.1
  - **Dependencies**: None (independent)
  - **File**: `landing-next/src/app/dashboard/esg/components/EsgMetricsGrid.tsx`
  - **Responsibilities**:
    1. Display 4 metric cards: CO2 Saved, kWh Avoided, ESG Score, Tree Equivalents
    2. Responsive grid: 1 column (mobile), 2 columns (tablet), 4 columns (desktop)
    3. Each card shows value with unit and context label
    4. Handle loading state with skeleton cards
    5. Apply consistent styling (Tailwind: border, shadow, hover effects)
  - **Implementation Details**:
    - Card layout: padding 24px, border, rounded corners, shadow
    - Responsive classes: `grid-cols-1 md:grid-cols-2 lg:grid-cols-4`
    - Each metric card displays: icon, label, value, unit
    - Loading skeleton: shimmer animation with `pulse` class
    - Hover effect: lift shadow on hover
  - **Props**:
    ```typescript
    interface EsgMetricsGridProps {
      co2_saved_tonnes: number;
      total_kwh_avoided: number;
      esg_score: number;
      equivalent_trees: number;
      loading?: boolean;
    }
    ```
  - **Tests**:
    - Unit test: All 4 metrics render
    - Unit test: Values formatted with units
    - Unit test: Loading state shows 4 skeleton cards
    - Unit test: Responsive grid classes applied
  - **Acceptance Criteria**:
    - [ ] Grid displays 4 metric cards
    - [ ] Values formatted correctly with units
    - [ ] Responsive grid works: 1/2/4 columns
    - [ ] Loading skeleton visible when loading
    - [ ] No layout shift when data loads
    - [ ] Component tested with 80%+ coverage
  - **Time Budget**: 40 min

- [ ] 2.6 Implement MerkleRootDisplay component
  - **Duration**: 30 min
  - **Prerequisites**: Task 0.1, Task 2.1
  - **Dependencies**: None (independent)
  - **File**: `landing-next/src/app/dashboard/esg/components/MerkleRootDisplay.tsx`
  - **Responsibilities**:
    1. Display Merkle Root hash in copyable format
    2. Show copy button with toast feedback
    3. Display audit info: events verified count, auditable badge
    4. Format hash for readability (truncate or full with scroll)
    5. Provide audit verification link/info
  - **Implementation Details**:
    - Container: border, padding, background light color
    - Hash display: monospace font, truncate on mobile, full on desktop
    - Copy button: trigger toast "Copied!" on success
    - Badge: "✓ Auditable" with green styling
    - Info: "{N} events verified" and link to audit documentation
  - **Props**:
    ```typescript
    interface MerkleRootDisplayProps {
      merkle_root: string;
      report_hash?: string;
      events_verified: number;
      is_auditable: boolean;
      onCopy?: () => void;
    }
    ```
  - **Tests**:
    - Unit test: Hash displays correctly
    - Unit test: Copy button works
    - Unit test: Verification count shows
  - **Acceptance Criteria**:
    - [ ] Merkle Root hash displays in monospace
    - [ ] Copy button works and shows toast
    - [ ] Verification count visible
    - [ ] Auditable badge displays when true
    - [ ] No layout issues on mobile
    - [ ] Component tested with 80%+ coverage
  - **Time Budget**: 30 min

- [ ] 2.7 Implement KeyAchievementsSection component
  - **Duration**: 20 min
  - **Prerequisites**: Task 0.1, Task 2.1
  - **Dependencies**: None (independent)
  - **File**: `landing-next/src/app/dashboard/esg/components/KeyAchievementsSection.tsx`
  - **Responsibilities**:
    1. Display list of key achievements from API response
    2. Render bullet list with icons
    3. Handle empty state gracefully
  - **Implementation Details**:
    - Section title: "Key Achievements"
    - List of achievements with checkmark icons
    - Responsive layout: full width, padding consistent with other sections
  - **Props**:
    ```typescript
    interface KeyAchievementsSectionProps {
      achievements: string[];
      loading?: boolean;
    }
    ```
  - **Acceptance Criteria**:
    - [ ] List renders with all achievements
    - [ ] Icons display correctly
    - [ ] Handles empty array
    - [ ] Component tested with 80%+ coverage
  - **Time Budget**: 20 min

- [ ] 2.8 Implement AuditabilityInfo component
  - **Duration**: 20 min
  - **Prerequisites**: Task 0.1, Task 2.1
  - **Dependencies**: None (independent)
  - **File**: `landing-next/src/app/dashboard/esg/components/AuditabilityInfo.tsx`
  - **Responsibilities**:
    1. Display info box explaining Merkle Root and audit verification
    2. Link to external audit documentation
    3. Explain blockchain-style proof methodology
  - **Implementation Details**:
    - Info box: rounded corners, light background, informational color scheme
    - Clear explanation in plain language
    - Links to audit verification docs
  - **Props**:
    ```typescript
    interface AuditabilityInfoProps {
      reportHash?: string;
      generatedAt?: string;
    }
    ```
  - **Acceptance Criteria**:
    - [ ] Info renders with explanation
    - [ ] Links work and don't break
    - [ ] Responsive on mobile
  - **Time Budget**: 20 min

- [ ] 2.9 Implement EsgSkeletonLoader component
  - **Duration**: 20 min
  - **Prerequisites**: Task 0.1, Task 2.1
  - **Dependencies**: None (independent)
  - **File**: `landing-next/src/app/dashboard/esg/components/EsgSkeletonLoader.tsx`
  - **Responsibilities**:
    1. Display loading skeleton while data fetches
    2. Match layout of final rendered page
    3. Use Tailwind `animate-pulse` for shimmer effect
  - **Implementation Details**:
    - Skeleton structure mirrors final layout
    - Placeholder boxes for metrics, charts, merkle
    - Animation: pulse effect
    - Duration: 2-3 seconds
  - **Acceptance Criteria**:
    - [ ] Skeleton layout matches final page
    - [ ] Pulse animation smooth
    - [ ] Skeleton has test-id for testing
  - **Time Budget**: 20 min

### Phase 2E: Main Page Component

- [ ] 2.10 Implement page.tsx main component
  - **Duration**: 60 min
  - **Prerequisites**: Task 0.1, Task 2.1-2.9
  - **Dependencies**: All component tasks (2.3-2.9) must complete first
  - **File**: `landing-next/src/app/dashboard/esg/page.tsx`
  - **Responsibilities**:
    1. Client component ('use client' directive)
    2. Handle auth state and validation
    3. Fetch ESG data using useEsgData hook
    4. Manage hydration (isMounted state)
    5. Compose all child components
    6. Implement responsive grid layout for dashboard
    7. Error boundary and fallback UI
    8. Load, error, and success states
  - **Implementation Details**:
    ```typescript
    'use client';

    import { useEffect, useState } from 'react';
    import { useAuthStore } from '@/lib/store';
    import { useToast } from '@/hooks/useToast';
    import { useEsgData } from './hooks/useEsgData';
    import EsgMetricsGrid from './components/EsgMetricsGrid';
    import Co2TrendChart from './components/Co2TrendChart';
    import MetricsComparisonChart from './components/MetricsComparisonChart';
    import MerkleRootDisplay from './components/MerkleRootDisplay';
    import KeyAchievementsSection from './components/KeyAchievementsSection';
    import AuditabilityInfo from './components/AuditabilityInfo';
    import EsgSkeletonLoader from './components/EsgSkeletonLoader';

    export default function EsgDashboardPage() {
      const { session, isAuthenticated } = useAuthStore();
      const { toast } = useToast();
      const { data, loading, error, refetch } = useEsgData();
      const [isMounted, setIsMounted] = useState(false);

      // Hydration guard
      useEffect(() => {
        setIsMounted(true);
      }, []);

      // Redirect if not authenticated (fallback; DashboardShell should handle this)
      if (isMounted && !isAuthenticated) {
        return (
          <div className="flex flex-col items-center justify-center min-h-screen">
            <p className="text-lg text-gray-600">Please log in to view ESG metrics.</p>
          </div>
        );
      }

      // Show error state
      if (error && !loading) {
        return (
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 m-6">
            <h2 className="text-red-800 font-semibold">Failed to load ESG data</h2>
            <p className="text-red-600 text-sm mt-2">{error}</p>
            <button
              onClick={() => refetch()}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        );
      }

      // Loading state
      if (loading || !isMounted) {
        return <EsgSkeletonLoader />;
      }

      // Success state
      if (!data) {
        return (
          <div className="text-center py-12">
            <p className="text-gray-600">No ESG data available</p>
          </div>
        );
      }

      return (
        <div className="space-y-8 p-6 md:p-8 lg:p-10 max-w-7xl mx-auto">
          {/* Header */}
          <div>
            <h1 className="text-3xl font-bold text-gray-900">ESG Dashboard</h1>
            <p className="text-gray-600 mt-2">
              Real-time environmental and sustainability metrics with auditable verification
            </p>
          </div>

          {/* Metrics Grid */}
          <EsgMetricsGrid
            co2_saved_tonnes={data.total_co2_saved_tonnes}
            total_kwh_avoided={data.total_kwh_avoided}
            esg_score={data.esg_score}
            equivalent_trees={data.equivalent_trees}
            loading={loading}
          />

          {/* Charts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Co2TrendChart
              total_co2_saved_tonnes={data.total_co2_saved_tonnes}
              events_verified={data.events_verified}
              loading={loading}
            />
            <MetricsComparisonChart
              total_kwh_avoided={data.total_kwh_avoided}
              equivalent_trees={data.equivalent_trees}
              loading={loading}
            />
          </div>

          {/* Merkle Root Verification */}
          <MerkleRootDisplay
            merkle_root={data.merkle_root}
            report_hash={data.report_hash}
            events_verified={data.events_verified}
            is_auditable={data.is_auditable}
            onCopy={() => toast({ title: 'Copied!' })}
          />

          {/* Key Achievements */}
          <KeyAchievementsSection
            achievements={data.key_achievements}
            loading={loading}
          />

          {/* Auditability Info */}
          <AuditabilityInfo
            reportHash={data.report_hash}
            generatedAt={data.generated_at}
          />
        </div>
      );
    }
    ```
  - **Tests**:
    - Unit test: Page renders with data
    - Unit test: Auth redirect works
    - Unit test: Error handling
    - Unit test: Loading state
  - **Acceptance Criteria**:
    - [ ] Page mounts without errors
    - [ ] useEsgData hook called on mount
    - [ ] All child components render
    - [ ] Loading state shows skeleton
    - [ ] Error state shows fallback with retry
    - [ ] Success state renders all metrics
    - [ ] Page tested with 80%+ coverage
    - [ ] TypeScript compiles
  - **Time Budget**: 60 min

### Phase 2F: Navigation and Layout Integration

- [ ] 2.11 Add navigation link in DashboardShell
  - **Duration**: 15 min
  - **Prerequisites**: Task 0.1, Task 2.10
  - **Dependencies**: page.tsx must exist
  - **File**: `landing-next/src/app/dashboard/layout.tsx` (DashboardShell)
  - **Actions**:
    1. Locate navigation items in DashboardShell
    2. Add nav item for `/dashboard/esg`
    3. Use icon from lucide-react (e.g., Leaf, TreeDeciduous, or custom)
    4. Set active state when current route is `/dashboard/esg`
    5. Verify nav items render in order: devices, esg-certificates, **esg**, billing
  - **Acceptance Criteria**:
    - [ ] Nav link renders in DashboardShell
    - [ ] Active state styling applies when on `/dashboard/esg`
    - [ ] Link navigates to `/dashboard/esg` correctly
    - [ ] Link text and icon display properly
    - [ ] Mobile nav (hamburger) includes link
  - **Time Budget**: 15 min

### Phase 2G: Environment Variables and Configuration

- [ ] 2.12 Verify environment configuration
  - **Duration**: 10 min
  - **Prerequisites**: Task 0.1
  - **Dependencies**: None
  - **Actions**:
    1. Verify `.env.example` includes `NEXT_PUBLIC_BACKEND_URL` (or confirm default fallback)
    2. Verify `.env.local` has correct backend URL pointing to port 3002
    3. Verify Rust Sidecar port 8080 is reachable from Express bridge
    4. Confirm no hardcoded API URLs in component code
  - **Acceptance Criteria**:
    - [ ] `NEXT_PUBLIC_BACKEND_URL` configured or fallback works
    - [ ] Backend endpoint accessible at configured URL
    - [ ] No TypeScript errors from missing env vars
  - **Time Budget**: 10 min

---

## Phase 3: Verification and Testing

- [ ] 3.1 Verify bug condition exploration test now passes
  - **Duration**: 20 min
  - **Property 1: Expected Behavior** - ESG Dashboard Route Now Mounts
  - **Prerequisites**: Task 2.10 (page.tsx complete)
  - **Dependencies**: Task 1.1 (bug condition test exists)
  - **Important**: Re-run the SAME test from task 1.1 - do NOT write a new test
  - **Actions**:
    1. Run bug condition test from task 1.1: `npm test -- esg-dashboard-bug.test.ts`
    2. Test should now PASS (before, it failed - confirming bug is fixed)
    3. Verify status code is HTTP 200
    4. Verify page title contains "ESG Dashboard"
    5. Verify metrics are rendered
  - **Expected Outcome**: Test PASSES (confirms expected behavior satisfied)
  - **Requirements Met**: 2.1, 2.2 (Expected Behavior from bugfix.md)
  - **Acceptance Criteria**:
    - [ ] Test from task 1.1 now PASSES
    - [ ] HTTP 200 status code
    - [ ] Page title correct
    - [ ] Metrics render
  - **Time Budget**: 20 min

- [ ] 3.2 Verify preservation tests still pass
  - **Duration**: 20 min
  - **Property 2: Preservation** - Existing Routes Still Work
  - **Prerequisites**: Task 2.11 (nav link added)
  - **Dependencies**: Task 1.2 (preservation tests exist)
  - **Important**: Re-run the SAME tests from task 1.2 - do NOT write new tests
  - **Actions**:
    1. Run preservation tests: `npm test -- dashboard-preservation.test.ts`
    2. All tests should PASS (no regressions)
    3. Verify `/dashboard/devices` still works
    4. Verify `/dashboard/esg-certificates` still works
    5. Verify auth guard still redirects unauthenticated users
  - **Expected Outcome**: All preservation tests PASS (no regressions)
  - **Requirements Met**: 3.1, 3.2, 3.3, 3.4 (Unchanged Behavior from bugfix.md)
  - **Acceptance Criteria**:
    - [ ] All preservation tests PASS
    - [ ] Devices page renders
    - [ ] Certificates page renders
    - [ ] Auth guard works
    - [ ] No new errors in console
  - **Time Budget**: 20 min

- [ ] 3.3 Component unit tests
  - **Duration**: 90 min
  - **Prerequisites**: Task 2.3-2.9 (all components complete)
  - **Dependencies**: None (can run in parallel)
  - **Actions**:
    1. Write and run unit tests for each component (tasks 2.3-2.9)
    2. Target 80%+ coverage for each component
    3. Test happy path, error states, loading states
    4. Test responsive behavior where applicable
  - **Test Suite Locations**:
    - `landing-next/__tests__/components/Co2TrendChart.test.ts`
    - `landing-next/__tests__/components/MetricsComparisonChart.test.ts`
    - `landing-next/__tests__/components/EsgMetricsGrid.test.ts`
    - `landing-next/__tests__/components/MerkleRootDisplay.test.ts`
    - `landing-next/__tests__/components/KeyAchievementsSection.test.ts`
    - `landing-next/__tests__/components/AuditabilityInfo.test.ts`
    - `landing-next/__tests__/components/EsgSkeletonLoader.test.ts`
  - **Acceptance Criteria**:
    - [ ] 7 test files created
    - [ ] Each file has 4-6 test cases
    - [ ] Coverage: 80%+ per component
    - [ ] All tests PASS
    - [ ] No console errors
  - **Time Budget**: 90 min

- [ ] 3.4 Hook unit tests
  - **Duration**: 30 min
  - **Prerequisites**: Task 2.2 (useEsgData hook complete)
  - **Dependencies**: None
  - **Actions**:
    1. Write tests for useEsgData hook
    2. Test: fetches data on mount
    3. Test: handles errors gracefully
    4. Test: refetch function works
    5. Test: loading state transitions
  - **Test File**: `landing-next/__tests__/hooks/useEsgData.test.ts`
  - **Acceptance Criteria**:
    - [ ] Hook tests written
    - [ ] Coverage: 85%+
    - [ ] All tests PASS
  - **Time Budget**: 30 min

- [ ] 3.5 Integration tests (E2E Page Load)
  - **Duration**: 45 min
  - **Prerequisites**: Task 2.10 (page.tsx complete)
  - **Dependencies**: All components and hooks (tasks 2.2-2.9)
  - **Actions**:
    1. Test full page load flow
    2. Test data fetching and rendering
    3. Test responsive layout (mobile, tablet, desktop viewports)
    4. Test error states
    5. Test chart rendering
  - **Test File**: `landing-next/__tests__/e2e/esg-dashboard-integration.test.ts`
  - **Test Cases**:
    - Happy path: Load page → fetch data → render metrics → charts visible
    - Mobile layout: 320px viewport, no horizontal scroll
    - Tablet layout: 768px viewport, responsive grid
    - Desktop layout: 1440px viewport, full layout
    - Error handling: Network error → fallback message → retry works
  - **Acceptance Criteria**:
    - [ ] Page loads successfully
    - [ ] Data fetched and rendered
    - [ ] Charts display
    - [ ] Responsive layouts work
    - [ ] Error handling works
    - [ ] No console errors
  - **Time Budget**: 45 min

- [ ] 3.6 Performance and Lighthouse checks
  - **Duration**: 30 min
  - **Prerequisites**: Task 2.10, Task 3.1-3.5
  - **Dependencies**: All tests pass
  - **Actions**:
    1. Run Lighthouse audit on `/dashboard/esg`
    2. Check Core Web Vitals: LCP < 2.5s, FID < 100ms, CLS < 0.1
    3. Check bundle impact: no excessive JS (recharts is expected ~50KB gzip)
    4. Check accessibility: score > 80
    5. Check performance: score > 80
  - **Commands**:
    ```bash
    # Run Lighthouse CI
    npm run lighthouse:ci -- --url http://localhost:3000/dashboard/esg
    ```
  - **Acceptance Criteria**:
    - [ ] Lighthouse performance score > 80
    - [ ] Lighthouse accessibility score > 80
    - [ ] LCP < 2.5s
    - [ ] No console errors
    - [ ] Page loads < 2s on 3G throttle
  - **Time Budget**: 30 min

- [ ] 3.7 Manual verification checklist
  - **Duration**: 30 min
  - **Prerequisites**: All tests pass (tasks 3.1-3.6)
  - **Dependencies**: Full implementation complete
  - **Actions**: Manual QA testing
  - **Checklist**:
    - [ ] Navigate to `/dashboard/esg` → HTTP 200, page renders
    - [ ] ESG metrics display (CO2, kWh, Score, Trees)
    - [ ] LineChart (CO2 trend) renders with data points
    - [ ] BarChart (metrics comparison) renders with two bars
    - [ ] Merkle Root visible and copyable (copy button works)
    - [ ] Copy button shows toast notification
    - [ ] Key achievements listed
    - [ ] Auditability info displayed
    - [ ] Mobile viewport (320px): single column, no horizontal scroll
    - [ ] Tablet viewport (768px): two columns, responsive grid
    - [ ] Desktop viewport (1440px): full layout, all components visible
    - [ ] Error handling: simulate network error → fallback shown
    - [ ] Retry button: click retry → data fetches again
    - [ ] Other dashboard routes unchanged (`/dashboard/devices`, `/dashboard/esg-certificates`)
    - [ ] Auth guard: logout → redirect to auth
    - [ ] Navigation: ESG Dashboard link appears in sidebar/nav
    - [ ] Navigation: active state shows when on `/dashboard/esg`
    - [ ] No console errors or warnings
    - [ ] No broken imports or dependencies
  - **Acceptance Criteria**:
    - [ ] All 17 checks PASS
    - [ ] No bugs or regressions
  - **Time Budget**: 30 min

---

## Phase 4: Closure and Documentation

- [ ] 4.1 Update documentation
  - **Duration**: 20 min
  - **Prerequisites**: All tests pass (tasks 3.1-3.7)
  - **Dependencies**: Full implementation complete
  - **Actions**:
    1. Update `design.md` section "Success Criteria" to mark all items complete
    2. Add note: "Implemented on 2026-01-15"
    3. Update dashboard documentation if exists (e.g., `docs/dashboard.md`)
    4. Add component documentation to Storybook or component catalog (if applicable)
    5. Document any deviations from design in `IMPLEMENTATION_NOTES.md`
  - **Acceptance Criteria**:
    - [ ] Design.md updated with completion date
    - [ ] Documentation accurate and up-to-date
  - **Time Budget**: 20 min

- [ ] 4.2 Create summary report
  - **Duration**: 15 min
  - **Prerequisites**: All tasks complete
  - **Dependencies**: None
  - **Actions**:
    1. Create `COMPLETION_REPORT.md` in spec directory
    2. Summary: bugs fixed, tests passing, no regressions
    3. Metrics: files created, components, coverage
    4. Sign-off: ready for staging/production
  - **Report Contents**:
    - Overview
    - Tasks completed
    - Test results (unit, integration, E2E)
    - Performance metrics
    - Known issues (if any)
    - Recommendations for future work
  - **Acceptance Criteria**:
    - [ ] Report created and comprehensive
    - [ ] All metrics documented
  - **Time Budget**: 15 min

---

## Summary

### Task Count and Estimation

| Phase                          | Task Count | Duration            | Task IDs |
| ------------------------------ | ---------- | ------------------- | -------- |
| **Phase 0: Setup**             | 1          | 15 min              | 0.1      |
| **Phase 1: Exploratory Tests** | 2          | 75 min              | 1.1, 1.2 |
| **Phase 2: Implementation**    | 11         | 420 min (7h)        | 2.1-2.12 |
| **Phase 3: Verification**      | 7          | 270 min (4.5h)      | 3.1-3.7  |
| **Phase 4: Closure**           | 2          | 35 min              | 4.1, 4.2 |
| **TOTAL**                      | **15**     | **815 min (13.5h)** | —        |

### Critical Path

1. Task 0.1 (Setup) → Prerequisites for all tasks
2. Tasks 1.1, 1.2 (Exploratory tests) → Confirm bug, establish baseline
3. Task 2.1 (Directory structure) → Enables all component work
4. Tasks 2.2-2.9 (Components/hooks) → Can run in parallel, independent
5. Task 2.10 (Main page.tsx) → Depends on all components (2.3-2.9) and hook (2.2)
6. Task 2.11 (Navigation) → Depends on 2.10 existing
7. Task 2.12 (Config) → Can run anytime
8. Tasks 3.1-3.7 (Verification) → Sequential; must follow implementation
9. Tasks 4.1-4.2 (Documentation) → Final closure

### Task Dependencies Map

```
0.1 (Setup)
├─→ 1.1 (Bug Test)
├─→ 1.2 (Preservation Test)
├─→ 2.1 (Directory)
│   ├─→ 2.2 (useEsgData)
│   ├─→ 2.3 (Co2TrendChart)
│   ├─→ 2.4 (MetricsComparisonChart)
│   ├─→ 2.5 (EsgMetricsGrid)
│   ├─→ 2.6 (MerkleRootDisplay)
│   ├─→ 2.7 (KeyAchievementsSection)
│   ├─→ 2.8 (AuditabilityInfo)
│   └─→ 2.9 (EsgSkeletonLoader)
│       └─→ 2.10 (page.tsx)
│           └─→ 2.11 (Navigation)
├─→ 2.12 (Config)
└─→ 3.1 (Bug Test Verification)
    ├─→ 3.2 (Preservation Verification)
    ├─→ 3.3 (Component Unit Tests)
    ├─→ 3.4 (Hook Unit Tests)
    ├─→ 3.5 (E2E Integration Tests)
    ├─→ 3.6 (Performance Checks)
    └─→ 3.7 (Manual QA)
        ├─→ 4.1 (Documentation)
        └─→ 4.2 (Summary Report)
```

### Parallelization Opportunities

**Can run in parallel with Phase 2.2-2.9** (all independent):

- Task 2.2: useEsgData hook
- Task 2.3: Co2TrendChart
- Task 2.4: MetricsComparisonChart
- Task 2.5: EsgMetricsGrid
- Task 2.6: MerkleRootDisplay
- Task 2.7: KeyAchievementsSection
- Task 2.8: AuditabilityInfo
- Task 2.9: EsgSkeletonLoader

**Estimated parallel duration**: 60 min (longest task in phase)

**Sequential critical path**: 0.1 → 1.1, 1.2 → 2.1 → (2.2-2.9 in parallel) → 2.10 → 2.11, 2.12 → 3.1-3.7 → 4.1, 4.2

---

## Edge Cases and Resilience

### Handled Edge Cases

| Edge Case                | Mitigation                                      |
| ------------------------ | ----------------------------------------------- |
| **Network Error**        | Retry button + fallback message                 |
| **Slow Network (3G)**    | Skeleton loader + graceful degradation          |
| **Empty Data**           | Empty state message                             |
| **Missing Merkle Root**  | Show "Verification data unavailable"            |
| **Chart Render Error**   | Show raw metrics instead                        |
| **Mobile Viewport**      | Single-column responsive layout                 |
| **Unauthenticated User** | Redirect to `/auth` (handled by DashboardShell) |
| **Session Expiry**       | Redirect on 401 response                        |
| **Stale Backend**        | Cache with 1-hour TTL in Redis                  |

### Testing Strategy for Edge Cases

- Unit tests for each component with error props
- E2E tests for responsive behavior
- Integration tests for network failures
- Manual verification of edge cases

---

## Acceptance Criteria (Final)

✅ **All tasks complete when**:

- [x] All 15 tasks marked `[x]` (complete)
- [x] Bug condition test (1.1) written and initially fails on unfixed code
- [x] Bug condition test (1.1) passes after implementation
- [x] Preservation tests (1.2) written and pass on unfixed code
- [x] Preservation tests (1.2) still pass after implementation (no regressions)
- [x] All 9 components created and tested (2.3-2.9, 2.2)
- [x] Main page.tsx renders ESG dashboard (2.10)
- [x] Navigation link added (2.11)
- [x] Config verified (2.12)
- [x] All unit tests pass (3.3, 3.4)
- [x] E2E tests pass (3.5)
- [x] Performance meets criteria (3.6)
- [x] Manual QA checklist all green (3.7)
- [x] Documentation updated (4.1)
- [x] Completion report generated (4.2)
- [x] No console errors or TypeScript errors
- [x] Bundle size acceptable (<500KB gzipped total)
- [x] Lighthouse score >80 (performance + accessibility)
- [x] Ready for merge and deployment

---

## Rollback Plan

If implementation fails critical acceptance criteria:

1. Revert all changes to `landing-next/src/app/dashboard/esg/`
2. Remove nav link from DashboardShell
3. Ensure preservation tests pass (verify no regressions)
4. Debug root cause and retry from failing task

**Estimated Rollback Time**: 5 min (revert git commit)

---

_Generated: 2026-01-15_  
_Spec ID: esg-dashboard-not-mounted_  
_Workflow: Bugfix Requirements-First_  
_Status: Ready for Implementation_
