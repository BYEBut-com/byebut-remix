/**
 * Command Registry para Studio 3D
 * Definición de todos los comandos disponibles
 */

import { Command, CommandCategory } from './types/command';

export const createCommands = (callbacks: {
  // Archivo
  onNewProject: () => void;
  onOpenProject: () => void;
  onSaveProject: () => void;
  onExport: () => void;
  onExportGLB: () => void;
  onExportSTL: () => void;
  onExportSTEP: () => void;
  
  // Editar
  onUndo: () => void;
  onRedo: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  
  // Vista
  onFrameSelected: () => void;
  onFrameAll: () => void;
  onResetCamera: () => void;
  onToggleGrid: () => void;
  onToggleGizmo: () => void;
  onToggleWireframe: () => void;
  onToggleShaded: () => void;
  
  // Herramientas
  onSelectTool: () => void;
  onMoveTool: () => void;
  onRotateTool: () => void;
  onScaleTool: () => void;
  onToggleGridSnap: () => void;
  onToggleVertexSnap: () => void;
  
  // Generación
  onGenerateFromPrompt: () => void;
  onRegenerate: () => void;
  onApplyTexturePreset: () => void;
  onToggleAdvancedMode: () => void;
  
  // Ajustes
  onOpenSettings: () => void;
  onResetViewport: () => void;
  onChangeUnits: () => void;
}): Command[] => {
  return [
    // ==================== ARCHIVO ====================
    {
      id: 'new-project',
      label: 'Nuevo proyecto',
      category: 'Archivo',
      description: 'Limpiar viewport y resetear historial',
      icon: 'Plus',
      shortcut: 'Ctrl+N',
      aliases: ['nuevo', 'crear', 'new'],
      action: callbacks.onNewProject,
    },
    {
      id: 'open-project',
      label: 'Abrir proyecto',
      category: 'Archivo',
      description: 'Cargar archivo (.vzs, .glb, .stl, .obj)',
      icon: 'FolderOpen',
      shortcut: 'Ctrl+O',
      aliases: ['abrir', 'cargar', 'open', 'load'],
      action: callbacks.onOpenProject,
    },
    {
      id: 'save-project',
      label: 'Guardar proyecto',
      category: 'Archivo',
      description: 'Descargar como .vzs',
      icon: 'Save',
      shortcut: 'Ctrl+S',
      aliases: ['guardar', 'save'],
      action: callbacks.onSaveProject,
    },
    {
      id: 'export',
      label: 'Exportar',
      category: 'Archivo',
      description: 'Abrir modal de exportación',
      icon: 'Download',
      shortcut: 'Ctrl+E',
      aliases: ['exportar', 'export'],
      action: callbacks.onExport,
    },
    {
      id: 'export-glb',
      label: 'Exportar GLB',
      category: 'Archivo',
      description: 'Exportar directamente como GLB',
      icon: 'FileDown',
      aliases: ['exportar glb', 'export glb', 'glb'],
      action: callbacks.onExportGLB,
    },
    {
      id: 'export-stl',
      label: 'Exportar STL',
      category: 'Archivo',
      description: 'Exportar directamente como STL',
      icon: 'FileDown',
      aliases: ['exportar stl', 'export stl', 'stl'],
      action: callbacks.onExportSTL,
    },
    {
      id: 'export-step',
      label: 'Exportar STEP',
      category: 'Archivo',
      description: 'Exportar directamente como STEP',
      icon: 'FileDown',
      aliases: ['exportar step', 'export step', 'step'],
      action: callbacks.onExportSTEP,
    },

    // ==================== EDITAR ====================
    {
      id: 'undo',
      label: 'Deshacer',
      category: 'Editar',
      description: 'Revertir última acción',
      icon: 'Undo2',
      shortcut: 'Ctrl+Z',
      aliases: ['deshacer', 'undo'],
      action: callbacks.onUndo,
    },
    {
      id: 'redo',
      label: 'Rehacer',
      category: 'Editar',
      description: 'Repetir última acción deshecha',
      icon: 'Redo2',
      shortcut: 'Ctrl+Y',
      aliases: ['rehacer', 'redo'],
      action: callbacks.onRedo,
    },
    {
      id: 'duplicate',
      label: 'Duplicar selección',
      category: 'Editar',
      description: 'Duplicar objeto seleccionado',
      icon: 'Copy',
      shortcut: 'Ctrl+D',
      aliases: ['duplicar', 'clonar', 'duplicate', 'clone'],
      action: callbacks.onDuplicate,
    },
    {
      id: 'delete',
      label: 'Eliminar selección',
      category: 'Editar',
      description: 'Eliminar objeto seleccionado',
      icon: 'Trash2',
      shortcut: 'Delete',
      aliases: ['eliminar', 'borrar', 'delete', 'remove'],
      action: callbacks.onDelete,
    },
    {
      id: 'select-all',
      label: 'Seleccionar todo',
      category: 'Editar',
      description: 'Seleccionar todos los objetos',
      icon: 'Square',
      shortcut: 'Ctrl+A',
      aliases: ['seleccionar todo', 'select all'],
      action: callbacks.onSelectAll,
    },
    {
      id: 'deselect-all',
      label: 'Deseleccionar todo',
      category: 'Editar',
      description: 'Deseleccionar todos los objetos',
      icon: 'SquareX',
      shortcut: 'Escape',
      aliases: ['deseleccionar', 'deselect', 'clear selection'],
      action: callbacks.onDeselectAll,
    },

    // ==================== VISTA ====================
    {
      id: 'frame-selected',
      label: 'Frame seleccionado',
      category: 'Vista',
      description: 'Enfocar cámara al objeto seleccionado',
      icon: 'Maximize2',
      shortcut: 'F',
      aliases: ['enfocar', 'frame', 'zoom selected'],
      action: callbacks.onFrameSelected,
    },
    {
      id: 'frame-all',
      label: 'Frame todo',
      category: 'Vista',
      description: 'Enfocar cámara a todos los objetos',
      icon: 'Maximize',
      shortcut: 'Home',
      aliases: ['enfocar todo', 'frame all', 'zoom all'],
      action: callbacks.onFrameAll,
    },
    {
      id: 'reset-camera',
      label: 'Reset cámara',
      category: 'Vista',
      description: 'Resetear cámara a posición por defecto',
      icon: 'Camera',
      shortcut: 'R',
      aliases: ['resetear cámara', 'reset camera', 'camera reset'],
      action: callbacks.onResetCamera,
    },
    {
      id: 'toggle-grid',
      label: 'Toggle grid',
      category: 'Vista',
      description: 'Mostrar/ocultar grilla',
      icon: 'Grid3X3',
      shortcut: 'G',
      aliases: ['grilla', 'grid', 'toggle grid'],
      action: callbacks.onToggleGrid,
    },
    {
      id: 'toggle-gizmo',
      label: 'Toggle gizmo',
      category: 'Vista',
      description: 'Mostrar/ocultar herramienta de transformación',
      icon: 'Move',
      shortcut: 'T',
      aliases: ['gizmo', 'toggle gizmo'],
      action: callbacks.onToggleGizmo,
    },
    {
      id: 'wireframe-mode',
      label: 'Wireframe mode',
      category: 'Vista',
      description: 'Alternar modo wireframe',
      icon: 'Grid2X2',
      shortcut: 'W',
      aliases: ['wireframe', 'malla', 'modo alambre'],
      action: callbacks.onToggleWireframe,
    },
    {
      id: 'shaded-mode',
      label: 'Shaded mode',
      category: 'Vista',
      description: 'Alternar modo sombreado',
      icon: 'Palette',
      shortcut: 'S',
      aliases: ['shaded', 'sombras', 'sombreado'],
      action: callbacks.onToggleShaded,
    },

    // ==================== HERRAMIENTAS ====================
    {
      id: 'tool-select',
      label: 'Herramienta seleccionar',
      category: 'Herramientas',
      description: 'Activar modo selección',
      icon: 'MousePointer2',
      shortcut: 'Q',
      aliases: ['seleccionar', 'select tool', 'q'],
      action: callbacks.onSelectTool,
    },
    {
      id: 'tool-move',
      label: 'Herramienta mover',
      category: 'Herramientas',
      description: 'Activar herramienta de traslación',
      icon: 'Move',
      shortcut: 'W',
      aliases: ['mover', 'move tool', 'translate'],
      action: callbacks.onMoveTool,
    },
    {
      id: 'tool-rotate',
      label: 'Herramienta rotar',
      category: 'Herramientas',
      description: 'Activar herramienta de rotación',
      icon: 'RotateCw',
      shortcut: 'E',
      aliases: ['rotar', 'rotate tool', 'rotate'],
      action: callbacks.onRotateTool,
    },
    {
      id: 'tool-scale',
      label: 'Herramienta escalar',
      category: 'Herramientas',
      description: 'Activar herramienta de escala',
      icon: 'Maximize2',
      shortcut: 'R',
      aliases: ['escalar', 'scale tool', 'scale'],
      action: callbacks.onScaleTool,
    },
    {
      id: 'toggle-grid-snap',
      label: 'Snap to grid',
      category: 'Herramientas',
      description: 'Alternar alineación a grilla',
      icon: 'Magnet',
      shortcut: 'Ctrl+Alt+G',
      aliases: ['alinear a grilla', 'grid snap', 'snap grid'],
      action: callbacks.onToggleGridSnap,
    },
    {
      id: 'toggle-vertex-snap',
      label: 'Snap to vertex',
      category: 'Herramientas',
      description: 'Alternar alineación a vértices',
      icon: 'Dot',
      shortcut: 'Ctrl+Alt+V',
      aliases: ['alinear a vértices', 'vertex snap', 'snap vertex'],
      action: callbacks.onToggleVertexSnap,
    },

    // ==================== GENERACIÓN ====================
    {
      id: 'generate-prompt',
      label: 'Generar desde prompt',
      category: 'Generación',
      description: 'Enfocar input de generación por IA',
      icon: 'Sparkles',
      aliases: ['generar', 'generate', 'prompt', 'ai'],
      action: callbacks.onGenerateFromPrompt,
    },
    {
      id: 'regenerate',
      label: 'Regenerar',
      category: 'Generación',
      description: 'Repetir última generación',
      icon: 'RotateCcw',
      aliases: ['regenerar', 'regenerate', 'retry'],
      action: callbacks.onRegenerate,
    },
    {
      id: 'apply-texture',
      label: 'Aplicar textura preset',
      category: 'Generación',
      description: 'Abrir panel de texturas',
      icon: 'Palette',
      aliases: ['textura', 'texture', 'material', 'aplicar textura'],
      action: callbacks.onApplyTexturePreset,
    },
    {
      id: 'advanced-mode',
      label: 'Modo avanzado',
      category: 'Generación',
      description: 'Alternar modo avanzado',
      icon: 'Settings2',
      aliases: ['avanzado', 'advanced', 'expert mode'],
      action: callbacks.onToggleAdvancedMode,
    },

    // ==================== AJUSTES ====================
    {
      id: 'open-settings',
      label: 'Abrir configuración',
      category: 'Ajustes',
      description: 'Abrir modal de ajustes',
      icon: 'Settings',
      shortcut: 'Ctrl+,',
      aliases: ['configuración', 'settings', 'preferences'],
      action: callbacks.onOpenSettings,
    },
    {
      id: 'reset-viewport',
      label: 'Reset viewport',
      category: 'Ajustes',
      description: 'Resetear cámara, grilla y gizmo',
      icon: 'RotateCcw',
      aliases: ['resetear', 'reset', 'reset all'],
      action: callbacks.onResetViewport,
    },
    {
      id: 'change-units',
      label: 'Cambiar unidades',
      category: 'Ajustes',
      description: 'Ciclar entre mm/cm/m',
      icon: 'Ruler',
      aliases: ['unidades', 'units', 'scale units'],
      action: callbacks.onChangeUnits,
    },
  ];
};
