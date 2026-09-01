import { type ReactNode } from 'react';
import { DashboardShell } from '@/components/dashboard/DashboardShell';

/**
 * Dashboard Layout Group
 * Wraps all dashboard pages with the main navigation and shell
 * Provides consistent layout for authenticated dashboard views
 */
export default function DashboardLayout({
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
