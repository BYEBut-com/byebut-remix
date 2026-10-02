/**
 * Dashboard IDE Page
 * 
 * Renders the IDE in /dashboard/ide/ route.
 * Auth and layout are handled by dashboard/ide/layout.tsx
 * (which escapes the parent DashboardShell).
 * 
 * This page is now identical to /ide/page.tsx
 * to ensure feature parity and reduce complexity.
 */

import { IDEDashboard } from '@/components/ide/IDEDashboard';

export default function DashboardIDEPage() {
  return <IDEDashboard />;
}