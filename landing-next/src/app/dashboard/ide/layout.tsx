/**
 * Dashboard IDE Layout Override
 * 
 * This layout OVERRIDES the parent dashboard/layout.tsx to prevent
 * DashboardShell from wrapping the IDE.
 * 
 * Next.js App Router: Child layouts override parent layouts.
 * By providing layout.tsx in /dashboard/ide/, we escape the parent
 * dashboard/layout.tsx that normally applies DashboardShell.
 * 
 * The IDE gets its own independent viewport context here.
 * Auth is also checked here for consistency with /ide/ route.
 */

import { type ReactNode } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { authorizeIDEAccess } from '@/lib/ide-access';

export default async function DashboardIDELayout({
  children,
}: {
  children: ReactNode;
}) {
  // ── Auth Check ──────────────────────────────────────────────────────
  // Same auth logic as public /ide/ route
  const cookieStore = await cookies();
  const access = await authorizeIDEAccess(
    await headers(),
    cookieStore.get('byebut_session')?.value,
  );

  if (!access.allowed) {
    redirect('/auth?mode=login');
  }

  // ── IDE Viewport Layout ─────────────────────────────────────────────
  // Independent viewport, NO DashboardShell from parent layout
  // This is identical to /ide/layout.tsx to ensure feature parity
  return (
    <div
      className="min-h-screen w-screen"
      style={{
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {children}
    </div>
  );
}
