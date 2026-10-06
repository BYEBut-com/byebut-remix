# Dashboard IDE Decoupling - Implementation Tasks

## Task Overview

Este plan implementa el desacoplamiento del IDE del Dashboard usando el bugfix workflow:

1. **Bug Condition Exploration** - Test que verifica el bug actual (overflow, truncamiento, interference)
2. **Preservation Tests** - Tests que verifican rutas no-buggy (dashboard, ide público) sin regresiones
3. **Implementation** - Aplicar el fix
4. **Verification** - Confirmar fix + preservación

---

## Phase 1: Bug Condition Exploration

- [ ] 1.1 Write bug condition exploration test
  - **Property 1: Bug Condition** - IDE Overflow & Layout Interference in Dashboard Context
  - **CRITICAL**: Esta prueba DEBE FALLAR en código unfixed - esto confirma el bug existe
  - **GOAL**: Surface counterexamples que demuestran el bug (overflow, truncamiento, panel interference)
  - **Test Case (deterministic scope)**:
    - Render IDEDashboard DENTRO de DashboardShell wrapper
    - Viewport width = 1024px (menor que contenido IDE)
    - Assert: horizontal scroll funciona para FileExplorer
    - Assert: panel redimensionamiento NO interfiere con Dashboard grid
    - Assert: no truncamiento visual de Editor tabs
  - **Expected Bug Evidence**:
    - Horizontal scroll NO funciona o está broken
    - Content visually truncated
    - Panel resize interfiere con Dashboard padre
    - Multiple nested scrolls causan UX confusa
  - Crear archivo: `landing-next/__tests__/dashboard-ide-bug.test.tsx`
  - Run test en código UNFIXED: `npm run test -- dashboard-ide-bug --run`
  - **EXPECTED OUTCOME**: Test FAILS ✗ (confirms bug exists)
  - Document counterexamples encontrados (qué exactamente falla)
  - Mark task complete cuando test está escrito, corrido, y failure documentada
  - _Requirements: 1.1 (Bug Condition), 2.1-2.4 (Expected Behavior)_

---

## Phase 2: Preservation Property Tests

- [ ] 2.1 Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Dashboard & Public IDE Routes Behavior
  - **IMPORTANT**: Seguir observation-first methodology
  - **Scope**: Non-buggy inputs = rutas que NO son `/dashboard/ide/` (bug condition)
  - **Observe behavior on UNFIXED code**:
    - Route `/dashboard/` renders DashboardShell + page content
    - Route `/dashboard/devices` renders DashboardShell + devices page
    - Route `/ide/` renders full-viewport IDE sin DashboardShell
    - Navigation between dashboard routes works
    - Auth redirects work correctly
  - **Write property-based tests**:
    - `testDashboardRoutesPreservation`: for all non-ide dashboard routes, DashboardShell is rendered and navigation works
    - `testPublicIDERoutePreservation`: for /ide/ route, full viewport IDE is available without DashboardShell
    - `testAuthPreservation`: for all routes, auth validation and redirects work identically
    - `testAPIDataPreservation`: for IDE data fetching, API contracts are preserved (file tree, terminal output, git changes)
  - Crear archivo: `landing-next/__tests__/dashboard-ide-preservation.test.tsx`
  - Run tests en código UNFIXED: `npm run test -- dashboard-ide-preservation --run`
  - **EXPECTED OUTCOME**: Tests PASS ✓ (confirms baseline behavior to preserve)
  - Mark task complete cuando tests están escritos, corridos, y PASANDO en código unfixed
  - _Requirements: 3.1-3.5 (Preservation Requirements)_

---

## Phase 3: Implementation

- [ ] 3.1 Create IDE root layout (separate from Dashboard context)
  - Create file: `landing-next/src/app/ide/layout.tsx`
  - Layout debe:
    - Renderizar `{children}` full viewport sin DashboardShell
    - Proveer minimal setup (meta, providers si necesario)
    - NO incluir auth (page.tsx lo maneja)
    - NO hereda constraints de dashboard/layout.tsx
  - Template:
    ```tsx
    import { type ReactNode } from 'react';

    export default async function IDERootLayout({ children }: { children: ReactNode }) {
      return <div className="min-h-screen w-screen overflow-hidden">{children}</div>;
    }
    ```
  - _Bug_Condition: isBugCondition(input) where pathname="/dashboard/ide/" AND DashboardShell is parent_
  - _Expected_Behavior: IDE has independent viewport without DashboardShell constraints_
  - _Preservation: /ide/ route continues to work identically_
  - _Requirements: 2.1, 2.2_

- [ ] 3.2 Create dashboard IDE layout override
  - Create file: `landing-next/src/app/dashboard/ide/layout.tsx`
  - Purpose: Override parent dashboard/layout.tsx to render IDE independently
  - Layout debe:
    - NOT renderizar DashboardShell (escape from parent layout)
    - Renderizar `{children}` como full viewport
    - Proveer auth check si necesario (o let page.tsx handle it)
    - Use same auth logic como `/ide/` route para consistency
  - Template:
    ```tsx
    import { type ReactNode } from 'react';
    import { cookies, headers } from 'next/headers';
    import { redirect } from 'next/navigation';
    import { authorizeIDEAccess } from '@/lib/ide-access';

    export default async function DashboardIDELayout({ children }: { children: ReactNode }) {
      // Auth check - ensure user can access IDE
      const cookieStore = await cookies();
      const access = await authorizeIDEAccess(
        await headers(),
        cookieStore.get('byebut_session')?.value
      );

      if (!access.allowed) {
        redirect('/auth?mode=login');
      }

      return <div className="min-h-screen w-screen overflow-hidden">{children}</div>;
    }
    ```
  - _Bug_Condition: isBugCondition(input) where pathname="/dashboard/ide/" AND DashboardShell is parent_
  - _Expected_Behavior: /dashboard/ide/ renders IDE with independent viewport_
  - _Preservation: Auth chain identical to /ide/, dashboard routes unaffected_
  - _Requirements: 2.1, 2.2, 3.1_

- [ ] 3.3 Update dashboard/ide page (remove DashboardShell wrapper)
  - Modify file: `landing-next/src/app/dashboard/ide/page.tsx`
  - Change:
    - Remove the wrapper `<div className="min-h-screen">` (layout now handles this)
    - Renderizar solo IDEDashboard directamente
  - BEFORE:
    ```tsx
    import { IDEDashboard } from '@/components/ide/IDEDashboard';

    export default function DashboardIDEPage() {
      return (
        <div className="min-h-screen">
          <IDEDashboard />
        </div>
      );
    }
    ```
  - AFTER:
    ```tsx
    import { IDEDashboard } from '@/components/ide/IDEDashboard';

    export default function DashboardIDEPage() {
      return <IDEDashboard />;
    }
    ```
  - _Bug_Condition: IDE rendered within DashboardShell causes layout interference_
  - _Expected_Behavior: IDEDashboard renders in clean independent context_
  - _Preservation: IDEDashboard component untouched, no functional changes_
  - _Requirements: 2.1, 2.2, 3.1_

- [ ] 3.4 Update public /ide page to use auth from layout
  - Modify file: `landing-next/src/app/ide/page.tsx`
  - Change: Move auth check to layout.tsx (or keep in page, consistency with dashboard/ide)
  - OPTION A: Keep auth in page.tsx (current approach for /ide/)
  - OPTION B: Move to layout.tsx for DRY
  - Recommendation: OPTION B - both routes share same auth logic in their layouts
  - Template:
    ```tsx
    import { IDEDashboard } from '@/components/ide/IDEDashboard';

    export default function IDEPage() {
      return <IDEDashboard />;
    }
    ```
  - Then update `landing-next/src/app/ide/layout.tsx` to include auth:
    ```tsx
    import { type ReactNode } from 'react';
    import { cookies, headers } from 'next/headers';
    import { redirect } from 'next/navigation';
    import { authorizeIDEAccess } from '@/lib/ide-access';

    export default async function IDERootLayout({ children }: { children: ReactNode }) {
      const cookieStore = await cookies();
      const access = await authorizeIDEAccess(
        await headers(),
        cookieStore.get('byebut_session')?.value
      );

      if (!access.allowed) {
        redirect('/auth?mode=login');
      }

      return <div className="min-h-screen w-screen overflow-hidden">{children}</div>;
    }
    ```
  - _Bug_Condition: N/A (preservation task for /ide/ route)_
  - _Expected_Behavior: /ide/ route unmodified from user perspective, auth identical_
  - _Preservation: /ide/ functionality, auth, components all preserved_
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [ ] 3.5 Verify IDEDashboard component has no breaking exports
  - Inspect: `landing-next/src/components/ide/IDEDashboard.tsx`
  - Verify:
    - Component is default export (or named export and imported correctly)
    - Component accepts no required props beyond defaults
    - Component state/hooks are self-contained
    - No hardcoded route assumptions
  - Run type check: `npm run type-check`
  - No changes needed if component is clean
  - Document if any issues found
  - _Requirements: PR-3 (IDEDashboard component untouched)_

---

## Phase 4: Verification & Testing

- [ ] 4.1 Verify bug condition exploration test now passes
  - **Property 1: Expected Behavior** - IDE Visual Independence & Correct Layout
  - **IMPORTANT**: Re-run el MISMO test from task 1.1 - NO escribir test nuevo
  - El test from 1.1 encodes the expected behavior
  - When este test pasa, confirms que el expected behavior está satisfied
  - Run test: `npm run test -- dashboard-ide-bug --run`
  - **EXPECTED OUTCOME**: Test PASSES ✓ (confirms bug is fixed)
  - Verify no horizontal scroll cutoff
  - Verify panel redimensionamiento works independently
  - Verify visual hierarchy is clear
  - _Requirements: Expected Behavior Properties 2.1-2.4_

- [ ] 4.2 Verify preservation tests still pass
  - **Property 2: Preservation** - All Non-IDE Routes & IDEDashboard Functionality
  - **IMPORTANT**: Re-run el MISMO tests from task 2.1 - NO escribir tests nuevos
  - Run tests: `npm run test -- dashboard-ide-preservation --run`
  - **EXPECTED OUTCOME**: Tests PASS ✓ (confirms no regressions)
  - Verify `/dashboard/` routes work
  - Verify `/ide/` public route works
  - Verify auth chains work
  - Verify API data fetching works
  - Confirm all tests pass after fix (no regressions)
  - _Requirements: Preservation Requirements 3.1-3.5_

- [ ] 4.3 Type checking and linting
  - Run: `npm run type-check`
  - Run: `npm run lint`
  - Verify: No new errors or warnings introduced
  - Fix any TypeScript or ESLint issues
  - _Requirements: Code quality standards_

- [ ] 4.4 Manual testing - IDE visual & interaction
  - [ ] Access `/dashboard/ide/` in browser
  - [ ] Verify viewport is full-screen (no Dashboard grid constraints)
  - [ ] Resize browser window to 1024px width
  - [ ] Verify horizontal scroll works if content overflows
  - [ ] Test IDE panel redimensionamiento (File Explorer width, Terminal height, etc.)
  - [ ] Verify resize doesn't affect outer context
  - [ ] Test opening/closing files, tabs, terminal
  - [ ] Test git changes, search, activity log
  - [ ] Verify no console errors
  - _Requirements: AC-1, AC-3_

- [ ] 4.5 Manual testing - Dashboard preservation
  - [ ] Access `/dashboard/` main page
  - [ ] Verify DashboardShell and navigation work
  - [ ] Navigate to `/dashboard/devices`, `/dashboard/settings`, etc.
  - [ ] Verify routing and components unchanged
  - [ ] Access `/ide/` public route
  - [ ] Verify IDE works identically to `/dashboard/ide/`
  - [ ] Test auth redirect if session expired
  - [ ] Verify no console errors
  - _Requirements: AC-2, AC-4_

- [ ] 4.6 Checkpoint - All tests passing
  - Ensure bug condition test passes
  - Ensure preservation tests pass
  - Ensure type check passes
  - Ensure lint passes
  - Ensure manual testing successful
  - Document any issues or edge cases found
  - Ask user if questions arise
  - _Requirements: AC-1, AC-2, AC-3, AC-4_

---

## Summary

| Phase                 | Tasks   | Goal                                                                  |
| --------------------- | ------- | --------------------------------------------------------------------- |
| **1: Exploration**    | 1.1     | Write test que verifica el bug (overflow, truncamiento, interference) |
| **2: Preservation**   | 2.1     | Write tests que verifican rutas no-buggy sin regresiones              |
| **3: Implementation** | 3.1-3.5 | Crear/modificar layouts y pages para desacoplar IDE                   |
| **4: Verification**   | 4.1-4.6 | Confirmar fix + preservación + manual testing                         |

**Entry Command**: `npm run test -- dashboard-ide-bug --run && npm run test -- dashboard-ide-preservation --run && npm run type-check && npm run lint`

**Acceptance**: All tests passing + no regressions + visual verification complete
