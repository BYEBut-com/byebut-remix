import { type ReactNode } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { OrgProvider } from '@/lib/OrgContext';
import { ConfirmProvider } from '@/components/ui/confirm-dialog';
import {
  ACCOUNT_TYPE_HOME,
  INTERNAL_DASHBOARD_SEGMENTS,
  ORG_VERTICAL_SEGMENTS,
  VERTICAL_ROUTE_TYPES,
  resolveAccountType,
} from '@/lib/account-type';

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
    let {
      data: { user },
    } = await supabase.auth.getUser();

    // Fallback: cookie httpOnly `byebut_session` que setea Express en
    // POST /api/auth/login. El cliente supabase-js persiste la sesión en
    // localStorage (invisible para server components) — sin este fallback
    // el guard rebota a /login en loop aunque el login haya sido exitoso.
    if (!user) {
      const sessionToken = cookieStore.get('byebut_session')?.value;
      if (sessionToken) {
        const { data } = await supabase.auth.getUser(sessionToken);
        user = data.user;
      }
    }
    if (!user) {
      // Preservar la ruta destino para volver después del login.
      // middleware.ts forwardea el pathname como header `x-pathname`.
      const pathname = (await headers()).get('x-pathname') || '/dashboard';
      redirect(`/auth?mode=login&next=${encodeURIComponent(pathname)}`);
    }

    // Gateo por vertical: /dashboard/<vertical> solo para su tipo de cuenta.
    // Sin esto, el menú ocultaba items pero la URL directa seguía abierta.
    // Admins internos bypassean (gestionan todos los verticales).
    const appRole = user.app_metadata?.role as string | undefined;
    const isInternalAdmin = appRole === 'admin' || appRole === 'super_admin';

    // Gateo de onboarding: usuarios con tipo de cuenta no-family que nunca
    // completaron el wizard (/onboarding/{tipo}) se redirigen una vez.
    // 'family' queda excluido (mismo criterio que GET /api/v1/user/onboarding-status);
    // los 4 tipos restantes tienen wizard propio en /onboarding/*.
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const accountType = resolveAccountType(meta);
    if (
      !isInternalAdmin &&
      accountType &&
      accountType !== 'family' &&
      meta.onboarding_completed !== true
    ) {
      redirect(`/onboarding/${accountType}`);
    }

    if (!isInternalAdmin) {
      const pathname = (await headers()).get('x-pathname') || '';
      const segment = pathname.split('/')[2] ?? '';
      const requiredType = VERTICAL_ROUTE_TYPES[segment];
      if (requiredType) {
        const accountType = resolveAccountType(user.user_metadata) ?? 'family';
        if (accountType !== requiredType) {
          redirect(ACCOUNT_TYPE_HOME[accountType]);
        }
      } else if (INTERNAL_DASHBOARD_SEGMENTS.has(segment)) {
        redirect('/dashboard');
      } else if (ORG_VERTICAL_SEGMENTS.has(segment)) {
        // Verticales Tier-B: solo cuentas organizacionales. Familia
        // (consumer) no aplica → su home. Sin tipo resuelto → family.
        const accountType = resolveAccountType(user.user_metadata) ?? 'family';
        if (accountType === 'family') {
          redirect(ACCOUNT_TYPE_HOME.family);
        }
      }
    }
  }

  return (
    <OrgProvider>
      <ConfirmProvider>
        {/* Dashboard es dark-only: `.dark` scopea los tokens shadcn (--card, --muted, etc.)
            y activa las variantes `dark:` sin depender del tema del SO. */}
        <div className="dark contents">
          <DashboardShell>{children}</DashboardShell>
        </div>
      </ConfirmProvider>
    </OrgProvider>
  );
}
