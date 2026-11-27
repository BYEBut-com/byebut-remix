'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, Leaf, MonitorSmartphone, ArrowUpRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { authenticatedFetch } from '@/lib/api';
import { useAuthStore } from '@/contexts/auth-store';

interface ActivityItem {
  id: string;
  type: 'carbon' | 'device';
  title: string;
  detail: string | null;
  at: string;
}

const TYPE_META: Record<ActivityItem['type'], { icon: typeof Leaf; color: string }> = {
  carbon: { icon: Leaf, color: 'text-emerald-400' },
  device: { icon: MonitorSmartphone, color: 'text-sky-400' },
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'ahora';
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `hace ${days} d`;
  return new Date(iso).toLocaleDateString('es-AR');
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

export function RecentActivityFeed() {
  const { user } = useAuthStore();
  const role = user?.app_metadata?.role as string | undefined;
  const isInternalAdmin = role === 'admin' || role === 'super_admin';
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    authenticatedFetch('/api/v1/dashboard/activity')
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (active) setItems(Array.isArray(json?.activity) ? json.activity : []);
      })
      .catch(() => {
        if (active) {
          setFailed(true);
          setItems([]);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Card className="border-white/[0.08] bg-[#151B2E] h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-200">
          <Activity className="h-5 w-5 text-emerald-400" />
          Actividad reciente
        </CardTitle>
        <CardDescription className="text-slate-400">
          Eventos de carbono y dispositivos de tu cuenta
        </CardDescription>
      </CardHeader>
      <CardContent>
        {items === null ? (
          <div className="space-y-2">
            <ActivityRowSkeleton />
            <ActivityRowSkeleton />
            <ActivityRowSkeleton />
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-md border border-dashed border-white/[0.08] px-4 py-6 text-center">
            <p className="text-xs text-slate-500">
              {failed
                ? 'No se pudo cargar la actividad — el servicio de datos no responde.'
                : 'Todavía no hay actividad. Cuando tus dispositivos reporten eventos de carbono o se conecten, van a aparecer acá.'}
            </p>
            {!failed && isInternalAdmin && (
              <Link
                href="/admin/internal/devices"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                Agregar un dispositivo
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            )}
          </div>
        ) : (
          <ul className="space-y-2" aria-label="Actividad reciente">
            {items.map((item) => {
              const meta = TYPE_META[item.type] ?? TYPE_META.device;
              const Icon = meta.icon;
              return (
                <li
                  key={item.id}
                  className="flex items-start gap-3 rounded-md border border-white/[0.08] bg-[#0F1422] px-4 py-3"
                >
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.color}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-200 truncate">{item.title}</p>
                    {item.detail && (
                      <p className="text-xs text-slate-400 truncate">{item.detail}</p>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-500">{timeAgo(item.at)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function RecentActivitySkeleton() {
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
