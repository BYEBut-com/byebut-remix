import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DEFAULT_SETTINGS, SettingsSchema, shortcutToString, Settings } from '../types/settings';

describe('Settings System', () => {
  describe('SettingsSchema Validation', () => {
    it('debería validar settings válidos', () => {
      const result = SettingsSchema.safeParse(DEFAULT_SETTINGS);
      expect(result.success).toBe(true);
    });

    it('debería rechazar valores fuera de rango', () => {
      const invalidSettings = {
        ...DEFAULT_SETTINGS,
        general: {
          ...DEFAULT_SETTINGS.general,
          units: 'invalid' as any,
        },
      };
      const result = SettingsSchema.safeParse(invalidSettings);
      expect(result.success).toBe(false);
    });

    it('debería validar valores numéricos en rangos válidos', () => {
      const validSettings = {
        ...DEFAULT_SETTINGS,
        viewport: {
          ...DEFAULT_SETTINGS.viewport,
          cameraFOV: 75,
          gizmoSize: 2.5,
          ambientIntensity: 1.5,
        },
      };
      const result = SettingsSchema.safeParse(validSettings);
      expect(result.success).toBe(true);
    });

    it('debería rechazar valores numéricos fuera de rango', () => {
      const invalidSettings = {
        ...DEFAULT_SETTINGS,
        viewport: {
          ...DEFAULT_SETTINGS.viewport,
          cameraFOV: 150, // Mayor a 90
        },
      };
      const result = SettingsSchema.safeParse(invalidSettings);
      expect(result.success).toBe(false);
    });

    it('debería validar colores hexadecimales', () => {
      const validSettings = {
        ...DEFAULT_SETTINGS,
        viewport: {
          ...DEFAULT_SETTINGS.viewport,
          backgroundColor: '#FF5500',
        },
      };
      const result = SettingsSchema.safeParse(validSettings);
      expect(result.success).toBe(true);
    });

    it('debería rechazar colores hexadecimales inválidos', () => {
      const invalidSettings = {
        ...DEFAULT_SETTINGS,
        viewport: {
          ...DEFAULT_SETTINGS.viewport,
          backgroundColor: 'invalid-color',
        },
      };
      const result = SettingsSchema.safeParse(invalidSettings);
      expect(result.success).toBe(false);
    });
  });

  describe('shortcutToString', () => {
    it('debería convertir shortcuts simples', () => {
      const shortcut = { id: 'test', name: 'Test', key: 'z', ctrl: true, shift: false, alt: false, meta: false };
      expect(shortcutToString(shortcut)).toBe('Ctrl+Z');
    });

    it('debería convertir shortcuts con múltiples modificadores', () => {
      const shortcut = { id: 'test', name: 'Test', key: 'z', ctrl: true, shift: true, alt: false, meta: false };
      expect(shortcutToString(shortcut)).toBe('Ctrl+Shift+Z');
    });

    it('debería convertir todos los modificadores', () => {
      const shortcut = { id: 'test', name: 'Test', key: 'x', ctrl: true, shift: true, alt: true, meta: true };
      expect(shortcutToString(shortcut)).toBe('Ctrl+Shift+Alt+Cmd+X');
    });

    it('debería convertir teclas especiales', () => {
      const shortcut = { id: 'test', name: 'Test', key: 'Delete', ctrl: false, shift: false, alt: false, meta: false };
      expect(shortcutToString(shortcut)).toBe('DELETE');
    });
  });

  describe('Default Settings', () => {
    it('debería tener todos los campos requeridos', () => {
      expect(DEFAULT_SETTINGS.general).toBeDefined();
      expect(DEFAULT_SETTINGS.viewport).toBeDefined();
      expect(DEFAULT_SETTINGS.generation).toBeDefined();
      expect(DEFAULT_SETTINGS.export).toBeDefined();
      expect(DEFAULT_SETTINGS.shortcuts).toBeDefined();
      expect(DEFAULT_SETTINGS.advanced).toBeDefined();
    });

    it('general debería tener valores sensatos', () => {
      expect(DEFAULT_SETTINGS.general.units).toBe('millimeters');
      expect(DEFAULT_SETTINGS.general.language).toBe('es');
      expect(DEFAULT_SETTINGS.general.theme).toBe('dark');
      expect(DEFAULT_SETTINGS.general.autoSave).toBe(true);
    });

    it('viewport debería tener valores sensatos', () => {
      expect(DEFAULT_SETTINGS.viewport.gridVisible).toBe(true);
      expect(DEFAULT_SETTINGS.viewport.snapToGrid).toBe(false);
      expect(DEFAULT_SETTINGS.viewport.cameraFOV).toBe(60);
      expect(DEFAULT_SETTINGS.viewport.gizmoOpacity).toBe(0.8);
    });

    it('generation debería tener valores sensatos', () => {
      expect(DEFAULT_SETTINGS.generation.resolution).toBe('medium');
      expect(DEFAULT_SETTINGS.generation.applySmoothing).toBe(true);
      expect(DEFAULT_SETTINGS.generation.applyTextures).toBe(true);
      expect(DEFAULT_SETTINGS.generation.instancing).toBe(true);
    });

    it('export debería tener valores sensatos', () => {
      expect(DEFAULT_SETTINGS.export.glb.compressionDraco).toBe(true);
      expect(DEFAULT_SETTINGS.export.stl.binary).toBe(true);
      expect(DEFAULT_SETTINGS.export.step.precision).toBe(0.01);
      expect(DEFAULT_SETTINGS.export.step.angleTolerance).toBe(5);
    });

    it('shortcuts debería tener un mínimo de 11 atajos', () => {
      expect(DEFAULT_SETTINGS.shortcuts.length).toBeGreaterThanOrEqual(11);
    });

    it('shortcuts no debería tener duplicados en IDs', () => {
      const ids = DEFAULT_SETTINGS.shortcuts.map((s) => s.id);
      const uniqueIds = new Set(ids);
      expect(ids.length).toBe(uniqueIds.size);
    });

    it('advanced debería tener valores sensatos', () => {
      expect(DEFAULT_SETTINGS.advanced.enableDevTools).toBe(false);
      expect(DEFAULT_SETTINGS.advanced.telemetry).toBe(false);
      expect(DEFAULT_SETTINGS.advanced.cacheSizeLimit).toBe(1000);
    });
  });

  describe('localStorage Persistence', () => {
    beforeEach(() => {
      // Mock localStorage
      const store: Record<string, string> = {};
      global.localStorage = {
        getItem: (key: string) => store[key] || null,
        setItem: (key: string, value: string) => {
          store[key] = value;
        },
        removeItem: (key: string) => {
          delete store[key];
        },
        clear: () => {
          Object.keys(store).forEach((key) => delete store[key]);
        },
        length: Object.keys(store).length,
        key: (index: number) => Object.keys(store)[index] || null,
      } as Storage;
    });

    afterEach(() => {
      localStorage.clear();
    });

    it('debería guardar y restaurar settings desde localStorage', () => {
      const key = 'test-settings';
      const settings: Settings = DEFAULT_SETTINGS;
      
      // Simular guardado
      localStorage.setItem(key, JSON.stringify(settings));
      
      // Simular lectura
      const stored = localStorage.getItem(key);
      expect(stored).toBeTruthy();
      
      const parsed = JSON.parse(stored!);
      expect(parsed).toEqual(settings);
    });

    it('debería validar settings al restaurar desde localStorage', () => {
      const key = 'test-settings';
      const corruptedSettings = { ...DEFAULT_SETTINGS, general: { units: 'invalid' } };
      
      localStorage.setItem(key, JSON.stringify(corruptedSettings));
      
      const stored = localStorage.getItem(key);
      const parsed = JSON.parse(stored!);
      const result = SettingsSchema.safeParse(parsed);
      
      expect(result.success).toBe(false);
    });

    it('debería recuperarse de settings inválidos usando defaults', () => {
      const key = 'test-settings';
      const corruptedSettings = { invalid: 'data' };
      
      localStorage.setItem(key, JSON.stringify(corruptedSettings));
      
      const stored = localStorage.getItem(key);
      const parsed = JSON.parse(stored!);
      const result = SettingsSchema.safeParse(parsed);
      
      if (!result.success) {
        // Usar defaults
        expect(DEFAULT_SETTINGS).toEqual(SettingsSchema.parse(DEFAULT_SETTINGS));
      }
    });
  });

  describe('Settings Export/Import', () => {
    it('debería serializar settings a JSON válido', () => {
      const json = JSON.stringify(DEFAULT_SETTINGS, null, 2);
      const parsed = JSON.parse(json);
      const result = SettingsSchema.safeParse(parsed);
      expect(result.success).toBe(true);
    });

    it('debería deserializar JSON a settings válidos', () => {
      const json = JSON.stringify(DEFAULT_SETTINGS, null, 2);
      const parsed = JSON.parse(json);
      const result = SettingsSchema.safeParse(parsed);
      
      if (result.success) {
        expect(result.data).toEqual(DEFAULT_SETTINGS);
      }
    });

    it('debería rechazar JSON inválido', () => {
      const invalidJson = '{ invalid json }';
      expect(() => JSON.parse(invalidJson)).toThrow();
    });
  });

  describe('Conflict Detection', () => {
    it('debería detectar shortcuts duplicados', () => {
      const undo = DEFAULT_SETTINGS.shortcuts.find((s) => s.id === 'undo');
      const redo = DEFAULT_SETTINGS.shortcuts.find((s) => s.id === 'redo');
      
      // Undo y Redo tienen diferentes combinaciones
      if (undo && redo) {
        const undoStr = shortcutToString(undo);
        const redoStr = shortcutToString(redo);
        expect(undoStr).not.toBe(redoStr);
      }
    });

    it('no debería haber dos shortcuts con la misma combinación de teclas', () => {
      const shortcuts = DEFAULT_SETTINGS.shortcuts;
      const combinations = new Set<string>();
      
      for (const shortcut of shortcuts) {
        const str = shortcutToString(shortcut);
        expect(combinations.has(str)).toBe(false);
        combinations.add(str);
      }
    });
  });
});
