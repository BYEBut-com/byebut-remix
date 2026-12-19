'use client';

/**
 * /dashboard/family/children
 * Client Component — carga dispositivos reales desde /api/child-devices/*
 * (catch-all proxy → Express :3102 /api/child-devices/*).
 * Pantalla y reglas se enriquecen con /api/child-devices/:id/screen-time
 * y /api/v1/device-rules/:id (device_rules es la fuente real de controles).
 * Soporta: listar, vincular por código, pausar/reanudar, eliminar.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Clock,
  Shield,
  Plus,
  Trash2,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Wifi,
  WifiOff,
  Smartphone,
  Tablet,
  Monitor,
  Tv2,
  Gamepad2,
  Pause,
  Play,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';
import { authenticatedFetch } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useConfirm } from '@/components/ui/confirm-dialog';

// ── Types ──────────────────────────────────────────────────────────────────────

interface ChildDevice {
  id: string;
  device_id: string;
  device_name: string;
  platform?: string;
  device_platform?: string;
  device_type?: string;
  status?: string;
  is_active?: boolean;
  is_paused?: boolean;
  enforcement_status?: string;
  effective_status?: string;
  screen_time_limit_minutes?: number;
  screen_time_used_today_minutes?: number;
  curfew_enabled?: boolean;
  app_blocking_enabled?: boolean;
  website_filter_enabled?: boolean;
  child_name?: string;
  child_age?: number;
  child_profile_id?: string;
  last_heartbeat?: string;
  last_heartbeat_at?: string;
  last_seen?: string;
  last_seen_at?: string;
  os_info?: string;
  agent_version?: string;
  metadata?: Record<string, unknown>;
}

interface ScreenTimeData {
  total_minutes?: number;
  session_count?: number;
  daily_limit_minutes?: number | null;
  limit_exceeded?: boolean;
}

interface DeviceRule {
  id: string;
  rule_type: string;
  is_active?: boolean;
  priority?: number;
}

interface DeviceDetails {
  screenTime?: ScreenTimeData | null;
  rules?: DeviceRule[];
}

// ── Helpers ────────────────────────────────────────────────────────────────────

const RULE_LABELS: Record<string, string> = {
  screen_time_limit: 'Tiempo de pantalla',
  app_category_block: 'Bloqueo de apps',
  website_filter: 'Filtro web',
  time_based_restriction: 'Restricción horaria',
  content_filtering: 'Filtro de contenido',
};

function meta(device: ChildDevice): Record<string, unknown> | undefined {
  return device.metadata;
}

function metaValue<T>(device: ChildDevice, key: string): T | undefined {
  const value = (device as unknown as Record<string, unknown>)[key] ?? meta(device)?.[key];
  return value as T | undefined;
}

function deviceTypeIcon(type?: string, className = 'h-4 w-4') {
  switch (type) {
    case 'phone':
      return <Smartphone className={className} aria-hidden />;
    case 'tablet':
      return <Tablet className={className} aria-hidden />;
    case 'smart_tv':
    case 'tv':
      return <Tv2 className={className} aria-hidden />;
    case 'console':
      return <Gamepad2 className={className} aria-hidden />;
    case 'laptop':
    case 'computer':
    case 'desktop':
      return <Monitor className={className} aria-hidden />;
    default:
      return <Monitor className={className} aria-hidden />;
  }
}

function deviceTypeLabel(device: ChildDevice): string {
  const type = device.device_type ?? device.platform ?? device.device_platform ?? '';
  switch (type) {
    case 'phone':
      return 'Teléfono';
    case 'tablet':
      return 'Tablet';
    case 'smart_tv':
    case 'tv':
      return 'Smart TV';
    case 'console':
      return 'Consola';
    case 'laptop':
      return 'Laptop';
    case 'computer':
    case 'desktop':
      return 'Computadora';
    case 'other':
      return 'Otro';
    default:
      return type ? type.charAt(0).toUpperCase() + type.slice(1) : 'Dispositivo';
  }
}

function displayName(device: ChildDevice): string {
  return (
    device.child_name ??
    metaValue<string>(device, 'child_name') ??
    (device.device_name || device.device_id)
  );
}

function lastSeenAt(device: ChildDevice): string | undefined {
  return (
    device.last_heartbeat_at ??
    device.last_heartbeat ??
    device.last_seen_at ??
    device.last_seen ??
    metaValue<string>(device, 'last_seen')
  );
}

function formatLastSeen(iso?: string | null): string {
  if (!iso) return 'Sin datos recientes';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs)) return 'Sin datos recientes';
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Visto ahora';
  if (minutes < 60) return `Visto hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Visto hace ${hours} h`;
  return `Visto hace ${Math.floor(hours / 24)} d`;
}

function minutesToLabel(minutes?: number | null): string {
  if (minutes == null) return '—';
  if (minutes === 0) return '0m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h${m > 0 ? ` ${m}m` : ''}` : `${m}m`;
}

function flag(device: ChildDevice, key: string): boolean {
  return Boolean(metaValue<unknown>(device, key));
}

function activeControls(device: ChildDevice): string[] {
  const controls: string[] = [];
  if (flag(device, 'curfew_enabled')) controls.push('Toque de queda');
  if (flag(device, 'app_blocking_enabled')) controls.push('Bloqueo de apps');
  if (flag(device, 'website_filter_enabled')) controls.push('Filtro web');
  return controls;
}

function isPaused(device: ChildDevice): boolean {
  return (
    device.enforcement_status === 'paused' ||
    device.is_paused === true ||
    flag(device, 'is_paused') ||
    device.effective_status === 'paused'
  );
}

function isOnline(device: ChildDevice): boolean {
  if (device.status) return device.status === 'online' || device.status === 'active';
  const seen = lastSeenAt(device);
  if (!seen) return false;
  const diffMs = Date.now() - new Date(seen).getTime();
  return !Number.isNaN(diffMs) && diffMs < 2 * 60 * 1000;
}

function isInactive(device: ChildDevice): boolean {
  return device.is_active === false;
}

function getInitials(name?: string): string {
  if (!name) return '??';
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function Avatar({ initials, alt }: { initials: string; alt: string }) {
  return (
    <span
      aria-label={alt}
      className="inline-flex h-10 w-10 shrink-0 select-none items-center justify-center rounded-full border border-cyan-500/30 bg-gradient-to-br from-cyan-500/20 to-blue-600/20 text-xs font-bold text-cyan-200"
    >
      {initials}
    </span>
  );
}

function controlLabels(device: ChildDevice, rules?: DeviceRule[]): string[] {
  if (Array.isArray(rules)) {
    const active = rules.filter((rule) => rule.is_active !== false);
    if (active.length > 0) {
      return active.map((rule) => RULE_LABELS[rule.rule_type] ?? rule.rule_type);
    }
  }
  return activeControls(device);
}

function screenTimePct(screenTime: ScreenTimeData): number | null {
  const limit = screenTime.daily_limit_minutes;
  const used = screenTime.total_minutes ?? 0;
  if (!limit || limit <= 0) return null;
  return Math.min(100, Math.round((used / limit) * 100));
}

// ── Device card ────────────────────────────────────────────────────────────────

function DeviceCard({
  device,
  screenTime,
  controls,
  detailsLoading,
  actionLoading,
  onOpenControls,
  onTogglePause,
  onDelete,
}: {
  device: ChildDevice;
  screenTime?: ScreenTimeData | null;
  controls: string[];
  detailsLoading: boolean;
  actionLoading: boolean;
  onOpenControls: () => void;
  onTogglePause: () => void;
  onDelete: () => void;
}) {
  const name = displayName(device);
  const typeLabel = deviceTypeLabel(device);
  const paused = isPaused(device);
  const online = isOnline(device);
  const inactive = isInactive(device);
  const used = screenTime?.total_minutes ?? 0;
  const limit = screenTime?.daily_limit_minutes ?? null;
  const pct = screenTime ? screenTimePct(screenTime) : null;
  const osInfo = device.os_info ?? metaValue<string>(device, 'os');
  const agentVersion = device.agent_version ?? metaValue<string>(device, 'agent_version');

  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-5 transition-colors hover:border-cyan-500/40">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar initials={getInitials(name)} alt={name} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{name}</p>
            <p className="truncate text-xs text-slate-400">
              {device.device_name && device.device_name !== name ? `${device.device_name} · ` : ''}
              {typeLabel}
              {osInfo ? ` · ${osInfo}` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
              online
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-slate-800/60 text-slate-400'
            }`}
          >
            {online ? (
              <Wifi className="h-3 w-3" aria-hidden />
            ) : (
              <WifiOff className="h-3 w-3" aria-hidden />
            )}
            {online ? 'En línea' : 'Offline'}
          </span>
          {paused && (
            <span className="inline-flex items-center rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-300">
              En pausa
            </span>
          )}
          {inactive && (
            <span className="inline-flex items-center rounded-full border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Inactivo
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="flex items-center gap-2 rounded-xl border border-slate-800/70 bg-slate-900/40 px-3 py-2 text-slate-300">
          <span className="text-slate-500">
            {deviceTypeIcon(device.device_type, 'h-3.5 w-3.5')}
          </span>
          <span className="truncate">{typeLabel}</span>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-800/70 bg-slate-900/40 px-3 py-2 text-slate-300">
          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
          <span className="truncate">{formatLastSeen(lastSeenAt(device))}</span>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800/70 bg-slate-900/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-400">Pantalla hoy</span>
          <span className="font-medium text-slate-200">
            {detailsLoading && !screenTime
              ? 'Cargando…'
              : screenTime
                ? `${minutesToLabel(used)}${limit ? ` / ${minutesToLabel(limit)}` : ''}`
                : 'Sin datos'}
          </span>
        </div>
        {screenTime && pct !== null && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
        {screenTime && limit == null && (
          <p className="mt-2 text-[11px] text-slate-500">Sin límite diario configurado</p>
        )}
        {screenTime?.limit_exceeded && (
          <p className="mt-2 text-[11px] font-medium text-rose-300">Límite diario excedido</p>
        )}
        {agentVersion && (
          <p className="mt-2 truncate text-[10px] text-slate-600">Agente v{agentVersion}</p>
        )}
      </div>

      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Controles
        </p>
        <div className="flex flex-wrap gap-1.5">
          {controls.length > 0 ? (
            <>
              {controls.slice(0, 4).map((control) => (
                <span
                  key={control}
                  className="inline-flex items-center rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-200"
                >
                  {control}
                </span>
              ))}
              {controls.length > 4 && (
                <span className="inline-flex items-center rounded-full border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-[10px] font-medium text-slate-400">
                  +{controls.length - 4}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs text-slate-500">Sin reglas activas</span>
          )}
        </div>
      </div>

      <div className="mt-auto flex items-center gap-2 border-t border-slate-800/70 pt-3">
        <button
          type="button"
          onClick={onOpenControls}
          disabled={actionLoading}
          aria-label={`Controles para ${name}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-200 disabled:opacity-50"
        >
          <Shield className="h-3.5 w-3.5" aria-hidden />
          Controles
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          disabled={actionLoading}
          aria-label={`${paused ? 'Reanudar' : 'Pausar'} dispositivo ${name}`}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
            paused
              ? 'bg-emerald-600 text-white hover:bg-emerald-500'
              : 'bg-amber-600/90 text-white hover:bg-amber-500'
          }`}
        >
          {actionLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : paused ? (
            <Play className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <Pause className="h-3.5 w-3.5" aria-hidden />
          )}
          {paused ? 'Reanudar' : 'Pausar'}
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={actionLoading}
          aria-label={`Eliminar ${name}`}
          className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 transition-colors hover:bg-rose-500/20 disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </article>
  );
}

function SkeletonCard() {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-5 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-full bg-slate-800" />
        <div className="space-y-2">
          <div className="h-3 w-32 rounded bg-slate-800" />
          <div className="h-2.5 w-24 rounded bg-slate-800/70" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="h-9 rounded-xl bg-slate-800/60" />
        <div className="h-9 rounded-xl bg-slate-800/60" />
      </div>
      <div className="h-16 rounded-xl bg-slate-800/50" />
      <div className="h-8 rounded-lg bg-slate-800/40" />
    </div>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────────

export default function ChildrenPage() {
  const { session } = useAuth();
  const { toast } = useToast();
  const [devices, setDevices] = useState<ChildDevice[]>([]);
  const [details, setDetails] = useState<Record<string, DeviceDetails>>({});
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [linkCode, setLinkCode] = useState('');
  const [linking, setLinking] = useState(false);
  const [controlsDevice, setControlsDevice] = useState<ChildDevice | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const confirm = useConfirm();

  const authHeaders = useCallback(() => {
    const token = session?.access_token;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, [session?.access_token]);

  const fetchDevices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = session?.access_token;
      const res = await fetch('/api/child-devices/list', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: AbortSignal.timeout(6000),
      });

      if (res.status === 401) {
        setDevices([]);
        setError('Tu sesión expiró. Iniciá sesión de nuevo para ver los dispositivos.');
        return;
      }

      if (!res.ok) throw new Error(`Error ${res.status}`);

      const data = await res.json();
      setDevices(Array.isArray(data?.devices) ? data.devices : []);
    } catch {
      setDevices([]);
      setError('No se pudo conectar al backend. Los dispositivos no están disponibles.');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  const fetchDeviceDetails = useCallback(
    async (list: ChildDevice[]) => {
      if (list.length === 0) {
        setDetails({});
        setDetailsLoading(false);
        return;
      }

      setDetailsLoading(true);
      const entries = await Promise.all(
        list.map(async (device) => {
          const [screenRes, rulesRes] = await Promise.allSettled([
            fetch(`/api/child-devices/${device.id}/screen-time`, {
              headers: authHeaders(),
              signal: AbortSignal.timeout(6000),
            }),
            authenticatedFetch(`/api/v1/device-rules/${device.id}`),
          ]);

          let screenTime: ScreenTimeData | null = null;
          if (screenRes.status === 'fulfilled' && screenRes.value.ok) {
            const json = (await screenRes.value.json().catch(() => null)) as ScreenTimeData | null;
            screenTime = json && typeof json === 'object' ? json : null;
          }

          let rules: DeviceRule[] | undefined;
          if (rulesRes.status === 'fulfilled' && rulesRes.value.ok) {
            const json = (await rulesRes.value.json().catch(() => null)) as {
              rules?: DeviceRule[];
            } | null;
            rules = Array.isArray(json?.rules) ? json.rules : [];
          }

          return [device.id, { screenTime, rules }] as const;
        })
      );

      setDetails(Object.fromEntries(entries) as Record<string, DeviceDetails>);
      setDetailsLoading(false);
    },
    [authHeaders]
  );

  useEffect(() => {
    void fetchDevices();
  }, [fetchDevices]);

  useEffect(() => {
    void fetchDeviceDetails(devices);
  }, [devices, fetchDeviceDetails]);

  const handleLinkDevice = async () => {
    const code = linkCode.trim().toUpperCase();
    if (code.length !== 6) {
      toast({
        title: 'Código inválido',
        description: 'El código de vinculación tiene exactamente 6 caracteres.',
        variant: 'destructive',
      });
      return;
    }

    setLinking(true);
    try {
      const res = await fetch('/api/child-devices/link-by-code', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ registration_code: code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || `Error ${res.status}`);
      }
      toast({
        title: 'Dispositivo vinculado',
        description: data?.message || 'El dispositivo quedó bajo control parental.',
      });
      setLinkCode('');
      setDialogOpen(false);
      await fetchDevices();
    } catch (e) {
      toast({
        title: 'No se pudo vincular',
        description: e instanceof Error ? e.message : 'Error desconocido',
        variant: 'destructive',
      });
    } finally {
      setLinking(false);
    }
  };

  const handlePauseResume = async (device: ChildDevice) => {
    const paused = isPaused(device);
    setActionLoading(device.id);
    try {
      const res = await fetch(`/api/child-devices/${device.id}/${paused ? 'resume' : 'pause'}`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || `Error ${res.status}`);
      }
      toast({
        title: paused ? 'Dispositivo reanudado' : 'Dispositivo pausado',
        description: device.device_name,
      });
      setControlsDevice(null);
      await fetchDevices();
    } catch (e) {
      toast({
        title: 'Error',
        description: e instanceof Error ? e.message : 'No se pudo actualizar el dispositivo',
        variant: 'destructive',
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteDevice = async (device: ChildDevice) => {
    const confirmed = await confirm({
      title: 'Eliminar dispositivo',
      message: `¿Eliminar "${device.device_name}"? Dejará de estar bajo control parental.`,
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setActionLoading(device.id);
    try {
      const res = await fetch(`/api/child-devices/${device.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(`Error ${res.status}`);
      toast({ title: 'Dispositivo eliminado', description: device.device_name });
      await fetchDevices();
    } catch (e) {
      toast({
        title: 'Error',
        description: e instanceof Error ? e.message : 'No se pudo eliminar el dispositivo',
        variant: 'destructive',
      });
    } finally {
      setActionLoading(null);
    }
  };

  const onlineCount = devices.filter((device) => isOnline(device)).length;
  const pausedCount = devices.filter((device) => isPaused(device)).length;
  const screenTimeEntries = devices
    .map((device) => details[device.id]?.screenTime)
    .filter((entry): entry is ScreenTimeData => Boolean(entry));
  const hasScreenTime = screenTimeEntries.length > 0;
  const totalScreenTimeLimit = screenTimeEntries.reduce(
    (acc, entry) => acc + (entry.daily_limit_minutes ?? 0),
    0
  );
  const totalUsedToday = screenTimeEntries.reduce(
    (acc, entry) => acc + (entry.total_minutes ?? 0),
    0
  );
  const totalControls = devices.reduce(
    (acc, device) => acc + controlLabels(device, details[device.id]?.rules).length,
    0
  );

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">
              Dispositivos de Menores
            </h1>
            <span className="rounded border border-cyan-800/40 bg-slate-800 px-2 py-0.5 font-mono text-[10px] uppercase text-cyan-400">
              Sector: Familia
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Gestioná los dispositivos, límites de pantalla y controles parentales
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchDevices()}
            disabled={loading}
            aria-label="Recargar"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden />
            )}
            <span className="hidden sm:inline">Actualizar</span>
          </button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <button
                id="add-child-btn"
                type="button"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-500"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Agregar dispositivo
              </button>
            </DialogTrigger>
            <DialogContent className="border-slate-800 bg-slate-900/95 text-white sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle className="text-white">Vincular dispositivo de menor</DialogTitle>
                <DialogDescription className="text-slate-400">
                  En el dispositivo del menor, abrí la app ByeBut y generá el código de vinculación.
                  Tiene validez de 15 minutos y se usa una sola vez.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  <label
                    htmlFor="link-code"
                    className="text-sm font-medium leading-none text-slate-200"
                  >
                    Código de vinculación (6 caracteres)
                  </label>
                  <Input
                    id="link-code"
                    placeholder="Ej: ABC123"
                    maxLength={6}
                    value={linkCode}
                    onChange={(e) => setLinkCode(e.target.value.toUpperCase())}
                    className="border-slate-700 bg-slate-950 font-mono uppercase tracking-widest text-white placeholder:text-slate-500 focus-visible:ring-cyan-500"
                  />
                </div>
              </div>
              <DialogFooter className="gap-2">
                <button
                  id="save-child-btn"
                  type="button"
                  onClick={handleLinkDevice}
                  disabled={linking || linkCode.trim().length !== 6}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {linking && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                  Vincular dispositivo
                </button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <MetricCard
          title="Dispositivos vinculados"
          value={devices.length}
          icon={Users}
          status={devices.length === 0 ? 'neutral' : onlineCount > 0 ? 'healthy' : 'warning'}
          subtitle={`${onlineCount} en línea · ${pausedCount} en pausa`}
        />
        <MetricCard
          title="Límite de pantalla total"
          value={
            detailsLoading && !hasScreenTime
              ? '—'
              : hasScreenTime && totalScreenTimeLimit > 0
                ? minutesToLabel(totalScreenTimeLimit)
                : '—'
          }
          icon={Clock}
          status={hasScreenTime ? 'healthy' : 'neutral'}
          subtitle={
            hasScreenTime
              ? `${minutesToLabel(totalUsedToday)} usados hoy`
              : 'Sin límites reportados'
          }
        />
        <MetricCard
          title="Controles activos"
          value={detailsLoading && devices.length > 0 ? '—' : totalControls}
          icon={Shield}
          status={totalControls > 0 ? 'healthy' : 'neutral'}
          subtitle="Reglas de control parental"
        />
      </div>

      <Card className={`${DASHBOARD_TOKENS.surfaces.card} rounded-3xl`}>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-cyan-500/10 p-2 text-cyan-400">
              <Monitor className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <CardTitle className="text-xl text-white">Dispositivos de los menores</CardTitle>
              <CardDescription className="text-slate-400">
                Pantalla hoy, estado y reglas por dispositivo
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 2xl:grid-cols-3">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : error && devices.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-500/20 bg-rose-500/5 px-6 py-14 text-center">
              <AlertTriangle className="mb-3 h-8 w-8 text-rose-400" aria-hidden />
              <p className="text-sm font-medium text-rose-200">
                No se pudieron cargar los dispositivos
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-400">{error}</p>
              <button
                type="button"
                onClick={() => void fetchDevices()}
                className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
              >
                <RefreshCw className="h-4 w-4" aria-hidden />
                Reintentar
              </button>
            </div>
          ) : devices.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 px-6 py-14 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-400">
                <Users className="h-7 w-7" aria-hidden />
              </div>
              <h3 className="text-base font-semibold text-white">
                No hay dispositivos vinculados. Agregá el primero →
              </h3>
              <p className="mt-1 max-w-md text-sm text-slate-400">
                Generá el código de vinculación en la app ByeBut del dispositivo del menor y cargalo
                acá.
              </p>
              <button
                type="button"
                onClick={() => setDialogOpen(true)}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-500"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Vincular primer dispositivo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 2xl:grid-cols-3">
              {devices.map((device) => (
                <DeviceCard
                  key={device.id}
                  device={device}
                  screenTime={details[device.id]?.screenTime ?? null}
                  controls={controlLabels(device, details[device.id]?.rules)}
                  detailsLoading={detailsLoading}
                  actionLoading={actionLoading === device.id}
                  onOpenControls={() => setControlsDevice(device)}
                  onTogglePause={() => void handlePauseResume(device)}
                  onDelete={() => void handleDeleteDevice(device)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={controlsDevice !== null}
        onOpenChange={(open) => !open && setControlsDevice(null)}
      >
        <DialogContent className="border-slate-800 bg-slate-900/95 text-white sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="text-white">Controles parentales</DialogTitle>
            <DialogDescription className="text-slate-400">
              {controlsDevice ? displayName(controlsDevice) : ''} · {controlsDevice?.device_name}
            </DialogDescription>
          </DialogHeader>
          {controlsDevice && (
            <div className="space-y-4 py-2">
              {(() => {
                const deviceDetails = details[controlsDevice.id];
                const screenTime = deviceDetails?.screenTime ?? null;
                const controls = controlLabels(controlsDevice, deviceDetails?.rules);
                const online = isOnline(controlsDevice);
                const paused = isPaused(controlsDevice);
                return (
                  <>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-xs text-slate-500">Estado</p>
                        <p className="font-medium text-white">
                          {paused ? 'En pausa' : 'Activo'}
                          <span className="text-slate-500">
                            {' '}
                            · {online ? 'en línea' : 'offline'}
                          </span>
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-xs text-slate-500">Pantalla hoy</p>
                        <p className="font-medium text-white">
                          {detailsLoading && !screenTime
                            ? 'Cargando…'
                            : screenTime
                              ? `${minutesToLabel(screenTime.total_minutes)} / ${minutesToLabel(screenTime.daily_limit_minutes)}`
                              : 'Sin datos'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-xs text-slate-500">Tipo</p>
                        <p className="font-medium text-white">{deviceTypeLabel(controlsDevice)}</p>
                      </div>
                      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <p className="text-xs text-slate-500">Visto</p>
                        <p className="font-medium text-white">
                          {formatLastSeen(lastSeenAt(controlsDevice))}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <p className="mb-2 text-xs text-slate-500">Reglas activas</p>
                      {controls.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {controls.map((control) => (
                            <span
                              key={control}
                              className="inline-flex items-center rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-200"
                            >
                              {control}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">Sin reglas activas reportadas.</p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handlePauseResume(controlsDevice)}
                      disabled={actionLoading === controlsDevice.id}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
                        isPaused(controlsDevice)
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'bg-amber-600/90 text-white hover:bg-amber-500'
                      }`}
                    >
                      {actionLoading === controlsDevice.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : isPaused(controlsDevice) ? (
                        <Play className="h-4 w-4" aria-hidden />
                      ) : (
                        <Pause className="h-4 w-4" aria-hidden />
                      )}
                      {isPaused(controlsDevice) ? 'Reanudar dispositivo' : 'Pausar dispositivo'}
                    </button>
                    <p className="text-xs text-slate-500">
                      Pausar bloquea el enforcement en el próximo heartbeat del agente. Los límites
                      de pantalla y el toque de queda se configuran desde la app del dispositivo.
                    </p>
                  </>
                );
              })()}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
