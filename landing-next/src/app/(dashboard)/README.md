# Dashboard Layout Group

This directory contains the unified platform dashboard implementation for ByeBut.

## Structure

```
(dashboard)/
├── layout.tsx           # Dashboard shell wrapper
├── page.tsx            # Overview dashboard (main landing after login)
├── README.md           # This file
├── family/             # Family account features
│   ├── layout.tsx
│   ├── children/page.tsx      # Task 4.7: Children management
│   └── challenges/page.tsx    # Task 4.7: Family challenges
├── enterprise/         # Enterprise account features
│   ├── layout.tsx
│   ├── employees/page.tsx     # Task 4.8: Employee management
│   └── departments/page.tsx   # Task 4.8: Department management
├── school/             # School account features
│   ├── layout.tsx
│   ├── students/page.tsx      # Task 4.9: Student management
│   └── classrooms/page.tsx    # Task 4.9: Classroom management
└── settings/           # Settings pages (TBD)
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
- **Settings** - `/dashboard/settings` - Account settings

### Account-Type Specific Navigation

The dashboard supports multiple account types with dynamic navigation rendering:

#### Family Account (`family`)

- **Children** - `/dashboard/family/children` - Manage children's devices and screen time
- **Challenges** - `/dashboard/family/challenges` - Family challenges and gamification

#### Enterprise Account (`enterprise`)

- **Employees** - `/dashboard/enterprise/employees` - Manage employee devices and productivity
- **Departments** - `/dashboard/enterprise/departments` - Department management

#### School Account (`school`)

- **Students** - `/dashboard/school/students` - Manage student devices
- **Classrooms** - `/dashboard/school/classrooms` - Classroom management

#### Government Account (`government`)

- **Institutions** - `/dashboard/government/institutions` - Public institution management

## Dynamic Navigation Implementation

Navigation items are rendered based on account type and user role using:

- **Config file**: `src/lib/navigation-config.ts` - Defines all navigation items with account type and role permissions
- **DashboardShell**: Conditionally renders nav items based on `accountType` and `role` from auth context

### Adding New Account Types

1. Add account type to `AccountType` union in `navigation-config.ts`
2. Add `NavItem[]` array to `NAV_ITEMS` for the new account type
3. Update `getNavigationItems()` helper function if needed
4. The DashboardShell will automatically show/hide nav items based on current context

### Role-Based Access

Each nav item can specify allowed roles:

```typescript
roles: ['owner', 'admin', 'parent']; // Only these roles see this nav item
```

## Future Pages

According to the design spec, these pages will be created in subsequent tasks:

### Phase 2 Tasks:

- `devices/page.tsx` - Device list (Task 2.18)
- `devices/[deviceId]/page.tsx` - Device detail
- `carbon/page.tsx` - Carbon dashboard (Task 3.5)
- `marketplace/page.tsx` - NFT marketplace (Task 3.13)
- `marketplace/collection/page.tsx` - NFT collection (Task 3.14)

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
- **Task 2.14** - Dashboard shell layout (created here) ✅
- **Task 2.15** - Dashboard overview page (created here) ✅
- **Task 4.7** - Family account features ✅
- **Task 4.8** - Enterprise account features ✅
- **Task 4.9** - School account features ✅
- **Task 4.11** - Dynamic navigation based on account type ✅

Depends on:

- Task 1.8 - Supabase Auth integration
- Task 1.12 - Express server setup
- Task 2.9 - Dashboard config endpoint

Required by:

- Task 2.13 - Authentication pages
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

### Task 4.7-4.11 Verification

After implementation, verify the following:

#### Family Account (Task 4.7)

1. Navigate to `/dashboard/family/children` - should show children list
2. Navigate to `/dashboard/family/challenges` - should show challenges
3. Verify navigation items are visible only for family accounts

#### Enterprise Account (Task 4.8)

1. Navigate to `/dashboard/enterprise/employees` - should show employees list
2. Navigate to `/dashboard/enterprise/departments` - should show departments
3. Verify navigation items are visible only for enterprise accounts

#### School Account (Task 4.9)

1. Navigate to `/dashboard/school/students` - should show students list
2. Navigate to `/dashboard/school/classrooms` - should show classrooms
3. Verify navigation items are visible only for school accounts

#### Dynamic Navigation (Task 4.11)

1. Test with different account types - nav items should change accordingly
2. Test role-based access - verify restricted navigation items work correctly
