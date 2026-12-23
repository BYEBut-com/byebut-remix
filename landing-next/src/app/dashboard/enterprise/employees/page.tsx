'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';
import Link from 'next/link';
import { Users, Building2, RefreshCw, ArrowRight, UserPlus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';

interface Organization {
  id: string;
  name?: string;
  [key: string]: unknown;
}

interface Employee {
  id: string;
  full_name: string;
  email: string | null;
  job_title: string | null;
  status: 'active' | 'inactive' | 'invited';
  department_name?: string | null;
  hired_at?: string | null;
}

type LoadState = 'loading' | 'ready' | 'no-org' | 'error';

const STATUS_VARIANT: Record<Employee['status'], 'default' | 'secondary' | 'outline'> = {
  active: 'default',
  inactive: 'secondary',
  invited: 'outline',
};

export default function EnterpriseEmployeesPage() {
  const [state, setState] = useState<LoadState>('loading');
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [form, setForm] = useState({ full_name: '', email: '', job_title: '' });
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const org = organizations[0];

  const loadEmployees = useCallback(async (orgId: string) => {
    setEmployeesLoading(true);
    try {
      const res = await authenticatedFetch(
        buildApiUrl(`/api/v1/organizations/${orgId}/employees`),
        {
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10000),
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setEmployees(Array.isArray(json?.data) ? json.data : []);
    } catch {
      setActionError('No se pudo cargar el padrón de empleados.');
    } finally {
      setEmployeesLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const res = await authenticatedFetch(buildApiUrl('/api/v1/organizations'), {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        setState('error');
        return;
      }
      const json = await res.json();
      const list: Organization[] = Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json?.organizations)
          ? json.organizations
          : [];
      setOrganizations(list);
      if (list.length > 0) {
        setState('ready');
        void loadEmployees(list[0].id);
      } else {
        setState('no-org');
      }
    } catch {
      setState('error');
    }
  }, [loadEmployees]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org || !form.full_name.trim()) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const res = await authenticatedFetch(
        buildApiUrl(`/api/v1/organizations/${org.id}/employees`),
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: form.full_name.trim(),
            email: form.email.trim() || undefined,
            job_title: form.job_title.trim() || undefined,
          }),
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setForm({ full_name: '', email: '', job_title: '' });
      void loadEmployees(org.id);
    } catch {
      setActionError('No se pudo agregar el empleado.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (employeeId: string) => {
    if (!org) return;
    setActionError(null);
    try {
      const res = await authenticatedFetch(
        buildApiUrl(`/api/v1/organizations/${org.id}/employees/${employeeId}`),
        {
          method: 'DELETE',
          credentials: 'include',
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      void loadEmployees(org.id);
    } catch {
      setActionError('No se pudo eliminar el empleado.');
    }
  };

  if (state === 'loading') {
    return (
      <div className="space-y-6">
        <LoadingSkeleton cardsCount={3} hasHero={false} hasCharts={false} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">Empleados</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Enterprise
            </span>
          </div>
          <p className="text-slate-400">Bienestar, dispositivos y productividad por organización</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
          Actualizar
        </Button>
      </div>

      {state === 'error' && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          No se pudo verificar tu organización. Intentá de nuevo.
        </div>
      )}

      {state === 'no-org' && (
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <Building2 className="w-10 h-10 text-cyan-400 mx-auto" />
            <h2 className="text-lg font-semibold">Vinculá tu organización</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              El padrón de empleados y sus métricas de bienestar se habilitan por organización.
            </p>
            <Link
              href="/onboarding/enterprise"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-sm font-semibold hover:bg-cyan-400 transition-colors"
            >
              Configurar organización
              <ArrowRight className="w-4 h-4" />
            </Link>
          </CardContent>
        </Card>
      )}

      {state === 'ready' && org && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" aria-hidden />
                {org.name ?? 'Organización'} — padrón
              </CardTitle>
              <CardDescription>
                {employees.length} {employees.length === 1 ? 'empleado' : 'empleados'} registrados
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <Input
                  placeholder="Nombre completo"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  required
                />
                <Input
                  placeholder="Email (opcional)"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
                <Input
                  placeholder="Puesto"
                  value={form.job_title}
                  onChange={(e) => setForm({ ...form, job_title: e.target.value })}
                />
                <Button type="submit" disabled={submitting || !form.full_name.trim()}>
                  <UserPlus className="mr-2 h-4 w-4" aria-hidden />
                  {submitting ? 'Agregando…' : 'Agregar'}
                </Button>
              </form>
              {actionError && <p className="mt-3 text-xs text-amber-300">{actionError}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              {employeesLoading ? (
                <LoadingSkeleton cardsCount={2} hasHero={false} hasCharts={false} />
              ) : employees.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Todavía no hay empleados cargados. Agregá el primero arriba.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-muted-foreground">
                        <th className="py-2 pr-4 font-medium">Nombre</th>
                        <th className="py-2 pr-4 font-medium">Email</th>
                        <th className="py-2 pr-4 font-medium">Puesto</th>
                        <th className="py-2 pr-4 font-medium">Departamento</th>
                        <th className="py-2 pr-4 font-medium">Estado</th>
                        <th className="py-2 font-medium" />
                      </tr>
                    </thead>
                    <tbody>
                      {employees.map((emp) => (
                        <tr key={emp.id} className="border-b border-border/50 last:border-0">
                          <td className="py-2.5 pr-4 font-medium">{emp.full_name}</td>
                          <td className="py-2.5 pr-4 text-muted-foreground">{emp.email ?? '—'}</td>
                          <td className="py-2.5 pr-4 text-muted-foreground">
                            {emp.job_title ?? '—'}
                          </td>
                          <td className="py-2.5 pr-4 text-muted-foreground">
                            {emp.department_name ?? '—'}
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge variant={STATUS_VARIANT[emp.status]}>{emp.status}</Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleDelete(emp.id)}
                              aria-label={`Eliminar a ${emp.full_name}`}
                            >
                              <Trash2 className="h-4 w-4 text-red-400" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
