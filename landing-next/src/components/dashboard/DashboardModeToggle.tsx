import { Sparkles, Shield, Zap } from 'lucide-react';

type DashboardMode = 'simple' | 'advanced';

interface DashboardModeToggleProps {
  mode: DashboardMode;
  onModeChange: (mode: DashboardMode) => void;
  isLoading?: boolean;
}

export default function DashboardModeToggle({
  mode,
  onModeChange,
  isLoading = false,
}: DashboardModeToggleProps) {
  return (
    <div className="flex items-center gap-3 bg-slate-800/50 rounded-xl p-1 border border-slate-700">
      {/* Simple Mode Button */}
      <button
        onClick={() => onModeChange('simple')}
        disabled={isLoading}
        className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
          mode === 'simple'
            ? 'bg-brand-teal-500 text-white shadow-lg shadow-brand-teal-500/30'
            : 'text-slate-400 hover:text-white hover:bg-slate-700'
        } ${isLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
        title="Modo Simplificado - Ideal para usuarios nuevos"
      >
        <Shield className="w-4 h-4" />
        <span className="text-sm font-medium">Simple</span>
      </button>

      {/* Advanced Mode Button */}
      <button
        onClick={() => onModeChange('advanced')}
        disabled={isLoading}
        className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
          mode === 'advanced'
            ? 'bg-brand-orange-500 text-white shadow-lg shadow-brand-orange-500/30'
            : 'text-slate-400 hover:text-white hover:bg-slate-700'
        } ${isLoading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
        title="Modo Avanzado - Para usuarios experimentados"
      >
        <Sparkles className="w-4 h-4" />
        <span className="text-sm font-medium">Avanzado</span>
      </button>

      {/* Mode Indicator */}
      {mode === 'advanced' && (
        <div className="flex items-center gap-1 px-2 py-1 bg-brand-orange-500/20 rounded-lg border border-brand-orange-500/30">
          <Zap className="w-3 h-3 text-brand-orange-400" />
          <span className="text-xs text-brand-orange-400 font-medium">Power User</span>
        </div>
      )}
    </div>
  );
}
