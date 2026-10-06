import { Activity, AlertCircle, CheckCircle } from 'lucide-react';

export type SystemHealthStatus = 'healthy' | 'degraded' | 'down' | 'unknown';

interface SystemHealthIndicatorProps {
  status: SystemHealthStatus;
  lastCheck?: Date;
  className?: string;
}

const statusConfig: Record<
  SystemHealthStatus,
  {
    label: string;
    color: string;
    icon: any;
    bgColor: string;
    description: string;
  }
> = {
  healthy: {
    label: 'Sistema saludable',
    color: 'text-green-400',
    icon: CheckCircle,
    bgColor: 'bg-green-500',
    description: 'Todos los sistemas operativos',
  },
  degraded: {
    label: 'Sistema degradado',
    color: 'text-amber-400',
    icon: AlertCircle,
    bgColor: 'bg-amber-500',
    description: 'Algunos servicios con problemas',
  },
  down: {
    label: 'Sistema caído',
    color: 'text-red-400',
    icon: AlertCircle,
    bgColor: 'bg-red-500',
    description: 'Servicios no disponibles',
  },
  unknown: {
    label: 'Estado desconocido',
    color: 'text-slate-400',
    icon: Activity,
    bgColor: 'bg-slate-500',
    description: 'No se puede determinar el estado',
  },
};

export function SystemHealthIndicator({
  status,
  lastCheck,
  className = '',
}: SystemHealthIndicatorProps) {
  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <div className={`flex items-center gap-2 ${className}`} title={config.description}>
      <div
        className={`w-2 h-2 rounded-full ${config.bgColor} ${status === 'healthy' ? 'animate-pulse' : ''}`}
      />
      <Icon className={`w-4 h-4 ${config.color}`} />
      {lastCheck && (
        <span className="text-xs text-slate-500">{new Date(lastCheck).toLocaleTimeString()}</span>
      )}
    </div>
  );
}

export default SystemHealthIndicator;
