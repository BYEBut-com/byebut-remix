'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  GraduationCap,
  Building2,
  Landmark,
  Hospital,
  Store,
  Zap,
  Briefcase,
  Clapperboard,
  ArrowUpRight,
  Building,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface VerticalEntry {
  href: string;
  label: string;
  description: string;
  icon: typeof Users;
  accent: string;
  /** key que devuelve /api/v1/verticals/status */
  statusKey: string;
}

const VERTICALS: VerticalEntry[] = [
  {
    href: '/dashboard/family',
    label: 'Familia',
    description: 'Cuentas familiares y control parental',
    icon: Users,
    accent: 'text-sky-400',
    statusKey: 'family',
  },
  {
    href: '/dashboard/school',
    label: 'Escuela',
    description: 'Gestión de aulas y alumnos',
    icon: GraduationCap,
    accent: 'text-violet-400',
    statusKey: 'school',
  },
  {
    href: '/dashboard/enterprise',
    label: 'Enterprise',
    description: 'Bienestar laboral y reportes ESG',
    icon: Building2,
    accent: 'text-cyan-400',
    statusKey: 'enterprise',
  },
  {
    href: '/dashboard/government',
    label: 'Gobierno',
    description: 'Dashboards para organismos públicos',
    icon: Landmark,
    accent: 'text-amber-400',
    statusKey: 'government',
  },
  {
    href: '/dashboard/healthcare',
    label: 'Salud',
    description: 'Cuidado digital para pacientes',
    icon: Hospital,
    accent: 'text-rose-400',
    statusKey: 'healthcare',
  },
  {
    href: '/dashboard/retail',
    label: 'Retail',
    description: 'Puntos de venta y clientes',
    icon: Store,
    accent: 'text-orange-400',
    statusKey: 'retail',
  },
  {
    href: '/dashboard/eco-timing',
    label: 'Eco Timing',
    description: 'Eco-Dimming y gestión energética de displays',
    icon: Zap,
    accent: 'text-fuchsia-400',
    statusKey: 'casino',
  },
  {
    href: '/dashboard/office',
    label: 'Oficina',
    description: 'Productividad y equipos',
    icon: Briefcase,
    accent: 'text-teal-400',
    statusKey: 'office',
  },
  {
    href: '/admin/internal/video-studio',
    label: 'Video Studio',
    description: 'Producción y edición de contenido',
    icon: Clapperboard,
    accent: 'text-red-400',
    statusKey: 'video-studio',
  },
];

const ACCOUNT_TYPE_ROUTES: Record<string, string> = {
  family: '/dashboard/family',
  school: '/dashboard/school',
  enterprise: '/dashboard/enterprise',
  government: '/dashboard/government',
  healthcare: '/dashboard/healthcare',
  retail: '/dashboard/retail',
  casino: '/dashboard/eco-timing',
  office: '/dashboard/office',
  'video-studio': '/admin/internal/video-studio',
};

interface VerticalStatus {
  completeness: number;
  status: 'alpha' | 'beta' | 'rc' | 'ga';
  statusLabel: string;
}

const STATUS_STYLES: Record<string, string> = {
  alpha: 'border-slate-500/30 text-slate-400',
  beta: 'border-amber-500/30 text-amber-400',
  rc: 'border-cyan-500/30 text-cyan-400',
  ga: 'border-emerald-500/30 text-emerald-400',
};

const BAR_COLORS: Record<string, string> = {
  alpha: 'bg-slate-500',
  beta: 'bg-amber-500',
  rc: 'bg-cyan-400',
  ga: 'bg-emerald-400',
};

/**
 * Bloque separado del CommandHub personal: productos/verticales B2B.
 * La completitud se consulta a /api/v1/verticals/status SOLO cuando la
 * sección entra en viewport (IntersectionObserver) — cero requests si el
 * usuario nunca scrollea hasta acá. El backend cachea 120s.
 */
export function ClientVerticals({ currentAccountType }: { currentAccountType?: string }) {
  const ownHref = currentAccountType ? ACCOUNT_TYPE_ROUTES[currentAccountType] : undefined;
  const entries = ownHref ? VERTICALS.filter((v) => v.href !== ownHref) : VERTICALS;

  const sectionRef = useRef<HTMLDivElement>(null);
  const [statuses, setStatuses] = useState<Record<string, VerticalStatus>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded) return;
    const el = sectionRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      async (obs) => {
        if (!obs[0]?.isIntersecting) return;
        observer.disconnect();
        try {
          const res = await authenticatedFetch('/api/v1/verticals/status');
          if (res.ok) {
            const data = await res.json();
            const map: Record<string, VerticalStatus> = {};
            for (const v of data?.verticals ?? []) {
              map[v.key] = {
                completeness: v.completeness,
                status: v.status,
                statusLabel: v.statusLabel,
              };
            }
            setStatuses(map);
          }
        } catch {
          // Sin datos de estado: las tarjetas igual navegan, sin badge.
        } finally {
          setLoaded(true);
        }
      },
      { rootMargin: '200px' } // prefetch un poco antes de entrar en pantalla
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loaded]);

  if (entries.length === 0) return null;

  return (
    <div
      ref={sectionRef}
      className="rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-cyan-500/[0.06] to-transparent overflow-hidden"
    >
      <div className="flex items-center gap-3 px-5 pt-4 pb-3 border-b border-cyan-500/10">
        <div className="rounded-lg bg-cyan-500/10 p-2">
          <Building className="h-4 w-4 text-cyan-400" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-white">Verticales para clientes</h2>
          <p className="text-[11px] text-slate-400">
            Productos por tipo de organización — completitud medida en tiempo real
          </p>
        </div>
      </div>
      <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {entries.map((entry) => {
          const st = statuses[entry.statusKey];
          return (
            <Link
              key={entry.href}
              href={entry.href}
              className="group flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-[#0D1117]/60 px-3 py-2.5 hover:border-cyan-500/30 hover:bg-white/[0.04] transition-all duration-200"
            >
              <div className="flex items-center gap-3">
                <div className="shrink-0 rounded-lg bg-white/[0.05] p-2 group-hover:bg-white/[0.08] transition-all">
                  <entry.icon className={`h-4 w-4 ${entry.accent}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-slate-200 truncate">
                      {entry.label}
                    </span>
                    <ArrowUpRight className="h-3 w-3 text-slate-600 group-hover:text-cyan-400 transition-all shrink-0" />
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">{entry.description}</p>
                </div>
              </div>

              {/* Badge de completitud — solo si el endpoint respondió */}
              <div className="flex items-center gap-2 pl-11">
                {st ? (
                  <>
                    <div className="flex-1 h-1 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${BAR_COLORS[st.status] ?? 'bg-slate-500'}`}
                        style={{ width: `${st.completeness}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 w-8 text-right">
                      {st.completeness}%
                    </span>
                    <span
                      className={`text-[9px] font-bold uppercase tracking-wide border rounded px-1 py-px ${STATUS_STYLES[st.status] ?? ''}`}
                    >
                      {st.statusLabel}
                    </span>
                  </>
                ) : (
                  <span className="text-[10px] text-slate-600">midiendo…</span>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
