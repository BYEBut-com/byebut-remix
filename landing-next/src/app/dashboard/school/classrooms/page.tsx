'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Users, Monitor, Wifi, Building2, RefreshCw, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui';
import { Badge } from '@/components/ui/badge';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';

interface SchoolClassroom {
  id: string;
  name: string;
  teacherName?: string;
  activeSession?: boolean;
  sessionStartedAt?: string | null;
  devicesOnline?: number;
  devicesTotal?: number;
}

interface SchoolDashboardData {
  institution: { id: string; name: string };
  classrooms: SchoolClassroom[];
  weeklyReport: { totalSessions: number; totalMinutes: number; totalDevices: number };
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

export default function SchoolClassroomsPage() {
  const [state, setState] = useState<LoadState>('loading');
  const [dashboard, setDashboard] = useState<SchoolDashboardData | null>(null);

  const load = useCallback(async () => {
    setState('loading');
    const mine = await fetchJson<{ institutions?: { id: string }[] }>(
      '/api/v1/schools/institutions/mine'
    );
    const institutionId = mine?.institutions?.[0]?.id;
    if (!institutionId) {
      setDashboard(null);
      setState('no-institution');
      return;
    }
    const dash = await fetchJson<SchoolDashboardData>(
      `/api/v1/schools/institutions/${institutionId}/dashboard`
    );
    setDashboard(dash);
    setState(dash ? 'ready' : 'error');
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (state === 'loading') {
    return (
      <div className="space-y-6">
        <LoadingSkeleton cardsCount={3} hasHero={false} hasCharts={false} />
      </div>
    );
  }

  if (state === 'no-institution') {
    return (
      <div className="p-8 rounded-3xl bg-slate-900/60 border border-slate-800 text-center space-y-3">
        <Building2 className="w-10 h-10 text-cyan-400 mx-auto" />
        <h2 className="text-lg font-semibold text-white">Vinculá tu institución primero</h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Las aulas se crean dentro de una institución educativa configurada.
        </p>
        <Link
          href="/onboarding/school"
          className="inline-block px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-sm font-semibold hover:bg-cyan-400 transition-colors"
        >
          Configurar institución
        </Link>
      </div>
    );
  }

  if (state === 'error' || !dashboard) {
    return (
      <div className="p-8 rounded-3xl bg-slate-900/60 border border-amber-500/30 text-center space-y-3">
        <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
        <h2 className="text-lg font-semibold text-white">No se pudieron cargar las aulas</h2>
        <p className="text-sm text-slate-400">
          Verificá tu conexión e intentá de nuevo en unos segundos.
        </p>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-sm font-semibold hover:bg-cyan-400 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          Reintentar
        </button>
      </div>
    );
  }

  const classrooms = dashboard.classrooms;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">Aulas</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Escuelas
            </span>
          </div>
          <p className="text-slate-400">
            {dashboard.institution.name} — aulas, docentes y dispositivos
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
          Actualizar
        </Button>
      </div>

      {classrooms.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No hay aulas creadas todavía.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {classrooms.map((classroom) => (
            <Card key={classroom.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
                  {classroom.name}
                </CardTitle>
                <CardDescription>{classroom.teacherName || 'Sin docente asignado'}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <Badge variant={classroom.activeSession ? 'default' : 'secondary'}>
                    {classroom.activeSession ? 'Clase en curso' : 'Sin sesión activa'}
                  </Badge>
                  {classroom.activeSession && <Wifi className="h-4 w-4 text-emerald-500" />}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-lg bg-secondary p-3 text-center">
                    <div className="text-2xl font-bold flex items-center justify-center gap-1">
                      <Monitor className="h-4 w-4" aria-hidden />
                      {classroom.devicesOnline ?? 0}
                    </div>
                    <div className="text-xs text-muted-foreground">En línea</div>
                  </div>
                  <div className="rounded-lg bg-secondary p-3 text-center">
                    <div className="text-2xl font-bold flex items-center justify-center gap-1">
                      <Users className="h-4 w-4" aria-hidden />
                      {classroom.devicesTotal ?? 0}
                    </div>
                    <div className="text-xs text-muted-foreground">Dispositivos</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
