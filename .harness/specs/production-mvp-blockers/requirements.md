# Requirements Document

## Introduction

ByeBut has reached 85% production readiness (30/30 audit tasks completed, backend functional, security tested). However, 4 critical gaps block the end-to-end flow for real paying users. This spec addresses those gaps to achieve 100% MVP readiness.

**Current State**: Users can signup, backend can process payments/telemetry, device agent works locally.  
**Gap**: No frontend payment flow, no real-time dashboard, no installer, no onboarding guidance.  
**Target**: A parent can signup → pay → download agent → install → see live telemetry → receive alerts.

## Glossary

- **MVP Blocker**: Critical gap preventing a complete user flow from signup to value delivery
- **Mercado Pago**: Primary payment processor for LATAM (higher adoption than Stripe)
- **WebSocket (WS)**: Real-time bidirectional communication protocol (backend ready on port 8082)
- **PyInstaller**: Tool to package Python apps as standalone executables (.exe for Windows)
- **Onboarding Wizard**: Multi-step guided flow post-signup to activate first device
- **System Tray**: Windows notification area where device agent runs in background
- **Heartbeat**: Periodic ping from device agent to backend (every 60 seconds)
- **Toast Notification**: Non-intrusive popup alert in dashboard UI

## Requirements

### Requirement 1: Payment Checkout Flow (Frontend)

**User Story:** As a parent, I want to upgrade to Premium plan by paying with credit/debit card via Mercado Pago, so that I can unlock advanced monitoring features.

#### Acceptance Criteria

1. WHEN I click "Actualizar a Premium" in `/dashboard/billing`, THEN THE System SHALL redirect me to Mercado Pago Checkout Pro hosted page
2. WHEN I complete payment, THEN Mercado Pago SHALL send webhook to backend `/api/v1/payments/webhook`
3. WHEN webhook is received, THE System SHALL verify signature, update `subscriptions` table, and send confirmation email
4. WHEN I return from Mercado Pago, THE System SHALL redirect to `/dashboard` with toast "¡Suscripción activada!"
5. IF payment fails, THEN THE System SHALL redirect to `/dashboard/billing` with error toast
6. THE checkout preference SHALL include item name "ByeBut Premium", unit price $9.99 USD, quantity 1

#### Dependencies

- Backend: `/api/v1/payments/create-preference` endpoint (✅ exists)
- Backend: `/api/v1/payments/webhook` idempotent handler (✅ exists)
- Env: `MERCADOPAGO_ACCESS_TOKEN` configured
- DB: `subscriptions` table with columns `user_id`, `plan_tier`, `status`, `expires_at`

#### Out of Scope

- Stripe integration (phase 2)
- Multiple payment methods (only card for MVP)
- Subscription cancellation UI (backend ready, UI phase 2)
- Proration logic for mid-cycle upgrades

### Requirement 2: Real-Time Telemetry Dashboard

**User Story:** As a parent, I want to see my child's screen time updating live without refreshing the page, so that I can monitor usage in real-time.

#### Acceptance Criteria

1. WHEN I open `/dashboard/devices/[device_id]`, THE System SHALL establish WebSocket connection to `ws://localhost:8082` (dev) or `wss://ws.byebut.com` (prod)
2. WHEN device sends heartbeat with updated screen time, THE System SHALL broadcast `metrics_update` event via WebSocket
3. WHEN frontend receives `metrics_update`, THE System SHALL update chart data without page reload (React state update)
4. IF WebSocket disconnects, THE System SHALL attempt reconnection with exponential backoff (1s, 2s, 4s, 8s, max 30s)
5. WHEN burnout risk is detected, THE System SHALL send `burnout_alert` event and display toast notification with severity color (yellow=warning, red=critical)
6. THE System SHALL show connection status indicator (🟢 Connected / 🔴 Disconnected)

#### Dependencies

- Backend: WebSocket server running on port 8082 (✅ exists in `server/websocket.ts`)
- Backend: Event types `metrics_update`, `burnout_alert`, `esg_update` (✅ defined)
- Frontend: React state management for chart data
- Library: `ws` (Node.js) or native `WebSocket` (browser)

#### Out of Scope

- Historical data playback (uses REST API `/api/v1/telemetry/history`)
- Multi-device simultaneous view (single device detail page for MVP)
- WebSocket authentication beyond initial JWT (phase 2)

### Requirement 3: Device Agent Windows Installer

**User Story:** As a non-technical parent, I want to download a single .exe file and install the device agent with one click, so that I don't need Python or command-line knowledge.

#### Acceptance Criteria

1. WHEN I click "Descargar agente para Windows" in dashboard, THE System SHALL serve `ByeButAgent-Setup.exe` from CDN (Cloudflare R2 or Vercel Blob)
2. WHEN I run the installer, THE System SHALL:
   - Install agent to `C:\Program Files\ByeBut\`
   - Create system tray icon
   - Register startup entry (run on boot)
   - Store config in `%APPDATA%\ByeBut\config.json`
3. WHEN installation completes, THE agent SHALL send first heartbeat within 60 seconds
4. THE installer SHALL NOT require admin privileges for user-scoped install (optional)
5. THE installer SHALL be signed with code signing certificate (prevents Windows SmartScreen warning)

#### Dependencies

- Tool: PyInstaller 6.0+ with Windows UPX compression
- Config: `device-agent/byebut-agent.spec` (PyInstaller spec file)
- Build script: `device-agent/build-windows.ps1` (PowerShell automation)
- Storage: Cloudflare R2 bucket or Vercel Blob (upload destination)
- Frontend: `/api/download/agent/windows` route serving latest .exe

#### Out of Scope

- macOS .dmg installer (phase 2)
- Linux .deb/.rpm packages (phase 2)
- Auto-update mechanism (code exists, not tested for MVP)
- Uninstaller wizard (manual uninstall via Control Panel for MVP)

### Requirement 4: Post-Signup Onboarding Wizard

**User Story:** As a new user, I want step-by-step guidance after signup, so that I know how to activate my first device and start monitoring.

#### Acceptance Criteria

1. WHEN I complete signup, THE System SHALL redirect to `/onboarding` (not `/dashboard`)
2. THE wizard SHALL display 3 steps with progress indicator (1/3, 2/3, 3/3)
3. **Step 1 (Plan Selection)**:
   - Show Free vs Premium comparison table
   - "Continuar con Free" button → Step 2
   - "Activar Premium" button → Payment checkout → Step 2 after success
4. **Step 2 (Download Agent)**:
   - Display device type selector (Windows / macOS / Linux)
   - "Descargar para Windows" button → downloads .exe
   - Instructions with visual guide (3-4 screenshots)
   - "Ya instalé el agente" button → Step 3
5. **Step 3 (Verify Connection)**:
   - Poll backend every 5 seconds for devices with `owner_id = user.id` and `last_heartbeat` within 2 minutes
   - Show spinner "Esperando conexión del dispositivo..."
   - WHEN heartbeat detected, show ✅ "¡Dispositivo conectado!" with device name
   - "Ir al Dashboard" button enabled only after verification
6. THE wizard SHALL allow "Omitir" (skip) option on each step for advanced users

#### Dependencies

- Frontend: `/onboarding` route group in Next.js App Router
- API: `GET /api/v1/devices?owner_id={user.id}&recent=true` (filter by last_heartbeat < 2 min)
- Auth: Redirect logic in `/signup/page.tsx` to check if user has completed onboarding
- DB: `user_profiles` table with `onboarding_completed_at` timestamp (nullable)

#### Out of Scope

- Multi-device onboarding (wizard handles first device only)
- Organization invite flow (enterprise feature)
- Email verification enforcement (Supabase Auth handles this separately)

## Technical Constraints

### Payment Integration

- **Provider**: Mercado Pago (not Stripe for MVP)
- **Mode**: Checkout Pro (hosted page, not embedded widget)
- **Webhook**: Must validate `x-signature` header (HMAC SHA256)
- **Idempotency**: Use `external_reference` field to prevent duplicate charges
- **Test Mode**: Use sandbox credentials in `.env.test`

### WebSocket Architecture

- **Server**: Existing `server/websocket.ts` (port 8082)
- **Protocol**: Native WebSocket (not Socket.IO for MVP)
- **Authentication**: Initial handshake includes JWT in query param `?token=<jwt>`
- **Rooms**: One room per `organization_id` (broadcast to all devices in org)
- **Reconnection**: Client-side exponential backoff, server does not persist connections

### Installer Build

- **Tool**: PyInstaller 6.0+ (not cx_Freeze or py2exe)
- **Bundle**: `--onefile` mode (single .exe, no folder)
- **Compression**: UPX enabled (reduces size from 30MB → 10MB)
- **Icon**: `device-agent/assets/byebut-icon.ico` (256x256 PNG converted)
- **Hidden Imports**: Must include `psutil`, `requests`, `APScheduler`, `pynacl`
- **Anti-Virus**: Code signing certificate required (else flagged by Windows Defender)

### Onboarding Flow

- **Framework**: Next.js 14 App Router (not Pages Router)
- **State**: URL params for step (`/onboarding?step=2`) + localStorage backup
- **Polling**: SWR with 5-second interval (`refreshInterval: 5000`)
- **Exit Strategy**: "Omitir" button sets `onboarding_completed_at = NOW()` even if not complete

## Performance Requirements

- Payment checkout redirect: < 2 seconds (Mercado Pago API call)
- WebSocket connection establishment: < 500ms
- WebSocket message latency: < 100ms (local network), < 500ms (cloud)
- Installer download: < 30 seconds on 5 Mbps connection (target size: 10MB)
- Onboarding wizard load: < 1 second per step
- Device verification polling: max 30 seconds to detect heartbeat

## Security Requirements

- **Payment**: Never store full credit card numbers (handled by Mercado Pago)
- **WebSocket**: Validate JWT on connection, reject if expired
- **Installer**: Must be signed with EV code signing cert (prevents tampering alerts)
- **Download**: Serve .exe only to authenticated users (`requireAuth` middleware)
- **HTTPS**: All production traffic uses TLS 1.3 (backend enforces via Helmet)

## Future Enhancements

- Stripe integration (US/EU markets)
- Subscription management UI (cancel, change plan, invoice history)
- Multi-device onboarding (bulk download, QR code pairing)
- macOS/Linux installers
- In-app chat support during onboarding

## Revision History

| Date       | Version | Author  | Changes                                         |
| ---------- | ------- | ------- | ----------------------------------------------- |
| 2026-09-03 | 1.0     | Kiro AI | Initial requirements for MVP blocker resolution |
