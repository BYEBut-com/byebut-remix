'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useEditor } from './EditorContext';
import { SidebarHierarchy } from './SidebarHierarchy';
import { Inspector } from './Inspector';
import { SidebarTextures } from './SidebarTextures';
import { Timeline } from './Timeline';
import { ExportModal, resolveExportFileName, type ExportOptions } from './ExportModal';
import { StudioModelViewport } from './ModelViewport';
import { SettingsModal } from './SettingsModal';
import {
  Undo2,
  Redo2,
  Save,
  Share2,
  Download,
  Maximize2,
  Minimize2,
  Menu,
  Plus,
  Eye,
  Grid3X3,
  Settings,
} from 'lucide-react';

interface Studio3DEditorProps {
  initialModelUrl?: string;
  onExport?: (format: string) => Promise<void>;
}

export function Studio3DEditor({ initialModelUrl, onExport }: Studio3DEditorProps) {
  const editor = useEditor();
  const [isExpanded, setIsExpanded] = useState(false);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [currentTab, setCurrentTab] = useState<'hierarchy' | 'textures'>('hierarchy');
  const [bottomTab, setBottomTab] = useState<'timeline' | 'console'>('timeline');
  const [exportError, setExportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = async (options: ExportOptions) => {
    setIsExporting(true);
    setExportError(null);
    try {
      if (onExport) {
        await onExport(options.format);
      }

      const fileName = resolveExportFileName(
        options.fileName || '{name}_{date}',
        'modelo',
        options.format
      );

      // Extraer modelId si initialModelUrl apunta a /models/:id(.ext)
      const modelIdMatch = initialModelUrl?.match(/\/models\/([a-f0-9-]+)/i);
      const modelId = modelIdMatch ? modelIdMatch[1] : undefined;

      const res = await fetch('/api/v1/studio-3d/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: options.format,
          ...(modelId ? { modelId } : {}),
          fileName,
          format_options: {
            resolution: options.resolution,
            applyTransforms: options.applyTransforms,
            includeMaterials: options.includeMaterials,
            bakeAnimation: options.bakeAnimation,
            tolerance: options.tolerance,
            angleTolerances: options.angleTolerances,
            optimizeGeometry: options.optimizeGeometry,
            embedTextures: options.embedTextures,
            fileName: options.fileName || '{name}_{date}',
          },
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const message = errBody.error || errBody.message || `Error ${res.status} al exportar`;
        setExportError(message);
        console.error('Error al exportar:', res.status, errBody);
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName.toLowerCase().endsWith(`.${options.format}`)
        ? fileName
        : `${fileName}.${options.format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExportModalOpen(false);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Error al exportar';
      setExportError(msg);
      console.error('Error al exportar:', error);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="h-screen bg-[#0B0F19] text-slate-100 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="border-b border-slate-800/70 px-4 py-3 flex items-center justify-between bg-slate-900/40 backdrop-blur-sm sticky top-0 z-40">
        {/* Left side */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            title="Alternar panel izquierdo"
          >
            <Menu size={18} />
          </button>
          <div className="text-sm font-semibold">Editor 3D Profesional</div>
          <span className="text-xs text-slate-500">◇ ByeBut Studio</span>
        </div>

        {/* Center: Mode selector */}
        <div className="flex items-center gap-1 bg-slate-800/40 rounded-lg p-1">
          {(['Select', 'Edit', 'Design'] as const).map((mode) => (
            <button
              key={mode}
              className={`px-3 py-1.5 rounded text-xs font-medium transition text-slate-300 hover:bg-slate-700`}
            >
              {mode}
            </button>
          ))}
        </div>

        {/* Right side: Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => editor.undo()}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            title="Deshacer (Ctrl+Z)"
          >
            <Undo2 size={18} />
          </button>
          <button
            onClick={() => editor.redo()}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            title="Rehacer (Ctrl+Y)"
          >
            <Redo2 size={18} />
          </button>

          <div className="w-px h-5 bg-slate-800/40 mx-1" />

          <button
            onClick={() => {}}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            title="Guardar (Ctrl+S)"
          >
            <Save size={18} />
          </button>
          <button
            onClick={() => {}}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            title="Compartir"
          >
            <Share2 size={18} />
          </button>

          <div className="w-px h-5 bg-slate-800/40 mx-1" />

          <button
            onClick={() => setExportModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-200 text-xs font-medium transition flex items-center gap-2"
          >
            <Download size={16} />
            Exportar
          </button>

          <button
            onClick={() => setSettingsModalOpen(true)}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            title="Ajustes"
          >
            <Settings size={18} />
          </button>

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            title={isExpanded ? 'Restaurar' : 'Expandir'}
          >
            {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>

          <button
            onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            title="Alternar panel derecho"
          >
            <Eye size={18} />
          </button>
        </div>
      </header>

      {/* Main workspace */}
      <div
        className="flex-1 min-h-0 grid gap-1 p-2"
        style={{
          gridTemplateColumns: [
            leftSidebarOpen ? '280px' : null,
            'minmax(0, 1fr)',
            rightSidebarOpen ? '320px' : null,
          ]
            .filter(Boolean)
            .join(' '),
          gridTemplateRows: 'minmax(0, 1fr) auto',
        }}
      >
        {/* Left Sidebar */}
        {leftSidebarOpen && (
          <div
            className="flex flex-col gap-2 overflow-hidden min-h-0 min-w-0"
            style={{ gridColumn: 1, gridRow: 1 }}
          >
            {/* Tabs */}
            <div className="flex gap-1 px-1">
              <button
                onClick={() => setCurrentTab('hierarchy')}
                className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition ${
                  currentTab === 'hierarchy'
                    ? 'bg-indigo-600/20 text-indigo-200 border border-indigo-500/40'
                    : 'bg-slate-800/30 text-slate-300 border border-slate-700/40'
                }`}
              >
                Jerarquía
              </button>
              <button
                onClick={() => setCurrentTab('textures')}
                className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition ${
                  currentTab === 'textures'
                    ? 'bg-indigo-600/20 text-indigo-200 border border-indigo-500/40'
                    : 'bg-slate-800/30 text-slate-300 border border-slate-700/40'
                }`}
              >
                Texturas
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              {currentTab === 'hierarchy' && <SidebarHierarchy />}
              {currentTab === 'textures' && <SidebarTextures />}
            </div>
          </div>
        )}

        {/* Center Viewport */}
        <div
          className="flex flex-col gap-2 overflow-hidden min-h-0 min-w-0"
          style={{
            gridColumn: leftSidebarOpen ? 2 : 1,
            gridRow: 1,
          }}
        >
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg border border-slate-800/60 bg-slate-900/40">
            <button
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition text-xs"
              title="Crear objeto vacío"
            >
              <Plus size={16} />
            </button>
            <button
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition text-xs"
              title="Grid"
            >
              <Grid3X3 size={16} />
            </button>

            <div className="flex-1" />

            <label className="flex items-center gap-2 text-xs text-slate-400 hover:text-white cursor-pointer transition">
              <input
                type="checkbox"
                checked={editor.state.snapEnabled}
                onChange={() => editor.toggleSnap()}
                className="w-4 h-4 rounded accent-indigo-500"
              />
              Snap: {editor.state.gridSize}mm
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-400 hover:text-white cursor-pointer transition">
              <input
                type="checkbox"
                checked={editor.state.showGrid}
                onChange={() => editor.toggleGrid()}
                className="w-4 h-4 rounded accent-indigo-500"
              />
              Grid
            </label>
          </div>

          {/* Viewport */}
          <div className="flex-1 min-h-0 rounded-lg border border-slate-800/60 bg-slate-950/40 overflow-hidden flex items-center justify-center">
            {initialModelUrl ? (
              <StudioModelViewport url={initialModelUrl} className="w-full h-full" />
            ) : (
              <div className="text-center">
                <Grid3X3 size={48} className="mx-auto mb-4 text-slate-500 opacity-50" />
                <p className="text-sm text-slate-400">Cargando viewport 3D...</p>
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar */}
        {rightSidebarOpen && (
          <div
            className="flex flex-col gap-2 overflow-hidden min-h-0 min-w-0"
            style={{ gridColumn: '-2 / -1', gridRow: 1 }}
          >
            <Inspector />
          </div>
        )}

        {/* Bottom Panel */}
        <div
          className="flex flex-col gap-2 h-56 min-h-0 min-w-0"
          style={{ gridColumn: `${leftSidebarOpen ? 2 : 1} / -1`, gridRow: 2 }}
        >
          {/* Tabs */}
          <div className="flex gap-1 px-1">
            <button
              onClick={() => setBottomTab('timeline')}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition ${
                bottomTab === 'timeline'
                  ? 'bg-indigo-600/20 text-indigo-200 border border-indigo-500/40'
                  : 'bg-slate-800/30 text-slate-300 border border-slate-700/40'
              }`}
            >
              Timeline
            </button>
            <button
              onClick={() => setBottomTab('console')}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition ${
                bottomTab === 'console'
                  ? 'bg-indigo-600/20 text-indigo-200 border border-indigo-500/40'
                  : 'bg-slate-800/30 text-slate-300 border border-slate-700/40'
              }`}
            >
              Console
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 min-h-0">
            {bottomTab === 'timeline' && <Timeline />}
            {bottomTab === 'console' && (
              <div className="bg-slate-900/40 rounded-xl border border-slate-800/60 p-4 flex items-center justify-center">
                <p className="text-xs text-slate-500">Sistema de logs...</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Export Modal */}
      <ExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        onExport={handleExport}
        isLoading={isExporting}
      />

      {/* Settings Modal */}
      <SettingsModal open={settingsModalOpen} onOpenChange={setSettingsModalOpen} />

      {/* Hidden file input */}
      <input ref={fileInputRef} type="file" accept=".glb,.stl,.obj,.step,.dxf" className="hidden" />
    </div>
  );
}
