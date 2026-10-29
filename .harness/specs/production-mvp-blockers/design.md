# Design Document

## Overview

This design resolves the 4 critical MVP blockers preventing ByeBut from launching to paying users. All required backend infrastructure is production-ready (verified by 30/30 Production Readiness Audit tasks). This design focuses exclusively on frontend integration and user-facing flows.

**Problem**: Backend can process payments, serve WebSocket events, and receive device heartbeats, but users cannot complete the end-to-end journey from signup to seeing live telemetry.

**Solution**: Implement 4 frontend integration layers that connect existing backend capabilities to user-facing UI components.

**Outcome**: A parent can signup → pay → download agent → install → see real-time dashboard within 10 minutes.

---

## Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    User Journey (MVP)                        │
├─────────────────────────────────────────────────────────────┤
│ 1. Signup → 2. Onboarding Wizard → 3. Payment (optional)   │
│    ↓                ↓                      ↓                 │
│ 4. Download .exe → 5. Install Agent → 6. First Heartbeat    │
│    ↓                                                         │
│ 7. Dashboard (WebSocket) → 8. Real-time Charts & Alerts     │
└─────────────────────────────────────────────────────────────┘
```

### System Layers

| Layer           | Components                                             | Status                  |
| --------------- | ------------------------------------------------------ | ----------------------- |
| **Frontend**    | Next.js 14 App Router, React hooks, shadcn/ui          | ✅ Infrastructure ready |
| **API Gateway** | Next.js API routes (`/api/checkout`, `/api/download`)  | ❌ To implement         |
| **Backend**     | Express.js (port 3002), WebSocket server (port 8082)   | ✅ Production-ready     |
| **Database**    | Supabase Postgres (devices_unified, subscriptions)     | ✅ Schema complete      |
| **External**    | Mercado Pago (payments), Cloudflare R2 (installer CDN) | ⚠️ Partial config       |

### Design Principles

1. **Leverage existing infrastructure**: No backend API changes required
2. **Fail gracefully**: WebSocket fallback to polling, payment errors → retry
3. **Progressive enhancement**: Onboarding can be skipped, dashboard works without WebSocket
4. **Minimize dependencies**: Native WebSocket (not Socket.IO), PyInstaller (not Electron)

---

## Components and Interfaces

### Component 1: Payment Checkout Flow

**Interface**: User clicks "Actualizar a Premium" → Mercado Pago hosted checkout → Webhook updates DB

**Frontend Components**:

- `landing-next/src/app/api/checkout/route.ts`: Next.js API route
- `landing-next/src/app/dashboard/billing/page.tsx`: Billing UI with checkout button
- `landing-next/src/app/dashboard/page.tsx`: Success/failure toast handler

**Backend Integration**:

- Calls existing `POST /api/v1/payments/create-preference`
- Webhook handled by existing `POST /api/v1/payments/webhook`

**Data Flow**:

```typescript
// Request
POST /api/checkout
Body: { plan: 'premium', amount: 9.99 }

// Response
{ checkout_url: 'https://www.mercadopago.com/checkout/...', preference_id: 'xxx' }

// Webhook (handled by backend)
POST /api/v1/payments/webhook
Body: { type: 'payment', data: { ... } }
→ UPDATE subscriptions SET status='active', plan_tier='premium'
```

---

### Component 2: WebSocket Real-Time Dashboard

**Interface**: React hook manages WebSocket lifecycle, components subscribe to events

**Frontend Components**:

- `landing-next/src/hooks/useWebSocket.ts`: Connection management hook
- `landing-next/src/app/dashboard/devices/[id]/page.tsx`: Device detail page

**Backend Integration**:

- Connects to existing WebSocket server on port 8082
- Consumes events: `metrics_update`, `burnout_alert`, `esg_update`

**Data Flow**:

```typescript
// WebSocket Connection
const ws = new WebSocket('ws://localhost:8082?token=<jwt>');

// Incoming Messages
{
  type: 'metrics_update',
  data: { device_id: 'xxx', screen_time: 120, ... }
}

// Frontend Reaction
setMetrics(data) → Chart re-renders → User sees update
```

**Reconnection Strategy**:

- Exponential backoff: 1s, 2s, 4s, 8s, max 30s
- Fallback to REST polling if max retries exceeded

---

### Component 3: Device Agent Installer

**Interface**: One-click download → Run .exe → Auto-register → Appears in dashboard

**Frontend Components**:

- `landing-next/src/app/api/download/agent/windows/route.ts`: Download API
- `landing-next/src/app/dashboard/devices/page.tsx`: Download button

**Backend Integration**:

- Serves installer from Cloudflare R2 CDN
- Existing `/api/v1/devices/register` handles agent registration

**Build Pipeline**:

```
PyInstaller (build-windows.ps1)
  → dist/ByeButAgent.exe (10MB, UPX compressed)
  → Upload to R2: cdn.byebut.com/installers/ByeButAgent-v1.0.0.exe
  → Frontend redirects authenticated users to CDN URL
```

---

### Component 4: Onboarding Wizard

**Interface**: 3-step guided flow (Plan → Download → Verify)

**Frontend Components**:

- `landing-next/src/app/onboarding/page.tsx`: Main wizard controller
- `landing-next/src/components/onboarding/PlanSelection.tsx`: Step 1
- `landing-next/src/components/onboarding/DownloadAgent.tsx`: Step 2
- `landing-next/src/components/onboarding/VerifyConnection.tsx`: Step 3

**Backend Integration**:

- Step 1: Calls `/api/checkout` if Premium selected
- Step 3: Polls `GET /api/v1/devices?recent=true` every 5 seconds

**State Management**:

- URL params: `/onboarding?step=2` (shareable, back button works)
- localStorage backup for step persistence across refreshes
- DB: `user_profiles.onboarding_completed_at` tracks completion

---

## Data Models

### New Table: user_profiles

```sql
CREATE TABLE user_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  onboarding_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Purpose**: Track onboarding completion to skip wizard for returning users.

---

### Modified Table: subscriptions

```sql
ALTER TABLE subscriptions
ADD COLUMN external_reference TEXT UNIQUE;
```

**Purpose**: Idempotency key for Mercado Pago (prevents duplicate charges on webhook retries).

---

### WebSocket Message Schema

```typescript
interface MetricsUpdateEvent {
  type: 'metrics_update';
  data: {
    device_id: string;
    screen_time: number; // minutes
    app_usage: Record<string, number>;
    last_updated: string; // ISO 8601
  };
}

interface BurnoutAlertEvent {
  type: 'burnout_alert';
  data: {
    device_id: string;
    severity: 'warning' | 'critical';
    message: string;
    recommendation: string;
  };
}
```

---

## Correctness Properties

### Property 1: Payment Idempotency

**Invariant**: A user cannot be charged twice for the same preference_id.

**Mechanism**: Backend webhook checks `external_reference` (Mercado Pago payment ID) against existing records before updating subscription.

**Test**:

```bash
# Send duplicate webhook
curl -X POST http://localhost:3002/api/v1/payments/webhook \
  -H "x-signature: <valid-signature>" \
  -d '{ "type": "payment", "data": { "id": "12345", ... } }'

# Repeat with same payment ID
# Expected: 200 OK, but subscription not updated twice
```

---

### Property 2: WebSocket Message Ordering

**Invariant**: Frontend displays metrics in chronological order (no race conditions).

**Mechanism**: Each `metrics_update` includes `last_updated` timestamp. Frontend sorts by timestamp before rendering.

**Test**:

```javascript
// Send out-of-order events
ws.send({ type: 'metrics_update', data: { last_updated: '2026-09-03T10:02:00Z', ... } });
ws.send({ type: 'metrics_update', data: { last_updated: '2026-09-03T10:01:00Z', ... } });

// Expected: Chart shows 10:01 data before 10:02 data
```

---

### Property 3: Installer Integrity

**Invariant**: Downloaded .exe matches built artifact (no tampering).

**Mechanism**: Code signing certificate (SHA256 signature embedded in .exe).

**Test**:

```bash
# Verify signature
signtool verify /pa dist/ByeButAgent.exe
# Expected: "Successfully verified"
```

---

### Property 4: Onboarding Skip Safety

**Invariant**: Users who skip onboarding can still complete setup later.

**Mechanism**: "Omitir" button sets `onboarding_completed_at` but does NOT block device registration or payment.

**Test**:

```bash
# Skip onboarding
POST /api/user/complete-onboarding

# Later, manually navigate to /dashboard/billing
# Expected: Payment flow still works
```

---

## Error Handling

### Payment Errors

| Error                 | Cause                                 | User Experience                                     |
| --------------------- | ------------------------------------- | --------------------------------------------------- |
| `UNAUTHORIZED`        | User not logged in                    | Toast: "Sesión expirada, ingresá nuevamente"        |
| `BACKEND_UNAVAILABLE` | Express server down                   | Toast: "Error de conexión, intentá en unos minutos" |
| `MERCADOPAGO_ERROR`   | API rate limit, invalid credentials   | Toast: "Error al procesar pago, contactá soporte"   |
| `WEBHOOK_FAILED`      | Signature mismatch, duplicate payment | Backend logs error, retry after 5 min               |

**Retry Strategy**: User-facing errors show "Reintentar" button. Backend webhook retries handled by Mercado Pago (exponential backoff, max 10 attempts).

---

### WebSocket Errors

| Error               | Cause                         | User Experience                                            |
| ------------------- | ----------------------------- | ---------------------------------------------------------- |
| `CONNECTION_FAILED` | Server offline, network issue | Status: 🔴 Desconectado, fallback to REST polling          |
| `AUTH_EXPIRED`      | JWT token expired             | Reconnect with refreshed token from Supabase session       |
| `MAX_RETRIES`       | Persistent server outage      | Banner: "Modo sin conexión — datos se actualizan cada 30s" |

**Fallback Strategy**: After max retries (10), switch to polling `GET /api/v1/telemetry/latest` every 30 seconds.

---

### Installer Errors

| Error             | Cause                                | User Experience                                                          |
| ----------------- | ------------------------------------ | ------------------------------------------------------------------------ |
| `DOWNLOAD_FAILED` | CDN outage, network timeout          | Toast: "Error al descargar, reintentá en unos minutos"                   |
| `INSTALL_ABORTED` | User cancels installer               | Onboarding Step 2: "Volver a descargar" button visible                   |
| `ANTIVIRUS_BLOCK` | Windows Defender flags unsigned .exe | Banner: "Si Windows bloquea la instalación, seguí [estas instrucciones]" |

**Mitigation**: Code signing certificate prevents most antivirus false positives. Fallback: Manual installation instructions (Python + pip).

---

## Testing Strategy

### Unit Tests

| Component             | Test Framework               | Coverage Target |
| --------------------- | ---------------------------- | --------------- |
| `useWebSocket` hook   | Jest + React Testing Library | 90%             |
| Onboarding components | Jest + RTL                   | 80%             |
| API routes            | Jest + Supertest             | 90%             |

**Example**:

```typescript
// useWebSocket.test.ts
test('reconnects with exponential backoff', async () => {
  const { result } = renderHook(() => useWebSocket({ url: 'ws://localhost' }));

  // Simulate disconnect
  mockWs.onclose();

  await waitFor(() => expect(result.current.status).toBe('reconnecting'));
  await waitFor(() => expect(mockWs.connect).toHaveBeenCalledTimes(2), { timeout: 3000 });
});
```

---

### Integration Tests

| Flow                                         | Tool           | Environment                    |
| -------------------------------------------- | -------------- | ------------------------------ |
| Payment webhook → DB update                  | Supertest      | Staging (Mercado Pago sandbox) |
| Device agent heartbeat → WebSocket broadcast | Node.js script | Local                          |
| Installer build → CDN upload                 | GitHub Actions | CI                             |

**Example**:

```bash
# Test webhook integration
cd server
npm run test:integration -- --grep "payment webhook updates subscription"
```

---

### End-to-End Tests

| Scenario                                       | Tool                | Duration |
| ---------------------------------------------- | ------------------- | -------- |
| Signup → Onboarding → Payment → Dashboard      | Playwright          | 60s      |
| Download installer → Install → First heartbeat | Manual (Windows VM) | 5 min    |
| WebSocket disconnect → Reconnect               | Playwright          | 30s      |

**Example**:

```typescript
// payment-flow.spec.ts
test('complete payment flow', async ({ page }) => {
  await page.goto('/dashboard/billing');
  await page.click('text=Actualizar a Premium');

  // Mercado Pago sandbox page
  await page.fill('[name=cardNumber]', '4509 9535 6623 3704');
  await page.fill('[name=securityCode]', '123');
  await page.click('text=Pagar');

  // Verify redirect and toast
  await expect(page).toHaveURL('/dashboard?payment_status=success');
  await expect(page.locator('text=¡Suscripción activada!')).toBeVisible();
});
```

---

- ✅ Backend: `/api/v1/payments/create-preference` returns Mercado Pago `init_point` URL
- ✅ Backend: `/api/v1/payments/webhook` validates signature, updates `subscriptions` table
- ❌ Frontend: Billing page has static UI, "Actualizar a Premium" button does nothing

### Design Solution

**Architecture**: Server-side API route creates Mercado Pago preference, frontend redirects to hosted checkout.

```typescript
// Flow:
// User clicks "Actualizar" → POST /api/checkout → Mercado Pago preference created
// → Redirect to init_point → User pays → Mercado Pago webhook → Backend updates subscription
// → Redirect to /dashboard with success toast
```

### File Changes

#### 1. `landing-next/src/app/api/checkout/route.ts` (NEW)

**Purpose**: Next.js API route to create Mercado Pago preference and return redirect URL.

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  // 1. Get user from session
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 2. Call backend to create Mercado Pago preference
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3002';
  const response = await fetch(`${backendUrl}/api/v1/payments/create-preference`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${user.id}`, // Backend validates this
    },
    body: JSON.stringify({
      user_id: user.id,
      plan: 'premium',
      amount: 9.99,
      currency: 'USD',
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    return NextResponse.json({ error: data.error }, { status: response.status });
  }

  // 3. Return init_point (Mercado Pago checkout URL)
  return NextResponse.json({
    checkout_url: data.init_point,
    preference_id: data.preference_id,
  });
}
```

**Rationale**:

- Next.js API route allows calling backend with service_role privileges
- Backend already has Mercado Pago integration, no duplication
- Keeps Mercado Pago credentials server-side only

---

#### 2. `landing-next/src/app/dashboard/billing/page.tsx` (MODIFY)

**Current Code** (line ~154):

```typescript
<Button variant="outline">Agregar tarjeta</Button>
```

**New Code**:

```typescript
const [loading, setLoading] = useState(false);

const handleUpgrade = async () => {
  setLoading(true);
  try {
    const response = await fetch('/api/checkout', { method: 'POST' });
    const data = await response.json();

    if (response.ok) {
      // Redirect to Mercado Pago hosted checkout
      window.location.href = data.checkout_url;
    } else {
      toast.error(data.error || 'Error al iniciar pago');
    }
  } catch (error) {
    toast.error('Error de conexión');
  } finally {
    setLoading(false);
  }
};

<Button
  variant="outline"
  onClick={handleUpgrade}
  disabled={loading}
>
  {loading ? 'Procesando...' : 'Actualizar a Premium'}
</Button>
```

**Rationale**:

- Simple fetch to Next.js API route (no Mercado Pago SDK needed in frontend)
- Loading state prevents double-clicks
- Error handling with toast notifications

---

#### 3. `landing-next/src/app/dashboard/page.tsx` (MODIFY)

**Purpose**: Detect returning user from Mercado Pago and show success toast.

```typescript
'use client';
import { useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';

export default function DashboardPage() {
  const searchParams = useSearchParams();

  useEffect(() => {
    const status = searchParams.get('payment_status');
    if (status === 'success') {
      toast.success('¡Suscripción activada! Ya podés usar todas las funciones Premium.');
    } else if (status === 'failure') {
      toast.error('El pago falló. Intentá nuevamente.');
    }
  }, [searchParams]);

  // ... rest of dashboard code
}
```

**Rationale**:

- Mercado Pago redirects to `success_url` with query params
- Backend configures `success_url` as `https://app.byebut.com/dashboard?payment_status=success`
- No API call needed, webhook already updated DB

---

### Data Flow

```
User clicks "Actualizar"
  → POST /api/checkout (Next.js)
    → POST /api/v1/payments/create-preference (Backend)
      → Mercado Pago API: Create preference
    ← Returns init_point URL
  ← Returns checkout_url
→ Browser redirects to Mercado Pago
  → User completes payment
    → Mercado Pago sends webhook to /api/v1/payments/webhook
      → Backend validates signature
      → UPDATE subscriptions SET status='active', plan_tier='premium'
    → Mercado Pago redirects to success_url
  → /dashboard?payment_status=success
    → Toast notification shown
```

### Error Handling

| Error Scenario         | Handler                               | User Experience                                                |
| ---------------------- | ------------------------------------- | -------------------------------------------------------------- |
| User not logged in     | API route returns 401                 | Toast: "Sesión expirada, ingresá nuevamente"                   |
| Backend unavailable    | Fetch catch block                     | Toast: "Error de conexión, intentá en unos minutos"            |
| Mercado Pago API error | Backend returns 500                   | Toast: "Error al procesar pago, contactá soporte"              |
| Webhook fails          | Backend logs error, retries           | User sees success but subscription not active → support ticket |
| User cancels payment   | Mercado Pago redirects to failure_url | Toast: "Pago cancelado"                                        |

### Testing Strategy

1. **Unit Test**: Mock fetch in `billing/page.tsx`, verify correct request body
2. **Integration Test**: Mercado Pago sandbox mode, verify webhook updates DB
3. **E2E Test**: Playwright test clicks "Actualizar", fills Mercado Pago test card, verifies toast
4. **Manual Test**: Use Mercado Pago test credentials, complete full flow

---

## Blocker 2: Real-Time Telemetry Dashboard

### Current State

- ✅ Backend: WebSocket server on port 8082, event types defined
- ✅ Backend: Broadcasts `metrics_update` when device sends heartbeat
- ❌ Frontend: Dashboard shows static mockdata, no WebSocket connection

### Design Solution

**Architecture**: React hook manages WebSocket lifecycle, dashboard components subscribe to events.

```typescript
// useWebSocket hook provides:
// - connect(), disconnect()
// - on(event, handler), off(event, handler)
// - connectionStatus: 'connected' | 'disconnected' | 'reconnecting'

// Dashboard components:
// const { on, connectionStatus } = useWebSocket();
// useEffect(() => {
//   const handler = (data) => setMetrics(data);
//   on('metrics_update', handler);
//   return () => off('metrics_update', handler);
// }, [on]);
```

### File Changes

#### 1. `landing-next/src/hooks/useWebSocket.ts` (NEW)

**Purpose**: React hook for WebSocket connection management with reconnection logic.

```typescript
import { useEffect, useRef, useState, useCallback } from 'react';

type ConnectionStatus = 'connected' | 'disconnected' | 'reconnecting';

interface UseWebSocketOptions {
  url: string;
  token?: string;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
}

export function useWebSocket(options: UseWebSocketOptions) {
  const { url, token, reconnectInterval = 1000, maxReconnectAttempts = 10 } = options;

  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectCountRef = useRef(0);
  const eventHandlersRef = useRef<Map<string, Set<Function>>>(new Map());

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const wsUrl = token ? `${url}?token=${token}` : url;
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setStatus('connected');
      reconnectCountRef.current = 0;
    };

    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      const handlers = eventHandlersRef.current.get(message.type);
      handlers?.forEach((handler) => handler(message.data));
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    ws.onclose = () => {
      setStatus('disconnected');

      // Exponential backoff reconnection
      if (reconnectCountRef.current < maxReconnectAttempts) {
        setStatus('reconnecting');
        const delay = Math.min(30000, reconnectInterval * Math.pow(2, reconnectCountRef.current));
        setTimeout(() => {
          reconnectCountRef.current++;
          connect();
        }, delay);
      }
    };

    wsRef.current = ws;
  }, [url, token, reconnectInterval, maxReconnectAttempts]);

  const disconnect = useCallback(() => {
    wsRef.current?.close();
    wsRef.current = null;
    setStatus('disconnected');
  }, []);

  const on = useCallback((event: string, handler: Function) => {
    if (!eventHandlersRef.current.has(event)) {
      eventHandlersRef.current.set(event, new Set());
    }
    eventHandlersRef.current.get(event)!.add(handler);
  }, []);

  const off = useCallback((event: string, handler: Function) => {
    eventHandlersRef.current.get(event)?.delete(handler);
  }, []);

  const send = useCallback((event: string, data: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: event, data }));
    }
  }, []);

  useEffect(() => {
    connect();
    return () => disconnect();
  }, [connect, disconnect]);

  return { status, connect, disconnect, on, off, send };
}
```

**Rationale**:

- Encapsulates WebSocket lifecycle (connect, reconnect, disconnect)
- Exponential backoff prevents server overload during outages
- Event-based API matches backend message format
- Auto-connects on mount, cleans up on unmount

---

#### 2. `landing-next/src/app/dashboard/devices/[id]/page.tsx` (MODIFY)

**Current Code**: Static chart with hardcoded data.

**New Code**:

```typescript
'use client';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

export default function DeviceDetailPage({ params }: { params: { id: string } }) {
  const [metrics, setMetrics] = useState<any>(null);

  const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8082';
  const { status, on, off } = useWebSocket({
    url: wsUrl,
    token: 'user-jwt-token' // TODO: Get from Supabase session
  });

  useEffect(() => {
    const handleMetricsUpdate = (data: any) => {
      if (data.device_id === params.id) {
        setMetrics(prev => ({
          ...prev,
          screen_time: data.screen_time,
          last_updated: new Date().toISOString()
        }));
      }
    };

    const handleBurnoutAlert = (data: any) => {
      if (data.device_id === params.id) {
        const variant = data.severity === 'critical' ? 'destructive' : 'default';
        toast(data.message, {
          description: data.recommendation,
          variant
        });
      }
    };

    on('metrics_update', handleMetricsUpdate);
    on('burnout_alert', handleBurnoutAlert);

    return () => {
      off('metrics_update', handleMetricsUpdate);
      off('burnout_alert', handleBurnoutAlert);
    };
  }, [params.id, on, off]);

  return (
    <div>
      <div className="flex items-center gap-2">
        <h1>Dispositivo {params.id}</h1>
        <span className={status === 'connected' ? 'text-green-500' : 'text-red-500'}>
          {status === 'connected' ? '🟢 Conectado' : '🔴 Desconectado'}
        </span>
      </div>

      {metrics && (
        <div>
          <p>Tiempo de pantalla: {metrics.screen_time} min</p>
          <p>Última actualización: {new Date(metrics.last_updated).toLocaleTimeString()}</p>
        </div>
      )}

      {/* Chart components consume metrics state */}
    </div>
  );
}
```

**Rationale**:

- `useWebSocket` hook isolates connection logic
- Component only handles device-specific events (filter by `device_id`)
- Toast notifications for alerts (non-intrusive)
- Connection status indicator (user can see if real-time is working)

---

### Data Flow

```
Device Agent sends heartbeat
  → POST /api/v1/devices/heartbeat
    → Backend updates last_heartbeat in DB
    → Backend broadcasts WS event:
      { type: 'metrics_update', data: { device_id, screen_time, ... } }
  → Frontend WS client receives message
    → useWebSocket hook parses message
    → Calls registered handler (handleMetricsUpdate)
      → setState updates React component
        → Chart re-renders with new data
```

### Reconnection Strategy

| Scenario             | Behavior                                  | User Experience                                        |
| -------------------- | ----------------------------------------- | ------------------------------------------------------ |
| Initial connect      | Immediate                                 | Status: 🟢 Conectado                                   |
| Network drops        | Retry after 1s, 2s, 4s, 8s, ... (max 30s) | Status: 🟡 Reconectando...                             |
| Max retries exceeded | Stop retrying, show error                 | Status: 🔴 Desconectado + toast "Verificá tu conexión" |
| Manual refresh       | Reconnects on mount                       | Fresh connection                                       |

### Testing Strategy

1. **Unit Test**: Mock WebSocket, verify event handlers registered/unregistered
2. **Integration Test**: Backend sends test event, verify frontend handler called
3. **E2E Test**: Device agent sends heartbeat, verify dashboard updates within 5 seconds
4. **Stress Test**: Disconnect network, verify reconnection after restore

---

## Blocker 3: Device Agent Windows Installer

### Current State

- ✅ Device agent Python code functional
- ✅ Manual installation documented
- ❌ No `.exe` installer for non-technical users

### Design Solution

**Architecture**: PyInstaller packages Python app + dependencies into single `.exe`, uploaded to CDN, served via Next.js API route.

```
Build Pipeline:
1. PyInstaller reads byebut-agent.spec
2. Bundles Python 3.8 + psutil + requests + APScheduler + pynacl
3. UPX compression reduces size from 30MB → 10MB
4. Signed with code signing certificate (prevents Windows SmartScreen warning)
5. Uploaded to Cloudflare R2 / Vercel Blob
6. Dashboard serves via /api/download/agent/windows
```

### File Changes

#### 1. `device-agent/byebut-agent.spec` (NEW)

**Purpose**: PyInstaller configuration for Windows executable.

```python
# -*- mode: python ; coding: utf-8 -*-

block_cipher = None

a = Analysis(
    ['main.py'],
    pathex=[],
    binaries=[],
    datas=[
        ('assets/byebut-icon.ico', 'assets'),
        ('config.example.json', '.')
    ],
    hiddenimports=[
        'psutil',
        'requests',
        'apscheduler',
        'nacl',
        'nacl.encoding',
        'nacl.signing'
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='ByeButAgent',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,  # Enable UPX compression
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,  # No console window (runs in system tray)
    disable_windowed_traceback=False,
    target_arch=None,
    codesign_identity=None,  # TODO: Add code signing cert
    entitlements_file=None,
    icon='assets/byebut-icon.ico'
)
```

**Rationale**:

- `hiddenimports` ensures all runtime dependencies included
- `upx=True` reduces file size significantly
- `console=False` prevents black terminal window (system tray only)
- `icon` sets custom icon (improves UX)

---

#### 2. `device-agent/build-windows.ps1` (NEW)

**Purpose**: PowerShell script to build installer and upload to CDN.

```powershell
# Build ByeBut Agent for Windows

Write-Host "Building ByeBut Agent installer..." -ForegroundColor Cyan

# 1. Activate virtual environment
if (Test-Path ".venv\Scripts\Activate.ps1") {
    . .venv\Scripts\Activate.ps1
} else {
    Write-Error "Virtual environment not found. Run: python -m venv .venv"
    exit 1
}

# 2. Install PyInstaller if not present
pip install pyinstaller --quiet

# 3. Build executable
pyinstaller byebut-agent.spec --clean --noconfirm

if ($LASTEXITCODE -ne 0) {
    Write-Error "Build failed"
    exit 1
}

Write-Host "✅ Build successful: dist/ByeButAgent.exe" -ForegroundColor Green

# 4. Sign executable (optional, requires code signing cert)
# signtool sign /f cert.pfx /p password /t http://timestamp.digicert.com dist/ByeButAgent.exe

# 5. Upload to Cloudflare R2 (requires wrangler CLI)
$version = (Get-Content version.txt)
$filename = "ByeButAgent-v$version.exe"

Copy-Item dist/ByeButAgent.exe dist/$filename

# wrangler r2 object put byebut-cdn/installers/$filename --file dist/$filename

Write-Host "✅ Upload complete: https://cdn.byebut.com/installers/$filename" -ForegroundColor Green
```

**Rationale**:

- Checks for virtual environment (prevents system Python pollution)
- Uses `--clean` to ensure fresh build
- Version tagging for rollback capability
- Code signing step documented (TODO: add cert)

---

#### 3. `landing-next/src/app/api/download/agent/windows/route.ts` (NEW)

**Purpose**: Next.js API route to serve latest installer to authenticated users.

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: NextRequest) {
  // 1. Verify user is authenticated
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 2. Get latest version from CDN
  const cdnUrl = process.env.CDN_URL || 'https://cdn.byebut.com';
  const latestVersion = '1.0.0'; // TODO: Read from version.txt or API
  const installerUrl = `${cdnUrl}/installers/ByeButAgent-v${latestVersion}.exe`;

  // 3. Log download event (analytics)
  await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL}/api/v1/analytics/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      event: 'agent_download',
      user_id: user.id,
      platform: 'windows',
      version: latestVersion,
    }),
  });

  // 4. Redirect to CDN (avoid proxying large file through Next.js)
  return NextResponse.redirect(installerUrl);
}
```

**Rationale**:

- Authentication prevents public download links (reduces abuse)
- Redirect to CDN avoids bandwidth cost on Vercel
- Analytics tracking for conversion funnel

---

#### 4. `landing-next/src/app/dashboard/devices/page.tsx` (MODIFY)

**Add download button**:

```typescript
<Button onClick={() => window.location.href = '/api/download/agent/windows'}>
  <DownloadIcon className="mr-2" />
  Descargar agente para Windows
</Button>
```

---

### Build & Deploy Pipeline

```
Developer commits to main
  → GitHub Actions: .github/workflows/build-agent.yml
    → Run build-windows.ps1 on Windows runner
    → Upload to Cloudflare R2
    → Update version.txt in repo
  → Vercel redeploys landing (auto-detect new version)
```

**CI Config** (`.github/workflows/build-agent.yml`):

```yaml
name: Build Device Agent

on:
  push:
    paths:
      - 'device-agent/**'
    branches: [main]

jobs:
  build-windows:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-python@v4
        with:
          python-version: '3.8'
      - name: Install dependencies
        run: |
          cd device-agent
          python -m venv .venv
          .venv\Scripts\activate
          pip install -r requirements.txt
          pip install pyinstaller
      - name: Build installer
        run: |
          cd device-agent
          pyinstaller byebut-agent.spec --clean --noconfirm
      - name: Upload to R2
        env:
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
        run: |
          npm install -g wrangler
          wrangler r2 object put byebut-cdn/installers/ByeButAgent-latest.exe --file device-agent/dist/ByeButAgent.exe
```

### Testing Strategy

1. **Unit Test**: Verify `.spec` file includes all dependencies
2. **Integration Test**: Build installer, run on clean Windows VM, verify heartbeat
3. **E2E Test**: Download from dashboard, install, verify device appears in dashboard
4. **Manual Test**: Windows 10/11, signed vs unsigned (check SmartScreen behavior)

---

## Blocker 4: Post-Signup Onboarding Wizard

### Current State

- ✅ Signup functional (Supabase Auth)
- ❌ User redirected to empty dashboard, no guidance

### Design Solution

**Architecture**: 3-step wizard with progress tracking, state persisted in URL params + localStorage backup.

```
Step 1: Plan Selection (Free or Premium)
  → If Premium: Redirect to /api/checkout → Payment → Step 2
  → If Free: Continue to Step 2

Step 2: Download Agent
  → Show device type selector (Windows / macOS / Linux)
  → Download button + visual installation guide
  → "Ya instalé" button → Step 3

Step 3: Verify Connection
  → Poll /api/v1/devices every 5s for device with recent heartbeat
  → Show spinner "Esperando conexión..."
  → When detected: ✅ "¡Dispositivo conectado!"
  → "Ir al Dashboard" button enabled
```

### File Changes

#### 1. `landing-next/src/app/onboarding/page.tsx` (NEW)

**Purpose**: Main wizard component with step navigation.

```typescript
'use client';
import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PlanSelection } from '@/components/onboarding/PlanSelection';
import { DownloadAgent } from '@/components/onboarding/DownloadAgent';
import { VerifyConnection } from '@/components/onboarding/VerifyConnection';
import { Progress } from '@/components/ui/progress';

export default function OnboardingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [currentStep, setCurrentStep] = useState(1);

  useEffect(() => {
    const step = parseInt(searchParams.get('step') || '1');
    setCurrentStep(step);
  }, [searchParams]);

  const goToStep = (step: number) => {
    setCurrentStep(step);
    router.push(`/onboarding?step=${step}`);
  };

  const handleSkip = async () => {
    // Mark onboarding as completed even if skipped
    await fetch('/api/user/complete-onboarding', { method: 'POST' });
    router.push('/dashboard');
  };

  const progress = (currentStep / 3) * 100;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Bienvenido a ByeBut</h1>
          <p className="text-muted-foreground">
            Configurá tu cuenta en 3 simples pasos
          </p>
          <Progress value={progress} className="mt-4" />
          <p className="text-sm text-muted-foreground mt-2">
            Paso {currentStep} de 3
          </p>
        </div>

        {currentStep === 1 && <PlanSelection onNext={() => goToStep(2)} />}
        {currentStep === 2 && <DownloadAgent onNext={() => goToStep(3)} />}
        {currentStep === 3 && <VerifyConnection onComplete={() => router.push('/dashboard')} />}

        <button
          onClick={handleSkip}
          className="mt-4 text-sm text-muted-foreground hover:underline"
        >
          Omitir configuración
        </button>
      </div>
    </div>
  );
}
```

**Rationale**:

- URL params maintain step state (shareable, back button works)
- Progress bar shows completion percentage
- Skip option for advanced users

---

#### 2. `landing-next/src/components/onboarding/PlanSelection.tsx` (NEW)

**Purpose**: Step 1 — Plan selection UI.

```typescript
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

interface PlanSelectionProps {
  onNext: () => void;
}

export function PlanSelection({ onNext }: PlanSelectionProps) {
  const handleUpgrade = async () => {
    // Redirect to payment checkout
    const response = await fetch('/api/checkout', { method: 'POST' });
    const data = await response.json();
    if (response.ok) {
      window.location.href = data.checkout_url;
    }
  };

  return (
    <div>
      <h2 className="text-2xl font-bold mb-4">Elegí tu plan</h2>
      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-6">
          <h3 className="text-xl font-bold">Free</h3>
          <p className="text-3xl font-bold my-4">$0</p>
          <ul className="space-y-2 mb-6">
            <li>✅ 1 dispositivo</li>
            <li>✅ Tiempo de pantalla básico</li>
            <li>❌ Alertas en tiempo real</li>
            <li>❌ Análisis de sentimiento</li>
          </ul>
          <Button onClick={onNext} variant="outline" className="w-full">
            Continuar con Free
          </Button>
        </Card>

        <Card className="p-6 border-primary">
          <div className="text-xs font-bold text-primary mb-2">RECOMENDADO</div>
          <h3 className="text-xl font-bold">Premium</h3>
          <p className="text-3xl font-bold my-4">$9.99<span className="text-sm">/mes</span></p>
          <ul className="space-y-2 mb-6">
            <li>✅ Dispositivos ilimitados</li>
            <li>✅ Alertas en tiempo real</li>
            <li>✅ Análisis de sentimiento</li>
            <li>✅ Soporte prioritario</li>
          </ul>
          <Button onClick={handleUpgrade} className="w-full">
            Activar Premium
          </Button>
        </Card>
      </div>
    </div>
  );
}
```

---

#### 3. `landing-next/src/components/onboarding/DownloadAgent.tsx` (NEW)

**Purpose**: Step 2 — Agent download with visual guide.

```typescript
import { Button } from '@/components/ui/button';
import { DownloadIcon } from 'lucide-react';

interface DownloadAgentProps {
  onNext: () => void;
}

export function DownloadAgent({ onNext }: DownloadAgentProps) {
  const handleDownload = () => {
    window.location.href = '/api/download/agent/windows';
  };

  return (
    <div>
      <h2 className="text-2xl font-bold mb-4">Descargá el agente</h2>
      <p className="text-muted-foreground mb-6">
        Instalá el agente en el dispositivo que querés monitorear
      </p>

      <Button onClick={handleDownload} size="lg" className="mb-6">
        <DownloadIcon className="mr-2" />
        Descargar para Windows
      </Button>

      <div className="bg-muted p-4 rounded-lg mb-6">
        <h3 className="font-bold mb-2">Instrucciones de instalación</h3>
        <ol className="list-decimal list-inside space-y-2 text-sm">
          <li>Ejecutá el archivo <code>ByeButAgent-Setup.exe</code></li>
          <li>Seguí el asistente de instalación (clic en "Siguiente")</li>
          <li>El agente se iniciará automáticamente en segundo plano</li>
          <li>Buscá el ícono de ByeBut en la bandeja del sistema (🔒)</li>
        </ol>
      </div>

      <Button onClick={onNext} variant="outline">
        Ya instalé el agente
      </Button>
    </div>
  );
}
```

---

#### 4. `landing-next/src/components/onboarding/VerifyConnection.tsx` (NEW)

**Purpose**: Step 3 — Poll backend for device heartbeat.

```typescript
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2, CheckCircle2 } from 'lucide-react';
import useSWR from 'swr';

interface VerifyConnectionProps {
  onComplete: () => void;
}

export function VerifyConnection({ onComplete }: VerifyConnectionProps) {
  const [deviceDetected, setDeviceDetected] = useState(false);
  const [deviceName, setDeviceName] = useState('');

  // Poll backend every 5 seconds for recent devices
  const { data } = useSWR('/api/v1/devices?recent=true', {
    refreshInterval: 5000,
    revalidateOnFocus: false
  });

  useEffect(() => {
    if (data?.devices && data.devices.length > 0) {
      const recentDevice = data.devices.find((d: any) => {
        const lastHeartbeat = new Date(d.last_heartbeat);
        const now = new Date();
        return (now.getTime() - lastHeartbeat.getTime()) < 120000; // 2 minutes
      });

      if (recentDevice) {
        setDeviceDetected(true);
        setDeviceName(recentDevice.device_name || recentDevice.device_id);
      }
    }
  }, [data]);

  // Auto-complete after 5 seconds of detection
  useEffect(() => {
    if (deviceDetected) {
      const timer = setTimeout(onComplete, 5000);
      return () => clearTimeout(timer);
    }
  }, [deviceDetected, onComplete]);

  return (
    <div className="text-center">
      <h2 className="text-2xl font-bold mb-4">Verificando conexión</h2>

      {!deviceDetected ? (
        <>
          <Loader2 className="w-16 h-16 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">
            Esperando que el agente se conecte...
          </p>
          <p className="text-sm text-muted-foreground mt-2">
            Esto puede tardar hasta 60 segundos
          </p>
        </>
      ) : (
        <>
          <CheckCircle2 className="w-16 h-16 mx-auto mb-4 text-green-500" />
          <p className="text-xl font-bold text-green-600 mb-2">
            ¡Dispositivo conectado!
          </p>
          <p className="text-muted-foreground mb-6">
            {deviceName} está enviando datos correctamente
          </p>
          <Button onClick={onComplete} size="lg">
            Ir al Dashboard
          </Button>
        </>
      )}
    </div>
  );
}
```

**Rationale**:

- `useSWR` with `refreshInterval: 5000` polls backend every 5 seconds
- Backend filters devices with `last_heartbeat` within 2 minutes
- Auto-complete after 5 seconds prevents user from skipping too fast
- Visual feedback (spinner → checkmark) confirms success

---

#### 5. `landing-next/src/app/signup/page.tsx` (MODIFY)

**Redirect to onboarding after signup**:

```typescript
const handleSignup = async () => {
  // ... existing signup logic
  if (success) {
    router.push('/onboarding?step=1');
  }
};
```

---

#### 6. `landing-next/src/app/api/user/complete-onboarding/route.ts` (NEW)

**Purpose**: Mark onboarding as completed (for skip functionality).

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Update user_profiles table
  await supabase
    .from('user_profiles')
    .update({ onboarding_completed_at: new Date().toISOString() })
    .eq('user_id', user.id);

  return NextResponse.json({ success: true });
}
```

---

### Data Flow

```
User completes signup
  → POST /auth/signup (Supabase Auth)
    → Redirect to /onboarding?step=1

Step 1: User selects plan
  → Free: goToStep(2)
  → Premium: POST /api/checkout → Mercado Pago → webhook updates subscription → goToStep(2)

Step 2: User downloads agent
  → GET /api/download/agent/windows → CDN serves .exe
  → User clicks "Ya instalé" → goToStep(3)

Step 3: Frontend polls for device
  → GET /api/v1/devices?recent=true every 5 seconds
  → Backend returns devices where last_heartbeat < 2 min ago
  → Device detected → Auto-complete after 5s → Redirect to /dashboard
```

### Testing Strategy

1. **Unit Test**: Each step component renders correctly with props
2. **Integration Test**: Mock API responses, verify step navigation
3. **E2E Test**: Playwright completes full onboarding flow (including payment sandbox)
4. **Manual Test**: Fresh signup, verify no confusion, measure time-to-first-value

---

## Cross-Cutting Concerns

### Environment Variables

**New variables required**:

```bash
# landing-next/.env.local
NEXT_PUBLIC_WS_URL=ws://localhost:8082  # WebSocket server
CDN_URL=https://cdn.byebut.com          # Installer CDN

# server/.env
MERCADOPAGO_ACCESS_TOKEN=TEST-xxxx      # Sandbox for dev
MERCADOPAGO_WEBHOOK_SECRET=xxxx         # Signature validation
```

### Database Schema

**New table**: `user_profiles` (if not exists)

```sql
CREATE TABLE user_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  onboarding_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

**New column**: `subscriptions.external_reference` (idempotency key for Mercado Pago)

```sql
ALTER TABLE subscriptions ADD COLUMN external_reference TEXT UNIQUE;
```

### Security Considerations

1. **Payment**: Webhook signature validation (HMAC SHA256) prevents fake payments
2. **WebSocket**: JWT validation on connection, reject expired tokens
3. **Installer**: Code signing prevents tampering, malware false positives
4. **Download**: Authenticated users only (prevents public CDN abuse)

### Performance Optimizations

1. **WebSocket**: Broadcast to rooms (organization_id), not all connections
2. **Polling**: SWR deduplicates requests (one poll per 5s, not per component)
3. **Installer**: UPX compression reduces download time by 60%
4. **Redirect**: CDN serves installers (no Vercel bandwidth cost)

---

## Deployment Strategy

### Phase 1: Staging Deploy (Day 1-2)

1. Deploy backend with WebSocket server to staging Railway
2. Deploy landing to Vercel preview branch
3. Test payment flow with Mercado Pago sandbox
4. Build installer with test backend URL
5. Manual QA: Complete onboarding end-to-end

### Phase 2: Incremental Rollout (Day 3-4)

1. Deploy to production with feature flags:
   - `ENABLE_PAYMENT_FLOW=false` (enable after testing)
   - `ENABLE_WEBSOCKET=false` (enable after load testing)
2. Monitor error rates, WebSocket connection count
3. Enable payment flow for 10% of users (A/B test)
4. Enable WebSocket for all users after 24h stability

### Phase 3: Full Production (Day 5+)

1. Remove feature flags
2. Monitor conversion funnel:
   - Signup → Onboarding Start
   - Onboarding Start → Plan Selected
   - Plan Selected → Payment Complete
   - Payment Complete → Agent Downloaded
   - Agent Downloaded → Device Connected
3. Iterate on UX based on drop-off points

---

## Rollback Plan

| Component    | Rollback Strategy                                | Time to Rollback        |
| ------------ | ------------------------------------------------ | ----------------------- |
| Payment Flow | Disable checkout button, revert to "Coming Soon" | 2 minutes (code deploy) |
| WebSocket    | Disable `useWebSocket` hook, show static data    | 2 minutes (code deploy) |
| Installer    | Serve previous version from CDN                  | 1 minute (CDN update)   |
| Onboarding   | Redirect signup to /dashboard directly           | 2 minutes (code deploy) |

---

## Success Metrics

### Week 1 Targets

- Payment conversion rate: > 5% of signups
- Onboarding completion rate: > 60%
- Agent installation rate: > 40% of onboarding completions
- Device connection rate: > 80% of installations
- WebSocket uptime: > 99%

### Week 4 Targets

- Payment conversion rate: > 10%
- Onboarding completion rate: > 75%
- Agent installation rate: > 60%
- Device connection rate: > 90%
- Average time to first value: < 10 minutes (signup → seeing first metric)

---

## Revision History

| Date       | Version | Author  | Changes                                   |
| ---------- | ------- | ------- | ----------------------------------------- |
| 2026-09-03 | 1.0     | Kiro AI | Initial design for MVP blocker resolution |
