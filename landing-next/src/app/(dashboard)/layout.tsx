import { type ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { DashboardShell } from '@/components/dashboard/DashboardShell';

/**
 * Dashboard Layout Group
 * Wraps all dashboard pages with the main navigation and shell
 * Provides consistent layout for authenticated dashboard views
 */
export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)) {
    redirect('/auth');
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {},
      },
    },
  );

  const sessionToken = cookieStore.get('byebut_session')?.value;
  
  // Only check for Supabase httpOnly cookie
  if (!sessionToken) {
    redirect('/auth?mode=login');
  }
  
  // Validate the Supabase token
  const { data: { user }, error } = await createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!, 
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, 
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
