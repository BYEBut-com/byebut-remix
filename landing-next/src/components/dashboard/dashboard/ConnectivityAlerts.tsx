import { WifiOff, AlertTriangle, RefreshCw } from 'lucide-react';

interface ConnectivityAlertsProps {
  sidecarDown?: boolean;
  sidecarDownTimestamp?: Date | null;
  connectivityAlerts?: string[];
  onDismissAlert?: (alert: string) => void;
  onRetrySwarm?: () => void;
}

export default function ConnectivityAlerts({
  sidecarDown = false,
  sidecarDownTimestamp = null,
  connectivityAlerts = [],
  onDismissAlert = () => {},
  onRetrySwarm = () => {},
}: ConnectivityAlertsProps) {
  const formatDowntime = (timestamp: Date | null) => {
    if (!timestamp) return '';
    const now = new Date();
    const diff = Math.floor((now.getTime() - timestamp.getTime()) / 1000);
    if (diff < 60) return `${diff}s`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    return `${Math.floor(diff / 3600)}h`;
  };

  return (
    <>
      {/* System Connectivity Alert */}
      {sidecarDown && (
        <div className="bg-gradient-to-r from-red-950/40 to-orange-950/40 border border-red-600/50 rounded-2xl p-4 flex items-start gap-3 animate-fadeInUp relative overflow-hidden shadow-lg shadow-red-900/20 mb-4">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-red-500/10 to-transparent animate-shimmer" />
          <WifiOff className="w-6 h-6 text-red-400 shrink-0 mt-0.5 animate-pulse" />
          <div className="flex-1 relative z-10">
            <div className="flex items-center gap-2">
              <p className="text-red-200 font-bold text-sm">Sistema temporalmente no disponible</p>
              <span className="px-2 py-0.5 bg-red-600/30 border border-red-600/40 rounded text-xs font-bold text-red-300 uppercase">
                Conexión perdida
              </span>
              {sidecarDownTimestamp && (
                <span className="px-2 py-0.5 bg-red-600/20 border border-red-600/30 rounded text-xs font-mono text-red-300">
                  Hace {formatDowntime(sidecarDownTimestamp)}
                </span>
              )}
            </div>
            <p className="text-orange-300/80 text-xs mt-1.5">
              El análisis inteligente está en mantenimiento. Los controles básicos siguen
              funcionando normalmente. Volveremos pronto.
            </p>
            {sidecarDownTimestamp && (
              <p className="text-red-400/60 text-xs mt-1">
                Tiempo sin conexión:{' '}
                {Math.floor((Date.now() - sidecarDownTimestamp.getTime()) / 60000)} minutos
              </p>
            )}
          </div>
          <button
            onClick={onRetrySwarm}
            className="px-3 py-1.5 bg-red-600/30 hover:bg-red-600/40 border border-red-600/40 rounded-lg text-xs font-bold text-red-200 transition-all flex items-center gap-2 cursor-pointer hover:scale-105 relative z-10"
          >
            <RefreshCw className="w-3 h-3" />
            Reintentar
          </button>
        </div>
      )}

      {/* Connectivity Alerts */}
      {connectivityAlerts.length > 0 && (
        <div className="space-y-2 mb-4">
          {connectivityAlerts.map((alert, index) => (
            <div
              key={index}
              className="bg-amber-950/40 border border-amber-600/50 rounded-xl p-3 flex items-start gap-2 animate-fadeIn"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-amber-200 text-sm">{alert}</p>
              </div>
              <button
                onClick={() => onDismissAlert(alert)}
                className="text-amber-400 hover:text-amber-200 transition-colors"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
