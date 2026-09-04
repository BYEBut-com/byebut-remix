import { type ReactNode } from 'react';
import { DashboardShell } from '@/components/dashboard/DashboardShell';

/**
 * Family Account Layout
 * Wraps all family account pages with specialized navigation
 * Provides consistent layout for family dashboard views
 */
export default function FamilyLayout({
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
