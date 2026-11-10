'use client';

/**
 * /dashboard/family/children
 * Client Component — carga dispositivos reales desde /api/child-devices (proxy → Express :3002)
 * Fallback graceful a mock data cuando el backend no está disponible.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Clock,
  Shield,
  Plus,
  Edit,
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

// ── Types ──────────────────────────────────────────────────────────────────────

interface ChildDevice {
  id: string;
  device_id: string;
  device_name: string;
  platform: string;
  device_type?: string;
  status?: string;
  is_paused?: boolean;
  screen_time_limit_minutes?: number;
  screen_time_used_today_minutes?: number;
  curfew_enabled?: boolean;
  app_blocking_enabled?: boolean;
  website_filter_enabled?: boolean;
  child_name?: string;
  child_age?: number;
  last_heartbeat_at?: string;
}

// ── Mock data (fallback when backend is offline) ───────────────────────────────

const MOCK_DEVICES: ChildDevice[] = [
  {
    id: 'mock-1',
    device_id: 'dev-juan-001',
    device_name: 'Teléfono de Juan',
    platform: 'android',
    device_type: 'phone',
    status: 'online',
    is_paused: false,
    screen_time_limit_minutes: 120,
    screen_time_used_today_minutes: 78,
    curfew_enabled: true,
    app_blocking_enabled: true,
    website_filter_enabled: false,
    child_name: 'Juan',
    child_age: 10,
    last_heartbeat_at: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
  },
  {
    id: 'mock-2',
    device_id: 'dev-maria-001',
    device_name: 'Tablet de María',
    platform: 'ios',
    device_type: 'tablet',
    status: 'online',
    is_paused: false,
    screen_time_limit_minutes: 60,
    screen_time_used_today_minutes: 45,
    curfew_enabled: true,
    app_blocking_enabled: false,
    website_filter_enabled: false,
    child_name: 'María',
    child_age: 7,
    last_heartbeat_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
  },
  {
    id: 'mock-3',
    device_id: 'dev-ana-001',
    device_name: 'PC de Ana',
    platform: 'windows',
    device_type: 'computer',
    status: 'offline',
    is_paused: false,
    screen_time_limit_minutes: 240,
    screen_time_used_today_minutes: 190,
    curfew_enabled: true,
    app_blocking_enabled: true,
    website_filter_enabled: true,
    child_name: 'Ana',
    child_age: 15,
    last_heartbeat_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
  },
];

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
  const [devices, setDevices] = useState<ChildDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isMock, setIsMock] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  const fetchDevices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = session?.access_token;
      const res = await fetch('/api/child-devices', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: AbortSignal.timeout(6000),
      });

      if (res.status === 401) {
        setDevices(MOCK_DEVICES);
        setIsMock(true);
        return;
      }

      if (!res.ok) throw new Error(`Error ${res.status}`);

      const data = await res.json();
      const list: ChildDevice[] = Array.isArray(data?.devices) ? data.devices : [];
      setDevices(list.length > 0 ? list : MOCK_DEVICES);
      setIsMock(list.length === 0);
    } catch {
      setDevices(MOCK_DEVICES);
      setIsMock(true);
      setError('No se pudo conectar al backend. Mostrando datos de demostración.');
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  useEffect(() => {
    void fetchDevices();
  }, [fetchDevices]);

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
                  Instalá el agente ByeBut en el dispositivo del menor para obtener el código de
                  vinculación.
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
                    className="uppercase font-mono tracking-widest"
                  />
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium leading-none">Límite por edad sugerido</p>
                  <div className="grid gap-2">
                    {[
                      { range: '0–5', label: 'Pequeños', limit: '1h/día', curfew: '20:00' },
                      { range: '6–12', label: 'Niños', limit: '2h/día', curfew: '21:00' },
                      { range: '13–17', label: 'Adolescentes', limit: '4h/día', curfew: '22:00' },
                    ].map((preset) => (
                      <div
                        key={preset.range}
                        className="flex items-center justify-between rounded-md border p-3 hover:bg-accent cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-medium">{preset.label}</p>
                          <p className="text-xs text-muted-foreground">
                            Pantalla: {preset.limit} · Toque de queda: {preset.curfew}
                          </p>
                        </div>
                        <Button variant="outline" size="sm">
                          Usar
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button type="submit" id="save-child-btn" onClick={() => setDialogOpen(false)}>
                  Vincular dispositivo
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {isMock && (
        <div className="flex items-center gap-2 rounded-md border border-amber-800/60 bg-amber-950/40 px-4 py-2 text-xs text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            {error ??
              'Backend offline — mostrando datos de demostración. Los controles no están activos.'}
          </span>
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
                            {device.is_paused && (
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
                              aria-label={`Editar ${device.child_name ?? device.device_name}`}
                            >
                              <Edit className="h-4 w-4" aria-hidden />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Controles para ${device.child_name ?? device.device_name}`}
                            >
                              <Shield className="h-4 w-4" aria-hidden />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Eliminar ${device.child_name ?? device.device_name}`}
                              className="text-destructive hover:text-destructive"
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
    </div>
  );
}
