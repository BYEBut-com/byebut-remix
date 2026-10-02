/**
 * IDE Root Layout
 * 
 * Provides independent viewport context for the public /ide/ route.
 * NO DashboardShell inheritance.
 * Auth is handled here for consistency with /dashboard/ide/.
 * 
 * This layout ensures IDE has its own full-screen context without
 * being constrained by any parent dashboard grid or layout.
 */

import { type ReactNode } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { authorizeIDEAccess } from '@/lib/ide-access';

export default async function IDERootLayout({
  children,
}: {
  children: ReactNode;
}) {
  // ── Auth Check ──────────────────────────────────────────────────────
  // Verify user has IDE access before rendering
  const cookieStore = await cookies();
  const access = await authorizeIDEAccess(
    await headers(),
    cookieStore.get('byebut_session')?.value,
  );

  if (!access.allowed) {
    redirect('/auth?mode=login');
  }

  // ── IDE Viewport Layout ─────────────────────────────────────────────
  // Full-screen, independent viewport for IDE
  // No DashboardShell or grid constraints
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
