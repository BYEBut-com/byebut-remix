'use client';

import { useState, useEffect } from 'react';
import {
  Tv,
  Wifi,
  WifiOff,
  Lock,
  Leaf,
  Zap,
  Scan,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Send,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface SmartTvDevice {
  id: string;
  deviceId?: string;
  deviceName: string;
  brand: string;
  osType: string;
  status:
    'online' | 'offline' | 'locked' | 'ambient' | 'curfew' | 'eco_dimmed' | 'suspended' | string;
  ipAddress?: string;
  isPaired?: boolean;
  pairingCode?: string;
  dailyLimitMinutes?: number;
  bedtimeStart?: string;
  bedtimeEnd?: string;
  lastHeartbeat?: string;
  commercialConfig?: any;
}

interface TvStats {
  sessions: number;
  totalMinutes: number;
  co2GramsAvoided: number;
  byMode?: Record<string, number>;
  lastSessionAt?: string;
}

interface SmartTvControlPanelProps {
  tenantId?: string;
}

const COMMAND_LABELS: Record<string, { label: string; color: string; emoji: string }> = {
  lock: { label: 'Bloquear TV', color: 'bg-rose-500 hover:bg-rose-400', emoji: '🔒' },
  unlock: { label: 'Desbloquear', color: 'bg-emerald-500 hover:bg-emerald-400', emoji: '🔓' },
  ambient: { label: 'Modo Ambient', color: 'bg-blue-500 hover:bg-blue-400', emoji: '🌙' },
  power_off: { label: 'Apagar TV', color: 'bg-slate-600 hover:bg-slate-500', emoji: '⏻' },
  notify: { label: 'Enviar Aviso', color: 'bg-amber-500 hover:bg-amber-400', emoji: '📢' },
  eco_dim: { label: 'Eco-Dim', color: 'bg-amber-600 hover:bg-amber-500', emoji: '🌗' },
  eco_bright: { label: 'Brillo pleno', color: 'bg-emerald-600 hover:bg-emerald-500', emoji: '✨' },
};

const formatCo2 = (grams: number): string =>
  grams >= 1000 ? `${(grams / 1000).toFixed(2)} kg CO₂` : `${Math.round(grams)} g CO₂`;

const timeAgo = (iso?: string): string => {
  if (!iso) return 'Sin sesiones registradas';
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff) || diff < 0) return 'recién';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'hace instantes';
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `hace ${days} d`;
};

export default function SmartTvControlPanel({ tenantId }: SmartTvControlPanelProps) {
  const [tvs, setTvs] = useState<SmartTvDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [sendingCommand, setSendingCommand] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [pairingCode, setPairingCode] = useState('');
  const [pairing, setPairing] = useState(false);
  const [stats, setStats] = useState<Record<string, TvStats | null>>({});
  const [statsLoading, setStatsLoading] = useState<Record<string, boolean>>({});

  const showToast = (text: string, ok = true) => {
    setToastMsg({ text, ok });
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Fetch paired TVs for this user
  const fetchTvs = async () => {
    try {
      const res = await authenticatedFetch('/api/v1/smart-tv/my-tvs').catch(() => null);

      if (res && res.ok) {
        const data = await res.json();
        const list: SmartTvDevice[] = data.data || [];
        setTvs(list);
        // Refrescar stats de cada TV vinculada
        list.forEach((tv) => fetchStats(tv.id));
      } else {
        setTvs([]);
      }
    } catch (e) {
      console.warn('[SmartTvControlPanel] No se pudieron cargar las TVs:', e);
      setTvs([]);
    }
  };

  const fetchStats = async (tvId: string) => {
    setStatsLoading((prev) => ({ ...prev, [tvId]: true }));
    try {
      const res = await authenticatedFetch(`/api/v1/smart-tv/${tvId}/stats`).catch(() => null);
      if (res && res.ok) {
        const data = await res.json();
        setStats((prev) => ({ ...prev, [tvId]: data.data ?? null }));
      } else {
        setStats((prev) => ({ ...prev, [tvId]: null }));
      }
    } catch {
      setStats((prev) => ({ ...prev, [tvId]: null }));
    } finally {
      setStatsLoading((prev) => ({ ...prev, [tvId]: false }));
    }
  };

  const pairTv = async () => {
    const code = pairingCode.trim().toUpperCase();
    if (!code) {
      showToast('⚠️ Ingresá un código de vinculación (TV-XXXX)', false);
      return;
    }
    setPairing(true);
    try {
      const res = await authenticatedFetch('/api/v1/smart-tv/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairingCode: code }),
      }).catch(() => null);

      if (res && res.ok) {
        showToast('✅ TV vinculada correctamente');
        setPairingCode('');
        fetchTvs();
      } else {
        let msg = '⚠️ No se pudo vincular la TV';
        try {
          const err = await res?.json();
          if (err?.message) msg = `⚠️ ${err.message}`;
        } catch {
          /* respuesta sin JSON */
        }
        showToast(msg, false);
      }
    } catch {
      showToast('⚠️ Sin conexión con el servidor', false);
    } finally {
      setPairing(false);
    }
  };

  useEffect(() => {
    fetchTvs();
  }, [tenantId]);

  const sendCommand = async (tvId: string, command: string) => {
    setSendingCommand(`${tvId}-${command}`);
    try {
      const res = await authenticatedFetch(`/api/v1/smart-tv/${tvId}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command }),
      }).catch(() => null);

      if (res && res.ok) {
        showToast(`✅ Comando "${COMMAND_LABELS[command]?.label}" enviado`);
        // Optimistic status update
        setTvs((prev) =>
          prev.map((tv) => {
            if (tv.id !== tvId) return tv;
            return {
              ...tv,
              status:
                command === 'lock'
                  ? 'locked'
                  : command === 'unlock' || command === 'ambient' || command === 'eco_bright'
                    ? 'online'
                    : command === 'eco_dim'
                      ? 'eco_dimmed'
                      : tv.status,
            };
          })
        );
      } else {
        showToast('⚠️ Error al enviar el comando', false);
      }
    } catch {
      showToast('⚠️ Sin conexión con el servidor', false);
    } finally {
      setSendingCommand(null);
    }
  };

  const scanLan = async () => {
    setScanning(true);
    try {
      const res = await authenticatedFetch('/api/v1/smart-tv/scan-lan', {
        method: 'POST',
      }).catch(() => null);

      if (res && res.ok) {
        const data = await res.json();
        showToast(`🔍 Escaneo completado: ${data.count ?? 0} TV(s) detectada(s) en la red`);
        fetchTvs();
      } else {
        showToast('⚠️ Error al escanear la red', false);
      }
    } finally {
      setScanning(false);
    }
  };

  const statusColor = (s: string) =>
    s === 'online'
      ? 'bg-emerald-500'
      : s === 'locked'
        ? 'bg-rose-500'
        : s === 'ambient'
          ? 'bg-blue-500'
          : s === 'eco_dimmed'
            ? 'bg-amber-500'
            : s === 'suspended'
              ? 'bg-slate-500'
              : 'bg-slate-600';

  const statusLabel = (s: string) =>
    s === 'online'
      ? 'En línea'
      : s === 'locked'
        ? 'Bloqueada'
        : s === 'ambient'
          ? 'Ambient'
          : s === 'eco_dimmed'
            ? 'Eco-Dimming'
            : s === 'curfew'
              ? 'Toque de queda'
              : s === 'suspended'
                ? 'Suspendida'
                : 'Offline';

  return (
    <div className="space-y-4">
      {/* Toast */}
      {toastMsg && (
        <div
          className={`fixed top-6 right-6 z-50 px-5 py-3 rounded-2xl text-sm font-bold shadow-2xl transition-all ${toastMsg.ok ? 'bg-orange-500 text-white' : 'bg-rose-600 text-white'}`}
        >
          {toastMsg.text}
        </div>
      )}

      {/* Action Row */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">
          {tvs.length === 0
            ? 'No hay Smart TVs vinculadas. Empareja una desde la pantalla de la TV.'
            : `${tvs.length} TV(s) vinculada(s)`}
        </p>
        <button
          onClick={scanLan}
          disabled={scanning}
          className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 rounded-xl transition-all cursor-pointer"
        >
          {scanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Scan className="w-4 h-4" />}
          Escanear Red Wi-Fi
        </button>
      </div>

      {/* Pairing UI */}
      <div className="flex flex-col sm:flex-row gap-2 p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
        <input
          type="text"
          value={pairingCode}
          onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
          placeholder="Código de vinculación (TV-XXXX)"
          maxLength={12}
          className="flex-1 px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500/50 font-mono tracking-wider"
          onKeyDown={(e) => e.key === 'Enter' && pairTv()}
        />
        <button
          onClick={pairTv}
          disabled={pairing || !pairingCode.trim()}
          className="flex items-center justify-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          {pairing ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )}
          {pairing ? 'Vinculando…' : 'Vincular TV'}
        </button>
      </div>

      {/* TV Cards Grid */}
      {tvs.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-slate-900/60 border border-slate-800 text-slate-500">
          <Tv className="w-12 h-12 mx-auto mb-3 text-slate-600" />
          <p>
            Abre la app de ByeBut en tu Smart TV en{' '}
            <strong className="text-slate-300">http://tuip:3100/tv</strong> para vincularla.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tvs.map((tv) => (
            <div
              key={tv.id}
              className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition-all"
            >
              {/* TV Header */}
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-bold text-white text-sm flex items-center gap-2">
                    <Tv className="w-4 h-4 text-amber-400" />
                    {tv.deviceName}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {tv.brand} · {tv.osType} {tv.pairingCode && `· ${tv.pairingCode}`}
                  </p>
                </div>
                <span
                  className={`flex items-center gap-1.5 text-xs font-bold text-white px-2.5 py-1 rounded-xl ${statusColor(tv.status)}`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white/80 animate-pulse" />
                  {statusLabel(tv.status)}
                </span>
              </div>

              {/* CO2 badge if eco_dimmed */}
              {tv.status === 'eco_dimmed' && (
                <div className="mb-3 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-center gap-2">
                  <Leaf className="w-3.5 h-3.5" />
                  Eco-Dimming 50% activo (-105W) · ahorrando ~63g CO₂/hora
                </div>
              )}

              {/* Stats por TV */}
              <div className="mb-3 px-3 py-2 rounded-xl bg-slate-800/60 border border-slate-700/60 text-xs text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
                {statsLoading[tv.id] ? (
                  <span className="flex items-center gap-1.5 text-slate-500">
                    <RefreshCw className="w-3 h-3 animate-spin" /> Cargando stats…
                  </span>
                ) : stats[tv.id] ? (
                  <>
                    <span>
                      📺 <strong>{stats[tv.id]!.sessions}</strong> sesiones
                    </span>
                    <span>
                      ⏱ <strong>{stats[tv.id]!.totalMinutes}</strong> min totales
                    </span>
                    <span className="text-emerald-300">
                      🌱 <strong>{formatCo2(stats[tv.id]!.co2GramsAvoided ?? 0)}</strong> evitados
                      (estimado)
                    </span>
                    <span className="text-slate-500">· {timeAgo(stats[tv.id]!.lastSessionAt)}</span>
                  </>
                ) : (
                  <button
                    onClick={() => fetchStats(tv.id)}
                    className="text-amber-400 hover:text-amber-300 font-bold cursor-pointer"
                  >
                    Ver estadísticas
                  </button>
                )}
              </div>

              {/* Link a la página agente de la TV */}
              <a
                href={`/tv?device=${encodeURIComponent(tv.deviceId || tv.id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-3 flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition-all"
              >
                <Tv className="w-3.5 h-3.5 text-amber-400" />
                Abrir agente TV ↗
              </a>

              {/* Command Buttons */}
              <div className="grid grid-cols-3 gap-2 mt-3">
                {Object.entries(COMMAND_LABELS).map(([cmd, meta]) => {
                  const isBusy = sendingCommand === `${tv.id}-${cmd}`;
                  return (
                    <button
                      key={cmd}
                      onClick={() => sendCommand(tv.id, cmd)}
                      disabled={!!sendingCommand}
                      className={`${meta.color} text-white text-xs font-bold py-2 px-1 rounded-xl transition-all cursor-pointer flex flex-col items-center gap-1 disabled:opacity-50`}
                    >
                      {isBusy ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <span className="text-lg leading-none">{meta.emoji}</span>
                      )}
                      <span className="leading-tight text-center">{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ROI Callout */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-950/30 to-slate-900 border border-amber-500/30 flex items-center justify-between">
        <div>
          <p className="text-xs text-amber-300 font-bold mb-0.5">
            MODO ECO TIMING / COMERCIAL ACTIVO
          </p>
          <p className="text-lg font-black text-white">
            Control parental y ahorro de energía en tiempo real para hogares y empresas
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Protocolo BEDS-2026 · Scope 2 ISO 14064</p>
        </div>
        <a
          href="/tv"
          target="_blank"
          className="px-4 py-2 bg-amber-500 text-slate-950 text-xs font-black rounded-xl hover:bg-amber-400 transition-all whitespace-nowrap"
        >
          Ver Dashboard TV →
        </a>
      </div>
    </div>
  );
}
