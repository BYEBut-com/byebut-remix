'use client';

import { useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import {
  Store,
  Landmark,
  HeartPulse,
  DollarSign,
  Users,
  Package,
  CalendarClock,
  PiggyBank,
  Activity,
  TrendingUp,
} from 'lucide-react';

type Vertical = 'retail' | 'government' | 'healthcare';

const META: Record<Vertical, { title: string; subtitle: string; icon: any }> = {
  retail: {
    title: 'Punto de venta',
    subtitle: 'Tiendas, ventas y ticket promedio — datos reales',
    icon: Store,
  },
  government: {
    title: 'Programas públicos',
    subtitle: 'Presupuesto asignado vs ejecutado — datos reales',
    icon: Landmark,
  },
  healthcare: {
    title: 'Servicio de salud',
    subtitle: 'Pacientes, turnos y profesionales — datos reales',
    icon: HeartPulse,
  },
};

function fmtMoney(n: number) {
  return n.toLocaleString('es-UY', {
    style: 'currency',
    currency: 'UYU',
    maximumFractionDigits: 0,
  });
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('es-UY', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function VerticalSpecificsPanel({
  vertical,
  organizationId,
}: {
  vertical: Vertical;
  organizationId?: string;
}) {
  const [data, setData] = useState<any>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'empty' | 'error'>('loading');
  const [refreshKey, setRefreshKey] = useState(0);
  const [storeName, setStoreName] = useState('');
  const [storeCity, setStoreCity] = useState('');
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const meta = META[vertical];
  const Icon = meta.icon;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const qs = organizationId
          ? `?organization_id=${encodeURIComponent(organizationId)}`
          : '';
        const res = await authenticatedFetch(`/api/v1/${vertical}/specifics${qs}`);
        const json = await res.json();
        if (cancelled) return;
        setData(json);
        setState(json?.available ? 'ok' : 'empty');
      } catch {
        if (!cancelled) setState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vertical, organizationId, refreshKey]);

  async function handleCreateStore(e: React.FormEvent) {
    e.preventDefault();
    if (!storeName.trim()) return;
    setSaving(true);
    setFormMsg(null);
    try {
      const res = await authenticatedFetch('/api/v1/retail/specifics/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: storeName.trim(),
          city: storeCity.trim() || undefined,
          organization_id: organizationId || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormMsg(json?.error || 'No se pudo crear la tienda');
      } else {
        setStoreName('');
        setStoreCity('');
        setFormMsg('Tienda creada');
        setRefreshKey((k) => k + 1);
      }
    } catch {
      setFormMsg('Error de red al crear la tienda');
    } finally {
      setSaving(false);
    }
  }

  if (state === 'loading') {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#151B2E] p-6">
        <div className="h-5 w-48 animate-pulse rounded bg-white/10" />
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      </div>
    );
  }

  if (state !== 'ok' || !data) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#151B2E] p-6 text-center">
        <p className="text-sm text-slate-400">
          {data?.reason ??
            'Los datos específicos de este vertical se habilitan con una organización configurada.'}
        </p>
      </div>
    );
  }

  const s = data.summary ?? {};

  const cards: { icon: any; label: string; value: string; sub?: string; accent: string }[] = [];

  if (vertical === 'retail') {
    cards.push(
      {
        icon: Store,
        label: 'Tiendas',
        value: `${s.storesActive ?? 0}/${s.storesTotal ?? 0}`,
        sub: 'activas',
        accent: 'text-cyan-400',
      },
      {
        icon: DollarSign,
        label: 'Facturación 30d',
        value: fmtMoney(s.revenue30d ?? 0),
        sub: `${s.sales30d ?? 0} ventas`,
        accent: 'text-lime-400',
      },
      {
        icon: Package,
        label: 'Unidades 30d',
        value: String(s.units30d ?? 0),
        sub: 'items vendidos',
        accent: 'text-violet-400',
      },
      {
        icon: TrendingUp,
        label: 'Ticket promedio',
        value: fmtMoney(s.avgTicket ?? 0),
        accent: 'text-amber-400',
      }
    );
  } else if (vertical === 'government') {
    cards.push(
      {
        icon: Landmark,
        label: 'Programas',
        value: `${s.programsActive ?? 0}/${s.programsTotal ?? 0}`,
        sub: 'activos',
        accent: 'text-cyan-400',
      },
      {
        icon: PiggyBank,
        label: 'Presupuesto asignado',
        value: fmtMoney(s.budgetAllocated ?? 0),
        accent: 'text-violet-400',
      },
      {
        icon: DollarSign,
        label: 'Ejecutado',
        value: fmtMoney(s.budgetSpent ?? 0),
        sub: `${s.budgetExecutionPct ?? 0}% ejecución`,
        accent: 'text-amber-400',
      },
      {
        icon: Activity,
        label: 'Ejecución',
        value: `${s.budgetExecutionPct ?? 0}%`,
        accent: 'text-lime-400',
      }
    );
  } else {
    cards.push(
      {
        icon: Users,
        label: 'Pacientes',
        value: `${s.patientsActive ?? 0}/${s.patientsTotal ?? 0}`,
        sub: 'activos',
        accent: 'text-cyan-400',
      },
      {
        icon: CalendarClock,
        label: 'Próximos turnos',
        value: String(s.appointmentsUpcoming ?? 0),
        accent: 'text-violet-400',
      },
      {
        icon: Activity,
        label: 'Completados 30d',
        value: String(s.appointmentsCompleted30d ?? 0),
        sub: 'citas',
        accent: 'text-lime-400',
      },
      {
        icon: HeartPulse,
        label: 'Turnos totales',
        value: String(s.appointmentsTotal ?? 0),
        accent: 'text-amber-400',
      }
    );
  }

  const rows: any[] =
    vertical === 'retail'
      ? (data.recentSales ?? [])
      : vertical === 'government'
        ? (data.programs ?? []).slice(0, 8)
        : (data.appointments ?? []);

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#151B2E] p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10">
          <Icon className="h-5 w-5 text-cyan-400" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-white">{meta.title}</h2>
          <p className="text-xs text-slate-400">{meta.subtitle}</p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <c.icon className={`h-4 w-4 ${c.accent}`} />
            <p className="mt-2 text-lg font-semibold text-white">{c.value}</p>
            <p className="text-xs text-slate-400">
              {c.label}
              {c.sub ? ` · ${c.sub}` : ''}
            </p>
          </div>
        ))}
      </div>

      {rows.length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-slate-500">
                {vertical === 'retail' && (
                  <>
                    <th className="pb-2 pr-4 font-medium">Fecha</th>
                    <th className="pb-2 pr-4 font-medium">Canal</th>
                    <th className="pb-2 pr-4 font-medium text-right">Items</th>
                    <th className="pb-2 font-medium text-right">Monto</th>
                  </>
                )}
                {vertical === 'government' && (
                  <>
                    <th className="pb-2 pr-4 font-medium">Programa</th>
                    <th className="pb-2 pr-4 font-medium">Período</th>
                    <th className="pb-2 pr-4 font-medium text-right">Asignado</th>
                    <th className="pb-2 font-medium text-right">Ejecutado</th>
                  </>
                )}
                {vertical === 'healthcare' && (
                  <>
                    <th className="pb-2 pr-4 font-medium">Fecha</th>
                    <th className="pb-2 pr-4 font-medium">Paciente</th>
                    <th className="pb-2 pr-4 font-medium">Profesional</th>
                    <th className="pb-2 font-medium">Estado</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r: any, i: number) => (
                <tr key={r.id ?? i} className="border-b border-white/[0.04] text-slate-300">
                  {vertical === 'retail' && (
                    <>
                      <td className="py-2 pr-4">{fmtDate(r.sold_at)}</td>
                      <td className="py-2 pr-4 uppercase">{r.channel}</td>
                      <td className="py-2 pr-4 text-right">{r.items_count}</td>
                      <td className="py-2 text-right font-medium">{fmtMoney(Number(r.amount))}</td>
                    </>
                  )}
                  {vertical === 'government' && (
                    <>
                      <td className="py-2 pr-4">{r.name}</td>
                      <td className="py-2 pr-4">{r.period ?? '—'}</td>
                      <td className="py-2 pr-4 text-right">
                        {fmtMoney(Number(r.budget_allocated))}
                      </td>
                      <td className="py-2 text-right">{fmtMoney(Number(r.budget_spent))}</td>
                    </>
                  )}
                  {vertical === 'healthcare' && (
                    <>
                      <td className="py-2 pr-4">{fmtDate(r.scheduled_at)}</td>
                      <td className="py-2 pr-4">{r.patient_name ?? '—'}</td>
                      <td className="py-2 pr-4">{r.professional_name ?? '—'}</td>
                      <td className="py-2">
                        <span className="rounded-full bg-white/[0.06] px-2 py-0.5">{r.status}</span>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {vertical === 'retail' && (
        <form
          onSubmit={handleCreateStore}
          className="mt-5 flex flex-wrap items-end gap-3 border-t border-white/[0.06] pt-4"
        >
          <div className="min-w-[180px] flex-1">
            <label className="block text-[11px] font-medium text-slate-400">Nueva tienda</label>
            <input
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="Ej. Sucursal Centro"
              required
              className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
            />
          </div>
          <div className="min-w-[140px]">
            <label className="block text-[11px] font-medium text-slate-400">Ciudad</label>
            <input
              value={storeCity}
              onChange={(e) => setStoreCity(e.target.value)}
              placeholder="Montevideo"
              className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
            />
          </div>
          <button
            type="submit"
            disabled={saving || !storeName.trim()}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Agregar tienda'}
          </button>
          {formMsg && <span className="text-xs text-slate-400">{formMsg}</span>}
        </form>
      )}
    </div>
  );
}
