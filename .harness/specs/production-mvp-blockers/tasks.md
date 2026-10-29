# Implementation Plan: Production MVP Blockers Resolution

## Overview

This implementation plan addresses 4 critical blockers preventing ByeBut from launching to real paying users. All tasks leverage existing production-ready backend infrastructure (verified by 30/30 Production Readiness Audit completion).

**Total Estimated Time**: 25.5 hours (required tasks) + 8 hours (optional enhancements) = 33.5 hours  
**Recommended Timeline**: 4-5 days full-time or 2 weeks part-time  
**Parallel Work Possible**: Blockers 1-4 can be worked independently until integration phase

---

## Task Dependency Graph

```mermaid
graph TD
    X1[X.1: WebSocket Env Var] --> B2_1[B2.1: useWebSocket Hook]
    X2[X.2: user_profiles Table] --> B4_1[B4.1: Onboarding Main Page]
    X3[X.3: subscriptions Schema] --> B1_1[B1.1: Checkout API Route]

    B1_1 --> B1_2[B1.2: Billing Page Handler]
    B1_2 --> B1_3[B1.3: Success Toast Handler]
    B1_3 --> B1_4[B1.4: Configure Webhook URLs]
    B1_4 --> B1_5[B1.5: E2E Payment Test]

    B2_1 --> B2_2[B2.2: Connection Status Indicator]
    B2_1 --> B2_3[B2.3: Device Detail WebSocket]
    B2_3 --> B2_4[B2.4: Chart Animation]
    B2_3 --> B2_5[B2.5: WebSocket Fallback]

    B3_1[B3.1: PyInstaller Spec] --> B3_2[B3.2: Build Script]
    B3_2 --> B3_3[B3.3: Download API Route]
    B3_3 --> B3_4[B3.4: Download Button]
    B3_4 --> B3_5[B3.5: CI Build Pipeline]

    B4_1 --> B4_2[B4.2: Plan Selection Component]
    B4_1 --> B4_3[B4.3: Download Agent Component]
    B4_1 --> B4_4[B4.4: Verify Connection Component]
    B4_2 --> B4_5[B4.5: Signup Redirect]
    B4_4 --> B4_5
    B4_5 --> B4_6[B4.6: Complete Onboarding API]
    B4_6 --> B4_7[B4.7: Skip Tracking]

    B1_5 --> X4[X.4: End-to-End Smoke Test]
    B2_5 --> X4
    B3_5 --> X4
    B4_7 --> X4

    style X1 fill:#FFD700
    style X2 fill:#FFD700
    style X3 fill:#FFD700
    style B1_1 fill:#90EE90
    style B1_2 fill:#90EE90
    style B1_3 fill:#90EE90
    style B1_4 fill:#90EE90
    style B1_5 fill:#D3D3D3
    style B2_1 fill:#90EE90
    style B2_2 fill:#D3D3D3
    style B2_3 fill:#90EE90
    style B2_4 fill:#D3D3D3
    style B2_5 fill:#90EE90
    style B3_1 fill:#90EE90
    style B3_2 fill:#90EE90
    style B3_3 fill:#90EE90
    style B3_4 fill:#90EE90
    style B3_5 fill:#D3D3D3
    style B4_1 fill:#90EE90
    style B4_2 fill:#90EE90
    style B4_3 fill:#90EE90
    style B4_4 fill:#90EE90
    style B4_5 fill:#90EE90
    style B4_6 fill:#90EE90
    style B4_7 fill:#D3D3D3
    style X4 fill:#FFD700
```

**Legend:**

- 🟢 Green: Required tasks (must complete for MVP)
- ⚪ Gray: Optional tasks (enhancements, can defer)
- 🟡 Gold: Cross-cutting tasks (foundational)

```json
{
  "waves": [
    {
      "name": "Foundation",
      "tasks": [1, 2, 3],
      "parallel": true
    },
    {
      "name": "Payment Flow",
      "tasks": [4, 5, 6, 7],
      "parallel": false
    },
    {
      "name": "WebSocket Integration",
      "tasks": [9, 11, 13],
      "parallel": false
    },
    {
      "name": "Installer Pipeline",
      "tasks": [14, 15, 16, 17],
      "parallel": false
    },
    {
      "name": "Onboarding Wizard",
      "tasks": [19, 20, 21, 22, 23, 24],
      "parallel": false
    },
    {
      "name": "Integration & QA",
      "tasks": [26],
      "parallel": false
    }
  ]
}
```

---

## Tasks

- [x] 1. Add WebSocket Environment Variable  
      **Type:** required | **Priority:** P1 | **Est:** 0.5h | **Deps:** None  
      **Description:** Document and configure WebSocket server URL in environment variables.  
      **Files:** `landing-next/.env.example`, `landing-next/.env.local`, `server/.env.example`  
      **Acceptance:** Variable `NEXT_PUBLIC_WS_URL` accessible in frontend, works for local dev  
      **Validation:** `console.log(process.env.NEXT_PUBLIC_WS_URL)` prints `ws://localhost:8082`

- [x] 2. Create user_profiles Table  
      **Type:** required | **Priority:** P1 | **Est:** 0.5h | **Deps:** None  
      **Description:** Database migration to add user_profiles table for onboarding tracking.  
      **Files:** `supabase/migrations/20260903000001_create_user_profiles.sql`  
      **Acceptance:** Migration creates table, RLS policy active, idempotent  
      **Validation:** `supabase db push && supabase db reset` succeeds

- [x] 3. Update subscriptions Table Schema  
      **Type:** required | **Priority:** P1 | **Est:** 0.5h | **Deps:** None  
      **Description:** Add external_reference column for Mercado Pago idempotency.  
      **Files:** `supabase/migrations/20260903000002_add_external_reference.sql`  
      **Acceptance:** Column added with UNIQUE constraint, index created  
      **Validation:** `psql -c "SELECT column_name FROM information_schema.columns WHERE table_name='subscriptions';"` shows `external_reference`

- [x] 4. Create Mercado Pago Checkout API Route  
      **Type:** required | **Priority:** P0 | **Est:** 2h | **Deps:** X.3  
      **Description:** Implement Next.js API route to create Mercado Pago preference and return checkout URL.  
      **Files:** `landing-next/src/app/api/checkout/route.ts`  
      **Acceptance:** POST `/api/checkout` returns `{ checkout_url, preference_id }` for authenticated user, 401 for anon  
      **Validation:** `curl -X POST http://localhost:3000/api/checkout -H "Cookie: byebut_session=<jwt>"` returns valid checkout_url

- [x] 5. Implement Billing Page Checkout Handler  
      **Type:** required | **Priority:** P0 | **Est:** 1h | **Deps:** B1.1  
      **Description:** Add click handler to "Actualizar a Premium" button to initiate payment flow.  
      **Files:** `landing-next/src/app/dashboard/billing/page.tsx`  
      **Acceptance:** Button shows loading state, redirects to Mercado Pago on success, shows error toast on failure  
      **Validation:** Click button → redirects to `mercadopago.com/checkout/...`

- [x] 6. Add Payment Success/Failure Handler  
      **Type:** required | **Priority:** P0 | **Est:** 1h | **Deps:** B1.2  
      **Description:** Detect returning user from Mercado Pago and show confirmation toast.  
      **Files:** `landing-next/src/app/dashboard/page.tsx`  
      **Acceptance:** Toast shows success message when `?payment_status=success`, clears query params after  
      **Validation:** Navigate to `/dashboard?payment_status=success` → green toast appears once

- [-] 7. Configure Mercado Pago Webhook URLs  
  **Type:** required | **Priority:** P0 | **Est:** 0.5h | **Deps:** None  
  **Description:** Update backend to use correct success_url and failure_url for production.  
  **Files:** `server/routes/payments.ts`, `server/.env.example`  
  **Acceptance:** URLs use `FRONTEND_URL` env var (not hardcoded), webhook validates signature  
  **Validation:** `cd server && npm test -- --grep "payment webhook"` passes

- [~] 8. End-to-End Payment Flow Test  
  **Type:** optional | **Priority:** P2 | **Est:** 2h | **Deps:** B1.1, B1.2, B1.3, B1.4  
  **Description:** Playwright E2E test covering full payment flow from billing page to success confirmation.  
  **Files:** `landing-next/tests/e2e/payment-flow.spec.ts`  
  **Acceptance:** Test passes in CI with Mercado Pago sandbox, verifies DB subscription updated  
  **Validation:** `npx playwright test tests/e2e/payment-flow.spec.ts` completes in <60s

- [~] 9. Implement useWebSocket Hook  
  **Type:** required | **Priority:** P0 | **Est:** 3h | **Deps:** X.1  
  **Description:** Create React hook for WebSocket connection management with reconnection logic.  
  **Files:** `landing-next/src/hooks/useWebSocket.ts`, `landing-next/src/hooks/__tests__/useWebSocket.test.ts`  
  **Acceptance:** Hook connects to WS server, reconnects with exponential backoff, event handlers work  
  **Validation:** `npm test -- useWebSocket.test.ts` passes with 90%+ coverage

- [~] 10. Add WebSocket Connection Status Indicator  
  **Type:** optional | **Priority:** P3 | **Est:** 1h | **Deps:** B2.1  
  **Description:** Display connection status indicator in dashboard header.  
  **Files:** `landing-next/src/components/dashboard/Header.tsx`  
  **Acceptance:** Colored dot (🟢/🔴/🟡) shows in header, tooltip shows detailed status  
  **Validation:** Stop WS server → status changes to red → restart → changes to green

- [~] 11. Integrate WebSocket in Device Detail Page  
  **Type:** required | **Priority:** P0 | **Est:** 2h | **Deps:** B2.1  
  **Description:** Connect device detail page to WebSocket to receive real-time metric updates.  
  **Files:** `landing-next/src/app/dashboard/devices/[id]/page.tsx`  
  **Acceptance:** Page receives `metrics_update` events, updates chart without refresh, shows toast for alerts  
  **Validation:** Backend sends test event → dashboard chart updates in real-time

- [~] 12. Add Real-Time Chart Update Animation  
  **Type:** optional | **Priority:** P3 | **Est:** 2h | **Deps:** B2.3  
  **Description:** Smooth chart animation when new data arrives via WebSocket.  
  **Files:** `landing-next/src/components/dashboard/DeviceChart.tsx`  
  **Acceptance:** Chart animates (300ms transition), latest data point highlighted  
  **Validation:** Send metrics every 5s → verify smooth animation

- [~] 13. WebSocket Error Handling and Fallback  
  **Type:** required | **Priority:** P0 | **Est:** 1h | **Deps:** B2.1, B2.3  
  **Description:** Graceful degradation when WebSocket is unavailable.  
  **Files:** `landing-next/src/app/dashboard/devices/[id]/page.tsx`  
  **Acceptance:** Dashboard works without WebSocket (polling fallback), warning banner visible  
  **Validation:** Start frontend with WS offline → banner shows → start WS → banner disappears

- [~] 14. Create PyInstaller Spec File  
  **Type:** required | **Priority:** P0 | **Est:** 2h | **Deps:** None  
  **Description:** Configure PyInstaller to bundle Python agent into single Windows executable.  
  **Files:** `device-agent/byebut-agent.spec`  
  **Acceptance:** Spec includes all dependencies, UPX enabled, console disabled, icon set  
  **Validation:** `pyinstaller byebut-agent.spec --clean` produces `dist/ByeButAgent.exe` ~10MB

- [~] 15. Create Windows Build Script  
  **Type:** required | **Priority:** P0 | **Est:** 2h | **Deps:** B3.1  
  **Description:** PowerShell script to automate installer build and upload to CDN.  
  **Files:** `device-agent/build-windows.ps1`, `device-agent/version.txt`  
  **Acceptance:** Script builds installer, versions filename, uploads to R2, logs CDN URL  
  **Validation:** `pwsh build-windows.ps1` completes without errors, uploads to R2

- [~] 16. Create Download API Route  
  **Type:** required | **Priority:** P0 | **Est:** 1h | **Deps:** B3.2  
  **Description:** Next.js API route to serve installer to authenticated users.  
  **Files:** `landing-next/src/app/api/download/agent/windows/route.ts`  
  **Acceptance:** Returns 401 for anon, redirects to CDN for authenticated, logs download event  
  **Validation:** `curl -L http://localhost:3000/api/download/agent/windows -H "Cookie: ..." -o test.exe` downloads valid exe

- [~] 17. Add Download Button to Dashboard  
  **Type:** required | **Priority:** P0 | **Est:** 0.5h | **Deps:** B3.3  
  **Description:** Add prominent download button to devices page.  
  **Files:** `landing-next/src/app/dashboard/devices/page.tsx`  
  **Acceptance:** Button visible, triggers download on click, shows icon  
  **Validation:** Click button → browser downloads `ByeButAgent.exe`

- [~] 18. Setup GitHub Actions Build Pipeline  
  **Type:** optional | **Priority:** P3 | **Est:** 2h | **Deps:** B3.2  
  **Description:** Automate installer build and upload on push to main.  
  **Files:** `.github/workflows/build-agent.yml`  
  **Acceptance:** Workflow runs on push to `device-agent/`, uploads to GitHub Releases + R2  
  **Validation:** Push to `device-agent/` → workflow completes in <10 min

- [~] 19. Create Onboarding Main Page  
  **Type:** required | **Priority:** P0 | **Est:** 2h | **Deps:** X.2  
  **Description:** Implement main onboarding page with step navigation and progress indicator.  
  **Files:** `landing-next/src/app/onboarding/page.tsx`, `landing-next/src/app/onboarding/layout.tsx`  
  **Acceptance:** Page renders with step 1, progress bar shows percentage, URL param updates, back button works  
  **Validation:** `npm test -- onboarding/page.test.tsx` passes

- [~] 20. Implement Plan Selection Component (Step 1)  
  **Type:** required | **Priority:** P0 | **Est:** 2h | **Deps:** B4.1  
  **Description:** Create plan comparison UI for Free vs Premium selection.  
  **Files:** `landing-next/src/components/onboarding/PlanSelection.tsx`  
  **Acceptance:** Two cards displayed, Premium has badge, buttons advance to next step or payment  
  **Validation:** `npm test -- components/onboarding/PlanSelection.test.tsx` passes

- [~] 21. Implement Download Agent Component (Step 2)  
  **Type:** required | **Priority:** P0 | **Est:** 1.5h | **Deps:** B4.1, B3.4  
  **Description:** Create agent download UI with installation instructions.  
  **Files:** `landing-next/src/components/onboarding/DownloadAgent.tsx`  
  **Acceptance:** Download button works, instructions numbered (4 steps), mentions system tray  
  **Validation:** Navigate to `/onboarding?step=2` → instructions clear, download works

- [~] 22. Implement Connection Verification Component (Step 3)  
  **Type:** required | **Priority:** P0 | **Est:** 2h | **Deps:** B4.1  
  **Description:** Poll backend for device heartbeat and show success when detected.  
  **Files:** `landing-next/src/components/onboarding/VerifyConnection.tsx`  
  **Acceptance:** Polls every 5s, spinner while waiting, checkmark when detected, auto-completes after 5s  
  **Validation:** Navigate to `/onboarding?step=3` → start agent → success appears within 60s

- [~] 23. Redirect Signup to Onboarding  
  **Type:** required | **Priority:** P0 | **Est:** 0.5h | **Deps:** B4.1  
  **Description:** Modify signup page to redirect new users to onboarding instead of dashboard.  
  **Files:** `landing-next/src/app/signup/page.tsx`  
  **Acceptance:** New users redirect to `/onboarding?step=1`, returning users go to `/dashboard`  
  **Validation:** `npx playwright test --grep "signup redirects to onboarding"` passes

- [~] 24. Create Complete Onboarding API Route  
  **Type:** required | **Priority:** P0 | **Est:** 1h | **Deps:** None  
  **Description:** API route to mark onboarding as completed (for skip functionality).  
  **Files:** `landing-next/src/app/api/user/complete-onboarding/route.ts`  
  **Acceptance:** POST updates DB with onboarding_completed_at, returns 200, idempotent  
  **Validation:** `curl -X POST http://localhost:3000/api/user/complete-onboarding -H "Cookie: ..."` returns `{ "success": true }`

- [~] 25. Add Onboarding Skip Tracking  
  **Type:** optional | **Priority:** P3 | **Est:** 0.5h | **Deps:** B4.6  
  **Description:** Track users who skip onboarding for analytics.  
  **Files:** `landing-next/src/app/api/user/complete-onboarding/route.ts`  
  **Acceptance:** Analytics event logged when skip clicked, includes step where skip occurred  
  **Validation:** Click "Omitir" → verify analytics event in backend logs

- [~] 26. End-to-End Smoke Test  
  **Type:** required | **Priority:** P0 | **Est:** 1h | **Deps:** All previous required tasks  
  **Description:** Manual smoke test of all 4 blockers working together.  
  **Files:** `docs/SMOKE_TEST_CHECKLIST.md`  
  **Acceptance:** Signup → Onboarding → Payment → Download → Install → Real-time dashboard (all steps <10 min)  
  **Validation:** Complete checklist with stopwatch, document any errors

---

## Notes

### Parallel Execution Strategy

**Phase 1** (Can work in parallel):

- Stream A: Tasks B1.* (Payment) — Frontend dev
- Stream B: Tasks B2.* (WebSocket) — Frontend dev
- Stream C: Tasks B3.* (Installer) — DevOps/Python dev
- Stream D: Tasks B4.* (Onboarding) — Frontend dev

**Phase 2** (Sequential):

- X.4: End-to-End Smoke Test (after all Phase 1 complete)

### Critical Path

Longest dependency chain: **B3.1 → B3.2 → B3.3 → B3.4 → B4.3 → B4.1 → B4.4 → X.4** (11.5 hours)

### Risk Mitigation

- **Payment webhook failures**: Backend already has idempotency and retry logic (verified in Production Readiness Audit)
- **WebSocket reconnection issues**: Fallback to REST polling ensures dashboard works
- **Installer antivirus blocks**: Code signing certificate required (budget: $200/year)
- **Onboarding abandonment**: "Omitir" button allows skip, users can complete later

### Testing Priorities

1. **7.**: Payment webhook (P0 — affects revenue)
2. **13.**: WebSocket fallback (P0 — affects user experience)
3. **14.**: Installer build (P0 — affects onboarding completion)
4. **22.**: Device verification (P0 — affects onboarding success)

### Deployment Order

1. Deploy cross-cutting tasks (X.1, X.2, X.3) to staging
2. Deploy Blocker 1 (Payment) to staging, test with sandbox
3. Deploy Blockers 2, 3, 4 to staging
4. Run X.4 smoke test on staging
5. Deploy to production with feature flags (gradual rollout)

---

## Revision History

| Date       | Version | Author  | Changes                                            |
| ---------- | ------- | ------- | -------------------------------------------------- |
| 2026-09-03 | 1.0     | Kiro AI | Initial tasks breakdown for MVP blocker resolution |
