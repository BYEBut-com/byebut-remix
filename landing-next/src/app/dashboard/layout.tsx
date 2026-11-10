import { type ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { OrgProvider } from '@/lib/OrgContext';

export default async function DashboardRouteLayout({ children }: { children: ReactNode }) {
  // Auth bypass solo en desarrollo real — DISABLE_AUTH no debe abrir el
  // dashboard en producción aunque la env var quede seteada por error.
  const isDevelopment = process.env.NODE_ENV === 'development';

  if (isDevelopment) {
    // Skip authentication in development mode
    return (
      <OrgProvider>
        <DashboardShell>{children}</DashboardShell>
      </OrgProvider>
    );
  }

  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    redirect('/auth');
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {},
    },
  });

  let sessionToken = cookieStore.get('byebut_session')?.value;

  if (!sessionToken) {
    // Check standard Supabase auth cookie fallback
    const allCookies = cookieStore.getAll();
    const sbCookie = allCookies.find(
      (c) => c.name.startsWith('sb-') && c.name.includes('-auth-token')
    );
    if (sbCookie) {
      try {
        const parsed = JSON.parse(decodeURIComponent(sbCookie.value));
        sessionToken = parsed.access_token || (Array.isArray(parsed) ? parsed[0] : parsed);
      } catch {
        sessionToken = sbCookie.value;
      }
    }
  }

  // If no token is found, redirect to login
  if (!sessionToken) {
    redirect('/auth?mode=login');
  }

  // Validate the Supabase token
  const {
    data: { user },
    error,
  } = await createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth.getUser(sessionToken);

  if (error || !user) {
    redirect('/auth?mode=login');
  }

  return (
    <OrgProvider>
      <DashboardShell>{children}</DashboardShell>
    </OrgProvider>
  );
}
