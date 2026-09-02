import { type ReactNode } from 'react';
import { DashboardShell } from '@/components/dashboard/DashboardShell';

/**
 * School Account Layout
 * Wraps all school account pages with specialized navigation
 * Provides consistent layout for school dashboard views
 */
export default function SchoolLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <DashboardShell>
      {children}
    </DashboardShell>
  );
}
