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

interface SmartTvDevice {
  id: string;
  deviceName: string;
  brand: string;
  osType: string;
  status: string;
  ipAddress?: string;
  pairingCode?: string;
  lastHeartbeat?: string;
  commercialConfig?: any;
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
};

export default function SmartTvControlPanel({ tenantId }: SmartTvControlPanelProps) {
  const [tvs, setTvs] = useState<SmartTvDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [sendingCommand, setSendingCommand] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const showToast = (text: string, ok = true) => {
    setToastMsg({ text, ok });
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Fetch paired TVs for this user
  const fetchTvs = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/v1/smart-tv/my-tvs', {
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => null);

      if (res && res.ok) {
        const data = await res.json();
        setTvs(data.data || []);
      }
    } catch (e) {
      // fallback mock so dashboard isn't empty during dev
      setTvs([
        {
          id: 'demo-tv-1',
          deviceName: 'Smart TV Salón Principal',
          brand: 'Samsung',
          osType: 'Tizen',
          status: 'online',
          pairingCode: 'TV-7921',
          lastHeartbeat: new Date().toISOString(),
        },
        {
          id: 'demo-tv-2',
          deviceName: 'TV Cuarto Niños',
          brand: 'LG',
          osType: 'webOS',
          status: 'locked',
          pairingCode: 'TV-4433',
          lastHeartbeat: new Date(Date.now() - 120000).toISOString(),
        },
      ]);
    }
  };

  useEffect(() => {
    fetchTvs();
  }, [tenantId]);

  const sendCommand = async (tvId: string, command: string) => {
    setSendingCommand(`${tvId}-${command}`);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/v1/smart-tv/${tvId}/command`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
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
                  : command === 'unlock' || command === 'ambient'
                    ? 'online'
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
      const token = localStorage.getItem('token');
      const res = await fetch('/api/v1/smart-tv/scan-lan', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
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

      {/* TV Cards Grid */}
      {tvs.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-slate-900/60 border border-slate-800 text-slate-500">
          <Tv className="w-12 h-12 mx-auto mb-3 text-slate-600" />
          <p>
            Abre la app de ByeBut en tu Smart TV en{' '}
            <strong className="text-slate-300">http://tuip:3000/tv</strong> para vincularla.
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
          <p className="text-xs text-amber-300 font-bold mb-0.5">MODO CASINO / COMERCIAL ACTIVO</p>
          <p className="text-lg font-black text-white">
            $343,820 USD/año de beneficio para hogares y empresas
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
