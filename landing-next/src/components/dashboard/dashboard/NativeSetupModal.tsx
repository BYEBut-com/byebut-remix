import { ShieldCheck, Smartphone, Settings } from 'lucide-react';
import type { ChildDevice } from '../../../lib/api';

interface NativeSetupModalProps {
  isOpen: boolean;
  childDevices: ChildDevice[];
  nativeSetupStatus: Record<string, 'configured' | 'pending' | 'skipped'>;
  onClose: () => void;
  onConfigureDevice: (deviceId: string) => void;
}

export default function NativeSetupModal({
  isOpen,
  childDevices,
  nativeSetupStatus,
  onClose,
  onConfigureDevice,
}: NativeSetupModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-400" />
            Configuración Nativa del Sistema
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            ✕
          </button>
        </div>

        <div className="space-y-6">
          {/* Info Box */}
          <div className="bg-teal-500/10 border border-teal-500/30 rounded-xl p-4">
            <div className="flex gap-3">
              <ShieldCheck className="w-5 h-5 text-teal-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-teal-200 font-medium mb-1">¿Por qué configurar esto?</p>
                <p className="text-teal-300/80 text-sm leading-relaxed">
                  La configuración nativa del sistema complementa la app de ByeBut. Mientras ByeBut
                  monitorea y alerta, el control nativo del sistema asegura que las reglas se
                  cumplan incluso si la app se cierra o se desinstala. Es como tener doble
                  protección.
                </p>
              </div>
            </div>
          </div>

          {/* Device Status */}
          <div className="space-y-4">
            <h4 className="text-white font-bold">Estado de Configuración por Dispositivo</h4>
            {childDevices.map((device) => (
              <div
                key={device.id}
                className="bg-slate-800/50 border border-slate-700 rounded-xl p-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Smartphone className="w-5 h-5 text-slate-400" />
                    <div>
                      <p className="text-white font-medium">{device.device_name}</p>
                      <p className="text-slate-400 text-xs">{device.platform}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {nativeSetupStatus[device.id] === 'configured' && (
                      <span className="px-2 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-xs font-bold">
                        Configurado
                      </span>
                    )}
                    {nativeSetupStatus[device.id] === 'pending' && (
                      <span className="px-2 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-lg text-xs font-bold">
                        Pendiente
                      </span>
                    )}
                    {nativeSetupStatus[device.id] === 'skipped' && (
                      <span className="px-2 py-1 bg-slate-500/20 text-slate-400 border border-slate-500/30 rounded-lg text-xs font-bold">
                        Saltado
                      </span>
                    )}
                    <button
                      onClick={() => onConfigureDevice(device.id)}
                      className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors cursor-pointer"
                      title="Configurar"
                    >
                      <Settings className="w-4 h-4 text-slate-300" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Quick Links */}
          <div className="grid grid-cols-2 gap-4">
            <a
              href="https://support.apple.com/guide/iphone/iph8ec39cfed/ios"
              target="_blank"
              rel="noopener noreferrer"
              className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 hover:bg-blue-500/20 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 mb-2">
                <Smartphone className="w-5 h-5 text-blue-400" />
                <span className="text-white font-medium text-sm">iOS Screen Time</span>
              </div>
              <p className="text-blue-300/80 text-xs">Guía oficial de Apple</p>
            </a>
            <a
              href="https://families.google.com/familylink/"
              target="_blank"
              rel="noopener noreferrer"
              className="bg-green-500/10 border border-green-500/30 rounded-xl p-4 hover:bg-green-500/20 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 mb-2">
                <Smartphone className="w-5 h-5 text-green-400" />
                <span className="text-white font-medium text-sm">Google Family Link</span>
              </div>
              <p className="text-green-300/80 text-xs">Control parental de Google</p>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
