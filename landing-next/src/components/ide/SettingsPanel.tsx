'use client';

import { useState } from 'react';
import { X, Settings as SettingsIcon, Monitor, Type, Layout, Zap } from 'lucide-react';

interface SettingsPanelProps {
  onClose: () => void;
}

interface Setting {
  id: string;
  label: string;
  type: 'range' | 'toggle' | 'select' | 'button';
  min?: number;
  max?: number;
  value?: number | boolean | string;
  onChange?: (value: any) => void;
  options?: string[];
  action?: () => void;
}

interface SettingsSection {
  id: string;
  title: string;
  icon: any;
  settings: Setting[];
}

export function SettingsPanel({ onClose }: SettingsPanelProps) {
  const [fontSize, setFontSize] = useState(13);
  const [theme, setTheme] = useState('dark');
  const [minimapEnabled, setMinimapEnabled] = useState(true);
  const [lineNumbers, setLineNumbers] = useState(true);

  const settingsSections: SettingsSection[] = [
    {
      id: 'editor',
      title: 'Editor',
      icon: Type,
      settings: [
        {
          id: 'fontSize',
          label: 'Font Size',
          type: 'range',
          min: 10,
          max: 20,
          value: fontSize,
          onChange: setFontSize,
        },
        {
          id: 'lineNumbers',
          label: 'Line Numbers',
          type: 'toggle',
          value: lineNumbers,
          onChange: setLineNumbers,
        },
        {
          id: 'minimap',
          label: 'Minimap',
          type: 'toggle',
          value: minimapEnabled,
          onChange: setMinimapEnabled,
        },
      ],
    },
    {
      id: 'appearance',
      title: 'Appearance',
      icon: Monitor,
      settings: [
        {
          id: 'theme',
          label: 'Theme',
          type: 'select',
          options: ['dark', 'light', 'high-contrast'],
          value: theme,
          onChange: setTheme,
        },
      ],
    },
    {
      id: 'layout',
      title: 'Layout',
      icon: Layout,
      settings: [
        {
          id: 'resetLayout',
          label: 'Reset Layout',
          type: 'button',
          action: () => alert('Layout reset - to be implemented'),
        },
      ],
    },
    {
      id: 'performance',
      title: 'Performance',
      icon: Zap,
      settings: [
        {
          id: 'clearCache',
          label: 'Clear Cache',
          type: 'button',
          action: () => alert('Cache cleared - to be implemented'),
        },
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-3xl bg-[#0B0F19] border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-gradient-to-r from-slate-900 to-transparent">
          <div className="flex items-center gap-2">
            <SettingsIcon size={18} className="text-blue-400" />
            <h2 className="text-sm font-bold text-white">Settings</h2>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
            title="Cerrar"
            aria-label="Cerrar configuración"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {settingsSections.map((section) => (
              <div
                key={section.id}
                className="bg-slate-900/50 border border-slate-800 rounded-lg p-4"
              >
                <div className="flex items-center gap-2 mb-3">
                  <section.icon size={16} className="text-slate-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    {section.title}
                  </h3>
                </div>
                <div className="space-y-3">
                  {section.settings.map((setting) => (
                    <div key={setting.id} className="flex items-center justify-between">
                      <span className="text-xs text-slate-400">{setting.label}</span>
                      {setting.type === 'range' &&
                        setting.min !== undefined &&
                        setting.max !== undefined &&
                        typeof setting.value === 'number' &&
                        setting.onChange && (
                          <input
                            type="range"
                            min={setting.min}
                            max={setting.max}
                            value={setting.value}
                            onChange={(e) => setting.onChange?.(Number(e.target.value))}
                            className="w-24 accent-blue-500"
                          />
                        )}
                      {setting.type === 'toggle' &&
                        typeof setting.value === 'boolean' &&
                        setting.onChange && (
                          <button
                            onClick={() => setting.onChange?.(!setting.value)}
                            className={`w-10 h-5 rounded-full transition-colors ${
                              setting.value ? 'bg-blue-600' : 'bg-slate-700'
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-full bg-white transition-transform ${
                                setting.value ? 'translate-x-5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        )}
                      {setting.type === 'select' &&
                        setting.options &&
                        typeof setting.value === 'string' &&
                        setting.onChange && (
                          <select
                            value={setting.value}
                            onChange={(e) => setting.onChange?.(e.target.value)}
                            className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-white outline-none focus:border-blue-500"
                          >
                            {setting.options.map((opt: string) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        )}
                      {setting.type === 'button' && setting.action && (
                        <button
                          onClick={() => setting.action?.()}
                          className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 transition-colors"
                        >
                          Execute
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800 bg-slate-900/50">
          <span className="text-[10px] text-slate-500">Settings are saved automatically</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-xs text-white font-medium transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
