# ESG Dashboard Not Mounted - Design

## Overview

The ESG Dashboard is a Next.js page mounted at `/dashboard/esg` that consumes the fully-functional backend ESG Reporting Engine endpoint (`GET /api/v1/esg/report/demo`) and presents aggregated ESG metrics with interactive visualizations.

The fix implements a complete frontend layer that:
- Fetches ESG demo data from the Rust Sidecar via Express bridge
- Renders real-time metrics: CO2 saved (tonnes), kWh avoided, tree equivalents, ESG score
- Displays interactive charts using recharts library (LineChart for CO2 trends, BarChart for comparisons)
- Shows Merkle Root in a copyable, audit-ready format
- Integrates seamlessly with DashboardShell layout and authentication
- Provides responsive design (mobile, tablet, desktop) with Tailwind CSS
- Implements error handling with fallbacks and graceful degradation

The dashboard is part of the investor-facing ESG metrics ecosystem alongside `/dashboard/esg-certificates` (existing) and backend endpoints for GRI 305, SASB, and TCFD reporting standards.

---

## Glossary

- **Bug_Condition (C)**: Route `/dashboard/esg` does not exist; navigating to it returns 404 or blank page
- **Property (P)**: Dashboard page renders successfully with ESG metrics, charts, and Merkle Root verification
- **Preservation**: Other dashboard routes (`/dashboard/devices`, `/dashboard/esg-certificates`, etc.) remain unaffected by this change
- **DashboardShell**: Wrapper component providing consistent navigation, auth guard, layout, and styling
- **ESG Score**: Aggregated environmental performance metric (0-100 scale) combining GRI 305, SASB, TCFD
- **GRI 305**: Global Reporting Initiative Standard 305 (Energy Indirect Emissions) — CO2 savings, kWh avoided
- **Merkle Root**: SHA-256 hash root for auditable verification of CO2 savings data via blockchain-style proof
- **Tree Equivalents**: Calculation of trees planted equivalent to CO2 sequestered (~25kg CO2 per tree per year)
- **Rust Sidecar**: Local-first Rust engine at port 8080 that processes ESG metrics and generates Merkle proofs
- **Express Bridge**: TypeScript layer (`server/services/rustBridge.ts`) that calls Rust Sidecar from backend
- **Recharts**: React charting library used for interactive, responsive chart components
- **Responsive Layout**: UI that adapts to viewport sizes (mobile <640px, tablet 640-1024px, desktop >1024px)

---

## Bug Details

### Bug Condition

The bug manifests when a user navigates to `/dashboard/esg` after authenticating. The route handler does not exist in the Next.js application, causing:
1. HTTP 404 Not Found response, OR
2. Blank/empty page render if fallback route catches the request

**Formal Specification:**
```
FUNCTION isBugCondition(input)
  INPUT: input of type NavigationEvent
  OUTPUT: boolean
  
  RETURN input.pathname === '/dashboard/esg'
         AND NOT routeHandlerExists('/dashboard/esg')
         AND backendEndpoint('/api/v1/esg/report/demo').isAvailable()
         AND userIsAuthenticated(input.session)
END FUNCTION
```

### Examples

**Example 1 — Route Not Found**
- Current behavior: User clicks ESG Dashboard link or types `/dashboard/esg` → receives HTTP 404
- Expected behavior: Page loads with ESG metrics dashboard, charts, and Merkle Root display
- Impact: Users cannot access ESG metrics; investors cannot verify carbon savings

**Example 2 — Backend Data Available, Frontend Missing**
- Backend is working: `GET /api/v1/esg/report/demo` returns valid JSON with 1000+ synthesized events, CO2 metrics, Merkle root
- Frontend is missing: No page route exists to consume this data
- Result: Rich ESG data exists but is invisible to users

**Example 3 — Dashboard Navigation Incomplete**
- DashboardShell navigation renders links for `/dashboard/devices`, `/dashboard/esg-certificates`, `/dashboard/billing`
- But NO link exists for `/dashboard/esg` because the page doesn't exist
- Result: Inconsistent UX; ESG dashboard appears unavailable from navigation

**Edge Case — Mobile Responsive**
- Once page is created, it must render without horizontal scrolling or broken layout on viewport widths 320px-1920px
- Current state: No testing needed because page doesn't exist yet

---

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Route `/dashboard/devices` continues to render device list and management interface
- Route `/dashboard/esg-certificates` continues to render certificate generation and list
- Route `/dashboard/billing` continues to render subscription and payment options
- DashboardShell applies consistent header, navigation, styling, and auth guard
- All other dashboard routes respond with HTTP 200 and expected content
- Authentication middleware continues to enforce JWT validation and redirect unauthenticated users
- Supabase session management is unchanged
- Mobile and desktop layouts of existing routes remain unaffected

**Scope:**
All requests that do NOT target `/dashboard/esg` should be completely unaffected by this fix. This includes:
- All existing dashboard routes (devices, billing, esg-certificates, etc.)
- API endpoints (backend ESG endpoints remain unchanged)
- Authentication and authorization flow
- Layout components and styling

---

## Hypothesized Root Cause

Based on the bug description and codebase analysis, the root causes are:

1. **Missing Route Directory**: The directory `landing-next/src/app/dashboard/esg/` does not exist
   - Next.js App Router requires `page.tsx` in a route directory to render that page
   - Without the directory structure, the route is not mounted

2. **Missing Page Component**: Even if the directory existed, there is no `page.tsx` file to render the ESG dashboard UI
   - Component must implement data fetching from `/api/v1/esg/report/demo`
   - Component must render charts, metrics display, and Merkle Root section

3. **No Chart Components**: While recharts is in dependencies, no chart components exist for ESG visualization
   - Need LineChart for CO2 trends over time
   - Need BarChart for metric comparisons
   - Need responsive containers with proper sizing and legend

4. **Missing Data Layer**: No hooks or utilities to fetch and cache ESG demo data
   - Need useEffect hook to call backend endpoint
   - Need loading state management
   - Need error handling with graceful fallback

5. **No Navigation Link**: DashboardShell navigation items don't include `/dashboard/esg` link
   - Users cannot discover the page from within the dashboard
   - Need to add nav item to navigation configuration

6. **No Responsive Layout**: Page must support multiple viewport sizes
   - Mobile (320-640px): single column, stacked cards
   - Tablet (640-1024px): two-column grid with adjusted spacing
   - Desktop (1024px+): full three-column grid with expanded charts

---

## Correctness Properties

Property 1: Bug Condition - ESG Dashboard Route and Page

_For any_ navigation event where the pathname is `/dashboard/esg`, the fixed Next.js application SHALL mount a route handler that returns HTTP 200 with rendered HTML containing ESG metrics dashboard with data fetched from `GET /api/v1/esg/report/demo`.

**Validates: Requirements 2.1, 2.2**

Property 2: Preservation - Unchanged Dashboard Routes and Auth

_For any_ navigation event that targets a different route (not `/dashboard/esg`), the fixed application SHALL produce exactly the same behavior as the original application, preserving all existing dashboard routes, authentication checks, and layout components.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

---

## Architecture

### Component Hierarchy

```
/dashboard/esg
├── page.tsx (Client Component, 'use client')
│   ├── useAuthStore() — session management
│   ├── useToast() — notification system
│   ├── state: ESG data, loading, error
│   ├── effect: fetch /api/v1/esg/report/demo
│   └── return JSX
│       ├── EsgDashboardHeader
│       ├── EsgMetricsGrid
│       │   ├── MetricCard (CO2 Saved)
│       │   ├── MetricCard (kWh Avoided)
│       │   ├── MetricCard (ESG Score)
│       │   └── MetricCard (Tree Equivalents)
│       ├── EsgChartsSection
│       │   ├── Co2TrendChart (LineChart)
│       │   └── MetricsComparisonChart (BarChart)
│       ├── MerkleRootVerification
│       │   ├── Hash Display (copyable)
│       │   └── Verification Link
│       ├── KeyAchievements
│       └── AuditabilityInfo
```

### Data Flow

```
1. User navigates to /dashboard/esg
   ↓
2. DashboardShell layout.tsx applies auth guard
   (redirects to /auth if not authenticated)
   ↓
3. page.tsx renders with loading state
   ↓
4. useEffect triggers fetch to backend:
   GET /api/v1/esg/report/demo
   (with Authorization header if needed)
   ↓
5. Express bridge routes request to Rust Sidecar:
   GET /api/v1/esg/demo @ port 8080
   ↓
6. Rust Sidecar generates ESG report:
   - Generates 1000 synthetic BatchScreenTimeEvent objects
   - Calculates GRI 305: CO2 saved, kWh avoided, tree equivalents
   - Computes Merkle Root (SHA-256) for audit trail
   - Calculates ESG score (0-100)
   ↓
7. Rust returns response:
   {
     esg_score: 78.5,
     esg_rating: "High Performer",
     total_co2_saved_tonnes: 125.8,
     total_kwh_avoided: 8500,
     equivalent_trees: 5032,
     merkle_root: "a3f9d7c2b1e8f4a6...",
     events_verified: 1000,
     key_achievements: ["Reduced carbon footprint", ...],
     is_auditable: true,
     report_hash: "sha256:...",
     generated_at: "2026-01-15T10:30:00Z"
   }
   ↓
8. Express caches response in Redis (1 hour TTL)
   ↓
9. Frontend receives JSON, sets state
   ↓
10. React renders charts, metrics, and Merkle display
    ↓
11. User can copy Merkle Root, access audit verification
```

### File Structure

```
landing-next/src/app/dashboard/esg/
├── page.tsx                           # Main dashboard page component
├── components/
│   ├── EsgMetricsGrid.tsx             # 4-card metric display
│   ├── Co2TrendChart.tsx              # LineChart with CO2 data
│   ├── MetricsComparisonChart.tsx     # BarChart with KWh + Trees
│   ├── MerkleRootDisplay.tsx          # Copyable hash with tooltip
│   ├── KeyAchievementsSection.tsx     # Bullet list of achievements
│   ├── AuditabilityInfo.tsx           # Info box about verification
│   └── EsgSkeletonLoader.tsx          # Loading placeholder
└── hooks/
    └── useEsgData.ts                  # Custom hook for ESG data fetching

(No new global components; reuse dashboard patterns)
```

---

## Implementation Details

### Page Component Structure (page.tsx)

**Responsibilities:**
1. Client-side component ('use client' directive)
2. Handle auth state and session validation
3. Fetch ESG data on mount
4. Manage loading/error/success states
5. Pass data to child components
6. Implement responsive grid layout using Tailwind

**Key Logic:**
```typescript
// Pseudo-code for data fetching flow
export default function EsgDashboardPage() {
  const { session, isAuthenticated } = useAuthStore();
  const { toast } = useToast();
  const [isMounted, setIsMounted] = useState(false);
  const [esgData, setEsgData] = useState<EsgReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Hydration guard
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Fetch ESG data
  useEffect(() => {
    if (!isMounted || !isAuthenticated) return;
    
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3002';
    
    try {
      const response = await fetch(`${backendUrl}/api/v1/esg/report/demo`);
      if (response.ok) {
        const data = await response.json();
        setEsgData(data);
        setError(null);
      } else {
        setError('Failed to load ESG data');
        toast({ variant: 'destructive', ... });
      }
    } catch (err) {
      setError(String(err));
      // Graceful fallback: render empty state
    } finally {
      setLoading(false);
    }
  }, [isMounted, isAuthenticated]);

  // Render logic:
  // - If not mounted: null
  // - If not authenticated: redirect link
  // - If loading: skeleton/spinner
  // - If error: error card with retry
  // - If success: render metrics, charts, merkle, achievements
}
```

### Metrics Grid Component

**Props:**
```typescript
interface EsgMetricsGridProps {
  co2Saved: number;        // tonnes
  kwhAvoided: number;      // kWh
  esgScore: number;        // 0-100
  treeEquivalents: number; // count
  loading?: boolean;
}
```

**Layout:**
- Mobile: 1 column (100% width)
- Tablet: 2 columns (50% each)
- Desktop: 4 columns (25% each)
- Each card: padding, border, shadow, hover effect
- Number displays with units and context labels

### CO2 Trend Chart

**Props:**
```typescript
interface Co2TrendChartProps {
  data: Array<{
    day: number;
    co2_saved_kg: number;
  }>;
  loading?: boolean;
}
```

**Chart Type:** LineChart (recharts)
- X-axis: Days (0-90)
- Y-axis: CO2 saved (kg)
- Line: smooth, color emerald
- Tooltip on hover
- Legend visible
- Responsive container (100% width, fixed height 300px)
- Cumulative trend or daily reduction (TBD based on data structure)

### Metrics Comparison Chart

**Props:**
```typescript
interface MetricsComparisonChartProps {
  kwhAvoided: number;
  treeEquivalents: number;
  loading?: boolean;
}
```

**Chart Type:** BarChart (recharts) or ComposedChart for dual metrics
- Two bars: kWh avoided, tree equivalents
- Y-axis: values normalized to appropriate scale
- Colors: blue for kWh, green for trees
- Responsive container
- Alternative: Two side-by-side pie charts for visual impact

### Merkle Root Display

**Props:**
```typescript
interface MerkleRootDisplayProps {
  merkleRoot: string;       // hex hash
  reportHash: string;       // audit report hash
  eventsVerified: number;   // count of verified events
  isAuditable: boolean;
  onCopy?: () => void;
}
```

**Design:**
- Container with border and background
- Title: "Merkle Root (Auditable Verification)"
- Copyable hash in monospace font
- Copy button with toast feedback
- Info: "X events verified" with audit link
- Visual indicator: ✓ Auditable badge

### Error Handling and Fallbacks

**Scenarios:**
1. **Network Error**: Toast notification + retry button
2. **Backend Down (503)**: Fallback message with link to ESG certificates
3. **Invalid Session**: Redirect to auth
4. **Empty Data**: Show empty state message (unlikely, demo always returns data)
5. **Slow Load**: Skeleton loader with shimmer animation

**Graceful Degradation:**
- If charts fail to render: show raw metrics instead
- If Redis cache misses: Rust Sidecar still generates fresh data
- If Merkle root missing: show "Verification data unavailable"

---

## Testing Strategy

### Validation Approach

Testing follows three phases: exploratory (confirming bug on unfixed code), fix checking (verifying correctness), and preservation (ensuring no regressions).

### Exploratory Bug Condition Checking

**Goal**: Confirm the bug by attempting navigation and observing 404/blank page.

**Test Plan**:
1. Run dev server: `npm run dev` in landing-next
2. Navigate to `http://localhost:3000/dashboard/esg`
3. Observe: HTTP 404 or blank page without error handling
4. Confirm: Backend endpoint works by calling Rust Sidecar directly

**Expected Counterexamples**:
- Navigation returns 404 (file not found)
- No route handler mounted in Next.js
- Backend data is available but unreachable from frontend

### Fix Checking

**Goal**: Verify that the fixed page renders successfully with ESG data.

**Pseudocode:**
```
FOR ALL viewport_size IN [mobile, tablet, desktop] DO
  NAVIGATE TO /dashboard/esg
  ASSERT page loads (HTTP 200)
  ASSERT esgData is fetched and rendered
  ASSERT metrics display: CO2, kWh, ESG Score, Trees
  ASSERT charts render without errors
  ASSERT Merkle Root is displayed and copyable
  ASSERT layout is responsive (no horizontal scroll)
END FOR
```

**Test Cases**:
1. **Happy Path**: Load dashboard with auth token, render metrics and charts
2. **Mobile Layout**: Verify metrics stack vertically, charts fit viewport
3. **Charts Rendering**: Verify LineChart and BarChart render with data
4. **Merkle Copy**: Copy button works, toast appears
5. **Slow Network**: Skeleton loader displays while fetching
6. **Error State**: Network error triggers fallback and retry button

### Preservation Checking

**Goal**: Verify that existing dashboard routes are unaffected.

**Pseudocode:**
```
FOR ALL route IN [/dashboard/devices, /dashboard/esg-certificates, /dashboard/billing] DO
  ASSERT originalFunction(route) = fixedFunction(route)
  ASSERT page renders with same content as before
  ASSERT layout and styling unchanged
END FOR
```

**Test Cases**:
1. **Devices Page**: Navigate to `/dashboard/devices`, confirm device list renders
2. **Certificates Page**: Navigate to `/dashboard/esg-certificates`, confirm certificate list renders
3. **Billing Page**: Navigate to `/dashboard/billing`, confirm subscription info renders
4. **Auth Guard**: Unauthenticated users still redirected to `/auth`
5. **Navigation**: DashboardShell header and navigation unchanged

### Unit Tests

**Files to test:**
- `page.tsx`: Auth state, data fetching, error handling
- `EsgMetricsGrid.tsx`: Metric card rendering, responsive grid
- `Co2TrendChart.tsx`: Chart rendering with sample data
- `MerkleRootDisplay.tsx`: Copy functionality, hash formatting
- `useEsgData.ts`: Data fetching hook, caching logic

**Example unit test:**
```typescript
describe('Co2TrendChart', () => {
  it('renders LineChart with data', () => {
    const data = [
      { day: 1, co2_saved_kg: 100 },
      { day: 2, co2_saved_kg: 150 },
    ];
    render(<Co2TrendChart data={data} />);
    expect(screen.getByText(/CO2 Trend/i)).toBeInTheDocument();
    // Verify chart rendered (via recharts test utilities)
  });

  it('displays loading state', () => {
    render(<Co2TrendChart data={[]} loading={true} />);
    expect(screen.getByTestId('skeleton-loader')).toBeInTheDocument();
  });
});
```

### Property-Based Tests

**Recommended library**: fast-check or Hypothesis (if applicable for TS)

**Properties to test:**
1. **Data Consistency**: Any ESG data from backend, when rendered, displays values correctly
2. **Responsive Layout**: Any viewport size between 320-1920px, layout reflows without horizontal scroll
3. **Chart Rendering**: Any valid CO2 data array, chart renders without crashing
4. **Merkle Display**: Any 64-char hex hash, display and copy function work

**Example PBT:**
```typescript
it.prop('renders metrics for any valid ESG data', fc.object({
  co2Saved: fc.number({ min: 0, max: 10000 }),
  kwhAvoided: fc.number({ min: 0, max: 100000 }),
  esgScore: fc.number({ min: 0, max: 100 }),
}), (data) => {
  render(<EsgMetricsGrid {...data} />);
  expect(screen.getByText(/CO2 Saved/i)).toBeInTheDocument();
  // Verify all metrics rendered
});
```

### Integration Tests

**E2E flow testing:**
1. **Full Dashboard Load**: User logs in → navigates to `/dashboard/esg` → data loads → charts render
2. **Responsive Check**: Same flow on mobile (375px), tablet (768px), desktop (1440px)
3. **Error Recovery**: Network fails → error shown → user retries → data loads
4. **Navigation Flow**: User in ESG dashboard → clicks "Devices" → loads devices page → no ESG data visible

**Tools**: Playwright, Cypress, or Jest + @testing-library

**Example E2E test:**
```typescript
it('loads ESG dashboard and displays metrics', async ({ page }) => {
  await page.goto('http://localhost:3000/dashboard');
  // Auth is mocked in development
  await page.goto('http://localhost:3000/dashboard/esg');
  await expect(page).toHaveTitle(/ESG/);
  await expect(page.locator('text=CO2 Saved')).toBeVisible();
  // Wait for chart to render
  const chart = page.locator('svg'); // recharts renders SVG
  await expect(chart).toHaveCount({ minimum: 1 });
});
```

### Manual Verification Checklist

Before marking as complete:
- [ ] Page loads at `/dashboard/esg` (HTTP 200)
- [ ] ESG metrics display correctly (CO2, kWh, Score, Trees)
- [ ] LineChart (CO2 trend) renders with data
- [ ] BarChart (metrics comparison) renders with data
- [ ] Merkle Root hash is visible and copyable
- [ ] Copy button shows toast notification
- [ ] Layout is responsive: mobile (no horizontal scroll), tablet, desktop
- [ ] Error state handled gracefully (network error → fallback)
- [ ] Loading state shows skeleton/spinner
- [ ] Other dashboard routes unchanged (devices, certificates, billing)
- [ ] Auth guard still redirects unauthenticated users
- [ ] No console errors or warnings
- [ ] No broken imports or missing dependencies

---

## Responsive Design Specifications

### Mobile (320-640px)

**Layout:**
- Single column, full width
- Metrics cards stack vertically
- Charts reduced height (250px)
- Margins/padding: 16px sides, 12px vertical gaps
- Font sizes: smaller (base, sm)

**Components:**
- Metrics: full width, padding 16px
- Charts: full width, height 250px
- Merkle: full width, padding 16px

### Tablet (640-1024px)

**Layout:**
- Two-column grid
- Metrics: 2x2 grid (2 per row)
- Charts: side by side (2 columns)
- Margins/padding: 20px sides, 16px gaps

**Components:**
- Metrics: 50% width, padding 20px
- Charts: 50% width each, height 300px
- Merkle: full width

### Desktop (1024px+)

**Layout:**
- Four-column grid for metrics
- Charts: 2 columns
- Full spacing and sizing
- Margins/padding: 24px sides, 20px gaps

**Components:**
- Metrics: 25% width each, padding 24px
- Charts: 50% width each, height 350px
- Merkle: full width, centered max-width 800px

---

## Technical Dependencies

**Already installed:**
- `next@14+` (App Router)
- `react@18+`
- `tailwindcss@3+`
- `recharts@3.9.2` ✓
- `lucide-react` (icons)
- Supabase client (auth)

**New dependencies:** None required (all existing)

---

## Integration Points

### DashboardShell

- Wraps page component from layout.tsx
- Provides header, navigation, auth guard
- Navigation items: need to add `/dashboard/esg` link

### Backend Endpoints

- **Existing**: `GET /api/v1/esg/report/demo` (Express → Rust Sidecar)
- **No changes** to backend; consume as-is

### Auth Flow

- Inherited from DashboardShell layout
- No new auth logic needed
- Session is managed by context/store

---

## Success Criteria

1. **Route Mounted**: Navigate to `/dashboard/esg` returns HTTP 200 with rendered HTML
2. **Data Fetched**: Page calls `GET /api/v1/esg/report/demo` and receives valid JSON
3. **Metrics Rendered**: CO2 saved, kWh avoided, ESG score, tree equivalents display correctly
4. **Charts Display**: LineChart (CO2 trend) and BarChart (metrics) render without errors
5. **Merkle Display**: Merkle Root hash is visible, copyable, with audit info
6. **Responsive**: Layout adapts correctly to mobile (320px), tablet (768px), desktop (1440px)
7. **Error Handling**: Network errors show fallback, no page crashes
8. **Preservation**: Other dashboard routes unchanged, auth guard still active
9. **Performance**: Page load <2s on 3G, Lighthouse score >80
10. **No Regressions**: Existing tests pass, no new bugs introduced
