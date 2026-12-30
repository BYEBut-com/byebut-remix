import { z } from 'zod';

/**
 * Schema Zod para validación centralizada de ajustes
 */

// General Settings
export const GeneralSettingsSchema = z.object({
  units: z.enum(['millimeters', 'centimeters', 'meters']).default('millimeters'),
  language: z.enum(['es', 'en']).default('es'),
  theme: z.enum(['dark', 'light', 'system']).default('dark'),
  autoSave: z.boolean().default(true),
  autoExportFormat: z.enum(['GLB', 'STL', 'OBJ']).default('GLB'),
});

export type GeneralSettings = z.infer<typeof GeneralSettingsSchema>;

// Viewport Settings
export const ViewportSettingsSchema = z.object({
  gridVisible: z.boolean().default(true),
  gridSize: z.enum(['1', '5', '10', '50']).default('10'),
  snapToGrid: z.boolean().default(false),
  gizmoSize: z.number().min(0.1).max(5).default(1),
  gizmoOpacity: z.number().min(0).max(1).default(0.8),
  gizmoMode: z.enum(['local', 'global']).default('local'),
  cameraFOV: z.number().min(45).max(90).default(60),
  cameraNear: z.number().min(0.01).max(1).default(0.1),
  cameraFar: z.number().min(100).max(10000).default(10000),
  ambientIntensity: z.number().min(0).max(2).default(0.55),
  directionalIntensity: z.number().min(0).max(2).default(1.1),
  backgroundColor: z.string().regex(/^#[0-9A-F]{6}$/i).default('#0B0F19'),
  backgroundType: z.enum(['solid', 'gradient', 'map']).default('solid'),
});

export type ViewportSettings = z.infer<typeof ViewportSettingsSchema>;

// Generation Settings
export const GenerationSettingsSchema = z.object({
  resolution: z.enum(['low', 'medium', 'high']).default('medium'),
  applySmoothing: z.boolean().default(true),
  applyTextures: z.boolean().default(true),
  defaultMaterial: z.enum(['generic', 'slate', 'custom']).default('generic'),
  instancing: z.boolean().default(true),
});

export type GenerationSettings = z.infer<typeof GenerationSettingsSchema>;

// Export Settings
export const ExportSettingsSchema = z.object({
  glb: z.object({
    compressionDraco: z.boolean().default(true),
    binary: z.boolean().default(true),
  }),
  stl: z.object({
    binary: z.boolean().default(true),
  }),
  obj: z.object({
    includeMaterials: z.boolean().default(false),
    includeNormals: z.boolean().default(true),
  }),
  step: z.object({
    precision: z.number().min(0.001).max(0.1).default(0.01),
    angleTolerance: z.number().min(1).max(10).default(5),
  }),
  dxf: z.object({
    units: z.enum(['mm', 'inch']).default('mm'),
    layerName: z.string().default('default'),
  }),
});

export type ExportSettings = z.infer<typeof ExportSettingsSchema>;

// Keyboard Shortcuts
export const KeyboardShortcutSchema = z.object({
  id: z.string(),
  name: z.string(),
  key: z.string(),
  ctrl: z.boolean().default(false),
  shift: z.boolean().default(false),
  alt: z.boolean().default(false),
  meta: z.boolean().default(false),
});

export type KeyboardShortcut = z.infer<typeof KeyboardShortcutSchema>;

export const KeyboardShortcutsSchema = z.array(KeyboardShortcutSchema);
export type KeyboardShortcuts = z.infer<typeof KeyboardShortcutsSchema>;

// Advanced Settings
export const AdvancedSettingsSchema = z.object({
  enableDevTools: z.boolean().default(false),
  overrideSculptEndpoint: z.string().url().optional(),
  cacheSizeLimit: z.number().min(100).max(5000).default(1000), // MB
  telemetry: z.boolean().default(false),
});

export type AdvancedSettings = z.infer<typeof AdvancedSettingsSchema>;

// Master Settings Schema
export const SettingsSchema = z.object({
  general: GeneralSettingsSchema,
  viewport: ViewportSettingsSchema,
  generation: GenerationSettingsSchema,
  export: ExportSettingsSchema,
  shortcuts: KeyboardShortcutsSchema,
  advanced: AdvancedSettingsSchema,
});

export type Settings = z.infer<typeof SettingsSchema>;

/**
 * Default settings — valores por defecto para todos los campos
 */
export const DEFAULT_SETTINGS: Settings = {
  general: {
    units: 'millimeters',
    language: 'es',
    theme: 'dark',
    autoSave: true,
    autoExportFormat: 'GLB',
  },
  viewport: {
    gridVisible: true,
    gridSize: '10',
    snapToGrid: false,
    gizmoSize: 1,
    gizmoOpacity: 0.8,
    gizmoMode: 'local',
    cameraFOV: 60,
    cameraNear: 0.1,
    cameraFar: 10000,
    ambientIntensity: 0.55,
    directionalIntensity: 1.1,
    backgroundColor: '#0B0F19',
    backgroundType: 'solid',
  },
  generation: {
    resolution: 'medium',
    applySmoothing: true,
    applyTextures: true,
    defaultMaterial: 'generic',
    instancing: true,
  },
  export: {
    glb: {
      compressionDraco: true,
      binary: true,
    },
    stl: {
      binary: true,
    },
    obj: {
      includeMaterials: false,
      includeNormals: true,
    },
    step: {
      precision: 0.01,
      angleTolerance: 5,
    },
    dxf: {
      units: 'mm',
      layerName: 'default',
    },
  },
  shortcuts: [
    { id: 'undo', name: 'Deshacer', key: 'z', ctrl: true, shift: false, alt: false, meta: false },
    { id: 'redo', name: 'Rehacer', key: 'z', ctrl: true, shift: true, alt: false, meta: false },
    { id: 'save', name: 'Guardar', key: 's', ctrl: true, shift: false, alt: false, meta: false },
    { id: 'export', name: 'Exportar', key: 'e', ctrl: true, shift: false, alt: false, meta: false },
    { id: 'duplicate', name: 'Duplicar', key: 'd', ctrl: true, shift: false, alt: false, meta: false },
    { id: 'delete', name: 'Eliminar', key: 'Delete', ctrl: false, shift: false, alt: false, meta: false },
    { id: 'grab', name: 'Mover (G)', key: 'g', ctrl: false, shift: false, alt: false, meta: false },
    { id: 'rotate', name: 'Rotar (R)', key: 'r', ctrl: false, shift: false, alt: false, meta: false },
    { id: 'scale', name: 'Escalar (S)', key: 's', ctrl: false, shift: false, alt: false, meta: false },
    { id: 'frame', name: 'Enmarcar', key: 'f', ctrl: false, shift: false, alt: false, meta: false },
    { id: 'playPause', name: 'Play/Pausa', key: ' ', ctrl: false, shift: false, alt: false, meta: false },
  ],
  advanced: {
    enableDevTools: false,
    overrideSculptEndpoint: undefined,
    cacheSizeLimit: 1000,
    telemetry: false,
  },
};

/**
 * Helper para convertir KeyboardShortcut a una string legible
 */
export function shortcutToString(shortcut: KeyboardShortcut): string {
  const keys: string[] = [];
  if (shortcut.ctrl) keys.push('Ctrl');
  if (shortcut.shift) keys.push('Shift');
  if (shortcut.alt) keys.push('Alt');
  if (shortcut.meta) keys.push('Cmd');
  keys.push(shortcut.key.toUpperCase());
  return keys.join('+');
}
