'use client';

/**
 * IDEDesignSystem — Tokens de diseño y componentes reutilizables
 *
 * Principios:
 * - Escala espacial rígida Base 4px
 * - Golden Viewport Metrics (h-10, h-8, h-6)
 * - Ley de Fitts: click-targets ergonómicos
 * - Paleta de profundidad Dark Theme puro (#090D16 → #1C243B)
 * - Tipografía legible (mínimo 10px funcional)
 *
 * Uso interno del IDE (/ide). No exponer al usuario final.
 */

import React from 'react';

// ─── Design Tokens ────────────────────────────────────────────────────────────

export const IDE_TOKENS = {
  /** Depth palette — dark theme levels */
  depth: {
    0: '#090D16', // Global background / Editor canvas
    1: '#0F1422', // Sidebars, panels
    2: '#151B2E', // Cards, inputs, sub-containers
    3: '#1C243B', // Modals, popovers, floating menus
  },
  /** Border token — single subtle border across the IDE */
  border: 'border-white/[0.08]',
  borderSlate: 'border-slate-800/80',
  /** Accent colors for status and highlights */
  accent: {
    primary: 'text-blue-400',
    success: 'text-emerald-400',
    warning: 'text-amber-400',
    error: 'text-red-400',
    info: 'text-violet-400',
  },
  /** Category colors for semantic grouping */
  category: {
    development: 'text-blue-500',
    testing: 'text-amber-500',
    analysis: 'text-purple-500',
    experimentation: 'text-emerald-500',
    monitoring: 'text-red-500',
  },
  /** Fixed heights (Golden Viewport Metrics) */
  heights: {
    appHeader: 'h-10', // 40px
    subBar: 'h-8', // 32px — predictor bar, tab bars
    statusBar: 'h-6', // 24px
    activityBarWidth: 'w-11', // 44px
  },
  /** Typography scale */
  text: {
    telemetry: 'text-[11px] leading-tight font-mono text-slate-400',
    label: 'text-xs font-medium text-slate-300',
    sectionTitle: 'text-xs font-semibold tracking-wider uppercase text-slate-200',
    micro: 'text-[10px] font-mono text-slate-500',
  },
  /** Glassmorphism & glow utilities */
  glass: {
    panel: 'bg-[#0B0F19]/80 backdrop-blur-md border border-white/[0.08] rounded-xl shadow-xl',
    card: 'bg-[#151B2E] border border-white/[0.06] rounded-lg',
    glow: 'shadow-lg shadow-blue-500/10',
  },
  /** Animation utility tokens */
  anim: {
    pulse: 'animate-pulse',
    fadeIn: 'transition-opacity duration-300',
    slideIn: 'transition-all duration-200',
  },
} as const;

// ─── IDEIconButton ────────────────────────────────────────────────────────────

export interface IDEIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** The icon component to render */
  icon: React.ReactNode;
  /** Tooltip text */
  tooltip?: string;
  /** Keyboard shortcut to show in tooltip */
  hotkey?: string;
  /** Whether this button is in an "active/selected" state */
  isActive?: boolean;
  /** Size variant */
  size?: 'sm' | 'md';
}

/**
 * Ergonomic icon button for toolbar actions.
 * - Minimum 28×28px click target (Fitts's Law)
 * - Micro-interaction states: idle → hover → active → pressed
 * - Accessible focus ring
 * - Optional hotkey badge on hover
 */
export function IDEIconButton({
  icon,
  tooltip,
  hotkey,
  isActive = false,
  size = 'md',
  className = '',
  ...props
}: IDEIconButtonProps) {
  const sizeClasses = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const titleText = hotkey ? `${tooltip ?? ''} (${hotkey})` : tooltip;

  return (
    <button
      type="button"
      title={titleText}
      className={[
        'inline-flex items-center justify-center rounded-md',
        'transition-all duration-100 select-none',
        'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500/60',
        'active:scale-[0.97]',
        sizeClasses,
        isActive
          ? 'bg-white/[0.08] text-white'
          : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100',
        className,
      ].join(' ')}
      {...props}
    >
      {icon}
    </button>
  );
}

// ─── IDEActionButton ──────────────────────────────────────────────────────────

export interface IDEActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Label text */
  label: string;
  /** Optional icon before the label */
  icon?: React.ReactNode;
  /** Visual variant */
  variant?: 'default' | 'primary' | 'danger' | 'ghost';
  /** Size variant */
  size?: 'sm' | 'md';
}

/**
 * Action button with label for IDE panels (e.g., "Escanear Repo", "Run Checks").
 * Follows the 4px spacing grid strictly.
 */
export function IDEActionButton({
  label,
  icon,
  variant = 'default',
  size = 'sm',
  className = '',
  ...props
}: IDEActionButtonProps) {
  const baseClasses = [
    'inline-flex items-center gap-1.5 rounded-md',
    'font-medium transition-all duration-100 select-none',
    'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500/60',
    'active:scale-[0.97]',
    size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs',
  ];

  const variantClasses = {
    default:
      'border border-white/[0.08] bg-[#151B2E] text-slate-300 hover:bg-white/[0.05] hover:text-white',
    primary: 'bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-600/20',
    danger: 'border border-red-900/60 text-red-400 hover:bg-red-950/30',
    ghost: 'text-slate-400 hover:text-white hover:bg-white/[0.05]',
  };

  return (
    <button
      type="button"
      className={[...baseClasses, variantClasses[variant], className].join(' ')}
      {...props}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

// ─── IDETabBar ────────────────────────────────────────────────────────────────

export interface IDETab {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

export interface IDETabBarProps {
  tabs: IDETab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  /** Accent color for the active indicator */
  accentColor?: string;
}

/**
 * Standardized tab bar for IDE panels.
 * - Fixed 32px height (h-8)
 * - Bottom border accent indicator for active tab
 * - Discrete badges
 */
export function IDETabBar({
  tabs,
  activeTab,
  onTabChange,
  accentColor = 'border-blue-400',
}: IDETabBarProps) {
  return (
    <div
      className="flex items-center h-8 px-2 gap-1 border-b border-white/[0.08] bg-[#0F1422] overflow-x-auto"
      style={{ scrollbarWidth: 'none' }}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={[
              'relative flex items-center gap-1.5 px-3 h-full text-[11px] font-medium',
              'transition-colors duration-100 shrink-0 select-none',
              'focus-visible:outline-none',
              isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]',
            ].join(' ')}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`ml-1 px-1 py-0 rounded text-[9px] font-mono ${
                  isActive ? 'bg-white/[0.1] text-white' : 'bg-white/[0.05] text-slate-500'
                }`}
              >
                {tab.badge}
              </span>
            )}
            {isActive && (
              <span
                className={`absolute bottom-0 left-1 right-1 h-[2px] rounded-full border-b-2 ${accentColor}`}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

// ─── IDEPanelHeader ───────────────────────────────────────────────────────────

export interface IDEPanelHeaderProps {
  title: string;
  badge?: string | number;
  actions?: React.ReactNode;
}

/**
 * Standardized panel header with title, badge, and action slots.
 * Fixed h-8 (32px) for sub-bars.
 */
export function IDEPanelHeader({ title, badge, actions }: IDEPanelHeaderProps) {
  return (
    <div className="flex items-center justify-between h-8 px-3 border-b border-white/[0.08] bg-[#0F1422] shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xs font-semibold tracking-wider uppercase text-slate-200 truncate">
          {title}
        </span>
        {badge !== undefined && (
          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-slate-400 font-mono">
            {badge}
          </span>
        )}
      </div>
      {actions && <div className="flex items-center gap-1 shrink-0">{actions}</div>}
    </div>
  );
}

// ─── IDEMetricCard ────────────────────────────────────────────────────────────

export interface IDEMetricCardProps {
  label: string;
  value: string | number;
  tone?: 'emerald' | 'amber' | 'red' | 'cyan' | 'blue' | 'violet';
  icon?: React.ReactNode;
}

/**
 * Small metric card for grid layouts in panels.
 * Uses 12px (p-3) internal padding per the design spec.
 */
export function IDEMetricCard({ label, value, tone = 'blue', icon }: IDEMetricCardProps) {
  const toneMap = {
    emerald: 'border-emerald-900/60 bg-emerald-950/20 text-emerald-400',
    amber: 'border-amber-900/60 bg-amber-950/20 text-amber-400',
    red: 'border-red-900/60 bg-red-950/20 text-red-400',
    cyan: 'border-cyan-900/60 bg-cyan-950/20 text-cyan-400',
    blue: 'border-blue-900/60 bg-blue-950/20 text-blue-400',
    violet: 'border-violet-900/60 bg-violet-950/20 text-violet-400',
  };

  return (
    <div className={`rounded-lg border p-3 ${toneMap[tone]}`}>
      <div className="flex items-center gap-1.5">
        {icon}
        <span className="text-[10px] uppercase tracking-wider text-slate-500">{label}</span>
      </div>
      <div className="mt-1 text-sm font-bold font-mono tabular-nums text-slate-100">{value}</div>
    </div>
  );
}

// ─── IDEStatusBar ─────────────────────────────────────────────────────────────

export interface IDEStatusBarProps {
  items: React.ReactNode;
}

/**
 * Fixed 24px (h-6) bottom status bar.
 */
export function IDEStatusBar({ items }: IDEStatusBarProps) {
  return (
    <footer className="relative z-30 flex items-center h-6 px-3 pl-8 gap-3 border-t border-white/[0.08] bg-[#0A0E18] text-[10px] font-mono text-slate-400 select-none shrink-0 overflow-hidden shadow-inner">
      {items}
    </footer>
  );
}

// ─── IDESectionHeader ─────────────────────────────────────────────────────────

export interface IDESectionHeaderProps {
  title: string;
  isCollapsed?: boolean;
  onToggle?: () => void;
  actions?: React.ReactNode;
  badge?: string | number;
  accent?: 'blue' | 'violet' | 'emerald' | 'amber' | 'orange';
}

const ACCENT_MAP = {
  blue: 'text-blue-400',
  violet: 'text-violet-400',
  emerald: 'text-emerald-400',
  amber: 'text-amber-400',
  orange: 'text-orange-400',
} as const;

/**
 * Compact collapsible section header for sidebar panels.
 * - Fixed h-7 (28px) for density
 * - Optional toggle chevron
 * - Accent color for visual hierarchy
 */
export function IDESectionHeader({
  title,
  isCollapsed,
  onToggle,
  actions,
  badge,
  accent,
}: IDESectionHeaderProps) {
  const accentClass = accent ? ACCENT_MAP[accent] : 'text-slate-400';
  return (
    <div
      className={`flex items-center justify-between h-7 px-3 shrink-0 ${onToggle ? 'cursor-pointer hover:bg-white/[0.03] transition-colors' : ''}`}
      onClick={onToggle}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        {onToggle && (
          <svg
            width={10}
            height={10}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`shrink-0 text-slate-600 transition-transform duration-150 ${isCollapsed ? '-rotate-90' : ''}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        )}
        <span className={`text-[10px] font-bold tracking-widest uppercase truncate ${accentClass}`}>
          {title}
        </span>
        {badge !== undefined && (
          <span className="rounded bg-white/[0.05] px-1.5 py-0 text-[9px] font-mono text-slate-500">
            {badge}
          </span>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          {actions}
        </div>
      )}
    </div>
  );
}

// ─── IDEEmptyState ────────────────────────────────────────────────────────────

export interface IDEEmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

/**
 * Standardized empty state for IDE panels when no data is available.
 */
export function IDEEmptyState({ icon, title, description, action }: IDEEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 p-6 text-center select-none">
      {icon && <div className="text-slate-700 opacity-60">{icon}</div>}
      <div>
        <p className="text-xs font-medium text-slate-500">{title}</p>
        {description && (
          <p className="mt-1 text-[10px] text-slate-600 leading-relaxed">{description}</p>
        )}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export default IDE_TOKENS;
