# Auth Layout Group

This directory contains authentication-related pages for ByeBut.

## Structure

```
(auth)/
├── layout.tsx          # Minimal auth layout (centered, no nav)
└── README.md          # This file
```

## Layout Group Pattern

The `(auth)` folder is a **Next.js 14 App Router layout group**. The parentheses mean:

- This folder does NOT add a URL segment
- All pages inside share the same minimal layout
- Provides clean, centered design for auth flows

## Layout Features

The auth layout provides:

- **Minimal Design** - No navigation, centered content
- **Background Gradient** - Sophisticated slate gradient
- **Decorative Pattern** - Optional grid background
- **Responsive** - Mobile-first, max-width container
- **Footer** - Copyright notice

## Pages to be Created

According to the design spec, these pages will be implemented in subsequent tasks:

### Task 2.13 - Authentication Pages:

- `login/page.tsx` - Email/password login form
- `register/page.tsx` - Account creation flow
- Supabase Auth integration
- Loading states and error handling
- Redirect to `/dashboard` after success

### Onboarding Flow (Optional):

- `onboarding/setup-account/page.tsx` - Step 1: Choose account type
- `onboarding/add-members/page.tsx` - Step 2: Add family/employees
- `onboarding/add-devices/page.tsx` - Step 3: QR/PIN device setup

## Design Tokens

Uses existing tokens from `globals.css`:

- Background: `bg-gradient-to-br from-slate-50 to-slate-100`
- Dark mode: `dark:from-slate-900 dark:to-slate-800`
- Text: Standard muted colors
- Cards: Will use shadcn/ui components

## Authentication Flow

Planned flow (Task 2.13):

1. User visits `/login` or `/register`
2. Auth layout wraps the page (minimal design)
3. User submits credentials
4. Supabase Auth validates
5. On success: redirect to `/dashboard`
6. On error: display error message

## Related Files

- `src/app/auth/` - Existing auth pages (may be migrated here)
- `src/components/auth/` - Auth form components
- `src/lib/auth/` - Auth utilities (Supabase client, session)

## Related Tasks

This structure was created as part of:

- **Task 2.12** - Create Next.js app structure ✅

Will be used by:

- Task 2.13 - Create authentication pages
- Task 1.8 - Implement Supabase Auth integration

## Verification

Layout builds successfully:

```bash
npm run type-check  # ✅ Passes
npm run build       # ✅ Builds successfully
```

To test the layout (once pages are created):

```bash
npm run dev
```

Navigate to: `http://localhost:3100/login` (when implemented)
