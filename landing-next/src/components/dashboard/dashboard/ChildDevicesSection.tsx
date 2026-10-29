import { useState, useEffect, useCallback } from 'react';
import { QrCode, Download, ArrowRight, Shield, Zap, Wifi } from 'lucide-react';
import ChildDeviceCard from './ChildDeviceCard';
import type { ChildDevice, DeviceCommand } from '../../../lib/api';
import { childDevicesApi } from '../../../lib/api';
import InstallWizard from '../InstallWizard';

interface ChildDevicesSectionProps {
  childDevices: ChildDevice[];
  childDevicesScreenTime: Record<string, { total_minutes: number; session_count: number }>;
  onPauseChildDevice: (deviceId: string) => Promise<void> | void;
  onResumeChildDevice: (deviceId: string) => Promise<void> | void;
  onForceReactivation: (deviceId: string) => void;
  onShowLinkModal: () => void;
}

// Mapa: device_id → último comando
type CommandsMap = Record<string, DeviceCommand>;

export default function ChildDevicesSection({
  childDevices,
  childDevicesScreenTime,
  onPauseChildDevice,
  onResumeChildDevice,
  onForceReactivation,
  onShowLinkModal,
}: ChildDevicesSectionProps) {
  const [showInstallWizard, setShowInstallWizard] = useState(false);
  const [lastCommands, setLastCommands] = useState<CommandsMap>({});
  const [pausingIds, setPausingIds] = useState<Set<string>>(new Set());

  // Cargar el último comando de cada dispositivo
  const fetchLastCommands = useCallback(async () => {
    if (childDevices.length === 0) return;

    const updates: CommandsMap = {};
    await Promise.allSettled(
      childDevices.map(async (device) => {
        const res = await childDevicesApi.listCommands(device.device_id, 1);
        if (!res.error && res.data?.commands?.[0]) {
          updates[device.device_id] = res.data.commands[0];
        }
      })
    );
    setLastCommands((prev) => ({ ...prev, ...updates }));
  }, [childDevices]);

  // Polling de comandos: cada 5s mientras haya comandos pending/delivered
  useEffect(() => {
    fetchLastCommands();

    const hasPendingCommands = Object.values(lastCommands).some(
      (cmd) => cmd.status === 'pending' || cmd.status === 'delivered'
    );

    // Si hay comandos pendientes pollemos más rápido (5s), si no más despacio (30s)
    const interval = setInterval(fetchLastCommands, hasPendingCommands ? 5_000 : 30_000);
    return () => clearInterval(interval);
  }, [fetchLastCommands, childDevices.length]);

  const handlePause = async (device: ChildDevice) => {
    const key = device.device_id;
    setPausingIds((prev) => new Set(prev).add(key));
    try {
      await onPauseChildDevice(device.id);
      // Refrescar comandos inmediatamente para ver el pending
      await fetchLastCommands();
    } finally {
      setPausingIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const handleResume = async (device: ChildDevice) => {
    const key = device.device_id;
    setPausingIds((prev) => new Set(prev).add(key));
    try {
      await onResumeChildDevice(device.id);
      await fetchLastCommands();
    } finally {
      setPausingIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-teal-400" />
          Dispositivos protegidos
        </h2>
        {childDevices.length > 0 && (
          <button
            onClick={() => setShowInstallWizard(true)}
            className="flex items-center gap-2 px-4 py-2 bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-300 rounded-xl text-sm font-bold transition-all cursor-pointer hover:scale-105"
          >
            <Download className="w-4 h-4" />
            Agregar dispositivo
          </button>
        )}
      </div>

      {childDevices.length === 0 ? (
        <div className="relative overflow-hidden rounded-2xl border border-slate-700/60 bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950/20 p-8">
          {/* Background glow */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-teal-500/5 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 text-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500/20 to-emerald-500/20 border border-teal-500/30 flex items-center justify-center mx-auto mb-4">
              <Shield className="w-8 h-8 text-teal-400" />
            </div>
            <h3 className="text-lg font-black text-white mb-2">Protegé el primer dispositivo</h3>
            <p className="text-sm text-slate-400 max-w-sm mx-auto leading-relaxed">
              Instalá el agente ByeBut en el dispositivo de tu hijo para activar el control parental
              en tiempo real.
            </p>
          </div>

          {/* Two options */}
          <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Primary: Install Wizard */}
            <button
              onClick={() => setShowInstallWizard(true)}
              className="group relative flex flex-col items-start gap-4 p-5 bg-gradient-to-br from-teal-600 to-emerald-600 rounded-2xl shadow-xl shadow-teal-900/40 hover:shadow-teal-500/30 hover:scale-[1.03] active:scale-95 transition-all duration-200 cursor-pointer overflow-hidden text-left"
            >
              {/* Shimmer */}
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                  <Download className="w-5 h-5 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-xs font-black text-teal-100 uppercase tracking-wider">
                      Recomendado
                    </span>
                    <span className="px-1.5 py-0.5 bg-white/20 rounded-full text-[10px] font-bold text-white">
                      Rust Agent
                    </span>
                  </div>
                  <p className="font-black text-white text-base leading-tight">
                    Instalar en 1 clic
                  </p>
                </div>
              </div>
              <p className="text-sm text-teal-100/80 leading-relaxed">
                Descargá e instalá el agente nativo. Enforcement real vía Windows Firewall — sin
                configuración manual.
              </p>
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                Empezar instalación
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </button>

            {/* Secondary: Link by code */}
            <button
              onClick={onShowLinkModal}
              className="group flex flex-col items-start gap-4 p-5 bg-slate-800/60 border border-slate-700 rounded-2xl hover:border-teal-600/40 hover:bg-slate-800/80 hover:scale-[1.02] active:scale-95 transition-all duration-200 cursor-pointer text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-700 border border-slate-600 flex items-center justify-center">
                  <QrCode className="w-5 h-5 text-slate-300" />
                </div>
                <p className="font-black text-white text-base leading-tight">Ya tengo el agente</p>
              </div>
              <p className="text-sm text-slate-400 leading-relaxed">
                Si ya instalaste el agente, ingresá el código de 6 dígitos que aparece en su
                pantalla.
              </p>
              <div className="flex items-center gap-2 text-slate-400 group-hover:text-teal-400 font-bold text-sm transition-colors">
                Vincular por código
                <Wifi className="w-4 h-4" />
              </div>
            </button>
          </div>

          {/* Trust micro-copy */}
          <div className="relative z-10 flex items-center justify-center gap-6 mt-6 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <Shield className="w-3 h-3 text-teal-700" /> Instalación segura
            </span>
            <span className="flex items-center gap-1.5">
              <Zap className="w-3 h-3 text-teal-700" /> Menos de 2 minutos
            </span>
            <span className="flex items-center gap-1.5">
              <Wifi className="w-3 h-3 text-teal-700" /> Conexión cifrada
            </span>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {childDevices.map((device) => (
            <ChildDeviceCard
              key={device.id}
              device={device}
              onPause={() => handlePause(device)}
              onResume={() => handleResume(device)}
              screenTimeData={childDevicesScreenTime[device.id]}
              onForceReactivation={() => onForceReactivation(device.id)}
              lastCommand={lastCommands[device.device_id]}
              isPausing={pausingIds.has(device.device_id)}
            />
          ))}
        </div>
      )}

      {/* Install Wizard Modal */}
      <InstallWizard
        isOpen={showInstallWizard}
        onClose={() => setShowInstallWizard(false)}
        showConnectStep={true}
      />
    </section>
  );
}
