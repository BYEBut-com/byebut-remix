'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  BookOpen,
  Monitor,
  RefreshCw,
  GraduationCap,
  Clock,
  Wifi,
  Building2,
} from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';
import { DashboardAvatar } from '@/components/avatar3d/DashboardAvatar';

interface SchoolInstitution {
  id: string;
  name: string;
  country?: string;
  student_count?: number;
  plan?: string;
}

interface SchoolClassroom {
  id: string;
  name: string;
  teacherName?: string;
  activeSession?: boolean;
  sessionStartedAt?: string | null;
  devicesOnline?: number;
  devicesTotal?: number;
}

interface SchoolWeeklyReport {
  totalSessions: number;
  totalMinutes: number;
  totalDevices: number;
  period?: { from: string; to: string };
}

interface SchoolDashboardData {
  institution: {
    id: string;
    name: string;
    studentCount?: number;
    country?: string;
    plan?: string;
  };
  classrooms: SchoolClassroom[];
  weeklyReport: SchoolWeeklyReport;
  pendingAlerts: number;
}

type LoadState = 'loading' | 'ready' | 'no-institution' | 'error';

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default function SchoolDashboard() {
  const [state, setState] = useState<LoadState>('loading');
  const [institution, setInstitution] = useState<SchoolInstitution | null>(null);
  const [dashboard, setDashboard] = useState<SchoolDashboardData | null>(null);

  const load = useCallback(async () => {
    setState('loading');
    const mine = await fetchJson<{ institutions?: SchoolInstitution[] }>(
      '/api/v1/schools/institutions/mine'
    );
    const first = mine?.institutions?.[0] ?? null;
    if (!first) {
      setInstitution(null);
      setDashboard(null);
      setState('no-institution');
      return;
    }
    const dash = await fetchJson<SchoolDashboardData>(
      `/api/v1/schools/institutions/${first.id}/dashboard`
    );
    setInstitution(first);
    setDashboard(dash);
    setState(dash ? 'ready' : 'error');
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (state === 'loading') {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <LoadingSkeleton cardsCount={4} hasHero={true} hasCharts={false} />
      </div>
    );
  }

  const activeClassrooms = dashboard?.classrooms.filter((c) => c.activeSession).length ?? 0;

  return (
    <div className="space-y-8 pb-16">
      {/* ── Header ────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">
              {institution?.name ?? 'Dashboard Educativo'}
            </h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Escuelas
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            {institution
              ? `${institution.student_count ?? '—'} estudiantes · ${institution.country ?? ''} · plan ${institution.plan ?? '—'}`
              : 'Gestión de dispositivos en aula, atención estudiantil y ahorro en campus'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/carbon/activities"
            className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm font-semibold hover:bg-emerald-500/20 transition-colors"
          >
            Huella de carbono
          </Link>
          <button
            onClick={() => void load()}
            className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
            title="Refrescar métricas escolares"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {state === 'no-institution' && (
        <div className="p-8 rounded-3xl bg-slate-900/60 border border-slate-800 text-center space-y-3">
          <Building2 className="w-10 h-10 text-cyan-400 mx-auto" />
          <h2 className="text-lg font-semibold text-white">Tu institución aún no está vinculada</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Configurá tu escuela para ver aulas, sesiones de clase, dispositivos y reportes
            semanales en tiempo real.
          </p>
          <Link
            href="/onboarding/school"
            className="inline-block px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-sm font-semibold hover:bg-cyan-400 transition-colors"
          >
            Configurar institución
          </Link>
        </div>
      )}

      {state === 'error' && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          No se pudo cargar el dashboard de la institución. Verificá tu conexión e intentá de nuevo.
        </div>
      )}

      {state === 'ready' && dashboard && (
        <>
          {/* ── Metrics Grid ──────────────────────────────────── */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <MetricCard
              title="Sesiones esta semana"
              value={dashboard.weeklyReport.totalSessions}
              icon={BookOpen}
              status={dashboard.weeklyReport.totalSessions > 0 ? 'healthy' : 'neutral'}
              subtitle="Clases registradas en 7 días"
            />

            <MetricCard
              title="Minutos de clase"
              value={Math.round(dashboard.weeklyReport.totalMinutes / 60)}
              unit="hs"
              icon={Clock}
              status="neutral"
              subtitle={`${dashboard.weeklyReport.totalMinutes} min totales`}
            />

            <MetricCard
              title="Dispositivos"
              value={dashboard.weeklyReport.totalDevices}
              icon={Monitor}
              status={dashboard.weeklyReport.totalDevices > 0 ? 'healthy' : 'neutral'}
              subtitle="Registrados en aulas"
            />

            <MetricCard
              title="Aulas activas"
              value={activeClassrooms}
              unit={`/ ${dashboard.classrooms.length}`}
              icon={GraduationCap}
              status={activeClassrooms > 0 ? 'healthy' : 'neutral'}
              subtitle="Con sesión en curso"
            />
          </div>

          {/* ── Classrooms ────────────────────────────────────── */}
          <div className="p-6 rounded-3xl bg-slate-900/60 border border-slate-800">
            <div className="flex items-center gap-2.5 mb-5">
              <div className="p-2 bg-cyan-500/10 rounded-xl text-cyan-400">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">Aulas</h2>
                <p className="text-xs text-slate-400">Sesiones activas y dispositivos por aula</p>
              </div>
            </div>

            {dashboard.classrooms.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">
                Todavía no hay aulas creadas.{' '}
                <Link href="/dashboard/school/classrooms" className="text-cyan-400 hover:underline">
                  Crear la primera →
                </Link>
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {dashboard.classrooms.map((classroom) => (
                  <div
                    key={classroom.id}
                    className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white truncate">
                        {classroom.name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded uppercase ${
                          classroom.activeSession
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {classroom.activeSession && <Wifi className="w-3 h-3" />}
                        {classroom.activeSession ? 'en clase' : 'sin sesión'}
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs text-slate-400">
                      <div className="flex justify-between">
                        <span>Docente:</span>
                        <span className="text-slate-200 font-medium">
                          {classroom.teacherName || 'Sin asignar'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Dispositivos:</span>
                        <span className="text-slate-200 font-medium">
                          {classroom.devicesOnline ?? 0} / {classroom.devicesTotal ?? 0} en línea
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <DashboardAvatar vertical="school" />
    </div>
  );
}
