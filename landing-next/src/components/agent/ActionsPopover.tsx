'use client';

import React, { useState, useRef, useEffect } from 'react';

interface ActionItem {
  label: string;
  text: string;
  mode: string;
  gate: string;
  actionId: string;
  category: string;
}

interface ActionsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCategory: string;
  onCategoryChange: (category: string) => void;
  onActionSelect: (action: ActionItem) => void;
  anchorRef: React.RefObject<HTMLButtonElement>;
}

const QUICK_PROMPTS: ActionItem[] = [
  {
    label: '🛡️ Estado Centinela & Kill-Switch',
    text: 'Verificar estado del Security Sentry y del Kill-Switch de persistencia',
    mode: 'operator',
    gate: 'fact',
    actionId: 'view_security_sentry',
    category: 'Seguridad',
  },
  {
    label: '🔍 Inspeccionar TODO el repo',
    text: 'Chequear todo el código del repo ByeBut Remix',
    mode: 'code',
    gate: 'code',
    actionId: 'run_code_inspection',
    category: 'Código',
  },
  {
    label: '🔨 Compilar proyecto',
    text: 'Compilar el proyecto actual (npm run build, cargo build, etc.)',
    mode: 'code',
    gate: 'action',
    actionId: 'compile_project',
    category: 'Código',
  },
  {
    label: '🧪 Ejecutar tests',
    text: 'Ejecutar tests del proyecto (cargo test, pytest, jest, etc.)',
    mode: 'code',
    gate: 'action',
    actionId: 'run_tests',
    category: 'Código',
  },
  {
    label: '🌐 Scrapear documentación',
    text: 'Scrapear y analizar documentación de una URL específica',
    mode: 'code',
    gate: 'action',
    actionId: 'scrape_docs',
    category: 'Web',
  },
  {
    label: '🧠 Registrar regla en memoria',
    text: 'Registrar una nueva regla o patrón en la memoria del sistema',
    mode: 'code',
    gate: 'action',
    actionId: 'register_memory_rule',
    category: 'Memoria',
  },
  {
    label: '💻 Listar archivos',
    text: 'dir',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_shell_command',
    category: 'Sistema',
  },
  {
    label: '📄 Leer archivo',
    text: 'C:\\Users\\byebu\\Desktop\\ByeBut Remix\\landing-next\\src\\app\\page.tsx',
    mode: 'code',
    gate: 'action',
    actionId: 'read_file',
    category: 'Archivos',
  },
  {
    label: '✏️ Escribir archivo',
    text: 'Modificar o crear un archivo',
    mode: 'code',
    gate: 'action',
    actionId: 'write_file',
    category: 'Archivos',
  },
  {
    label: '🌱 CO2 esta semana',
    text: '¿Cuánto CO2 ahorramos y cuál es la huella de carbono esta semana?',
    mode: 'operator',
    gate: 'fact',
    actionId: 'view_co2_metrics',
    category: 'Métricas',
  },
  {
    label: '🛡️ Toque de queda',
    text: 'Configurar toque de queda nocturno para los dispositivos de los menores',
    mode: 'operator',
    gate: 'action',
    actionId: 'apply_curfew_policy',
    category: 'Control',
  },
  {
    label: '🔒 Seguridad digital',
    text: '¿Hay alguna alerta de ciberacoso o riesgo de seguridad en los dispositivos?',
    mode: 'operator',
    gate: 'fact',
    actionId: 'run_local_safety_audit',
    category: 'Seguridad',
  },
  {
    label: '📱 Estado dispositivos',
    text: '¿Cuál es el estado de los dispositivos sincronizados?',
    mode: 'operator',
    gate: 'fact',
    actionId: 'sync_devices_unified',
    category: 'Dispositivos',
  },
  {
    label: '💎 Tokens & margen',
    text: '¿Cuántos tokens ahorramos y cuál es el margen de monetización del motor Rust?',
    mode: 'operator',
    gate: 'fact',
    actionId: 'view_token_ledger',
    category: 'Métricas',
  },
  {
    label: '⚡ Rachas & XP',
    text: '¿Cuál es la racha familiar y cuántos puntos XP acumulamos hoy?',
    mode: 'operator',
    gate: 'fact',
    actionId: 'view_habit_leaderboard',
    category: 'Gamificación',
  },
  {
    label: '🎯 Mejorar UX de interfaz',
    text: 'Analizar y mejorar la experiencia de usuario de una interfaz específica',
    mode: 'code',
    gate: 'action',
    actionId: 'improve_ux',
    category: 'Diseño',
  },
  {
    label: '🐛 Buscar errores de código',
    text: 'Buscar y analizar errores en el código del proyecto',
    mode: 'code',
    gate: 'action',
    actionId: 'find_code_errors',
    category: 'Código',
  },
];

const CATEGORIES = ['Todos', ...Array.from(new Set(QUICK_PROMPTS.map((p) => p.category)))];

export function ActionsPopover({
  isOpen,
  onClose,
  selectedCategory,
  onCategoryChange,
  onActionSelect,
  anchorRef,
}: ActionsPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  // Calculate position
  useEffect(() => {
    if (isOpen && anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect();
      setPosition({
        top: rect.bottom + 8,
        left: Math.max(8, rect.left - 200), // Anchor to the right, keep within viewport
      });
    }
  }, [isOpen, anchorRef]);

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose, anchorRef]);

  // Close on ESC
  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filteredPrompts =
    selectedCategory === 'Todos'
      ? QUICK_PROMPTS
      : QUICK_PROMPTS.filter((p) => p.category === selectedCategory);

  return (
    <div
      ref={popoverRef}
      className="fixed z-50 w-[320px] max-h-[400px] overflow-y-auto rounded-xl"
      style={{
        top: position.top,
        left: position.left,
        background: '#161B22',
        border: '1px solid #30363D',
      }}
      role="dialog"
      aria-modal="false"
      aria-label="Acciones del agente"
    >
      {/* Filters section */}
      <div className="p-3 border-b border-zinc-700">
        <div className="text-[10px] text-zinc-500 mb-2 font-medium uppercase tracking-wider">
          Filtros
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => onCategoryChange(cat)}
              className="px-2.5 py-1 rounded-full text-[10px] transition-all shrink-0"
              style={{
                background: selectedCategory === cat ? '#10B98120' : '#21262D',
                border: `1px solid ${selectedCategory === cat ? '#10B98140' : '#30363D'}`,
                color: selectedCategory === cat ? '#10B981' : '#8B949E',
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Actions section */}
      <div className="p-3">
        <div className="text-[10px] text-zinc-500 mb-2 font-medium uppercase tracking-wider">
          Acciones
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {filteredPrompts.map((p) => (
            <button
              key={p.actionId}
              onClick={() => {
                onActionSelect(p);
                onClose();
              }}
              className="px-2 py-2 rounded-lg text-[10px] transition-all duration-150 text-left"
              style={{
                background: '#21262D',
                border: '1px solid #30363D',
                color: '#8B949E',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor = '#10B98160';
                (e.currentTarget as HTMLButtonElement).style.color = '#10B981';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor = '#30363D';
                (e.currentTarget as HTMLButtonElement).style.color = '#8B949E';
              }}
              title={p.text}
            >
              <div className="truncate">{p.label}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
