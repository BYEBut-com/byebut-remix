# Sistema de Ajustes de Studio 3D

Documentación completa del sistema unificado de configuración para Studio 3D.

## Tabla de Contenidos

- [Visión General](#visión-general)
- [Arquitectura](#arquitectura)
- [Uso del Sistema](#uso-del-sistema)
- [Integración](#integración)
- [API de Hooks](#api-de-hooks)
- [Persistencia](#persistencia)
- [Testing](#testing)
- [Validación](#validación)

## Visión General

El sistema de ajustes unificado permite a los usuarios personalizar cada aspecto de Studio 3D:

- **Preferencias generales**: unidades, idioma, tema, auto-guardado
- **Calibración del viewport**: grid, gizmo, cámara, iluminación, fondo
- **Generación**: resolución, suavizado, texturas, instancing
- **Exportación**: opciones específicas por formato (GLB, STL, OBJ, STEP, DXF)
- **Atajos de teclado**: 11 atajos customizables con detección de conflictos
- **Configuración avanzada**: dev tools, endpoint customizado, cache, telemetría

Todas las configuraciones se persisten en `localStorage` y se sincronizan automáticamente entre pestañas.

## Arquitectura

```
studio3d/
├── types/
│   └── settings.ts              # Schemas Zod + tipos TypeScript
├── hooks/
│   ├── useLocalStorage.ts       # Hook para localStorage
│   └── useSettings.ts           # Hook principal de ajustes
├── SettingsContext.tsx          # Context para acceso global
├── SettingsModal.tsx            # Modal UI principal
└── __tests__/
    └── settings.test.ts         # Tests de validación
```

### Componentes Clave

#### `types/settings.ts`
Define la estructura de todos los ajustes usando Zod:
- `GeneralSettingsSchema`, `ViewportSettingsSchema`, etc.
- `Settings` - tipos TypeScript inferencidos
- `DEFAULT_SETTINGS` - valores por defecto
- `shortcutToString()` - helper para convertir shortcuts a strings legibles

#### `hooks/useLocalStorage.ts`
Hook customizado para persistencia en localStorage:
- Serialización/deserialización personalizable
- Sincronización entre pestañas
- Manejo de errores robusto
- API: `[value, setValue, { remove }]`

#### `hooks/useSettings.ts`
Hook principal que encapsula toda la lógica:
- Integración con `useLocalStorage`
- Validación automática con Zod
- Métodos: `updateSection()`, `resetSection()`, `resetAll()`
- Export/import JSON con descarga
- Carga desde archivo

#### `SettingsContext.tsx`
React Context para acceso global sin prop drilling:
- Proveedor `SettingsProvider` que wrappea la app
- Hook `useSettingsContext()` para consumir settings

#### `SettingsModal.tsx`
Componente UI principal con todas las secciones:
- 5 tabs: General, Viewport, Generation, Export, Shortcuts
- Inputs numéricos, selects, switches, sliders
- Tooltips contextuales
- Botones: Importar, Exportar, Resetear todo
- Validación en tiempo real

## Uso del Sistema

### Instalación

1. **Verifica que tengas las dependencias**:
   ```bash
   npm list zod lucide-react
   ```

2. **Verifica que existan los componentes UI de shadcn**:
   - `Dialog`
   - `Tabs`
   - `Button`
   - `Select`
   - `Input`
   - `Switch`
   - `Slider`
   - `Tooltip`

3. **Si faltan, agrégalos**:
   ```bash
   npx shadcn-ui@latest add dialog
   npx shadcn-ui@latest add tabs
   # ... etc
   ```

### Uso Básico

#### En tu página/layout:

```tsx
import { SettingsProvider } from '@/components/studio3d/SettingsContext';
import { Studio3DEditor } from '@/components/studio3d/Studio3DEditor';

export default function StudioPage() {
  return (
    <SettingsProvider>
      <Studio3DEditor />
    </SettingsProvider>
  );
}
```

#### En un componente:

```tsx
import { useSettingsContext } from '@/components/studio3d/SettingsContext';

export function MyComponent() {
  const { settings, updateSection } = useSettingsContext();

  return (
    <div>
      {/* Leer settings */}
      <p>Unidades: {settings.general.units}</p>
      
      {/* Actualizar settings */}
      <button onClick={() => updateSection('general', { units: 'meters' })}>
        Cambiar a metros
      </button>

      {/* Acceder a valores específicos */}
      <p>Grid size: {settings.viewport.gridSize}</p>
      <p>FOV: {settings.viewport.cameraFOV}°</p>
    </div>
  );
}
```

## Integración

### 1. Integración con Viewport

```tsx
// En ModelViewport.tsx
import { useSettingsContext } from './SettingsContext';

export function StudioModelViewport() {
  const { settings } = useSettingsContext();

  useEffect(() => {
    // Aplicar settings al viewport
    if (sceneRef.current) {
      scene.background = new Color(settings.viewport.backgroundColor);
      camera.fov = settings.viewport.cameraFOV;
      camera.near = settings.viewport.cameraNear;
      camera.far = settings.viewport.cameraFar;
      camera.updateProjectionMatrix();

      // Grid
      if (settings.viewport.gridVisible) {
        const gridSize = parseInt(settings.viewport.gridSize);
        updateGridSize(gridSize);
      }

      // Iluminación
      ambientLight.intensity = settings.viewport.ambientIntensity;
      directionalLight.intensity = settings.viewport.directionalIntensity;
    }
  }, [settings.viewport]);

  return <canvas ref={canvasRef} />;
}
```

### 2. Integración con Export

```tsx
// En ExportModal.tsx
import { useSettingsContext } from './SettingsContext';

export function ExportModal() {
  const { settings } = useSettingsContext();

  const handleExport = async (format: string) => {
    const options = settings.export[format.toLowerCase() as keyof typeof settings.export];
    
    // Usar options para configurar el export
    await exportScene({
      format,
      ...options,
    });
  };

  return <div>{/* modal */}</div>;
}
```

### 3. Integración con Generación

```tsx
// En GenerationService.ts
import { useSettingsContext } from './SettingsContext';

export function useModelGeneration() {
  const { settings } = useSettingsContext();

  const generateModel = async (prompt: string) => {
    const response = await fetch('/api/v1/assets/generate', {
      method: 'POST',
      body: JSON.stringify({
        prompt,
        resolution: settings.generation.resolution,
        applySmoothing: settings.generation.applySmoothing,
        applyTextures: settings.generation.applyTextures,
        defaultMaterial: settings.generation.defaultMaterial,
        instancing: settings.generation.instancing,
      }),
    });
    
    return response.json();
  };

  return { generateModel };
}
```

## API de Hooks

### `useSettings()`

Hook principal para gestionar ajustes. Se debe usar dentro de `<SettingsProvider>`.

```tsx
const {
  settings,                    // Settings actual (tipo: Settings)
  updateSection,              // (section, newSection) => void
  resetSection,               // (section) => void
  resetAll,                   // () => void
  exportSettings,             // () => string (JSON)
  importSettings,             // (jsonString) => { success, error? }
  downloadSettings,           // () => void (descarga JSON)
  uploadSettings,             // (file) => Promise<{ success, error? }>
  clearSettings,              // () => void
} = useSettings();
```

#### `updateSection(section, newSection)`
Actualiza una sección específica de settings:

```tsx
// Actualizar unidades
updateSection('general', { units: 'meters' });

// Actualizar viewport (merge parcial)
updateSection('viewport', {
  cameraFOV: 75,
  ambientIntensity: 0.7,
});

// Actualizar export (objetos anidados)
updateSection('export', {
  glb: { compressionDraco: false },
});
```

#### `resetSection(section)`
Resetea una sección a sus defaults:

```tsx
resetSection('viewport');  // Resetea solo viewport
resetSection('general');   // Resetea solo general
```

#### `resetAll()`
Resetea TODOS los settings a defaults:

```tsx
resetAll();  // Vuelve a DEFAULT_SETTINGS
```

#### `exportSettings()`
Retorna un string JSON con todos los settings:

```tsx
const json = exportSettings();
console.log(json);
// Output: JSON formateado de Settings
```

#### `importSettings(jsonString)`
Importa settings desde un JSON string con validación:

```tsx
const result = importSettings(jsonString);
if (result.success) {
  console.log('Settings importados');
} else {
  console.error('Error:', result.error);
}
```

#### `downloadSettings()`
Descarga settings como archivo JSON:

```tsx
downloadSettings();
// Descarga: studio3d-settings-2024-12-30.json
```

#### `uploadSettings(file)`
Carga settings desde un archivo JSON:

```tsx
const fileInput = document.querySelector('input[type="file"]');
const file = fileInput.files?.[0];
if (file) {
  const result = await uploadSettings(file);
  if (result.success) {
    console.log('Cargado');
  }
}
```

### `useLocalStorage(key, initialValue, options)`

Hook de bajo nivel para persistencia en localStorage.

```tsx
const [value, setValue, { remove }] = useLocalStorage('my-key', defaultValue, {
  serialize: (val) => JSON.stringify(val),
  deserialize: (str) => JSON.parse(str),
});

setValue(newValue);        // Actualizar
setValue((prev) => ({...prev, foo: 'bar'}));  // Update funcional
remove();                  // Remover de localStorage
```

### `useSettingsContext()`

Hook para consumir settings desde cualquier componente dentro de `<SettingsProvider>`.

```tsx
const { settings, updateSection, resetAll } = useSettingsContext();

// No retorna setValue directo — usa updateSection en su lugar
```

## Persistencia

### Almacenamiento

- **Clave**: `studio3d-settings-v1`
- **Formato**: JSON serializado
- **Ubicación**: `window.localStorage`
- **Tamaño típico**: ~2KB

### Sincronización entre pestañas

Cuando cambias settings en una pestaña, se sincronizan automáticamente en otras:

```tsx
// Pestaña A
updateSection('general', { units: 'meters' });

// Pestaña B (automáticamente ve el cambio)
// settings.general.units === 'meters' ✓
```

### Recuperación ante errores

Si localStorage está corrupto:

1. Se intenta parsear y validar con Zod
2. Si falla, se usa `DEFAULT_SETTINGS`
3. Se loguea un warning en consola

```tsx
// Si localStorage tiene JSON inválido:
// ✗ Error: "Settings validation error, using defaults"
// → Se usa DEFAULT_SETTINGS
// → Luego se persiste al localStorage limpio
```

## Testing

Ejecutar tests:

```bash
npm test -- settings.test.ts
```

### Suites de Tests

#### Schema Validation
- Valida settings correctos
- Rechaza enums inválidos
- Valida rangos numéricos
- Valida colores hexadecimales

#### shortcutToString()
- Convierte shortcuts a strings
- Maneja múltiples modificadores
- Convierte teclas especiales

#### Default Settings
- Tiene todos los campos
- Valores sensatos
- Sin shortcuts duplicados

#### localStorage Persistence
- Guarda y restaura
- Valida al restaurar
- Recupera de datos corruptos

#### Export/Import
- Serializa a JSON
- Deserializa de JSON
- Rechaza JSON inválido

#### Conflict Detection
- No hay shortcuts duplicados
- Detecta conflictos

## Validación

Todos los settings se validan automáticamente con Zod.

### Enums

```
units: 'millimeters' | 'centimeters' | 'meters'
language: 'es' | 'en'
theme: 'dark' | 'light' | 'system'
resolution: 'low' | 'medium' | 'high'
gizmoMode: 'local' | 'global'
gridSize: '1' | '5' | '10' | '50'
```

### Rangos Numéricos

```
gizmoSize: 0.1-5
gizmoOpacity: 0-1
cameraFOV: 45-90
cameraNear: 0.01-1
cameraFar: 100-10000
ambientIntensity: 0-2
directionalIntensity: 0-2
cacheSizeLimit: 100-5000
```

### Strings

```
backgroundColor: regex /^#[0-9A-F]{6}$/i (color hex)
overrideSculptEndpoint: URL válida (opcional)
layerName: cualquier string
```

### Booleanos

```
autoSave: true | false
snapToGrid: true | false
gridVisible: true | false
applySmoothing: true | false
applyTextures: true | false
instancing: true | false
enableDevTools: true | false
telemetry: true | false
```

## Checklists de Verificación

### ✅ Integración correcta

- [ ] `SettingsProvider` wrappea `Studio3DEditor`
- [ ] `useSettingsContext()` se llama dentro del provider
- [ ] Los settings se actualizan en tiempo real
- [ ] Los cambios persisten al recargar
- [ ] Los cambios se sincronizan entre pestañas

### ✅ Testing completo

- [ ] Schema valida correctamente
- [ ] Validación rechaza datos inválidos
- [ ] localStorage persiste entre recargas
- [ ] Recuperación ante corrupción funciona
- [ ] Export/Import funciona correctamente
- [ ] No hay shortcuts duplicados

### ✅ UX completo

- [ ] Modal de settings abre desde icon ⚙
- [ ] Tabs navegan correctamente
- [ ] Inputs actualizan en tiempo real
- [ ] Tooltips aparecen en hover
- [ ] Reset funciona por sección y completo
- [ ] Importar/Exportar trabajas correctamente
- [ ] Mensajes de feedback (success/error)

## Ejemplos de Uso Completos

### Ejemplo 1: Cambiar unidades

```tsx
function UnitsSelector() {
  const { settings, updateSection } = useSettingsContext();

  return (
    <select value={settings.general.units} onChange={(e) => {
      updateSection('general', { units: e.target.value as any });
    }}>
      <option value="millimeters">Milímetros</option>
      <option value="centimeters">Centímetros</option>
      <option value="meters">Metros</option>
    </select>
  );
}
```

### Ejemplo 2: Aplicar settings al viewport

```tsx
function Viewport() {
  const { settings } = useSettingsContext();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(settings.viewport.backgroundColor);

    const camera = new THREE.PerspectiveCamera(settings.viewport.cameraFOV);
    camera.near = settings.viewport.cameraNear;
    camera.far = settings.viewport.cameraFar;

    // Grid
    if (settings.viewport.gridVisible) {
      const gridSize = parseInt(settings.viewport.gridSize);
      const grid = new THREE.GridHelper(100, gridSize);
      scene.add(grid);
    }
  }, [settings]);

  return <canvas ref={canvasRef} />;
}
```

### Ejemplo 3: Resetear y descargar

```tsx
function SettingsActions() {
  const { resetAll, downloadSettings } = useSettingsContext();

  return (
    <>
      <button onClick={resetAll}>Resetear Todo</button>
      <button onClick={downloadSettings}>Descargar Ajustes</button>
    </>
  );
}
```

## Troubleshooting

### "useSettingsContext must be used within SettingsProvider"

**Causa**: Usando `useSettingsContext()` fuera de `<SettingsProvider>`

**Solución**:
```tsx
// ✗ Incorrecto
export function MyComponent() {
  const settings = useSettingsContext();  // ❌ Error
}

// ✓ Correcto
export default function StudioPage() {
  return (
    <SettingsProvider>
      <MyComponent />  {/* ✓ OK */}
    </SettingsProvider>
  );
}
```

### localStorage no persiste

**Causa**: localStorage deshabilitado o navegación privada

**Solución**:
- Verificar navegación privada/incognito
- Verificar permisos de localStorage
- Revisar políticas de cookies

### Settings no sincronizados entre pestañas

**Causa**: Evento `storage` no se dispara en la misma pestaña (esto es normal)

**Comportamiento esperado**:
- Pestaña A: actualiza → persiste
- Pestaña B: escucha `storage` event → se sincroniza
- Misma pestaña: no hay evento (no es necesario, el state ya está actualizado)

### Export/Import falla

**Causa**: JSON inválido o corrupción

**Solución**:
```tsx
const { importSettings } = useSettingsContext();
const result = importSettings(jsonString);
if (!result.success) {
  console.error('Error:', result.error);
}
```

## Roadmap

- [ ] Sincronización con backend (opcional, para usuarios logueados)
- [ ] Presets de configuración (Game Dev, CAD, Architecture)
- [ ] Perfiles guardables (Work, Gaming, etc.)
- [ ] Customización de atajos desde UI
- [ ] Validación visual de errores en inputs
