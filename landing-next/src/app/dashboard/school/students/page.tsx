'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, Laptop, BookOpen, Building2, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui';
import { Badge } from '@/components/ui/badge';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';

interface ClassroomRef {
  id: string;
  name: string;
  teacherName?: string;
}

interface ClassroomDevice {
  id: string;
  student_name?: string | null;
  device_name?: string | null;
  platform?: string | null;
  status?: string | null;
  last_seen?: string | null;
  [key: string]: unknown;
}

interface StudentRow {
  key: string;
  studentName: string;
  classroomName: string;
  deviceName: string;
  platform: string;
  status: string;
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

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function SchoolStudentsPage() {
  const [state, setState] = useState<LoadState>('loading');
  const [institutionName, setInstitutionName] = useState('');
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [classroomCount, setClassroomCount] = useState(0);

  const load = useCallback(async () => {
    setState('loading');
    const mine = await fetchJson<{ institutions?: { id: string; name: string }[] }>(
      '/api/v1/schools/institutions/mine'
    );
    const institution = mine?.institutions?.[0];
    if (!institution) {
      setRows([]);
      setState('no-institution');
      return;
    }
    setInstitutionName(institution.name);

    const dash = await fetchJson<{
      classrooms?: ClassroomRef[];
    }>(`/api/v1/schools/institutions/${institution.id}/dashboard`);
    const classrooms = dash?.classrooms ?? [];
    setClassroomCount(classrooms.length);

    const deviceLists = await Promise.all(
      classrooms
        .slice(0, 12)
        .map((c) =>
          fetchJson<{ devices?: ClassroomDevice[] }>(`/api/v1/schools/classrooms/${c.id}/devices`)
        )
    );

    const flat: StudentRow[] = [];
    deviceLists.forEach((res, idx) => {
      const classroom = classrooms[idx];
      for (const device of res?.devices ?? []) {
        flat.push({
          key: `${classroom.id}-${device.id}`,
          studentName: device.student_name?.trim() || 'Sin nombre',
          classroomName: classroom.name,
          deviceName: device.device_name || device.id,
          platform: device.platform || '—',
          status: device.status || 'unknown',
        });
      }
    });

    setRows(flat);
    setState('ready');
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
          El padrón de estudiantes se alimenta de los dispositivos registrados en las aulas.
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

  const uniqueStudents = new Set(rows.map((r) => r.studentName)).size;
  const onlineDevices = rows.filter((r) => r.status === 'online').length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">Estudiantes</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Escuelas
            </span>
          </div>
          <p className="text-slate-400">
            {institutionName} — dispositivos de alumnos registrados en aulas
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
          Actualizar
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Estudiantes detectados</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" aria-hidden />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{uniqueStudents}</div>
            <p className="text-xs text-muted-foreground">Con dispositivo registrado</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Dispositivos</CardTitle>
            <Laptop className="h-4 w-4 text-muted-foreground" aria-hidden />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{rows.length}</div>
            <p className="text-xs text-muted-foreground">{onlineDevices} en línea</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Aulas</CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" aria-hidden />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{classroomCount}</div>
            <p className="text-xs text-muted-foreground">Con dispositivos registrados</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dispositivos por estudiante</CardTitle>
          <CardDescription>
            Cada fila es un dispositivo registrado en un aula, identificado por el nombre del
            estudiante
          </CardDescription>
        </CardHeader>
        <CardContent>
          {state === 'error' ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-amber-400">No se pudieron cargar los dispositivos.</p>
              <button
                onClick={() => void load()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reintentar
              </button>
            </div>
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No hay dispositivos registrados todavía. Los alumnos aparecen acá cuando se vincula su
              dispositivo desde el aula.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-3 pr-4 font-medium">Estudiante</th>
                    <th className="pb-3 pr-4 font-medium">Aula</th>
                    <th className="pb-3 pr-4 font-medium">Dispositivo</th>
                    <th className="pb-3 pr-4 font-medium">Plataforma</th>
                    <th className="pb-3 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.key} className="border-b last:border-0">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                            {initials(row.studentName)}
                          </span>
                          <span className="font-medium">{row.studentName}</span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground">{row.classroomName}</td>
                      <td className="py-3 pr-4">{row.deviceName}</td>
                      <td className="py-3 pr-4 capitalize">{row.platform}</td>
                      <td className="py-3">
                        <Badge variant={row.status === 'online' ? 'default' : 'secondary'}>
                          {row.status === 'online' ? 'En línea' : row.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {state === 'ready' && classroomCount > 12 && (
            <p className="mt-3 text-xs text-muted-foreground">
              Mostrando dispositivos de las primeras 12 aulas de {classroomCount}.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
