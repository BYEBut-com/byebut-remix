import { type ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { OrgProvider } from '@/lib/OrgContext';

export default async function DashboardRouteLayout({ children }: { children: ReactNode }) {
  // Auth guard: si Supabase está configurado y no hay sesión → /login.
  // Si las env vars no están (dev local sin Supabase), se renderiza igual —
  // los widgets ya muestran estados honestos sin sesión.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseKey) {
    const cookieStore = await cookies();
    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {},
      },
    });
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      redirect('/login');
    }
  }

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
