import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import {
  Smartphone,
  Clock,
  Leaf,
  Award,
  Wallet,
  ShieldCheck,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { COLORS } from '@/lib/design-system-v2';
import { ACCOUNT_TYPE_HOME, resolveAccountType } from '@/lib/account-type';
import { AntiBurnsRadarCard } from '@/components/dashboard/AntiBurnsRadarCard';
import { CompassSummaryCard } from '@/components/dashboard/CompassSummaryCard';
import { CommandHub } from '@/components/dashboard/CommandHub';
import { ClientVerticals } from '@/components/dashboard/ClientVerticals';
import { RecentActivityFeed } from '@/components/dashboard/RecentActivityFeed';

export const metadata: Metadata = {
  title: 'Dashboard | ByeBut',
  description:
    'ByeBut Unified Platform Dashboard - Monitor devices, track carbon footprint, and manage your digital wellness',
};

// ISR: revalidate every 60 seconds (segment-level config, Next.js App Router)
export const revalidate = 60;

// Lazy-load WidgetGrid client component — no SSR needed for drag-and-drop grid
const WidgetGrid = dynamic(() =>
  import('@/components/dashboard/WidgetGrid').then((m) => ({
    default: m.WidgetGrid,
  }))
);

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DashboardStats {
  devices: {
    total: number;
    online: number;
  };
  screenTime: {
    todayMinutes: number;
    weeklyAverageMinutes: number;
  };
  carbon: {
    weekKg: number;
    monthKg: number;
  };
  ecoPoints: {
    balance: number;
    rank: number | null;
  };
}

// ---------------------------------------------------------------------------
// Data fetching (RSC, graceful fallback when API is unavailable)
// ---------------------------------------------------------------------------

async function getDashboardStats(): Promise<DashboardStats | null> {
  // Fetch live stats from Express backend — graceful null fallback when unavailable.
  // The UI already handles null with "Datos no disponibles" badges.
  //
  // Auth: reads the Supabase session server-side and forwards the access token
  // as Bearer. The Express route requires requireAuth; without a token it returns
  // 401 and we degrade gracefully.
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';

  try {
    // Read session from cookies (server-side) to get the access token
    const cookieStore = await cookies();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    let accessToken: string | undefined;

    if (supabaseUrl && supabaseKey) {
      const supabaseClient = createServerClient(supabaseUrl, supabaseKey, {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {},
        },
      });
      const { data: sessionData } = await supabaseClient.auth.getSession();
      accessToken = sessionData.session?.access_token;
    }

    if (!accessToken) return null;

    const res = await fetch(`${apiUrl}/api/v1/dashboard/stats`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    return res.json() as Promise<DashboardStats>;
  } catch {
    // Backend unavailable — graceful fallback
    return null;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatScreenTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// ---------------------------------------------------------------------------
// Stat Card
// ---------------------------------------------------------------------------

interface StatCardProps {
  icon: React.ReactNode;
  title: string;
  value: string;
  description: string;
  trend: string;
  unavailable?: boolean;
}

function StatCard({ icon, title, value, description, trend, unavailable = false }: StatCardProps) {
  return (
    <Card className="border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)] hover:border-[var(--bb-border-active,rgba(5,150,105,0.45))] transition-colors duration-[180ms] motion-reduce:transition-none">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-slate-300">{title}</CardTitle>
        <span className="text-[#0d9488]">{icon}</span>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-2">
          <p className="text-2xl font-bold text-white">{value}</p>
          {unavailable && (
            <span className="inline-flex items-center rounded-full border border-[var(--bb-border-subtle,#1F2937)] px-2 py-0.5 text-xs text-slate-500">
              Datos no disponibles
            </span>
          )}
        </div>
        <p className="text-xs text-slate-400 mt-1">{description}</p>
        {trend && <p className="text-xs font-medium text-[#059669] mt-1">{trend}</p>}
      </CardContent>
    </Card>
  );
}

function StatCardSkeleton() {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-5 w-5 rounded" />
      </CardHeader>
      <CardContent className="space-y-2">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-3 w-24" />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Stats grid (async RSC — suspendable)
// ---------------------------------------------------------------------------

async function StatsGrid() {
  const stats = await getDashboardStats();
  const unavailable = stats === null;

  const cards: StatCardProps[] = [
    {
      icon: <Smartphone className="h-4 w-4" />,
      title: 'Dispositivos',
      value: unavailable ? '—' : String(stats.devices.total),
      description: unavailable ? 'Registrados en tu cuenta' : `${stats.devices.online} en línea`,
      trend: unavailable ? '' : `${stats.devices.total} registrados`,
      unavailable,
    },
    {
      icon: <Clock className="h-4 w-4" />,
      title: 'Tiempo de pantalla',
      value: unavailable ? '—' : formatScreenTime(stats.screenTime.todayMinutes),
      description: 'Uso de hoy',
      trend: unavailable
        ? ''
        : `Promedio semanal: ${formatScreenTime(stats.screenTime.weeklyAverageMinutes)}`,
      unavailable,
    },
    {
      icon: <Leaf className="h-4 w-4" />,
      title: 'CO₂ ahorrado',
      value: unavailable ? '—' : `${stats.carbon.weekKg.toFixed(2)} kg`,
      description: 'Esta semana',
      trend: unavailable ? '' : `${stats.carbon.monthKg.toFixed(2)} kg este mes`,
      unavailable,
    },
    {
      icon: <Award className="h-4 w-4" />,
      title: 'Puntos ecológicos',
      value:
        unavailable || stats.ecoPoints.balance === null ? '—' : String(stats.ecoPoints.balance),
      description: 'Saldo actual',
      trend:
        unavailable || stats.ecoPoints.rank === null ? '' : `Posición: #${stats.ecoPoints.rank}`,
      unavailable,
    },
  ];

  const emptyDevices = !unavailable && stats.devices.total === 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <StatCard key={card.title} {...card} />
        ))}
      </div>
      {(unavailable || emptyDevices) && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-emerald-500/30 bg-zinc-900/70 px-5 py-4">
          <div className="text-sm text-zinc-300">
            <span className="font-semibold text-emerald-400">
              {unavailable
                ? 'Sin conexión con tus métricas'
                : 'Todavía no tenés dispositivos vinculados'}
            </span>{' '}
            —{' '}
            {unavailable
              ? 'Verificá tu sesión o vinculá un dispositivo para empezar a ver datos en tiempo real.'
              : 'Conectá tu primer equipo para medir tiempo de pantalla, reglas y ahorro de CO₂.'}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/dashboard/devices"
              className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors"
            >
              Vincular dispositivo
            </Link>
            <Link
              href="/onboarding/family"
              className="rounded-lg border border-zinc-700 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
            >
              Configurar reglas
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Quick actions
// ---------------------------------------------------------------------------

interface QuickAction {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  /** Apunta a /admin/internal/* — solo visible para admins internos. */
  internal?: boolean;
}

const QUICK_ACTIONS: QuickAction[] = [
  {
    href: '/dashboard/devices',
    label: 'Dispositivos',
    description: 'Agregar y gestionar tus equipos',
    icon: Smartphone,
    accent: 'text-emerald-400',
    internal: false,
  },
  {
    href: '/dashboard/carbon',
    label: 'Reporte de carbono',
    description: 'Tu huella y créditos CO₂',
    icon: Leaf,
    accent: 'text-green-400',
  },
  {
    href: '/dashboard/marketplace',
    label: 'Tienda de puntos',
    description: 'Canjeá puntos ecológicos',
    icon: Award,
    accent: 'text-amber-400',
  },
  {
    href: '/dashboard/wallet',
    label: 'Wallet',
    description: 'Cripto y balances',
    icon: Wallet,
    accent: 'text-yellow-400',
  },
  {
    href: '/dashboard/esg',
    label: 'ESG',
    description: 'Reportes y certificaciones',
    icon: ShieldCheck,
    accent: 'text-blue-400',
  },
  {
    href: '/dashboard/settings',
    label: 'Configuración',
    description: 'Preferencias de cuenta',
    icon: Settings,
    accent: 'text-slate-300',
    internal: false,
  },
];

function QuickActionsCard({ isAdmin }: { isAdmin: boolean }) {
  const actions = QUICK_ACTIONS.filter((a) => isAdmin || !a.internal);
  return (
    <Card className="border-white/[0.08] bg-[#151B2E] h-full">
      <CardHeader>
        <CardTitle className="text-white">Accesos directos</CardTitle>
        <CardDescription className="text-slate-400">Lo más usado, a un click</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2">
          {actions.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              className="group flex flex-col gap-1.5 rounded-lg border border-white/[0.08] bg-[#0F1422] p-3 hover:bg-white/[0.05] hover:border-emerald-500/30 transition-all duration-200"
            >
              <div className="flex items-center justify-between">
                <action.icon className={`h-4 w-4 ${action.accent}`} aria-hidden="true" />
                <span className="text-[10px] font-medium text-slate-600 group-hover:text-emerald-400 transition-colors">
                  Abrir →
                </span>
              </div>
              <span className="text-xs font-semibold text-white leading-tight">{action.label}</span>
              <span className="text-[10px] text-slate-500 leading-tight line-clamp-2">
                {action.description}
              </span>
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/**
 * Dashboard Overview Page (RSC)
 *
 * On first load at /dashboard, redirects the user to their account-type-specific
 * sub-dashboard based on user_metadata.account_type. If the type is unknown or
 * the user is unauthenticated (edge case — layout handles the full auth guard),
 * falls through to the generic dashboard.
 *
 * Data fetching via getDashboardStats() — graceful null fallback while
 * GET /api/v1/dashboard/stats is unavailable.
 */
export default async function DashboardPage() {
  // ── Smart routing by account type ────────────────────────────────────────
  // The layout already verified the session. We re-read the user here to
  // derive the account_type for routing without prop drilling through the layout.
  let userAccountType: string | undefined;
  let isInternalAdmin = false;
  try {
    const cookieStore = await cookies();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseKey) {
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

      if (user) {
        const accountType = resolveAccountType(user.user_metadata);
        userAccountType = accountType;
        const role = user.app_metadata?.role as string | undefined;
        isInternalAdmin = role === 'admin' || role === 'super_admin';
        const targetRoute = accountType ? ACCOUNT_TYPE_HOME[accountType] : undefined;

        if (targetRoute) {
          redirect(targetRoute);
        }
        // 'retail', 'casino' (Eco Timing), 'office', 'video-studio', or unknown types fall through to the generic dashboard below
      }
    }
  } catch {
    // Auth read failed — render generic dashboard, do not redirect
  }
  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Dashboard</h1>
          <p className="text-slate-400">Tu panel de bienestar digital</p>
        </div>
        <div className="flex gap-2">
          <a
            href="#widgets"
            className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-all duration-200 hover:scale-105 active:scale-95"
            style={{ backgroundColor: COLORS.primary }}
          >
            Widgets
          </a>
          {isInternalAdmin && (
            <Link
              href="/admin/internal/settings"
              className="px-4 py-2 border border-white/[0.08] bg-[#151B2E] rounded-lg text-sm font-medium text-slate-300 hover:bg-white/[0.05] transition-all duration-200 hover:scale-105 active:scale-95"
            >
              Configuración
            </Link>
          )}
        </div>
      </div>

      {/* Stats Cards */}
      <Suspense
        fallback={
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
        }
      >
        <StatsGrid />
      </Suspense>

      {/* Command Hub — herramientas personales */}
      <CommandHub />

      {/* Compass — vitrina interna del motor de navegación (solo admins) */}
      <CompassSummaryCard />

      {/* Verticales B2B — bloque separado, no mezclar con lo personal */}
      <ClientVerticals currentAccountType={userAccountType} />

      {/* Actividad + Accesos directos */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <RecentActivityFeed />
        </div>
        <QuickActionsCard isAdmin={isInternalAdmin} />
      </div>

      {/* Anti-Burns Cryptographic Radar & VAI Pillar — full width */}
      <AntiBurnsRadarCard />

      {/* Widget Grid — full width */}
      <section id="widgets" aria-label="Widgets del dashboard">
        <h2 className="text-lg font-semibold mb-3 text-white">Widgets</h2>
        <WidgetGrid
          initialWidgets={[
            {
              id: 'device-status-1',
              type: 'device_status',
              enabled: true,
              position: 0,
            },
            {
              id: 'screen-time-1',
              type: 'screen_time',
              enabled: true,
              position: 1,
            },
            {
              id: 'carbon-1',
              type: 'carbon_footprint',
              enabled: true,
              position: 2,
            },
          ]}
        />
      </section>
    </div>
  );
}
