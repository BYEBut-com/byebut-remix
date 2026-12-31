/**
 * CommandPaletteProvider
 * Integración del Command Palette en Studio 3D
 */

'use client';

import React, { useCallback } from 'react';
import { CommandPalette } from './CommandPalette';
import { useCommandPalette } from './hooks/useCommandPalette';
import { createCommands } from './commands';
import { useEditor } from './EditorContext';

interface CommandPaletteProviderProps {
  children: React.ReactNode;
  onOpenExportModal?: () => void;
  onOpenSettingsModal?: () => void;
}

export function CommandPaletteProvider({
  children,
  onOpenExportModal,
  onOpenSettingsModal,
}: CommandPaletteProviderProps) {
  const editor = useEditor();

  // Crear callbacks para todos los comandos
  const commandCallbacks = {
    // Archivo
    onNewProject: useCallback(() => {
      if (confirm('¿Crear nuevo proyecto? Los cambios sin guardar se perderán.')) {
        if ('reset' in editor && typeof (editor as { reset?: () => void }).reset === 'function') {
          (editor as { reset: () => void }).reset();
        }
      }
    }, [editor]),

    onOpenProject: useCallback(() => {
      // Disparar input file
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.vzs,.glb,.stl,.obj';
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (file) {
          // Implementar lógica de carga
          console.log('Cargar archivo:', file.name);
        }
      };
      input.click();
    }, []),

    onSaveProject: useCallback(() => {
      console.log('Guardar proyecto');
      // Implementar lógica de guardado
    }, []),

    onExport: useCallback(() => {
      onOpenExportModal?.();
    }, [onOpenExportModal]),

    onExportGLB: useCallback(async () => {
      console.log('Exportar GLB');
      // Implementar exportación directa
    }, []),

    onExportSTL: useCallback(async () => {
      console.log('Exportar STL');
      // Implementar exportación directa
    }, []),

    onExportSTEP: useCallback(async () => {
      console.log('Exportar STEP');
      // Implementar exportación directa
    }, []),

    // Editar
    onUndo: useCallback(() => {
      editor.undo();
    }, [editor]),

    onRedo: useCallback(() => {
      editor.redo();
    }, [editor]),

    onDuplicate: useCallback(() => {
      console.log('Duplicar selección');
      // Implementar lógica de duplicación
    }, []),

    onDelete: useCallback(() => {
      console.log('Eliminar selección');
      // Implementar lógica de eliminación
    }, []),

    onSelectAll: useCallback(() => {
      console.log('Seleccionar todo');
      // Implementar selección
    }, []),

    onDeselectAll: useCallback(() => {
      console.log('Deseleccionar todo');
      // Implementar deselección
    }, []),

    // Vista
    onFrameSelected: useCallback(() => {
      console.log('Frame seleccionado');
      // Implementar frame a seleccionado
    }, []),

    onFrameAll: useCallback(() => {
      console.log('Frame todo');
      // Implementar frame a todo
    }, []),

    onResetCamera: useCallback(() => {
      console.log('Reset cámara');
      // Implementar reset de cámara
    }, []),

    onToggleGrid: useCallback(() => {
      console.log('Toggle grid');
      // Implementar toggle grid
    }, []),

    onToggleGizmo: useCallback(() => {
      console.log('Toggle gizmo');
      // Implementar toggle gizmo
    }, []),

    onToggleWireframe: useCallback(() => {
      console.log('Toggle wireframe');
      // Implementar toggle wireframe
    }, []),

    onToggleShaded: useCallback(() => {
      console.log('Toggle shaded');
      // Implementar toggle shaded
    }, []),

    // Herramientas
    onSelectTool: useCallback(() => {
      console.log('Herramienta seleccionar');
      // Implementar cambio de herramienta
    }, []),

    onMoveTool: useCallback(() => {
      console.log('Herramienta mover');
      // Implementar cambio de herramienta
    }, []),

    onRotateTool: useCallback(() => {
      console.log('Herramienta rotar');
      // Implementar cambio de herramienta
    }, []),

    onScaleTool: useCallback(() => {
      console.log('Herramienta escalar');
      // Implementar cambio de herramienta
    }, []),

    onToggleGridSnap: useCallback(() => {
      console.log('Toggle grid snap');
      // Implementar toggle snap
    }, []),

    onToggleVertexSnap: useCallback(() => {
      console.log('Toggle vertex snap');
      // Implementar toggle snap
    }, []),

    // Generación
    onGenerateFromPrompt: useCallback(() => {
      console.log('Generar desde prompt');
      // Enfocar input de prompt
    }, []),

    onRegenerate: useCallback(() => {
      console.log('Regenerar');
      // Regenerar última generación
    }, []),

    onApplyTexturePreset: useCallback(() => {
      console.log('Aplicar textura preset');
      // Abrir panel de texturas
    }, []),

    onToggleAdvancedMode: useCallback(() => {
      console.log('Toggle advanced mode');
      // Alternar modo avanzado
    }, []),

    // Ajustes
    onOpenSettings: useCallback(() => {
      onOpenSettingsModal?.();
    }, [onOpenSettingsModal]),

    onResetViewport: useCallback(() => {
      console.log('Reset viewport');
      if ('reset' in editor && typeof (editor as { reset?: () => void }).reset === 'function') {
        (editor as { reset: () => void }).reset();
      }
    }, [editor]),

    onChangeUnits: useCallback(() => {
      console.log('Cambiar unidades');
      // Ciclar unidades
    }, []),
  };

  // Crear comandos
  const commands = createCommands(commandCallbacks);

  // Hook de command palette
  const { state, handleSearch, handleKeyNavigation, executeCommand, closeCommandPalette } =
    useCommandPalette(commands);

  return (
    <>
      {children}
      <CommandPalette
        isOpen={state.isOpen}
        searchQuery={state.searchQuery}
        selectedIndex={state.selectedIndex}
        filteredCommands={state.filteredCommands}
        recentCommands={state.recentCommands}
        onSearch={handleSearch}
        onNavigate={handleKeyNavigation}
        onSelect={executeCommand}
        onClose={closeCommandPalette}
        allCommands={commands}
      />
    </>
  );
}
