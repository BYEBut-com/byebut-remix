import { Bell, Wifi, Clock, Mail } from 'lucide-react';

interface NotificationPreferences {
  emailAlerts: boolean;
  connectivityAlerts: boolean;
  curfewAlerts: boolean;
}

interface NotificationSettingsModalProps {
  isOpen: boolean;
  preferences: NotificationPreferences;
  onPreferencesChange: (preferences: NotificationPreferences) => void;
  onSave: () => void;
  onClose: () => void;
}

export default function NotificationSettingsModal({
  isOpen,
  preferences,
  onPreferencesChange,
  onSave,
  onClose
}: NotificationSettingsModalProps) {
  if (!isOpen) return null;

  const togglePreference = (key: keyof NotificationPreferences) => {
    onPreferencesChange({
      ...preferences,
      [key]: !preferences[key]
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-md w-full">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-teal-400" />
            Configuración de Alertas
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>
        
        <div className="space-y-4">
          <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5 text-amber-400" />
                <div>
                  <p className="text-white font-medium text-sm">Alertas de Conectividad</p>
                  <p className="text-slate-400 text-xs">Recibe notificaciones cuando los dispositivos se desconecten</p>
                </div>
              </div>
              <button
                onClick={() => togglePreference('connectivityAlerts')}
                className={`w-12 h-6 rounded-full transition-colors ${preferences.connectivityAlerts ? 'bg-teal-600' : 'bg-slate-700'}`}
              >
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${preferences.connectivityAlerts ? 'translate-x-6' : 'translate-x-0.5'}`} />
              </button>
            </div>
          </div>

          <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-red-400" />
                <div>
                  <p className="text-white font-medium text-sm">Alertas de Curfew</p>
                  <p className="text-slate-400 text-xs">Notificaciones cuando se active el horario de descanso</p>
                </div>
              </div>
              <button
                onClick={() => togglePreference('curfewAlerts')}
                className={`w-12 h-6 rounded-full transition-colors ${preferences.curfewAlerts ? 'bg-teal-600' : 'bg-slate-700'}`}
              >
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${preferences.curfewAlerts ? 'translate-x-6' : 'translate-x-0.5'}`} />
              </button>
            </div>
          </div>

          <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-blue-400" />
                <div>
                  <p className="text-white font-medium text-sm">Alertas por Email</p>
                  <p className="text-slate-400 text-xs">Recibe copia de alertas importantes en tu email</p>
                </div>
              </div>
              <button
                onClick={() => togglePreference('emailAlerts')}
                className={`w-12 h-6 rounded-full transition-colors ${preferences.emailAlerts ? 'bg-teal-600' : 'bg-slate-700'}`}
              >
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${preferences.emailAlerts ? 'translate-x-6' : 'translate-x-0.5'}`} />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-700">
          <button
            onClick={onSave}
            className="w-full px-4 py-2 bg-teal-600 hover:bg-teal-700 rounded-xl text-sm font-bold text-white transition-all cursor-pointer"
          >
            Guardar Cambios
          </button>
        </div>
      </div>
    </div>
  );
}