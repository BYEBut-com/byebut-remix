/**
 * IDE Root Layout
 *
 * Provides independent viewport context for the internal /ide/ route.
 * NO DashboardShell inheritance.
 * Protected by checkAdminAccess() — returns 404 (notFound) for non-admin users.
 */

import { type ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { checkAdminAccess } from '@/lib/admin-access';

export default async function IDERootLayout({ children }: { children: ReactNode }) {
  // ── Admin Gate ──────────────────────────────────────────────────────
  const access = await checkAdminAccess();

  if (access !== 'allowed') {
    notFound();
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
