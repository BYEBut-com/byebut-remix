/**
 * CommandPalette Component
 * Command Palette inspirado en VS Code con fuzzy search y keyboard navigation
 */

'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import * as LucideReact from 'lucide-react';
import { Command } from './types/command';

interface CommandPaletteProps {
  isOpen: boolean;
  searchQuery: string;
  selectedIndex: number;
  filteredCommands: Command[];
  recentCommands: string[];
  onSearch: (query: string) => void;
  onNavigate: (direction: 'up' | 'down') => void;
  onSelect: (command: Command) => void;
  onClose: () => void;
  allCommands: Command[];
}

export function CommandPalette({
  isOpen,
  searchQuery,
  selectedIndex,
  filteredCommands,
  recentCommands,
  onSearch,
  onNavigate,
  onSelect,
  onClose,
  allCommands,
}: CommandPaletteProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);

  // Focus input cuando se abre
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  // Scroll al elemento seleccionado
  useEffect(() => {
    if (selectedItemRef.current && listRef.current) {
      selectedItemRef.current.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  // Agrupar comandos por categoría
  const groupedCommands = filteredCommands.reduce(
    (acc, cmd) => {
      const existing = acc.find((g) => g.category === cmd.category);
      if (existing) {
        existing.commands.push(cmd);
      } else {
        acc.push({ category: cmd.category, commands: [cmd] });
      }
      return acc;
    },
    [] as Array<{ category: string; commands: Command[] }>
  );

  // Obtener icono de Lucide
  const getIcon = (iconName: string) => {
    const Icon =
      LucideReact[iconName as keyof typeof LucideReact] || LucideReact.Zap;
    return Icon;
  };

  let flatIndex = 0;

  const content = (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-24"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Palette Container */}
      <div
        className="relative w-full max-w-2xl rounded-xl border border-slate-700/50 bg-slate-900/95 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="border-b border-slate-700/50 px-4 py-3 flex items-center gap-3 bg-slate-800/50">
          <span className="text-slate-500">
            <SearchIcon size={18} />
          </span>
          <input
            ref={inputRef}
            type="text"
            placeholder="Escribe un comando, alias o descripción..."
            value={searchQuery}
            onChange={(e) => onSearch(e.target.value)}
            className="flex-1 bg-transparent outline-none text-slate-100 placeholder-slate-500 text-sm"
          />
          <div className="text-xs text-slate-500 font-mono">
            {filteredCommands.length} resultados
          </div>
        </div>

        {/* Commands List */}
        <div
          ref={listRef}
          className="max-h-96 overflow-y-auto divide-y divide-slate-700/30"
        >
          {filteredCommands.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <div className="text-slate-500 text-sm mb-2">
                No se encontraron comandos
              </div>
              <div className="text-xs text-slate-600">
                Intenta con otra búsqueda o alias
              </div>
            </div>
          ) : (
            groupedCommands.map((group) => (
              <div key={group.category} className="divide-y divide-slate-700/20">
                {/* Category Header */}
                <div className="sticky top-0 px-4 py-2 bg-slate-800/30 backdrop-blur-sm">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {group.category}
                  </div>
                </div>

                {/* Commands in category */}
                {group.commands.map((cmd) => {
                  const isSelected = selectedIndex === flatIndex;
                  const Icon = getIcon(cmd.icon);
                  const isRecent = recentCommands.includes(cmd.id);
                  
                  const result = (
                    <button
                      key={cmd.id}
                      ref={isSelected ? selectedItemRef : null}
                      onClick={() => onSelect(cmd)}
                      disabled={cmd.disabled}
                      className={`w-full px-4 py-2.5 flex items-center gap-3 text-left transition-colors ${
                        isSelected
                          ? 'bg-indigo-500/20 text-indigo-100'
                          : 'text-slate-300 hover:bg-slate-800/60'
                      } ${
                        cmd.disabled
                          ? 'opacity-50 cursor-not-allowed'
                          : 'cursor-pointer'
                      }`}
                    >
                      {/* Icon */}
                      <div className="flex-shrink-0 text-slate-500">
                        <Icon size={18} />
                      </div>

                      {/* Label and description */}
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium flex items-center gap-2">
                          {cmd.label}
                          {isRecent && (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-400 font-normal">
                              reciente
                            </span>
                          )}
                        </div>
                        {cmd.description && (
                          <div className="text-xs text-slate-500 truncate">
                            {cmd.description}
                          </div>
                        )}
                      </div>

                      {/* Shortcut */}
                      {cmd.shortcut && (
                        <div className="flex-shrink-0 text-xs font-mono text-slate-600 px-2 py-1 bg-slate-800/50 rounded">
                          {cmd.shortcut}
                        </div>
                      )}
                    </button>
                  );

                  flatIndex++;
                  return result;
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-700/50 px-4 py-2 bg-slate-800/30 flex items-center justify-between text-xs text-slate-500">
          <div className="flex gap-2">
            <kbd className="px-2 py-1 rounded bg-slate-700/50 text-slate-400">
              ↑↓
            </kbd>
            <span>Navegar</span>
            <kbd className="px-2 py-1 rounded bg-slate-700/50 text-slate-400">
              Enter
            </kbd>
            <span>Ejecutar</span>
            <kbd className="px-2 py-1 rounded bg-slate-700/50 text-slate-400">
              Esc
            </kbd>
            <span>Cerrar</span>
          </div>
          <div>
            <kbd className="px-2 py-1 rounded bg-slate-700/50 text-slate-400 font-mono">
              Ctrl+P
            </kbd>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}

/**
 * Icon helper para búsqueda
 */
function SearchIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.35-4.35" />
    </svg>
  );
}
