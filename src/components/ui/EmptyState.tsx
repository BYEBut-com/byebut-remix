import { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { Isotipo } from '../brand/Logo';

interface EmptyStateProps {
  icon: LucideIcon | ((props: { className?: string }) => React.ReactNode);
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
  variant?: 'default' | 'devices' | 'decisions' | 'activity';
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionText,
  onAction,
  variant = 'default'
}: EmptyStateProps) {
  const variantStyles = {
    default: 'bg-slate-900/60 border-slate-800',
    devices: 'bg-gradient-to-br from-brand-teal-950/30 to-slate-900/60 border-brand-teal-800/50',
    decisions: 'bg-gradient-to-br from-brand-orange-950/30 to-slate-900/60 border-brand-orange-800/50',
    activity: 'bg-gradient-to-br from-blue-950/30 to-slate-900/60 border-blue-800/50'
  };

  const iconColors = {
    default: 'text-slate-600',
    devices: 'text-brand-teal-500',
    decisions: 'text-brand-orange-500',
    activity: 'text-blue-500'
  };

  const buttonColors = {
    default: 'bg-slate-700 hover:bg-slate-600 border-slate-600',
    devices: 'bg-brand-teal-600 hover:bg-brand-teal-700 border-brand-teal-600',
    decisions: 'bg-brand-orange-500 hover:bg-brand-orange-600 border-brand-orange-500',
    activity: 'bg-blue-600 hover:bg-blue-700 border-blue-600'
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className={`${variantStyles[variant]} border rounded-2xl p-12 text-center space-y-6 relative overflow-hidden`}
    >
      {/* Background decoration */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-64 h-64 bg-current opacity-5 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-48 h-48 bg-current opacity-5 rounded-full blur-2xl" />
      </div>

      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.1, duration: 0.4 }}
        className="relative z-10"
      >
        <div className="relative mb-4">
          {/* Subtle isotipo watermark */}
          <div className="absolute inset-0 flex items-center justify-center opacity-10">
            <Isotipo size={80} className="text-current" />
          </div>
          <div className={`w-20 h-20 mx-auto rounded-2xl bg-slate-800/50 border border-slate-700/50 flex items-center justify-center relative ${iconColors[variant]}`}>
            <Icon className="w-10 h-10" />
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.4 }}
        className="relative z-10 space-y-3"
      >
        <h3 className="text-white font-bold text-xl">{title}</h3>
        <p className="text-slate-400 text-sm max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      </motion.div>

      {actionText && onAction && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.4 }}
          className="relative z-10"
        >
          <button
            onClick={onAction}
            disabled={!onAction}
            className={`${buttonColors[variant]} border px-6 py-3 rounded-xl text-sm font-bold text-white transition-all inline-flex items-center gap-2 cursor-pointer hover:scale-105 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100`}
          >
            {actionText}
          </button>
        </motion.div>
      )}
    </motion.div>
  );
}

// Pre-built empty states for common use cases
export function EmptyDevicesState({ onAddDevice }: { onAddDevice?: () => void }) {
  return (
    <EmptyState
      icon={({ className }) => (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
          <line x1="12" y1="18" x2="12.01" y2="18" />
        </svg>
      )}
      title="Comenzá tu equipo familiar"
      description="Vinculá el primer dispositivo para activar el Swarm y empezar a transformar la dinámica de pantallas en juego de equipo."
      actionText="Vincular primer dispositivo"
      onAction={onAddDevice}
      variant="devices"
    />
  );
}

export function EmptyDecisionsState({ onSimulate, isLoading }: { onSimulate?: () => void; isLoading?: boolean }) {
  return (
    <EmptyState
      icon={({ className }) => (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="22" />
          <line x1="8" y1="22" x2="16" y2="22" />
        </svg>
      )}
      title="El Swarm está aprendiendo"
      description="Simulá una decisión para ver cómo el enjambre analiza los patrones de tu familia y sugiere acciones inteligentes."
      actionText={isLoading ? "Procesando..." : "Simular primera decisión"}
      onAction={isLoading ? undefined : onSimulate}
      variant="decisions"
    />
  );
}

export function EmptyActivityState({ onRefresh }: { onRefresh?: () => void }) {
  return (
    <EmptyState
      icon={({ className }) => (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      )}
      title="Sin actividad reciente"
      description="No hay actividad registrada en las últimas horas. Las acciones de control y decisiones del Swarm aparecerán aquí."
      actionText="Actualizar estado"
      onAction={onRefresh}
      variant="activity"
    />
  );
}