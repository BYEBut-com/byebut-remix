'use client';

/**
 * /dashboard/family/children
 * Client Component — carga dispositivos reales desde /api/child-devices/*
 * (catch-all proxy → Express :3002 /api/child-devices/*).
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
import { Button } from '@/components/ui';
import { Badge } from '@/components/ui/badge';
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
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

// ── Types ──────────────────────────────────────────────────────────────────────

interface ChildDevice {
  id: string;
  device_id: string;
  device_name: string;
  platform: string;
  device_type?: string;
  status?: string;
  is_paused?: boolean;
  enforcement_status?: string;
  screen_time_limit_minutes?: number;
  screen_time_used_today_minutes?: number;
  curfew_enabled?: boolean;
  app_blocking_enabled?: boolean;
  website_filter_enabled?: boolean;
  child_name?: string;
  child_age?: number;
  last_heartbeat_at?: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function deviceTypeIcon(type?: string) {
  switch (type) {
    case 'phone':
      return <Smartphone className="h-4 w-4" aria-hidden />;
    case 'tablet':
      return <Tablet className="h-4 w-4" aria-hidden />;
    case 'smart_tv':
    case 'tv':
      return <Tv2 className="h-4 w-4" aria-hidden />;
    case 'console':
      return <Gamepad2 className="h-4 w-4" aria-hidden />;
    case 'laptop':
    case 'computer':
      return <Monitor className="h-4 w-4" aria-hidden />;
    default:
      return <Monitor className="h-4 w-4" aria-hidden />;
  }
}

function minutesToLabel(minutes?: number): string {
  if (!minutes) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h${m > 0 ? ` ${m}m` : ''}` : `${m}m`;
}

function activeControls(device: ChildDevice): string[] {
  const controls: string[] = [];
  if (device.curfew_enabled) controls.push('Toque de queda');
  if (device.app_blocking_enabled) controls.push('Bloqueo de apps');
  if (device.website_filter_enabled) controls.push('Filtro web');
  return controls;
}

function isPaused(device: ChildDevice): boolean {
  return device.enforcement_status === 'paused' || device.is_paused === true;
}

function Avatar({ initials, alt }: { initials: string; alt: string }) {
  return (
    <span
      aria-label={alt}
      className="inline-flex h-9 w-9 shrink-0 select-none items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground"
    >
      {initials}
    </span>
  );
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

// ── Skeleton ────────────────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <tr className="border-b animate-pulse">
      {[...Array(6)].map((_, i) => (
        <td key={i} className="py-3 pr-4">
          <div className="h-4 bg-muted rounded w-3/4" />
        </td>
      ))}
    </tr>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────────

export default function ChildrenPage() {
  const { session } = useAuth();
  const { toast } = useToast();
  const [devices, setDevices] = useState<ChildDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [linkCode, setLinkCode] = useState('');
  const [linking, setLinking] = useState(false);
  const [controlsDevice, setControlsDevice] = useState<ChildDevice | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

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

  useEffect(() => {
    void fetchDevices();
  }, [fetchDevices]);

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
    if (
      !window.confirm(
        `¿Eliminar "${device.device_name}"? Dejará de estar bajo control parental.`
      )
    ) {
      return;
    }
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

  const totalScreenTimeLimit = devices.reduce(
    (acc, d) => acc + (d.screen_time_limit_minutes ?? 0),
    0
  );
  const totalControls = devices.reduce((acc, d) => acc + activeControls(d).length, 0);
  const onlineCount = devices.filter((d) => d.status === 'online').length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dispositivos de Menores</h1>
          <p className="text-muted-foreground">
            Gestioná los dispositivos, límites de pantalla y controles parentales
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchDevices()}
            disabled={loading}
            aria-label="Recargar"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden />
            )}
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button id="add-child-btn">
                <Plus className="mr-2 h-4 w-4" aria-hidden />
                Agregar dispositivo
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>Vincular dispositivo de menor</DialogTitle>
                <DialogDescription>
                  En el dispositivo del menor, abrí la app ByeBut y generá el código de
                  vinculación. Tiene validez de 15 minutos y se usa una sola vez.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  <label htmlFor="link-code" className="text-sm font-medium leading-none">
                    Código de vinculación (6 caracteres)
                  </label>
                  <Input
                    id="link-code"
                    placeholder="Ej: ABC123"
                    maxLength={6}
                    value={linkCode}
                    onChange={(e) => setLinkCode(e.target.value.toUpperCase())}
                    className="uppercase font-mono tracking-widest"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  id="save-child-btn"
                  onClick={handleLinkDevice}
                  disabled={linking || linkCode.trim().length !== 6}
                >
                  {linking && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                  Vincular dispositivo
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-amber-800/60 bg-amber-950/40 px-4 py-2 text-xs text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Dispositivos vinculados</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" aria-hidden />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{devices.length}</div>
            <p className="text-xs text-muted-foreground">{onlineCount} en línea ahora</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Límite de pantalla total</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" aria-hidden />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{minutesToLabel(totalScreenTimeLimit)}</div>
            <p className="text-xs text-muted-foreground">Límite diario combinado</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Controles activos</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" aria-hidden />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalControls}</div>
            <p className="text-xs text-muted-foreground">Reglas de control parental</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dispositivos de los menores</CardTitle>
          <CardDescription>
            Gestioná límites de pantalla y controles por dispositivo
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-3 pr-4 font-medium">Menor / Dispositivo</th>
                  <th className="pb-3 pr-4 font-medium">Tipo</th>
                  <th className="pb-3 pr-4 font-medium">Estado</th>
                  <th className="pb-3 pr-4 font-medium">Pantalla hoy</th>
                  <th className="pb-3 pr-4 font-medium">Controles</th>
                  <th className="pb-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <>
                    <SkeletonRow />
                    <SkeletonRow />
                    <SkeletonRow />
                  </>
                ) : devices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-muted-foreground text-sm">
                      No hay dispositivos vinculados. Agregá el primero →
                    </td>
                  </tr>
                ) : (
                  devices.map((device) => {
                    const controls = activeControls(device);
                    const paused = isPaused(device);
                    const usedPct =
                      device.screen_time_limit_minutes && device.screen_time_used_today_minutes
                        ? Math.min(
                            100,
                            Math.round(
                              (device.screen_time_used_today_minutes /
                                device.screen_time_limit_minutes) *
                                100
                            )
                          )
                        : null;

                    return (
                      <tr key={device.id} className="border-b last:border-0 group">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <Avatar
                              initials={getInitials(device.child_name ?? device.device_name)}
                              alt={device.child_name ?? device.device_name}
                            />
                            <div>
                              <div className="font-medium">
                                {device.child_name ?? device.device_name}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {device.device_name}
                                {device.child_age != null && ` · ${device.child_age} años`}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            {deviceTypeIcon(device.device_type)}
                            <span className="capitalize">{device.platform}</span>
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-1.5">
                            {device.status === 'online' ? (
                              <>
                                <Wifi className="h-3.5 w-3.5 text-emerald-500" aria-hidden />
                                <span className="text-emerald-600 dark:text-emerald-400 text-xs font-medium">
                                  En línea
                                </span>
                              </>
                            ) : (
                              <>
                                <WifiOff
                                  className="h-3.5 w-3.5 text-muted-foreground"
                                  aria-hidden
                                />
                                <span className="text-xs text-muted-foreground">Offline</span>
                              </>
                            )}
                            {paused && (
                              <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                Pausado
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="space-y-1">
                            <span className="text-xs">
                              {minutesToLabel(device.screen_time_used_today_minutes)} /{' '}
                              {minutesToLabel(device.screen_time_limit_minutes)}
                            </span>
                            {usedPct !== null && (
                              <div className="w-20 h-1.5 bg-muted rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${usedPct >= 90 ? 'bg-red-500' : usedPct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                  style={{ width: `${usedPct}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap gap-1">
                            {controls.length > 0 ? (
                              controls.map((c) => (
                                <Badge key={c} variant="outline" className="text-[10px]">
                                  {c}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-xs text-muted-foreground">Sin controles</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Controles para ${device.child_name ?? device.device_name}`}
                              onClick={() => setControlsDevice(device)}
                              disabled={actionLoading === device.id}
                            >
                              {actionLoading === device.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                              ) : (
                                <Shield className="h-4 w-4" aria-hidden />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Eliminar ${device.child_name ?? device.device_name}`}
                              className="text-destructive hover:text-destructive"
                              onClick={() => void handleDeleteDevice(device)}
                              disabled={actionLoading === device.id}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* ── Controles parentales ─────────────────────────────────────────── */}
      <Dialog open={controlsDevice !== null} onOpenChange={(open) => !open && setControlsDevice(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Controles parentales</DialogTitle>
            <DialogDescription>
              {controlsDevice?.child_name ?? controlsDevice?.device_name} ·{' '}
              {controlsDevice?.device_name}
            </DialogDescription>
          </DialogHeader>
          {controlsDevice && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Estado</p>
                  <p className="font-medium">
                    {isPaused(controlsDevice) ? 'Pausado' : 'Activo'}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Conectividad</p>
                  <p className="font-medium">
                    {controlsDevice.status === 'online' ? 'En línea' : 'Offline'}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Pantalla hoy</p>
                  <p className="font-medium">
                    {minutesToLabel(controlsDevice.screen_time_used_today_minutes)} /{' '}
                    {minutesToLabel(controlsDevice.screen_time_limit_minutes)}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Controles</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {activeControls(controlsDevice).length > 0 ? (
                      activeControls(controlsDevice).map((c) => (
                        <Badge key={c} variant="outline" className="text-[10px]">
                          {c}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">Sin controles</span>
                    )}
                  </div>
                </div>
              </div>

              <Button
                className="w-full"
                variant={isPaused(controlsDevice) ? 'default' : 'outline'}
                onClick={() => void handlePauseResume(controlsDevice)}
                disabled={actionLoading === controlsDevice.id}
              >
                {actionLoading === controlsDevice.id ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                ) : isPaused(controlsDevice) ? (
                  <Play className="mr-2 h-4 w-4" aria-hidden />
                ) : (
                  <Pause className="mr-2 h-4 w-4" aria-hidden />
                )}
                {isPaused(controlsDevice) ? 'Reanudar dispositivo' : 'Pausar dispositivo'}
              </Button>
              <p className="text-xs text-muted-foreground">
                Pausar bloquea el enforcement en el próximo heartbeat del agente. Los límites de
                pantalla y el toque de queda se configuran desde la app del dispositivo.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
