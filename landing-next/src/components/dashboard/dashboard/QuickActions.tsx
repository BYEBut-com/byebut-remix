'use client';

/**
 * QuickActions — Acciones Rápidas con Adaptabilidad Contextual
 *
 * Acciones rápidas motivadoras y contextualizadas para cualquier entorno:
 * - Corporativo: Pausa de notificaciones, tiempo de enfoque, reportes de equipo
 * - Escolar: Bloque de estudio, tiempo de investigación, progreso del grupo
 * - Familiar: Tiempo en familia, tiempo libre guiado, resumen familiar
 * - Otro/Personal: Desconexión consciente, tiempo extra, progreso
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import { Pause, Clock, Zap, BarChart3, ShieldCheck, Heart } from 'lucide-react';
import { motion } from 'motion/react';
import { useContextTheme } from '@/contexts/context-theme';

// Constants
const DEFAULT_CONTEXT = 'families';
const LOADING_ANIMATION_DURATION = 0.2;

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
  demoLoading = false,
}: QuickActionsProps) {
  const { config } = useContextTheme();
  const contextType = config.type;

  const getContextualCopy = () => {
    switch (contextType) {
      case 'corporate':
        return {
          pauseTitle: 'Pausa de desconexión',
          pauseDesc: 'Suspender alertas y notificaciones del equipo',
          timeTitle: 'Bloque de enfoque +30m',
          timeDesc: 'Extender tiempo de trabajo profundo',
          reportsTitle: 'Reportes de bienestar',
          reportsDesc: 'Métricas de productividad saludable del equipo',
        };
      case 'school':
        return {
          pauseTitle: 'Modo clase / Enfoque',
          pauseDesc: 'Pausar distracciones digitales en el aula',
          timeTitle: 'Tiempo de estudio +30m',
          timeDesc: 'Habilitar acceso adicional para investigación',
          reportsTitle: 'Progreso del grupo',
          reportsDesc: 'Resumen de atención y bienestar educativo',
        };
      case 'family':
        return {
          pauseTitle: 'Tiempo en familia',
          pauseDesc: 'Desconectar todos los dispositivos para compartir',
          timeTitle: 'Tiempo extra de uso',
          timeDesc: 'Otorgar 30 minutos adicionales de bienestar',
          reportsTitle: 'Actividad de la familia',
          reportsDesc: 'Resumen de hábitos y acuerdos familiares',
        };
      default:
        return {
          pauseTitle: 'Pausa digital',
          pauseDesc: 'Desconectar dispositivos ahora',
          timeTitle: 'Tiempo adicional',
          timeDesc: 'Añadir 30 minutos de sesión',
          reportsTitle: 'Resumen de hábitos',
          reportsDesc: 'Ver estadísticas de avance y bienestar',
        };
    }
  };

  const copy = getContextualCopy();

  const actions: QuickAction[] = [
    {
      icon: Pause,
      title: copy.pauseTitle,
      description: copy.pauseDesc,
      variant: 'warning' as const,
      onClick: onPauseAll,
    },
    {
      icon: Clock,
      title: copy.timeTitle,
      description: copy.timeDesc,
      variant: 'success' as const,
      onClick: onAddExtraTime,
    },
    {
      icon: BarChart3,
      title: copy.reportsTitle,
      description: copy.reportsDesc,
      variant: 'normal' as const,
      onClick: onSwarmReports,
    },
  ];

  const getVariantStyles = (variant: QuickAction['variant']) => {
    switch (variant) {
      case 'danger':
        return 'bg-rose-950/25 border-rose-600/30 hover:bg-rose-950/40 hover:border-rose-500/50 hover:shadow-rose-500/10';
      case 'warning':
        return 'bg-amber-950/25 border-amber-600/30 hover:bg-amber-950/40 hover:border-amber-500/50 hover:shadow-amber-500/10';
      case 'success':
        return 'bg-emerald-950/25 border-emerald-600/30 hover:bg-emerald-950/40 hover:border-emerald-500/50 hover:shadow-emerald-500/10';
      case 'normal':
        return 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70 hover:border-slate-600/60 hover:shadow-blue-500/10';
      default:
        return 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70';
    }
  };

  const getIconColor = (variant: QuickAction['variant']) => {
    switch (variant) {
      case 'danger':
        return 'text-rose-400 bg-rose-500/10';
      case 'warning':
        return 'text-amber-400 bg-amber-500/10';
      case 'success':
        return 'text-emerald-400 bg-emerald-500/10';
      case 'normal':
        return 'text-blue-400 bg-blue-500/10';
      default:
        return 'text-slate-400 bg-slate-500/10';
    }
  };

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-3.5">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-400" />
          Acciones Rápidas
        </h2>
        <span className="text-xs text-slate-400 font-medium">Respuestas en un clic</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {actions.map((action, index) => {
          const Icon = action.icon;
          return (
            <motion.button
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.08 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={action.onClick}
              disabled={action.loading}
              className={`group relative p-4 rounded-2xl border transition-all duration-200 text-left cursor-pointer hover:shadow-lg ${getVariantStyles(action.variant)} ${action.loading ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <div className="flex items-start gap-3.5">
                <div className={`p-2.5 rounded-xl shrink-0 ${getIconColor(action.variant)}`}>
                  {action.loading ? (
                    <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Icon className="w-5 h-5" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-white font-bold text-sm leading-tight">{action.title}</p>
                  <p className="text-slate-400 text-xs mt-1 leading-relaxed line-clamp-2">
                    {action.description}
                  </p>
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
