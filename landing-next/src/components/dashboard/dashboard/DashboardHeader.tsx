import Logo from '../../brand/brand/Logo';
import EnforcementLevelIndicator from '../EnforcementLevelIndicator';
import SystemHealthIndicator from '../SystemHealthIndicator';
import DashboardModeToggle from '../DashboardModeToggle';
import { Plus, RefreshCw, Wifi, ShieldCheck, Sparkles, Leaf, Scale, LayoutGrid, Users, MessageSquare, Building2, BarChart3, Calendar, Crown } from 'lucide-react';

type EnforcementLevel = 'off' | 'soft' | 'moderate_signal' | 'strict';
type PanelType = 'main' | 'executive' | 'calendar' | 'gamification' | 'co2' | 'esg' | 'family' | 'communication' | 'enterprise' | 'swarm-ai' | 'digital-dna' | 'quantum-security' | 'metaverse';
type DashboardMode = 'simple' | 'advanced';

interface DashboardHeaderProps {
  userName?: string;
  isRefreshing?: boolean;
  enforcementLevel?: EnforcementLevel;
  onEnforcementLevelChange?: (level: EnforcementLevel) => void;
  onRefresh?: () => void;
  onAddChild?: () => void;
  onShowGDPRHub?: () => void;
  onShowNotificationSettings?: () => void;
  onShowNativeSetup?: () => void;
  onShowSubscription?: () => void;
  activePanel?: PanelType;
  onPanelChange?: (panel: PanelType) => void;
  dashboardMode?: DashboardMode;
  onDashboardModeChange?: (mode: DashboardMode) => void;
}

export default function DashboardHeader({
  userName = 'Usuario',
  isRefreshing = false,
  enforcementLevel = 'moderate_signal',
  onEnforcementLevelChange = () => {},
  onRefresh = () => {},
  onAddChild = () => {},
  onShowGDPRHub = () => {},
  onShowNotificationSettings = () => {},
  onShowNativeSetup = () => {},
  onShowSubscription = () => {},
  activePanel = 'main',
  onPanelChange,
  dashboardMode = 'simple',
  onDashboardModeChange = () => {}
}: DashboardHeaderProps) {
  return (
    <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-slate-800 px-6 py-4 relative z-10">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3 group cursor-pointer transition-transform hover:scale-105">
          <Logo variant="icon" size="md" />
          <div>
            <h1 className="text-lg font-bold text-white flex items-center gap-2">
              Hola, {userName}
              {isRefreshing && <RefreshCw className="w-4 h-4 text-brand-orange-400 animate-spin" />}
            </h1>
            <p className="text-xs text-slate-500 group-hover:text-brand-teal-400 transition-colors">Panel de control familiar conectado</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Dashboard Mode Toggle */}
          {onDashboardModeChange && (
            <DashboardModeToggle 
              mode={dashboardMode} 
              onModeChange={onDashboardModeChange} 
            />
          )}

          {/* Panel Navigation */}
          {onPanelChange && (
            <div className="flex items-center gap-1 bg-slate-800/50 rounded-xl p-1 border border-slate-700">
              <button
                onClick={() => onPanelChange('main')}
                title="Panel Principal"
                className={`p-2 rounded-lg transition-all ${
                  activePanel === 'main' 
                    ? 'bg-brand-teal-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('executive')}
                title="Dashboard Ejecutivo"
                className={`p-2 rounded-lg transition-all ${
                  activePanel === 'executive' 
                    ? 'bg-brand-teal-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('calendar')}
                title="Calendarios"
                className={`p-2 rounded-lg transition-all ${
                  activePanel === 'calendar' 
                    ? 'bg-brand-teal-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                <Calendar className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('gamification')}
                title="Gamificación"
                className={`p-2 rounded-lg transition-all ${
                  activePanel === 'gamification' 
                    ? 'bg-brand-teal-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('co2')}
                title="CO₂ Tracking"
                className={`p-2 rounded-lg transition-all ${
                  activePanel === 'co2' 
                    ? 'bg-brand-teal-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                <Leaf className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('esg')}
                title="ESG Dashboard"
                className={`p-2 rounded-lg transition-all ${
                  activePanel === 'esg' 
                    ? 'bg-brand-teal-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                <Scale className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('family')}
                title="Gestión Familiar"
                className={`p-2 rounded-lg transition-all ${
                  activePanel === 'family' 
                    ? 'bg-brand-teal-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                <Users className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('communication')}
                title="Comunicación"
                className={`p-2 rounded-lg transition-all ${
                  activePanel === 'communication' 
                    ? 'bg-brand-teal-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('enterprise')}
                title="Enterprise"
                className={`p-2 rounded-lg transition-all ${
                  activePanel === 'enterprise' 
                    ? 'bg-brand-teal-500 text-white' 
                    : 'text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                <Building2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {enforcementLevel && (
            <EnforcementLevelIndicator 
              level={enforcementLevel} 
              onChange={onEnforcementLevelChange}
            />
          )}
          <button
            onClick={onShowGDPRHub}
            title="Centro de Privacidad GDPR"
            className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 transition-all cursor-pointer hover:scale-110 hover:shadow-lg hover:shadow-teal-500/20"
          >
            <ShieldCheck className="w-4 h-4" />
          </button>
          <button
            onClick={onShowNotificationSettings}
            title="Configuración de Notificaciones"
            className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 transition-all cursor-pointer hover:scale-110 hover:shadow-lg hover:shadow-teal-500/20"
          >
            <Wifi className="w-4 h-4" />
          </button>
          <button
            onClick={onShowNativeSetup}
            title="Configuración Nativa del Sistema"
            className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 transition-all cursor-pointer hover:scale-110 hover:shadow-lg hover:shadow-teal-500/20"
          >
            <ShieldCheck className="w-4 h-4" />
          </button>
          <SystemHealthIndicator status="healthy" />
          <button
            onClick={onRefresh}
            title="Sincronizar dispositivos"
            className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 transition-all cursor-pointer hover:scale-110 hover:shadow-lg hover:shadow-teal-500/20"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={onAddChild}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-sm font-bold text-white transition-all flex items-center gap-2 cursor-pointer hover:scale-105 hover:shadow-lg hover:shadow-teal-500/20 group"
          >
            <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform duration-300" />
            Agregar hijo
          </button>
          <button
            onClick={onShowSubscription}
            className="px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 border border-blue-500 rounded-xl text-sm font-bold text-white transition-all flex items-center gap-2 cursor-pointer hover:scale-105 hover:shadow-lg hover:shadow-blue-500/20 group"
          >
            <Crown className="w-4 h-4 group-hover:scale-110 transition-transform duration-300" />
            Suscripción
          </button>
        </div>
      </div>
    </header>
  );
}