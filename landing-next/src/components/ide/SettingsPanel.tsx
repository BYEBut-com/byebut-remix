'use client';

import { useEffect, useRef } from 'react';
import { X, Settings as SettingsIcon, Monitor, Type, Zap } from 'lucide-react';
import type { IDEEditorPreferences } from './editorPreferences';

interface SettingsPanelProps {
  preferences: IDEEditorPreferences;
  onChange: (preferences: Partial<IDEEditorPreferences>) => void;
  onClose: () => void;
}

const booleanSettings: Array<{
  key: Exclude<keyof IDEEditorPreferences, 'fontSize' | 'theme'>;
  label: string;
}> = [
  { key: 'lineNumbers', label: 'Line numbers' },
  { key: 'minimapEnabled', label: 'Minimap' },
  { key: 'wordWrap', label: 'Word wrap' },
  { key: 'renderWhitespace', label: 'Render whitespace' },
  { key: 'bracketPairColorization', label: 'Bracket pair colorization' },
  { key: 'indentGuides', label: 'Indent guides' },
  { key: 'folding', label: 'Code folding' },
  { key: 'smoothScrolling', label: 'Smooth scrolling' },
  { key: 'fontLigatures', label: 'Font ligatures' },
];

export function SettingsPanel({ preferences, onChange, onClose }: SettingsPanelProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key !== 'Tab' || !dialogRef.current) return;

    const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled)'
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const setBooleanPreference = (
    key: (typeof booleanSettings)[number]['key'],
    value: boolean
  ) => onChange({ [key]: value });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ide-settings-title"
        onKeyDown={handleKeyDown}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0B0F19] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 bg-gradient-to-r from-slate-900 to-transparent px-4 py-3">
          <div className="flex items-center gap-2">
            <SettingsIcon size={18} className="text-blue-400" />
            <h2 id="ide-settings-title" className="text-sm font-bold text-white">
              IDE Settings
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"
            title="Cerrar"
            aria-label="Cerrar configuración"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <section className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
            <h3 className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Type size={16} className="text-slate-400" />
              Editor
            </h3>
            <label className="mb-4 flex items-center justify-between gap-4 text-xs text-slate-300">
              Font size
              <span className="flex items-center gap-3">
                <input
                  type="range"
                  min={10}
                  max={24}
                  value={preferences.fontSize}
                  onChange={(event) => onChange({ fontSize: Number(event.target.value) })}
                  aria-label="Font size"
                  className="w-36 accent-blue-500"
                />
                <output className="w-6 text-right font-mono text-slate-400">
                  {preferences.fontSize}
                </output>
              </span>
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {booleanSettings.map(({ key, label }) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800/70"
                >
                  {label}
                  <input
                    type="checkbox"
                    checked={preferences[key]}
                    onChange={(event) => setBooleanPreference(key, event.target.checked)}
                    className="h-4 w-4 accent-blue-500"
                  />
                </label>
              ))}
            </div>
          </section>

          <section className="mt-3 rounded-lg border border-slate-800 bg-slate-900/50 p-4">
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Monitor size={16} className="text-slate-400" />
              Appearance
            </h3>
            <label className="flex items-center justify-between gap-4 text-xs text-slate-300">
              Editor theme
              <select
                value={preferences.theme}
                onChange={(event) => {
                  const theme = event.target.value;
                  if (theme === 'dark' || theme === 'light' || theme === 'high-contrast') {
                    onChange({ theme });
                  }
                }}
                aria-label="Editor theme"
                className="rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500"
              >
                <option value="dark">ByeBut Dark</option>
                <option value="light">Light</option>
                <option value="high-contrast">High contrast</option>
              </select>
            </label>
          </section>

          <section className="mt-3 rounded-lg border border-slate-800 bg-slate-900/50 p-4">
            <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Zap size={16} className="text-slate-400" />
              Persistence
            </h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Estas preferencias se guardan en este navegador y se aplican a ambos editores,
              también en vista dividida.
            </p>
          </section>
        </div>

        <div className="flex justify-end border-t border-slate-800 bg-slate-900/50 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-blue-600 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
