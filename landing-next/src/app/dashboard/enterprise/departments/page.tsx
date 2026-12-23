'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';
import Link from 'next/link';
import { Network, Building2, RefreshCw, ArrowRight, Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui/input';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';

interface Organization {
  id: string;
  name?: string;
  [key: string]: unknown;
}

interface Department {
  id: string;
  name: string;
  description: string | null;
  employee_count: number;
}

type LoadState = 'loading' | 'ready' | 'no-org' | 'error';

export default function EnterpriseDepartmentsPage() {
  const [state, setState] = useState<LoadState>('loading');
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const org = organizations[0];

  const loadDepartments = useCallback(async (orgId: string) => {
    setDepartmentsLoading(true);
    try {
      const res = await authenticatedFetch(
        buildApiUrl(`/api/v1/organizations/${orgId}/departments`),
        {
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10000),
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setDepartments(Array.isArray(json?.data) ? json.data : []);
    } catch {
      setActionError('No se pudieron cargar los departamentos.');
    } finally {
      setDepartmentsLoading(false);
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
        void loadDepartments(list[0].id);
      } else {
        setState('no-org');
      }
    } catch {
      setState('error');
    }
  }, [loadDepartments]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org || !form.name.trim()) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const res = await authenticatedFetch(
        buildApiUrl(`/api/v1/organizations/${org.id}/departments`),
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.name.trim(),
            description: form.description.trim() || undefined,
          }),
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setForm({ name: '', description: '' });
      void loadDepartments(org.id);
    } catch {
      setActionError('No se pudo crear el departamento.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (deptId: string) => {
    if (!org) return;
    setActionError(null);
    try {
      const res = await authenticatedFetch(
        buildApiUrl(`/api/v1/organizations/${org.id}/departments/${deptId}`),
        {
          method: 'DELETE',
          credentials: 'include',
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      void loadDepartments(org.id);
    } catch {
      setActionError('No se pudo eliminar el departamento.');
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
            <h1 className="text-3xl font-bold tracking-tight text-white">Departamentos</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Enterprise
            </span>
          </div>
          <p className="text-slate-400">Estructura organizacional y headcount por equipo</p>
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
              Los departamentos y su headcount se habilitan por organización.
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
                <Network className="h-5 w-5 text-primary" aria-hidden />
                {org.name ?? 'Organización'} — estructura
              </CardTitle>
              <CardDescription>
                {departments.length} {departments.length === 1 ? 'departamento' : 'departamentos'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Input
                  placeholder="Nombre del departamento"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
                <Input
                  placeholder="Descripción (opcional)"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
                <Button type="submit" disabled={submitting || !form.name.trim()}>
                  <Plus className="mr-2 h-4 w-4" aria-hidden />
                  {submitting ? 'Creando…' : 'Crear'}
                </Button>
              </form>
              {actionError && <p className="mt-3 text-xs text-amber-300">{actionError}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              {departmentsLoading ? (
                <LoadingSkeleton cardsCount={2} hasHero={false} hasCharts={false} />
              ) : departments.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Todavía no hay departamentos. Creá el primero arriba.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {departments.map((dept) => (
                    <div
                      key={dept.id}
                      className="p-4 rounded-xl border border-border flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-semibold text-sm">{dept.name}</h3>
                          {dept.description && (
                            <p className="text-xs text-muted-foreground mt-1">{dept.description}</p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDelete(dept.id)}
                          aria-label={`Eliminar ${dept.name}`}
                        >
                          <Trash2 className="h-4 w-4 text-red-400" />
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {dept.employee_count} {dept.employee_count === 1 ? 'empleado' : 'empleados'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
