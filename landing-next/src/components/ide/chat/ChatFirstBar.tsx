'use client';

import React, { useState } from 'react';
import { SparklesIcon, CheckCircleIcon, AlertCircleIcon } from '../icons/IDEIcons';
import { resolvePanelByCommand, type IDEPanelMeta } from '../panels/panelRegistry';
import type { SidebarMode } from '../SemanticSidebar';

export interface ChatFirstStatus {
  kind: 'idle' | 'pending' | 'success' | 'error';
  message: string;
  suggestion?: string;
}

interface ChatFirstBarProps {
  activeFile?: string;
  onInvokePanel: (mode: SidebarMode) => void;
  onSubmitIntent?: (intent: string) => void;
}

/**
 * Minimal, Devin-style chat-first command bar.
 * Lets users describe intent or invoke hidden lab/on-demand panels via slash commands
 * (e.g. /quantum, /nervio, /metrics, /git).
 */
export function ChatFirstBar({ activeFile, onInvokePanel, onSubmitIntent }: ChatFirstBarProps) {
  const [value, setValue] = useState('');
  const [status, setStatus] = useState<ChatFirstStatus>({ kind: 'idle', message: '' });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;

    const panel: IDEPanelMeta | null = resolvePanelByCommand(trimmed);
    if (panel) {
      onInvokePanel(panel.id);
      setStatus({
        kind: 'success',
        message: `Panel "${panel.title}" (${panel.tier}) abierto bajo demanda.`,
        suggestion: `Probá Escape para cerrarlo o Ctrl+P para volver a archivos.`,
      });
      setValue('');
      return;
    }

    if (onSubmitIntent) {
      setStatus({ kind: 'pending', message: `Procesando: "${trimmed}"...` });
      onSubmitIntent(trimmed);
      setStatus({
        kind: 'success',
        message: `Intención enviada al agente.`,
        suggestion: 'Revisá el bloque de salida o usá /files para explorar.',
      });
    } else {
      setStatus({
        kind: 'error',
        message: `Comando no reconocido: "${trimmed}". Usá /help, /git, /metrics o /nervio.`,
      });
    }
    setValue('');
  };

  return (
    <div className="w-full border-b border-slate-800 bg-[#0B0F19] px-3 py-2">
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <SparklesIcon size={14} className="text-violet-400 shrink-0" />
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={
            activeFile
              ? `Describí tu intención sobre ${activeFile} o usá /panel (ej. /nervio, /metrics)...`
              : 'Describí tu intención o invocá un panel con /comando (ej. /git, /nervio, /metrics)...'
          }
          className="flex-1 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
          aria-label="Chat-first command bar"
        />
        <button
          type="submit"
          className="rounded px-2 py-1 text-[11px] font-medium bg-violet-600/20 text-violet-300 hover:bg-violet-600/30 transition-colors"
        >
          Ejecutar
        </button>
      </form>

      {status.kind !== 'idle' && (
        <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-300">
          {status.kind === 'success' && (
            <CheckCircleIcon size={12} className="text-emerald-400 shrink-0" />
          )}
          {status.kind === 'error' && (
            <AlertCircleIcon size={12} className="text-rose-400 shrink-0" />
          )}
          <span>{status.message}</span>
          {status.suggestion && <span className="text-slate-500">· {status.suggestion}</span>}
        </div>
      )}
    </div>
  );
}
