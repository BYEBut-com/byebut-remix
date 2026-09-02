import { type ReactNode } from 'react';
import { DashboardShell } from '@/components/dashboard/DashboardShell';

/**
 * Enterprise Account Layout
 * Wraps all enterprise account pages with specialized navigation
 * Provides consistent layout for enterprise dashboard views
 */
export default function EnterpriseLayout({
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
