'use client';

// Performance optimization applied: Optimize maintainability
// Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

import Logo from '../../brand/brand/Logo';
import EnforcementLevelIndicator from '../EnforcementLevelIndicator';
import SystemHealthIndicator from '../SystemHealthIndicator';
import DashboardModeToggle from '../DashboardModeToggle';
import { useTranslations } from 'next-intl';
import {
  Plus,
  RefreshCw,
  Wifi,
  ShieldCheck,
  Sparkles,
  Leaf,
  Scale,
  LayoutGrid,
  Users,
  MessageSquare,
  Building2,
  BarChart3,
  Calendar,
  Crown,
  Layers,
  Tv,
  Gem,
} from 'lucide-react';
import { useContextTheme } from '@/contexts/context-theme';

// Constants
const DEFAULT_USERNAME = 'Usuario';
const DEFAULT_ENFORCEMENT_LEVEL = 'moderate_signal';
const REFRESH_ANIMATION_DURATION = 1000;
const HEALTH_CHECK_INTERVAL = 30000;

type EnforcementLevel = 'off' | 'soft' | 'moderate_signal' | 'strict';
type PanelType =
  | 'main'
  | 'executive'
  | 'calendar'
  | 'gamification'
  | 'co2'
  | 'esg'
  | 'family'
  | 'communication'
  | 'enterprise'
  | 'swarm-ai'
  | 'digital-dna'
  | 'quantum-security'
  | 'metaverse'
  | 'smart-tv'
  | 'nft';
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
  onOpenContextSelector?: () => void;
  activePanel?: PanelType;
  onPanelChange?: (panel: PanelType) => void;
  dashboardMode?: DashboardMode;
  onDashboardModeChange?: (mode: DashboardMode) => void;
}

export default function DashboardHeader({
  userName = DEFAULT_USERNAME,
  isRefreshing = false,
  enforcementLevel = DEFAULT_ENFORCEMENT_LEVEL,
  onEnforcementLevelChange = () => {},
  onRefresh = () => {},
  onAddChild = () => {},
  onShowGDPRHub = () => {},
  onShowNotificationSettings = () => {},
  onShowNativeSetup = () => {},
  onShowSubscription = () => {},
  onOpenContextSelector = () => {},
  activePanel = 'main',
  onPanelChange,
  dashboardMode = 'simple',
  onDashboardModeChange = () => {},
}: DashboardHeaderProps) {
  const { config } = useContextTheme();
  const term = config.terminology;
  const { palette, icon, label } = config.option;
  const t = useTranslations();

  return (
    <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-slate-800 px-6 py-3.5 relative z-10">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        {/* Left: Logo + Greeting */}
        <div className="flex items-center gap-3 group cursor-pointer transition-transform hover:scale-[1.02]">
          <Logo variant="icon" size="md" />
          <div>
            <h1 className="text-base md:text-lg font-bold text-white flex items-center gap-2">
              {t('dashboard.welcome')}, {userName}
              {isRefreshing && <RefreshCw className="w-3.5 h-3.5 text-blue-400 animate-spin" />}
            </h1>
            <p className="text-xs text-slate-400 group-hover:text-blue-400 transition-colors flex items-center gap-1.5">
              <span>{icon}</span>
              <span>{term.dashboardSubtitle}</span>
            </p>
          </div>
        </div>

        {/* Right: Context Switcher + Mode + Panels + Actions */}
        <div className="flex items-center gap-2.5 flex-wrap justify-end">
          {/* Prominent Context Selector Button */}
          <button
            onClick={onOpenContextSelector}
            title={t('header.settings')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white transition-all cursor-pointer hover:scale-105 border"
            style={{
              background: `linear-gradient(135deg, ${palette.gradientFrom}40, ${palette.gradientTo}40)`,
              borderColor: `${palette.primary}50`,
              boxShadow: `0 0 12px ${palette.primary}20`,
            }}
          >
            <span>{icon}</span>
            <span className="hidden sm:inline">{label}</span>
            <Layers className="w-3 h-3 text-slate-300 ml-0.5" />
          </button>

          {/* Dashboard Mode Toggle */}
          {onDashboardModeChange && (
            <DashboardModeToggle mode={dashboardMode} onModeChange={onDashboardModeChange} />
          )}

          {/* Panel Navigation */}
          {onPanelChange && (
            <div className="flex items-center gap-0.5 bg-slate-800/60 rounded-xl p-1 border border-slate-700/80">
              <button
                onClick={() => onPanelChange('main')}
                title={t('navigation.dashboard')}
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'main'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('executive')}
                title={t('dashboard.overview')}
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'executive'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('calendar')}
                title="Calendarios"
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'calendar'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <Calendar className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('gamification')}
                title={term.gamificationTitle}
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'gamification'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('co2')}
                title={t('navigation.carbon')}
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'co2'
                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <Leaf className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('esg')}
                title="ESG Score"
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'esg'
                    ? 'bg-orange-500 text-white shadow-md shadow-orange-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <Scale className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('family')}
                title={t('dashboard.children')}
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'family'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <Users className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('communication')}
                title="Comunicación"
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'communication'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('enterprise')}
                title="Enterprise"
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'enterprise'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <Building2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('smart-tv')}
                title="Control Smart TVs"
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'smart-tv'
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <Tv className="w-4 h-4" />
              </button>
              <button
                onClick={() => onPanelChange('nft')}
                title="Carbon NFT Miners"
                className={`p-1.5 rounded-lg transition-all ${
                  activePanel === 'nft'
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-700/60'
                }`}
              >
                <Gem className="w-4 h-4" />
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
            title={t('privacy.title')}
            className="p-2 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 transition-all cursor-pointer hover:scale-105"
          >
            <ShieldCheck className="w-4 h-4" />
          </button>

          <button
            onClick={onShowNotificationSettings}
            title={t('header.help')}
            className="p-2 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 transition-all cursor-pointer hover:scale-105"
          >
            <Wifi className="w-4 h-4" />
          </button>

          <SystemHealthIndicator status="healthy" />

          <button
            onClick={onRefresh}
            title="Sincronizar"
            className="p-2 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 transition-all cursor-pointer hover:scale-105"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}
              data-testid="refresh-spinner"
            />
          </button>

          {/* Contextual Add Member button */}
          <button
            onClick={onAddChild}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs md:text-sm font-bold text-white transition-all flex items-center gap-1.5 cursor-pointer hover:scale-105 shadow-sm group"
          >
            <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform duration-300 text-blue-400" />
            <span>Agregar colaborador</span>
          </button>

          <button
            onClick={onShowSubscription}
            className="px-3.5 py-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 border border-blue-500/40 rounded-xl text-xs md:text-sm font-bold text-white transition-all flex items-center gap-1.5 cursor-pointer hover:scale-105 shadow-md shadow-blue-500/20 group"
          >
            <Crown className="w-4 h-4 group-hover:scale-110 transition-transform duration-300 text-amber-300" />
            <span className="hidden sm:inline">Plan Pro</span>
          </button>
        </div>
      </div>
    </header>
  );
}
