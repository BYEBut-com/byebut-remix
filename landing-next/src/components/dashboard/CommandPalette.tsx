/**
 * CommandPalette - Sistema de comandos intuitivos (tipo VS Code/Cursor)
 *
 * Features:
 * - Ctrl+K (Cmd+K): Abrir command palette
 * - Fuzzy search en comandos
 * - Búsqueda por keywords
 * - Ejecución de motores de innovación
 * - Navegación rápida del dashboard
 * - Historial de comandos recientes
 * - Shortcuts personalizados
 */

'use client';

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  Search,
  Command,
  Sparkles,
  AlertTriangle,
  Zap,
  TestTube,
  Network,
  Clock,
  Shield,
  LayoutDashboard,
  Smartphone,
  Leaf,
  BarChart3,
  Settings,
  X,
  ArrowRight,
  History,
  Star,
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import type { InnovationEngine } from './InnovationHubPanel';

// ============================================================================
// Types
// ============================================================================

export interface Command {
  id: string;
  label: string;
  description: string;
  icon: any;
  shortcut?: string;
  keywords: string[];
  action: () => void | Promise<void>;
  category: 'engine' | 'navigation' | 'action' | 'settings';
  priority?: number;
}

// ============================================================================
// Command Registry
// ============================================================================

export function useCommandRegistry(
  onRunEngine?: (engine: InnovationEngine) => void
) {
  const router = useRouter();
  const pathname = usePathname();

  const commands = useMemo<Command[]>(() => {
    const baseCommands: Command[] = [
      // Innovation Engines
      {
        id: 'engine-diana',
        label: 'Ejecutar DIANA',
        description: 'Debt Intelligence & Automated Remediation',
        icon: AlertTriangle,
        shortcut: 'Ctrl+Shift+D',
        keywords: ['diana', 'debt', 'technical', 'debt', 'remediation'],
        action: () => onRunEngine?.('diana'),
        category: 'engine',
        priority: 10,
      },
      {
        id: 'engine-spark',
        label: 'Ejecutar SPARK',
        description: 'Smart Performance & Auto-Recovery',
        icon: Zap,
        shortcut: 'Ctrl+Shift+S',
        keywords: ['spark', 'performance', 'optimization', 'recovery'],
        action: () => onRunEngine?.('spark'),
        category: 'engine',
        priority: 10,
      },
      {
        id: 'engine-omni-test',
        label: 'Ejecutar OMNI-TEST',
        description: 'Omni-Test Engine',
        icon: TestTube,
        shortcut: 'Ctrl+Shift+T',
        keywords: ['omni', 'test', 'testing', 'coverage'],
        action: () => onRunEngine?.('omni_test'),
        category: 'engine',
        priority: 10,
      },
      {
        id: 'engine-nexus',
        label: 'Ejecutar NEXUS',
        description: 'Mesh Router',
        icon: Network,
        shortcut: 'Ctrl+Shift+N',
        keywords: ['nexus', 'routing', 'mesh', 'network'],
        action: () => onRunEngine?.('nexus'),
        category: 'engine',
        priority: 10,
      },
      {
        id: 'engine-chronos',
        label: 'Ejecutar CHRONOS',
        description: 'Conflict Resolver',
        icon: Clock,
        shortcut: 'Ctrl+Shift+C',
        keywords: ['chronos', 'conflict', 'resolution', 'merge'],
        action: () => onRunEngine?.('chronos'),
        category: 'engine',
        priority: 10,
      },
      {
        id: 'engine-guardian',
        label: 'Ejecutar GUARDIAN',
        description: 'Security Auditor',
        icon: Shield,
        shortcut: 'Ctrl+Shift+G',
        keywords: ['guardian', 'security', 'audit', 'vulnerability'],
        action: () => onRunEngine?.('guardian'),
        category: 'engine',
        priority: 10,
      },

      // Navigation
      {
        id: 'nav-dashboard',
        label: 'Ir a Dashboard',
        description: 'Vista principal del dashboard',
        icon: LayoutDashboard,
        keywords: ['dashboard', 'home', 'overview'],
        action: () => router.push('/dashboard'),
        category: 'navigation',
        priority: 5,
      },
      {
        id: 'nav-devices',
        label: 'Ir a Dispositivos',
        description: 'Gestión de dispositivos',
        icon: Smartphone,
        keywords: ['devices', 'device', 'phone', 'mobile'],
        action: () => router.push('/dashboard/devices'),
        category: 'navigation',
        priority: 5,
      },
      {
        id: 'nav-carbon',
        label: 'Ir a Carbono',
        description: 'Huella de carbono y sostenibilidad',
        icon: Leaf,
        keywords: ['carbon', 'co2', 'sustainability', 'eco'],
        action: () => router.push('/dashboard/carbon'),
        category: 'navigation',
        priority: 5,
      },
      {
        id: 'nav-esg',
        label: 'Ir a ESG',
        description: 'Reportes ESG y métricas',
        icon: BarChart3,
        keywords: ['esg', 'sustainability', 'gri', 'sasb'],
        action: () => router.push('/dashboard/esg'),
        category: 'navigation',
        priority: 5,
      },
      {
        id: 'nav-ide',
        label: 'Ir a IDE',
        description: 'Entorno de desarrollo integrado',
        icon: Sparkles,
        keywords: ['ide', 'editor', 'code', 'development'],
        action: () => router.push('/dashboard/ide'),
        category: 'navigation',
        priority: 5,
      },
      {
        id: 'nav-settings',
        label: 'Ir a Configuración',
        description: 'Ajustes de la cuenta',
        icon: Settings,
        keywords: ['settings', 'config', 'preferences', 'account'],
        action: () => router.push('/dashboard/settings'),
        category: 'navigation',
        priority: 5,
      },

      // Actions
      {
        id: 'action-refresh',
        label: 'Actualizar Dashboard',
        description: 'Recargar datos del dashboard',
        icon: ArrowRight,
        shortcut: 'F5',
        keywords: ['refresh', 'reload', 'update'],
        action: () => window.location.reload(),
        category: 'action',
        priority: 3,
      },
    ];

    return baseCommands;
  }, [router, onRunEngine]);

  return commands;
}

// ============================================================================
// Main Component
// ============================================================================

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onRunEngine?: (engine: InnovationEngine) => void;
}

export function CommandPalette({ isOpen, onClose, onRunEngine }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentCommands, setRecentCommands] = useState<string[]>([]);
  const [isExecuting, setIsExecuting] = useState(false);

  const commands = useCommandRegistry(onRunEngine);

  // Fuzzy search
  const filteredCommands = useMemo(() => {
    if (!query) {
      // Show recent commands first, then others
      const recent = commands.filter((c) => recentCommands.includes(c.id));
      const others = commands.filter((c) => !recentCommands.includes(c.id));
      return [...recent, ...others];
    }

    const lowerQuery = query.toLowerCase();
    return commands
      .map((cmd) => {
        const labelScore = cmd.label.toLowerCase().includes(lowerQuery) ? 10 : 0;
        const descScore = cmd.description.toLowerCase().includes(lowerQuery) ? 5 : 0;
        const keywordScore = cmd.keywords.some((k) => k.includes(lowerQuery)) ? 7 : 0;
        return { cmd, score: labelScore + descScore + keywordScore };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .map(({ cmd }) => cmd);
  }, [query, commands, recentCommands]);

  // Handle keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % filteredCommands.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        executeCommand(filteredCommands[selectedIndex]);
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredCommands, selectedIndex, onClose]);

  // Reset selected index when filtered commands change
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Execute command
  const executeCommand = useCallback(
    async (command: Command) => {
      setIsExecuting(true);
      try {
        await command.action();

        // Add to recent commands
        setRecentCommands((prev) => {
          const filtered = prev.filter((id) => id !== command.id);
          return [command.id, ...filtered].slice(0, 10);
        });

        onClose();
      } catch (error) {
        console.error('[CommandPalette] Error executing command:', error);
      } finally {
        setIsExecuting(false);
      }
    },
    [onClose]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[20vh]">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Palette */}
      <div className="relative w-full max-w-2xl bg-background border shadow-2xl rounded-xl overflow-hidden">
        {/* Search Input */}
        <div className="flex items-center gap-3 p-4 border-b">
          <Search className="h-5 w-5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Buscar comando... (Ctrl+K)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent outline-none text-sm"
            autoFocus
          />
          <kbd className="px-2 py-1 text-xs bg-muted rounded border">ESC</kbd>
        </div>

        {/* Command List */}
        <div className="max-h-96 overflow-y-auto">
          {filteredCommands.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <p>No se encontraron comandos</p>
            </div>
          ) : (
            <div className="py-2">
              {filteredCommands.map((command, idx) => {
                const Icon = command.icon;
                const isSelected = idx === selectedIndex;

                return (
                  <button
                    key={command.id}
                    onClick={() => executeCommand(command)}
                    className={`w-full flex items-center gap-3 px-4 py-3 transition-colors ${
                      isSelected ? 'bg-accent' : 'hover:bg-accent/50'
                    }`}
                  >
                    <Icon className="h-5 w-5 text-muted-foreground" />
                    <div className="flex-1 text-left">
                      <p className="text-sm font-medium">{command.label}</p>
                      <p className="text-xs text-muted-foreground">{command.description}</p>
                    </div>
                    {command.shortcut && (
                      <kbd className="px-2 py-1 text-xs bg-muted rounded border">
                        {command.shortcut}
                      </kbd>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-2 border-t bg-muted/30">
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-background rounded border">↑↓</kbd>
              Navegar
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-background rounded border">↵</kbd>
              Ejecutar
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-background rounded border">ESC</kbd>
              Cerrar
            </span>
          </div>
          {recentCommands.length > 0 && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <History className="h-3 w-3" />
              <span>{recentCommands.length} recientes</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Hook para Command Palette
// ============================================================================

export function useCommandPalette(onRunEngine?: (engine: InnovationEngine) => void) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return {
    isOpen,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
    toggle: () => setIsOpen((prev) => !prev),
  };
}
