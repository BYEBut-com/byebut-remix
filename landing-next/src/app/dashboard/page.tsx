import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerClient } from '@supabase/ssr';
import { Smartphone, Clock, Leaf, Award, Activity, Monitor, Tv, Sparkles } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { RiskDisclaimer } from '@/components/sections/RiskDisclaimer';
import { COLORS } from '@/lib/design-system-v2';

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

// Lazy-load InnovationHubPanel - center of the new dashboard experience
const InnovationHubPanel = dynamic(() =>
  import('@/components/dashboard/InnovationHubPanel').then((m) => ({
    default: m.InnovationHubPanel,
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

interface ActivityRow {
  id: string;
  icon: React.ReactNode;
  text: string;
  timestamp: string;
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
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';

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
    <Card className="border-gray-200 hover:border-emerald-500/30 transition-colors">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-slate-900">{title}</CardTitle>
        <span className="text-slate-600">{icon}</span>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-2">
          <p className="text-2xl font-bold text-slate-900">{value}</p>
          {unavailable && (
            <span className="inline-flex items-center rounded-full border border-gray-200 px-2 py-0.5 text-xs text-slate-500">
              Datos no disponibles
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500 mt-1">{description}</p>
        <p className="text-xs font-medium text-emerald-600 mt-1">{trend}</p>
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
      title: 'Devices',
      value: unavailable ? '—' : String(stats.devices.total),
      description: unavailable ? 'Registered devices' : `${stats.devices.online} online`,
      trend: unavailable ? '' : `${stats.devices.total} registered`,
      unavailable,
    },
    {
      icon: <Clock className="h-4 w-4" />,
      title: 'Screen Time',
      value: unavailable ? '—' : formatScreenTime(stats.screenTime.todayMinutes),
      description: "Today's usage",
      trend: unavailable
        ? ''
        : `Weekly avg: ${formatScreenTime(stats.screenTime.weeklyAverageMinutes)}`,
      unavailable,
    },
    {
      icon: <Leaf className="h-4 w-4" />,
      title: 'CO₂ Saved',
      value: unavailable ? '—' : `${stats.carbon.weekKg.toFixed(2)} kg`,
      description: 'This week',
      trend: unavailable ? '' : `${stats.carbon.monthKg.toFixed(2)} kg this month`,
      unavailable,
    },
    {
      icon: <Award className="h-4 w-4" />,
      title: 'Eco Points',
      value: unavailable ? '—' : String(stats.ecoPoints.balance),
      description: 'Current balance',
      trend:
        unavailable || stats.ecoPoints.rank === null ? 'Rank: —' : `Rank: #${stats.ecoPoints.rank}`,
      unavailable,
    },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <StatCard key={card.title} {...card} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Recent Activity section
// ---------------------------------------------------------------------------

// Placeholder rows shown when no real data is available yet.
// Real-time updates coming in task 2.18-2.20.
const PLACEHOLDER_ACTIVITY: ActivityRow[] = [
  {
    id: 'act-1',
    icon: <Monitor className="h-4 w-4 text-blue-500" />,
    text: 'Device "Laptop" came online',
    timestamp: 'Just now',
  },
  {
    id: 'act-2',
    icon: <Leaf className="h-4 w-4 text-green-500" />,
    text: '0.12 kg CO₂ saved — screen off activity',
    timestamp: '5 min ago',
  },
  {
    id: 'act-3',
    icon: <Tv className="h-4 w-4 text-purple-500" />,
    text: 'Device "Smart TV" heartbeat received',
    timestamp: '12 min ago',
  },
];

function ActivityRowItem({ row }: { row: ActivityRow }) {
  return (
    <div className="flex items-start gap-3 rounded-md border px-4 py-3">
      <span className="mt-0.5 shrink-0">{row.icon}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm leading-snug truncate">{row.text}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{row.timestamp}</p>
      </div>
    </div>
  );
}

function ActivityRowSkeleton() {
  return (
    <div className="flex items-start gap-3 rounded-md border px-4 py-3">
      <Skeleton className="mt-0.5 h-4 w-4 shrink-0 rounded" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-3 w-1/4" />
      </div>
    </div>
  );
}

function RecentActivitySection() {
  return (
    <Card className="border-gray-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-900">
          <Activity className="h-5 w-5 text-emerald-600" />
          Actividad Reciente
        </CardTitle>
        <CardDescription className="text-slate-500">
          Últimos eventos de dispositivos y acciones ecológicas
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {PLACEHOLDER_ACTIVITY.map((row) => (
          <ActivityRowItem key={row.id} row={row} />
        ))}
      </CardContent>
    </Card>
  );
}

function RecentActivitySkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-4 w-64 mt-1" />
      </CardHeader>
      <CardContent className="space-y-2">
        <ActivityRowSkeleton />
        <ActivityRowSkeleton />
        <ActivityRowSkeleton />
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
        // Mapping: account_type → dedicated sub-dashboard route
        const accountTypeRoutes: Record<string, string> = {
          family: '/dashboard/family',
          enterprise: '/dashboard/enterprise',
          school: '/dashboard/school',
          government: '/dashboard/government',
          healthcare: '/dashboard/healthcare',
        };

        const accountType = user.user_metadata?.account_type as string | undefined;
        const targetRoute = accountType ? accountTypeRoutes[accountType] : undefined;

        if (targetRoute) {
          redirect(targetRoute);
        }
        // 'retail', 'casino', or unknown types fall through to the generic dashboard below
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
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-slate-600">Bienvenido a tu dashboard de bienestar digital</p>
        </div>
        <div className="flex gap-2">
          <button
            className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-colors"
            style={{ backgroundColor: COLORS.primary }}
          >
            Add Widget
          </button>
          <button className="px-4 py-2 border border-gray-200 rounded-lg text-sm font-medium text-slate-900 hover:bg-gray-50 transition-colors">
            Settings
          </button>
        </div>
      </div>

      {/* Risk Disclaimer - Compliance */}
      <RiskDisclaimer compact />

      {/* Innovation Hub - Centerpiece of the new dashboard experience */}
      <section className="bg-gradient-to-r from-purple-500/5 to-blue-500/5 border border-purple-500/20 rounded-xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <Sparkles className="h-6 w-6 text-purple-500" />
          <div>
            <h2 className="text-xl font-bold">Innovation Hub</h2>
            <p className="text-sm text-muted-foreground">
              6 motores de innovación orquestados con recomendaciones predictivas
            </p>
          </div>
        </div>
        <Suspense
          fallback={
            <div className="p-8 flex items-center justify-center">
              <div className="text-center">
                <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">Cargando Innovation Hub...</p>
              </div>
            </div>
          }
        >
          <InnovationHubPanel autoRun={false} />
        </Suspense>
      </section>

      {/* Stats Cards - Vertical Layout */}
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

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Activity - Takes 2 columns */}
        <div className="lg:col-span-2">
          <Suspense fallback={<RecentActivitySkeleton />}>
            <RecentActivitySection />
          </Suspense>
        </div>

        {/* Quick Actions - Takes 1 column */}
        <div className="space-y-6">
          <Card className="border-gray-200">
            <CardHeader>
              <CardTitle className="text-slate-900">Acciones Rápidas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <button className="w-full flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:bg-gray-50 hover:border-emerald-500/30 transition-colors text-left">
                <Smartphone className="h-5 w-5 text-emerald-600" />
                <span className="font-medium text-slate-900">Agregar Dispositivo</span>
              </button>
              <button className="w-full flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:bg-gray-50 hover:border-emerald-500/30 transition-colors text-left">
                <Leaf className="h-5 w-5 text-emerald-500" />
                <span className="font-medium text-slate-900">Ver Reporte de Carbono</span>
              </button>
              <button className="w-full flex items-center gap-3 p-3 rounded-lg border border-gray-200 hover:bg-gray-50 hover:border-amber-500/30 transition-colors text-left">
                <Award className="h-5 w-5 text-amber-500" />
                <span className="font-medium text-slate-900">Tienda de Puntos Ecológicos</span>
              </button>
            </CardContent>
          </Card>

          {/* Widget Grid - Compact */}
          <section aria-label="Dashboard widgets">
            <h2 className="text-lg font-semibold mb-3 text-slate-900">Widgets</h2>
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
      </div>
    </div>
  );
}
