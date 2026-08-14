import { Pause, Clock, Zap, BarChart3 } from 'lucide-react';
import { SlideIn } from '../../ui/StateTransition';

interface QuickAction {
  icon: any;
  title: string;
  description: string;
  variant: 'danger' | 'warning' | 'success' | 'normal';
  onClick: () => void;
  loading?: boolean;
}

interface QuickActionsProps {
  onAddChild?: () => void;
  onLinkDevice?: () => void;
  onRefresh?: () => void;
  onPauseAll?: () => void;
  onAddExtraTime?: () => void;
  onSwarmReports?: () => void;
  demoLoading?: boolean;
}

export default function QuickActions({
  onAddChild = () => {},
  onLinkDevice = () => {},
  onRefresh = () => {},
  onPauseAll = () => {},
  onAddExtraTime = () => {},
  onSwarmReports = () => {},
  demoLoading = false
}: QuickActionsProps) {
  const actions: QuickAction[] = [
    ...(onPauseAll !== (() => {}) ? [{
      icon: Pause,
      title: 'Pausar internet',
      description: 'Desconectar todos los dispositivos ahora',
      variant: 'danger' as const,
      onClick: onPauseAll
    }] : []),
    ...(onAddExtraTime !== (() => {}) ? [{
      icon: Clock,
      title: 'Agregar tiempo extra',
      description: 'Dar 30 minutos adicionales a la familia',
      variant: 'warning' as const,
      onClick: onAddExtraTime
    }] : []),
    ...(onSwarmReports !== (() => {}) ? [{
      icon: BarChart3,
      title: 'Ver reportes de actividad',
      description: 'Últimas decisiones y explicaciones',
      variant: 'normal' as const,
      onClick: onSwarmReports
    }] : [])
  ];

  const getVariantStyles = (variant: QuickAction['variant']) => {
    switch (variant) {
      case 'danger':
        return 'bg-red-950/30 border-red-600/40 hover:bg-red-950/50 hover:border-red-500/60 group-hover:shadow-red-500/20';
      case 'warning':
        return 'bg-amber-950/30 border-amber-600/40 hover:bg-amber-950/50 hover:border-amber-500/60 group-hover:shadow-amber-500/20';
      case 'success':
        return 'bg-emerald-950/30 border-emerald-600/40 hover:bg-emerald-950/50 hover:border-emerald-500/60 group-hover:shadow-emerald-500/20';
      case 'normal':
        return 'bg-slate-800/50 border-slate-700 hover:bg-slate-800 group-hover:shadow-slate-500/20';
      default:
        return 'bg-slate-800/50 border-slate-700 hover:bg-slate-800';
    }
  };

  const getIconColor = (variant: QuickAction['variant']) => {
    switch (variant) {
      case 'danger':
        return 'text-red-400';
      case 'warning':
        return 'text-amber-400';
      case 'success':
        return 'text-emerald-400';
      case 'normal':
        return 'text-slate-400';
      default:
        return 'text-slate-400';
    }
  };

  return (
    <SlideIn>
      <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
        <Zap className="w-5 h-5 text-orange-400 animate-pulse" />
        Acciones rápidas
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {actions.map((action, index) => {
          const Icon = action.icon;
          return (
            <button
              key={index}
              onClick={action.onClick}
              disabled={action.loading}
              className={`group relative p-4 rounded-2xl border transition-all duration-300 cursor-pointer hover:scale-105 hover:shadow-lg ${getVariantStyles(action.variant)} ${action.loading ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <div className="flex items-start gap-3">
                <div className={`p-2 rounded-xl bg-slate-900/50 ${getIconColor(action.variant)}`}>
                  {action.loading ? (
                    <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Icon className="w-5 h-5" />
                  )}
                </div>
                <div className="flex-1 text-left">
                  <p className="text-white font-bold text-sm">{action.title}</p>
                  <p className="text-slate-400 text-xs mt-1">{action.description}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </SlideIn>
  );
}