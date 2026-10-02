/**
 * Public IDE Page
 * 
 * Renders the IDE in /ide/ route.
 * Auth and layout are handled by ide/layout.tsx.
 * 
 * This page is now identical to /dashboard/ide/page.tsx
 * to ensure feature parity.
 */

import { IDEDashboard } from '@/components/ide/IDEDashboard';

export default function IDEPage() {
  return <IDEDashboard />;
}