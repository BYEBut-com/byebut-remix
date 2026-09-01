# Dashboard Layout Group

This directory contains the unified platform dashboard implementation for ByeBut.

## Structure

```
(dashboard)/
├── layout.tsx           # Dashboard shell wrapper
├── page.tsx            # Overview dashboard (main landing after login)
└── README.md           # This file
```

## Layout Group Pattern

The `(dashboard)` folder is a **Next.js 14 App Router layout group**. The parentheses mean:
- This folder does NOT add a URL segment
- All pages inside share the same layout (DashboardShell)
- Provides consistent navigation across all dashboard views

## Components

### DashboardShell
Located at: `src/components/dashboard/DashboardShell.tsx`

Main container providing:
- Top navigation bar with logo and user menu
- Sidebar navigation (desktop)
- Mobile responsive menu
- Breadcrumb support
- Notification bell
- Account switcher (placeholder)

### Dashboard Overview Page
Located at: `src/app/(dashboard)/page.tsx`

Main landing page showing:
- Stats cards (devices, screen time, CO₂, eco points)
- Widget grid placeholder (to be implemented in task 2.16)
- Loading states (Suspense boundaries)

## Navigation Structure

Current navigation items:
- **Overview** - `/dashboard` - Main dashboard view
- **Devices** - `/dashboard/devices` - Device management
- **Carbon Tracking** - `/dashboard/carbon` - CO₂ metrics
- **Marketplace** - `/dashboard/marketplace` - NFT marketplace
- **Family** - `/dashboard/family` - Family-specific features
- **Settings** - `/dashboard/settings` - Account settings

## Future Pages

According to the design spec, these pages will be created in subsequent tasks:

### Phase 2 Tasks:
- `devices/page.tsx` - Device list (Task 2.18)
- `devices/[deviceId]/page.tsx` - Device detail
- `carbon/page.tsx` - Carbon dashboard (Task 3.5)
- `marketplace/page.tsx` - NFT marketplace (Task 3.13)
- `marketplace/collection/page.tsx` - NFT collection (Task 3.14)

### Account-Type Specific:
- `family/` - Family account features (conditional rendering)
- `enterprise/` - Enterprise features (conditional rendering)
- `school/` - School features (conditional rendering)

### Settings:
- `settings/account/` - Account settings
- `settings/members/` - Member management
- `settings/widgets/` - Widget customization (Task 2.16)
- `settings/notifications/` - Notification preferences
- `settings/billing/` - Subscription & billing

## Styling

The dashboard uses:
- **Tailwind CSS 4** with custom design tokens
- **shadcn/ui** components for UI primitives
- CSS variables for theming (see `globals.css`)
- Responsive breakpoints (mobile-first)

## Data Fetching Pattern

Following Next.js 14 best practices:
- **Server Components (RSC)** for initial data fetching
- **Client Components (RCC)** for interactive elements
- Suspense boundaries for loading states
- Real-time updates via WebSocket (to be implemented)

## Authentication

Protected by middleware (to be implemented in Task 1.8-1.11):
- Supabase Auth JWT validation
- Account membership verification
- Role-based access control

## Related Tasks

This structure was created as part of:
- **Task 2.12** - Create Next.js app structure ✅

Depends on:
- Task 1.8 - Supabase Auth integration
- Task 1.12 - Express server setup
- Task 2.9 - Dashboard config endpoint

Required by:
- Task 2.13 - Authentication pages
- Task 2.14 - Dashboard shell layout (created here)
- Task 2.15 - Dashboard overview page (created here)
- Task 2.16 - Widget grid system

## Verification

App builds successfully:
```bash
npm run type-check  # ✅ Passes
npm run build       # ✅ Builds successfully
```

To run the development server:
```bash
npm run dev
```

Navigate to: `http://localhost:3000/dashboard`
