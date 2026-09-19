import { type ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { DashboardShell } from '@/components/dashboard/DashboardShell';

/**
 * Enterprise Account Layout
 * Wraps all enterprise account pages with specialized navigation
 * Provides consistent layout for enterprise dashboard views
 */
export default async function EnterpriseLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    redirect('/auth');
  }

  const sessionToken = cookieStore.get('byebut_session')?.value;

  if (!sessionToken) {
    redirect('/auth?mode=login');
  }

  const { data: { user }, error } = await createClient(
    supabaseUrl,
    supabaseKey,
    { auth: { persistSession: false, autoRefreshToken: false } }
  ).auth.getUser(sessionToken);

  if (error || !user) {
    redirect('/auth?mode=login');
  }

  return (
    <DashboardShell>
      {children}
    </DashboardShell>
  );
}
