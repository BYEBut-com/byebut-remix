import { type ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { OrgProvider } from '@/lib/OrgContext';

export default async function DashboardRouteLayout({ children }: { children: ReactNode }) {
  // Development mode - no auth required
  return (
    <OrgProvider>
      {/* Dashboard es dark-only: `.dark` scopea los tokens shadcn (--card, --muted, etc.)
          y activa las variantes `dark:` sin depender del tema del SO. */}
      <div className="dark contents">
        <DashboardShell>{children}</DashboardShell>
      </div>
    </OrgProvider>
  );
}
