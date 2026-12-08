# Smoke Test Checklist — Production MVP Blockers

**Version**: 1.0
**Last Updated**: 2026-09-03
**Purpose**: Manual end-to-end verification that all 4 production blockers work together

---

## Pre-Flight Checks

Before starting the smoke test, verify all services are running:

### Environment Setup

- [ ] **Node.js version**: 18.x or higher (`node --version`)
- [ ] **Python version**: 3.8+ (`python --version`)
- [ ] **Git branch**: On `main` or feature branch with all blocker implementations
- [ ] **Environment variables**: All required vars set (see checklist below)

### Required Environment Variables

**Frontend** (`.env.local`):

- [ ] `NEXT_PUBLIC_SUPABASE_URL`
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- [ ] `NEXT_PUBLIC_BACKEND_URL=[http://localhost:3102`](http://localhost:3102`)
- [ ] `NEXT_PUBLIC_WS_URL=ws://localhost:8082`

**Backend** (`server/.env`):

- [ ] `DATABASE_URL` (Supabase Postgres)
- [ ] `SUPABASE_SERVICE_ROLE_KEY`
- [ ] `DEVICE_JWT_SECRET`
- [ ] `MERCADOPAGO_ACCESS_TOKEN` (sandbox)
- [ ] `REDIS_URL` (optional)
- [ ] `FRONTEND_URL=[http://localhost:3100`](http://localhost:3100`)

### Services Running

- [ ] **Frontend**: `cd landing-next && npm run dev` → [http://localhost:3100](http://localhost:3100)
- [ ] **Backend**: `cd server && npm run dev` → [http://localhost:3102](http://localhost:3102)
- [ ] **WebSocket**: Backend includes WS server on port 8082
- [ ] **Database**: Supabase project accessible (migrations applied)
- [ ] **Redis**: Optional, backend should work without it

### Database Migrations Applied

- [ ] `user_profiles` table exists
- [ ] `subscriptions.external_reference` column exists
- [ ] `devices_unified` table exists with RLS policies

**Verification command**:

````bash
# Check tables exist

curl -X POST '[https://[PROJECT_ID].supabase.co/rest/v1/rpc/check_tables'](https://[PROJECT_ID].supabase.co/rest/v1/rpc/check_tables') \
  -H "apikey: [ANON_KEY]" \
  -H "Content-Type: application/json"

```text
---

## Test Environment Details

**Record your test environment details here:**

| Field             | Value                             |
| ----------------- | --------------------------------- |
| **Date**          | YYYY-MM-DD                        |
| **Tester**        | [Your name]                       |
| **OS**            | Windows 10/11, macOS, Linux       |
| **Browser**       | Chrome/Firefox/Edge version       |
| **Frontend URL**  | [http://localhost:3100](http://localhost:3100)             |
| **Backend URL**   | [http://localhost:3102](http://localhost:3102)             |
| **WebSocket URL** | ws://localhost:8082               |
| **Test Email**    | test-user-[timestamp]@example.com |

---

## Blocker 1: Payment Flow (Mercado Pago Integration)

**Estimated Time**: 10 minutes
**Goal**: User can upgrade to Premium plan and see confirmation

### Test Steps

#### 1.1 Create Test User

- [ ] Navigate to [http://localhost:3100/signup](http://localhost:3100/signup)
- [ ] Enter test email: `smoke-test-[timestamp]@example.com`
- [ ] Enter password: `TestPassword123!`
- [ ] Click "Crear cuenta"
- [ ] **Expected**: Redirect to `/onboarding?step=1` (Blocker 4 integration)

**Time taken**: _____ seconds

#### 1.2 Navigate to Billing Page

- [ ] Click "Omitir" on onboarding to skip to dashboard
- [ ] Navigate to `/dashboard/billing` (sidebar menu or direct URL)
- [ ] **Expected**: Page loads, shows Free plan as current
- [ ] **Expected**: "Actualizar a Premium" button visible

**Time taken**: _____ seconds

#### 1.3 Initiate Payment Checkout

- [ ] Click "Actualizar a Premium" button
- [ ] **Expected**: Button shows loading state ("Procesando...")
- [ ] **Expected**: No console errors in DevTools
- [ ] **Expected**: Redirect to `mercadopago.com/checkout/...` (sandbox)

**Time taken**: _____ seconds

**Console errors** (if any): _____________________

#### 1.4 Complete Sandbox Payment

- [ ] On Mercado Pago sandbox page, use test card:
  - **Card number**: `4509 9535 6623 3704` (Visa approved)
  - **Expiry**: Any future date (e.g., 12/28)
  - **CVV**: `123`
  - **Cardholder name**: `APRO` (auto-approval)
- [ ] Click "Pagar"
- [ ] **Expected**: Redirect back to app

**Time taken**: _____ seconds

#### 1.5 Verify Success Toast

- [ ] **Expected**: Redirect to `/dashboard?payment_status=success`
- [ ] **Expected**: Green toast notification: "¡Suscripción activada!"
- [ ] **Expected**: Query param `?payment_status=success` disappears after toast
- [ ] **Expected**: Dashboard loads normally

**Time taken**: _____ seconds

**Toast visible**: Yes / No
**Screenshot saved**: Yes / No (optional)

#### 1.6 Verify Database Update (Backend Validation)

- [ ] Open Supabase dashboard → Table Editor → `subscriptions`
- [ ] Find row for test user (filter by `user_id`)
- [ ] **Expected**: `status = 'active'`
- [ ] **Expected**: `plan_tier = 'premium'`
- [ ] **Expected**: `external_reference` populated (Mercado Pago payment ID)
- [ ] **Expected**: `expires_at` set to 30 days from now

**Database verified**: Yes / No

#### 1.7 Test Error Handling (Optional)

- [ ] Create another test user
- [ ] Navigate to `/dashboard/billing`
- [ ] **Simulate backend down**: Stop Express server
- [ ] Click "Actualizar a Premium"
- [ ] **Expected**: Error toast "Error de conexión, intentá en unos minutos"
- [ ] Restart Express server

**Error toast shown**: Yes / No

### Blocker 1 Results

| Metric           | Value         |
| ---------------- | ------------- |
| **Total time**   | _____ minutes |
| **Errors found** | _____         |
| **Status**       | PASS / FAIL   |
| **Notes**        |               |

---

## Blocker 2: WebSocket Real-Time Updates

**Estimated Time**: 5 minutes
**Goal**: Dashboard receives and displays real-time telemetry updates


#### 2.1 Register Test Device

- [ ] Navigate to `/dashboard/devices`
- [ ] Click "Agregar dispositivo" or use API directly:
  ```bash
  curl -X POST [http://localhost:3102/api/v1/devices/register](http://localhost:3102/api/v1/devices/register) \
    -H "Authorization: Bearer [USER_JWT]" \
    -H "Content-Type: application/json" \
    -d '{"device_type":"computer","device_name":"Test Device"}'
````

- [ ] **Expected**: Device appears in devices list with ID

**Device ID**: _____________________
**Time taken**: _____ seconds

#### 2.2 Verify WebSocket Connection

- [ ] Navigate to `/dashboard/devices/[device-id]`
- [ ] Open browser DevTools → Network tab → WS filter
- [ ] **Expected**: WebSocket connection to `ws://localhost:8082`
- [ ] **Expected**: Connection status indicator shows 🟢 Connected
- [ ] **Expected**: No errors in console

**Connection status**: Connected / Disconnected / Reconnecting
**Console errors** (if any): _____________________

#### 2.3 Send Test Metrics Update

- [ ] From backend terminal or Postman, trigger test event:

  ```bash
  # Option 1: Use backend test endpoint (if exists)
  curl -X POST [http://localhost:3102/api/test/ws-event](http://localhost:3102/api/test/ws-event) \
    -H "Content-Type: application/json" \
    -d '{
      "type": "metrics_update",
      "data": {
        "device_id": "[DEVICE_ID]",
        "screen_time": 125,
        "app_usage": {"Chrome": 60, "VSCode": 40, "Slack": 25}
      }
    }'

  # Option 2: Manually send via WebSocket client
  # (Use wscat or similar tool)
  ```

- [ ] **Expected**: Dashboard chart updates without page refresh
- [ ] **Expected**: New data point appears in chart
- [ ] **Expected**: Last updated timestamp changes

**Chart updated**: Yes / No
**Time taken**: _____ seconds

#### 2.4 Test Burnout Alert Toast

- [ ] Send test alert event:

  ```bash
  curl -X POST [http://localhost:3102/api/test/ws-event](http://localhost:3102/api/test/ws-event) \
    -H "Content-Type: application/json" \
    -d '{
      "type": "burnout_alert",
      "data": {
        "device_id": "[DEVICE_ID]",
        "severity": "warning",
        "message": "Alto uso detectado",
        "recommendation": "Considera tomar un descanso"
      }
    }'
  ```

- [ ] **Expected**: Toast notification appears (yellow/warning color)
- [ ] **Expected**: Toast shows message and recommendation
- [ ] **Expected**: No page refresh required

**Toast visible**: Yes / No
**Screenshot saved**: Yes / No

#### 2.5 Test WebSocket Reconnection

- [ ] With device detail page open, stop WebSocket server:

  ```bash
  # In backend terminal, stop server (Ctrl+C)
  ```

- [ ] **Expected**: Connection status changes to 🔴 Desconectado or 🟡 Reconectando
- [ ] **Expected**: Console shows reconnection attempts (1s, 2s, 4s, 8s delays)
- [ ] Restart backend server
- [ ] **Expected**: Connection status returns to 🟢 Conectado within 30 seconds
- [ ] **Expected**: Dashboard continues to work (polling fallback optional)

**Reconnection successful**: Yes / No
**Time to reconnect**: _____ seconds

#### 2.6 Test Fallback to REST Polling (Optional)

- [ ] Keep WebSocket server offline
- [ ] Wait for max reconnection attempts (~60 seconds)
- [ ] **Expected**: Banner appears "Modo sin conexión — datos se actualizan cada 30s"
- [ ] **Expected**: Dashboard still shows data (from REST API)
- [ ] Refresh page manually
- [ ] **Expected**: Latest data loads from `/api/v1/telemetry/latest`

**Fallback active**: Yes / No

### Blocker 2 Results

| Metric           | Value         |
| ---------------- | ------------- |
| **Total time**   | _____ minutes |
| **Errors found** | _____         |
| **Status**       | PASS / FAIL   |
| **Notes**        |               |

---

## Blocker 3: Installer Download & Agent Installation

**Estimated Time**: 10 minutes
**Goal**: User can download .exe, install agent, and see first heartbeat

#### 3.1 Build Installer (Pre-test Setup)

**If installer not pre-built, run build script first:**

- [ ] Navigate to `device-agent/` directory
- [ ] Activate Python virtual environment:

  ```bash
  # Windows
  .venv\Scripts\Activate.ps1
  # macOS/Linux
  source .venv/bin/activate
  ```

- [ ] Run build script:

  ```bash
  # Windows
  pwsh build-windows.ps1
  # Linux/macOS (use PyInstaller directly)
  pyinstaller byebut-agent.spec --clean
  ```

- [ ] **Expected**: `dist/ByeButAgent.exe` created (~10MB)
- [ ] Copy to frontend public folder:
  ```bash
  cp dist/ByeButAgent.exe ../landing-next/public/installers/
  ```

**Installer built**: Yes / No
**File size**: _____ MB
**Time taken**: _____ minutes

#### 3.2 Test Download from Dashboard

- [ ] Navigate to `/dashboard/devices`
- [ ] Click "Descargar agente para Windows" button
- [ ] **Expected**: Button shows download icon
- [ ] **Expected**: Browser downloads `ByeButAgent.exe` or `ByeButAgent-v1.0.0.exe`
- [ ] **Expected**: Download completes without errors
- [ ] Verify file integrity:
  ```bash
  # Check file size (should be ~10MB)
  ls -lh ~/Downloads/ByeButAgent*.exe
  ```

**Download successful**: Yes / No
**Downloaded filename**: _____________________
**Time taken**: _____ seconds

#### 3.3 Install Agent on Windows

**⚠️ This step requires a Windows machine (VM or native)**

- [ ] Navigate to Downloads folder
- [ ] Double-click `ByeButAgent.exe`
- [ ] **Expected**: No Windows SmartScreen warning (if code-signed)
- [ ] **Expected**: Installation completes silently (no GUI for MVP)
- [ ] **Expected**: System tray icon appears (small ByeBut logo)

**Agent installed**: Yes / No
**System tray icon visible**: Yes / No
**SmartScreen warning**: Yes / No

**If SmartScreen blocks installation:**

- [ ] Click "More info" → "Run anyway"
- [ ] Document this as known issue (requires code signing certificate)

#### 3.4 Verify Agent Configuration

- [ ] Check installation directory:
  - User-scoped: `%LOCALAPPDATA%\ByeBut\`
  - System-wide: `C:\Program Files\ByeBut\`
- [ ] **Expected**: `ByeButAgent.exe` present
- [ ] **Expected**: `config.json` created with default values
- [ ] Open `config.json`:

  ```json
  {
    "backend_url": "[http://localhost:3102",](http://localhost:3102",)
    "device_name": "COMPUTERNAME",
    "heartbeat_interval": 60
  }
  ```

- [ ] **Expected**: `backend_url` points to correct server

**Config file valid**: Yes / No

#### 3.5 Wait for First Heartbeat

- [ ] Open backend terminal logs
- [ ] Watch for incoming heartbeat:

  ```[INFO] Heartbeat received from device [device_id]

  ```

- [ ] **Expected**: First heartbeat within 60 seconds of agent start
- [ ] Navigate to `/dashboard/devices`
- [ ] **Expected**: New device appears in list
- [ ] **Expected**: "Última conexión: hace X segundos" shows recent time

**First heartbeat received**: Yes / No
**Time to first heartbeat**: _____ seconds
**Device name**: _____________________

#### 3.6 Test Agent Background Operation

- [ ] Close dashboard (agent should continue running)
- [ ] Wait 2 minutes
- [ ] Reopen dashboard → `/dashboard/devices`
- [ ] **Expected**: Device shows "Conectado" status
- [ ] **Expected**: Multiple heartbeats logged in backend
- [ ] Right-click system tray icon → "Salir"
- [ ] **Expected**: Agent stops gracefully
- [ ] Refresh dashboard
- [ ] **Expected**: Device shows "Desconectado" after 2 minutes

**Agent runs in background**: Yes / No
**Graceful shutdown**: Yes / No

### Blocker 3 Results

| Metric           | Value         |
| ---------------- | ------------- |
| **Total time**   | _____ minutes |
| **Errors found** | _____         |
| **Status**       | PASS / FAIL   |
| **Notes**        |               |

---

## Blocker 4: Onboarding Wizard

**Estimated Time**: 8 minutes
**Goal**: New user completes guided onboarding from signup to first device

#### 4.1 Create Fresh User (Signup Flow)

- [ ] Open incognito/private browser window
- [ ] Navigate to [http://localhost:3100/signup](http://localhost:3100/signup)
- [ ] Enter email: `onboarding-test-[timestamp]@example.com`
- [ ] Enter password: `TestPassword123!`
- [ ] Click "Crear cuenta"
- [ ] **Expected**: Redirect to `/onboarding?step=1` (NOT `/dashboard`)

**Redirected to onboarding**: Yes / No
**Time taken**: _____ seconds

#### 4.2 Step 1 — Plan Selection

- [ ] **Expected**: Progress indicator shows "1/3"
- [ ] **Expected**: Two plan cards visible (Free vs Premium)
- [ ] **Expected**: Premium has "Recomendado" badge
- [ ] **Expected**: Features list visible for both plans
- [ ] Click "Continuar con Free" button
- [ ] **Expected**: Advance to Step 2 (URL changes to `?step=2`)

**Step 1 UI correct**: Yes / No
**Time taken**: _____ seconds

**Alternative Flow** (test Premium flow):

- [ ] Go back to Step 1
- [ ] Click "Activar Premium" button
- [ ] **Expected**: Redirect to Mercado Pago checkout (Blocker 1)
- [ ] Complete payment (or cancel and return)
- [ ] **Expected**: Return to Step 2 after successful payment

**Premium flow tested**: Yes / No

#### 4.3 Step 2 — Download Agent

- [ ] **Expected**: Progress indicator shows "2/3"
- [ ] **Expected**: Device type selector visible (Windows / macOS / Linux)
- [ ] **Expected**: Windows selected by default (if on Windows)
- [ ] **Expected**: Installation instructions visible (4 numbered steps)
- [ ] **Expected**: "Descargar para Windows" button visible
- [ ] Click download button
- [ ] **Expected**: `.exe` file downloads
- [ ] **Expected**: "Ya instalé el agente" button enabled
- [ ] Click "Ya instalé el agente"
- [ ] **Expected**: Advance to Step 3 (URL changes to `?step=3`)

**Step 2 UI correct**: Yes / No
**Download worked**: Yes / No
**Time taken**: _____ seconds

**Installation Instructions Quality Check**:

- [ ] Instructions mention system tray icon
- [ ] Instructions mention "no terminal window" (runs in background)
- [ ] Instructions have visual aids (screenshots/icons)

#### 4.4 Step 3 — Verify Connection

- [ ] **Expected**: Progress indicator shows "3/3"
- [ ] **Expected**: Spinner visible with text "Esperando conexión del dispositivo..."
- [ ] **Expected**: Backend polling starts (check DevTools Network tab for requests every 5s)
- [ ] Install agent (if not already installed from Step 2)
- [ ] **Expected**: Within 60 seconds, checkmark appears ✅ "¡Dispositivo conectado!"
- [ ] **Expected**: Device name displayed
- [ ] **Expected**: "Ir al Dashboard" button enabled
- [ ] Click "Ir al Dashboard"
- [ ] **Expected**: Redirect to `/dashboard`

**Connection detected**: Yes / No
**Time to detection**: _____ seconds
**Time taken for Step 3**: _____ seconds

**If connection NOT detected after 60 seconds:**

- [ ] Check backend logs for heartbeat errors
- [ ] Check agent logs (if available)
- [ ] Document issue: _____________________

#### 4.5 Test Skip Functionality

- [ ] Create another test user
- [ ] Navigate to `/onboarding?step=1`
- [ ] Click "Omitir" button (if visible)
- [ ] **Expected**: Redirect to `/dashboard`
- [ ] **Expected**: No errors in console
- [ ] Navigate back to `/onboarding`
- [ ] **Expected**: Redirect to `/dashboard` (onboarding already completed)

**Skip button works**: Yes / No
**Prevent re-entry works**: Yes / No

#### 4.6 Test Back Navigation

- [ ] Create another test user
- [ ] Complete Step 1 → advance to Step 2
- [ ] Click browser back button
- [ ] **Expected**: Return to Step 1 (URL: `?step=1`)
- [ ] **Expected**: Progress indicator updates to "1/3"
- [ ] **Expected**: Selected plan still highlighted (state persisted)

**Back button works**: Yes / No

### Blocker 4 Results

| Metric           | Value         |
| ---------------- | ------------- |
| **Total time**   | _____ minutes |
| **Errors found** | _____         |
| **Status**       | PASS / FAIL   |
| **Notes**        |               |

---

## Integration Test: Full User Journey

**Estimated Time**: 10 minutes
**Goal**: Complete end-to-end flow from signup to real-time telemetry

### Full Journey Steps

- [ ] 1. Signup new user → redirects to onboarding
- [ ] 2. Select Free plan → advance to Step 2
- [ ] 3. Download agent → advance to Step 3
- [ ] 4. Install agent → connection detected → redirect to dashboard
- [ ] 5. Navigate to device detail page → WebSocket connects
- [ ] 6. Send test metric update → chart updates in real-time
- [ ] 7. Navigate to billing page → upgrade to Premium
- [ ] 8. Complete Mercado Pago sandbox payment → success toast
- [ ] 9. Return to device detail → send burnout alert → toast appears
- [ ] 10. Stop WebSocket server → reconnection works → restart server

**All steps completed**: Yes / No
**Total time**: _____ minutes

### Known Issues Encountered

Document any bugs, warnings, or unexpected behavior:

1. ***
2. ***
3. ***

---

## Performance Metrics

### Target Metrics (from requirements)

| Metric                              | Target          | Actual    | Status      |
| ----------------------------------- | --------------- | --------- | ----------- |
| **Payment checkout redirect**       | < 2s            | _____ s   | PASS / FAIL |
| **WebSocket connection**            | < 500ms         | _____ ms  | PASS / FAIL |
| **WebSocket message latency**       | < 100ms (local) | _____ ms  | PASS / FAIL |
| **Installer download**              | < 30s (5 Mbps)  | _____ s   | PASS / FAIL |
| **Onboarding wizard step load**     | < 1s            | _____ s   | PASS / FAIL |
| **Device verification polling**     | < 30s           | _____ s   | PASS / FAIL |
| **Total signup to first telemetry** | < 10 min        | _____ min | PASS / FAIL |

---

## Console Errors & Warnings

### Frontend (Browser DevTools)

**Errors** (🔴 red in console):

````[List any errors here]

```text
**Warnings** (🟡 yellow in console):

```[List any warnings here]

```text
### Backend (Terminal Logs)

**Errors**:

```[List any errors here]

```text
**Warnings**:

```[List any warnings here]

```text
---

## Browser Compatibility (Optional Extended Test)

Test the smoke test in multiple browsers:

| Browser | Version | Status      | Notes        |
| ------- | ------- | ----------- | ------------ |
| Chrome  | _____   | PASS / FAIL |              |
| Firefox | _____   | PASS / FAIL |              |
| Edge    | _____   | PASS / FAIL |              |
| Safari  | _____   | PASS / FAIL | (macOS only) |

---

## Security Checks

### Environment Variables

- [ ] No secrets exposed in frontend bundle (check DevTools Sources)
- [ ] `DEVICE_JWT_SECRET` NOT visible in browser
- [ ] `MERCADOPAGO_ACCESS_TOKEN` NOT visible in browser
- [ ] `SUPABASE_SERVICE_ROLE_KEY` NOT visible in browser

### Network Requests

- [ ] All API requests use HTTPS (production) or localhost (dev)
- [ ] JWT tokens sent in `Authorization` header (not query params)
- [ ] WebSocket connection uses `wss://` (production) or `ws://` (dev)
- [ ] No sensitive data in URL query parameters

### Database (RLS Policies)

- [ ] User A cannot see User B's devices (test with two accounts)
- [ ] User A cannot see User B's subscription details
- [ ] Unauthenticated requests return 401

---

## Final Results Summary

| Blocker                    | Status      | Time      | Critical Issues |
| -------------------------- | ----------- | --------- | --------------- |
| **1. Payment Flow**        | PASS / FAIL | _____ min |                 |
| **2. WebSocket Real-Time** | PASS / FAIL | _____ min |                 |
| **3. Installer Pipeline**  | PASS / FAIL | _____ min |                 |
| **4. Onboarding Wizard**   | PASS / FAIL | _____ min |                 |
| **Integration Test**       | PASS / FAIL | _____ min |                 |

### Overall Status

- [ ] **PASS**: All blockers work, ready for production
- [ ] **CONDITIONAL PASS**: Minor issues, can ship with known limitations
- [ ] **FAIL**: Critical issues, cannot ship

### Deployment Recommendation

**Ready for production**: Yes / No
**Blockers remaining**: _____
**Recommended fixes before launch**: _____

### Next Steps

- [ ] Fix critical issues (P0)
- [ ] Document known limitations
- [ ] Update changelog
- [ ] Deploy to staging
- [ ] Re-run smoke test on staging
- [ ] Deploy to production with feature flags

---

## Appendix: Troubleshooting Guide

### Issue: Payment redirect fails

**Symptoms**: Click "Actualizar a Premium" → nothing happens or error toast

**Debug steps**:

1. Check backend logs for `/api/v1/payments/create-preference` errors
2. Verify `MERCADOPAGO_ACCESS_TOKEN` is set (sandbox mode)
3. Check frontend console for network errors
4. Verify user is authenticated (check Supabase session)

**Common causes**:

- Backend not running
- Invalid Mercado Pago credentials
- CORS issues (check backend CORS config)

---

### Issue: WebSocket won't connect

**Symptoms**: Connection status shows 🔴 Desconectado, no real-time updates

**Debug steps**:

1. Check backend logs for WebSocket server start message
2. Verify port 8082 is not blocked by firewall
3. Check browser DevTools → Network → WS tab for errors
4. Verify `NEXT_PUBLIC_WS_URL` env var is set

**Common causes**:

- Backend WebSocket server not started
- Wrong URL (protocol mismatch `ws://` vs `wss://`)
- JWT token expired

---

### Issue: Installer won't download

**Symptoms**: Click download button → 404 error or nothing happens

**Debug steps**:

1. Verify installer exists in `landing-next/public/installers/`
2. Check API route `/api/download/agent/windows` logs
3. Verify user is authenticated
4. Check browser DevTools → Network tab for 401/404 errors

**Common causes**:

- Installer not built yet
- Wrong file path in API route
- User session expired

---

### Issue: Agent won't connect after installation

**Symptoms**: Step 3 spinner never completes, device not detected

**Debug steps**:

1. Check agent is running (system tray icon visible)
2. Check agent config (`%LOCALAPPDATA%\ByeBut\config.json`)
3. Verify `backend_url` points to correct server
4. Check backend logs for heartbeat requests
5. Check agent logs (if available)

**Common causes**:

- Agent not running (crashed on startup)
- Wrong backend URL in config
- Firewall blocking outbound requests
- Backend not receiving heartbeats

---

### Issue: Onboarding doesn't redirect after signup

**Symptoms**: Signup → redirects to `/dashboard` instead of `/onboarding`

**Debug steps**:

1. Check `user_profiles` table for existing `onboarding_completed_at` record
2. Verify signup redirect logic in `landing-next/src/app/signup/page.tsx`
3. Clear browser cookies and localStorage
4. Test with fresh incognito window

**Common causes**:

- User already completed onboarding (cached state)
- Redirect logic not implemented
- Database migration not applied

---

## Test Artifacts

**Save the following for the test report:**

- [ ] Screenshots of each blocker (success states)
- [ ] Console logs (frontend + backend) saved to files
- [ ] Database snapshots (before/after states)
- [ ] Network traffic capture (HAR file from DevTools)
- [ ] Performance timeline (Chrome DevTools Performance tab)

**Artifact storage location**: `docs/smoke-test-results/YYYY-MM-DD/`

---

## Revision History

| Date       | Version | Author  | Changes                                                 |
| ---------- | ------- | ------- | ------------------------------------------------------- |
| 2026-09-03 | 1.0     | Kiro AI | Initial smoke test checklist for MVP blocker resolution |

---

**Notes**:

- This checklist is designed to be printed or used in a split-screen view
- Estimated total time: 45-60 minutes for full test (excluding setup)
- Run this test on staging before production deployment
- Update this checklist as new blockers or features are added
````

---

## Auditoría de frescura — 2026-12-08 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-09-03
> - Último commit del archivo: 2026-10-29
> - Commits del repo en la ventana de auditoría: 441
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-08T17-55-18Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
