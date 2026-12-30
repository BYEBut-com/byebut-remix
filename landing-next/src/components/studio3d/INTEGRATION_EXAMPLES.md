# Ejemplos de Integración — Sistema de Ajustes

Ejemplos prácticos de cómo integrar el sistema de ajustes en diferentes módulos de Studio 3D.

## Tabla de Contenidos

1. [Integración con Viewport](#integración-con-viewport)
2. [Integración con Export](#integración-con-export)
3. [Integración con Timeline](#integración-con-timeline)
4. [Integración con Inspector](#integración-con-inspector)
5. [Integración con EditorProvider](#integración-con-editorprovider)
6. [Aplicación de Atajos de Teclado](#aplicación-de-atajos-de-teclado)

---

## Integración con Viewport

### Aplicar configuración de cámara

```tsx
// ModelViewport.tsx
import { useSettingsContext } from './SettingsContext';
import * as THREE from 'three';

export function StudioModelViewport() {
  const { settings } = useSettingsContext();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    // Crear scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Crear cámara con FOV del settings
    const camera = new THREE.PerspectiveCamera(
      settings.viewport.cameraFOV,  // ← De settings
      canvasRef.current.clientWidth / canvasRef.current.clientHeight,
      settings.viewport.cameraNear, // ← De settings
      settings.viewport.cameraFar   // ← De settings
    );
    cameraRef.current = camera;

    // Fondo del viewport
    scene.background = new THREE.Color(settings.viewport.backgroundColor);

    // Iluminación ambiental
    const ambientLight = new THREE.AmbientLight(0xffffff);
    ambientLight.intensity = settings.viewport.ambientIntensity; // ← De settings
    scene.add(ambientLight);

    // Iluminación direccional (sol)
    const directionalLight = new THREE.DirectionalLight(0xffffff);
    directionalLight.intensity = settings.viewport.directionalIntensity; // ← De settings
    directionalLight.position.set(5, 5, 5);
    scene.add(directionalLight);

    // Grid
    if (settings.viewport.gridVisible) { // ← De settings
      const gridSize = parseInt(settings.viewport.gridSize); // ← De settings
      const gridHelper = new THREE.GridHelper(100, gridSize);
      scene.add(gridHelper);
    }

    // Renderer
    const renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, antialias: true });
    renderer.setSize(canvasRef.current.clientWidth, canvasRef.current.clientHeight);

    // Loop de renderizado
    const animate = () => {
      requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      renderer.dispose();
    };
  }, [
    settings.viewport.cameraFOV,
    settings.viewport.cameraNear,
    settings.viewport.cameraFar,
    settings.viewport.backgroundColor,
    settings.viewport.ambientIntensity,
    settings.viewport.directionalIntensity,
    settings.viewport.gridVisible,
    settings.viewport.gridSize,
  ]);

  return <canvas ref={canvasRef} className="w-full h-full" />;
}
```

### Aplicar gizmo settings

```tsx
// En ModelViewport.tsx — después de crear el gizmo
const gizmoHelper = new GizmoHelper();
gizmoHelper.scale.set(
  settings.viewport.gizmoSize,    // ← De settings
  settings.viewport.gizmoSize,
  settings.viewport.gizmoSize
);
gizmoHelper.material.opacity = settings.viewport.gizmoOpacity; // ← De settings
gizmoHelper.mode = settings.viewport.gizmoMode; // ← De settings: 'local' | 'global'
scene.add(gizmoHelper);
```

---

## Integración con Export

### Usar settings en ExportModal

```tsx
// ExportModal.tsx
import { useSettingsContext } from './SettingsContext';

export function ExportModal({ isOpen, onClose, onExport }: Props) {
  const { settings } = useSettingsContext();
  const [format, setFormat] = useState<'GLB' | 'STL' | 'OBJ' | 'STEP' | 'DXF'>('GLB');

  const handleExport = async () => {
    // Obtener opciones específicas del formato desde settings
    const formatSettings = settings.export[format.toLowerCase() as keyof typeof settings.export];

    const options = {
      format,
      ...formatSettings, // ← Propagar todas las opciones guardadas
    };

    // Si es GLB
    if (format === 'GLB') {
      await exportGLB(scene, {
        compressionDraco: settings.export.glb.compressionDraco,
        binary: settings.export.glb.binary,
      });
    }

    // Si es STL
    if (format === 'STL') {
      await exportSTL(scene, {
        binary: settings.export.stl.binary,
      });
    }

    // Si es OBJ
    if (format === 'OBJ') {
      await exportOBJ(scene, {
        includeMaterials: settings.export.obj.includeMaterials,
        includeNormals: settings.export.obj.includeNormals,
      });
    }

    // Si es STEP
    if (format === 'STEP') {
      await exportSTEP(scene, {
        precision: settings.export.step.precision,
        angleTolerance: settings.export.step.angleTolerance,
      });
    }

    // Si es DXF
    if (format === 'DXF') {
      await exportDXF(scene, {
        units: settings.export.dxf.units,
        layerName: settings.export.dxf.layerName,
      });
    }

    onExport(options);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      {/* ... UI del modal */}
      <Button onClick={handleExport}>Exportar como {format}</Button>
    </Dialog>
  );
}
```

### Mostrar opciones dinámicas

```tsx
function ExportOptions({ format }: { format: string }) {
  const { settings } = useSettingsContext();

  return (
    <div className="space-y-4">
      {format === 'GLB' && (
        <>
          <div>
            <label>Compresión Draco</label>
            <span>{settings.export.glb.compressionDraco ? '✓' : '✗'}</span>
          </div>
          <div>
            <label>Binario</label>
            <span>{settings.export.glb.binary ? '✓' : '✗'}</span>
          </div>
        </>
      )}

      {format === 'STEP' && (
        <>
          <div>
            <label>Precisión:</label>
            <span>{settings.export.step.precision}</span>
          </div>
          <div>
            <label>Tolerancia angular:</label>
            <span>{settings.export.step.angleTolerance}°</span>
          </div>
        </>
      )}

      {format === 'DXF' && (
        <>
          <div>
            <label>Unidades:</label>
            <span>{settings.export.dxf.units}</span>
          </div>
          <div>
            <label>Layer:</label>
            <span>{settings.export.dxf.layerName}</span>
          </div>
        </>
      )}
    </div>
  );
}
```

---

## Integración con Timeline

### Usar unidades en timeline

```tsx
// Timeline.tsx
import { useSettingsContext } from './SettingsContext';

export function Timeline() {
  const { settings } = useSettingsContext();

  // Mostrar unidades en labels
  const getUnitLabel = () => {
    switch (settings.general.units) {
      case 'millimeters':
        return 'mm';
      case 'centimeters':
        return 'cm';
      case 'meters':
        return 'm';
    }
  };

  return (
    <div className="timeline">
      <div className="timeline-ruler">
        {/* Mostrar marcas con unidades */}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="timeline-mark">
            <span className="text-xs text-slate-500">
              {i * 10}{getUnitLabel()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
```

---

## Integración con Inspector

### Mostrar valores con unidades

```tsx
// Inspector.tsx
import { useSettingsContext } from './SettingsContext';

export function Inspector() {
  const { settings } = useSettingsContext();
  const editor = useEditor();

  const getUnitMultiplier = () => {
    switch (settings.general.units) {
      case 'millimeters':
        return 1;
      case 'centimeters':
        return 0.1;
      case 'meters':
        return 0.001;
      default:
        return 1;
    }
  };

  const selectedObject = editor.state.selectedObjects[0];
  if (!selectedObject) return <div>No hay objeto seleccionado</div>;

  const position = selectedObject.position;
  const multiplier = getUnitMultiplier();

  return (
    <div className="inspector">
      <fieldset>
        <legend>Transformar</legend>

        <div className="input-group">
          <label>X</label>
          <input
            type="number"
            value={(position.x * multiplier).toFixed(2)}
            onChange={(e) => {
              const newValue = parseFloat(e.target.value) / multiplier;
              selectedObject.position.x = newValue;
            }}
          />
          <span className="unit-label">
            {settings.general.units === 'millimeters' && 'mm'}
            {settings.general.units === 'centimeters' && 'cm'}
            {settings.general.units === 'meters' && 'm'}
          </span>
        </div>

        <div className="input-group">
          <label>Y</label>
          <input
            type="number"
            value={(position.y * multiplier).toFixed(2)}
            onChange={(e) => {
              const newValue = parseFloat(e.target.value) / multiplier;
              selectedObject.position.y = newValue;
            }}
          />
          <span className="unit-label">
            {settings.general.units === 'millimeters' && 'mm'}
            {settings.general.units === 'centimeters' && 'cm'}
            {settings.general.units === 'meters' && 'm'}
          </span>
        </div>

        {/* ... Z también */}
      </fieldset>
    </div>
  );
}
```

---

## Integración con EditorProvider

### Aplicar settings al inicializar

```tsx
// EditorProvider.tsx
import { useSettingsContext } from './SettingsContext';

export function EditorProviderInner({ children }: { children: React.ReactNode }) {
  const { settings } = useSettingsContext();
  const [state, dispatch] = useReducer(editorReducer, initialEditorState);

  // Inicializar con settings
  useEffect(() => {
    dispatch({
      type: 'SET_SNAP_ENABLED',
      payload: settings.viewport.snapToGrid,
    });

    dispatch({
      type: 'SET_GRID_SIZE',
      payload: parseInt(settings.viewport.gridSize),
    });

    dispatch({
      type: 'SET_SHOW_GRID',
      payload: settings.viewport.gridVisible,
    });
  }, [settings.viewport.snapToGrid, settings.viewport.gridSize, settings.viewport.gridVisible]);

  return (
    <EditorContext.Provider value={{ state, dispatch }}>
      {children}
    </EditorContext.Provider>
  );
}

// En page.tsx
export default function StudioPage() {
  return (
    <SettingsProvider>
      <EditorProvider>
        {/* EditorProviderInner puede usar useSettingsContext aquí */}
        <Studio3DEditor />
      </EditorProvider>
    </SettingsProvider>
  );
}
```

---

## Aplicación de Atajos de Teclado

### Implementar keyboard shortcuts

```tsx
// useKeyboardShortcuts.ts
import { useEffect } from 'react';
import { useSettingsContext } from './SettingsContext';
import { useEditor } from './EditorContext';

export function useKeyboardShortcuts() {
  const { settings } = useSettingsContext();
  const editor = useEditor();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Buscar atajo en settings
      const matchingShortcut = settings.shortcuts.find((shortcut) => {
        const keyMatches = e.key.toLowerCase() === shortcut.key.toLowerCase();
        const ctrlMatches = e.ctrlKey === shortcut.ctrl;
        const shiftMatches = e.shiftKey === shortcut.shift;
        const altMatches = e.altKey === shortcut.alt;
        const metaMatches = e.metaKey === shortcut.meta;

        return keyMatches && ctrlMatches && shiftMatches && altMatches && metaMatches;
      });

      if (!matchingShortcut) return;

      // Ejecutar acción correspondiente
      e.preventDefault();

      switch (matchingShortcut.id) {
        case 'undo':
          editor.undo();
          break;
        case 'redo':
          editor.redo();
          break;
        case 'save':
          editor.save();
          break;
        case 'export':
          // Trigger export modal
          break;
        case 'duplicate':
          editor.duplicate();
          break;
        case 'delete':
          editor.deleteSelected();
          break;
        case 'grab':
          editor.setTransformMode('translate');
          break;
        case 'rotate':
          editor.setTransformMode('rotate');
          break;
        case 'scale':
          editor.setTransformMode('scale');
          break;
        case 'frame':
          editor.frameSelected();
          break;
        case 'playPause':
          editor.togglePlayback();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [settings.shortcuts, editor]);
}
```

### Usar en Studio3DEditor

```tsx
// Studio3DEditor.tsx
export function Studio3DEditor() {
  // Aplicar atajos de teclado
  useKeyboardShortcuts();

  return (
    <div className="studio-3d-editor">
      {/* ... */}
    </div>
  );
}
```

---

## Integración con Preferencias de Generación

### Usar settings en generación de modelos

```tsx
// useModelGeneration.ts
import { useSettingsContext } from './SettingsContext';

export function useModelGeneration() {
  const { settings } = useSettingsContext();

  const generateFromPrompt = async (prompt: string) => {
    const response = await fetch('/api/v1/assets/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        // Usar settings de generación
        resolution: settings.generation.resolution,
        applySmoothing: settings.generation.applySmoothing,
        applyTextures: settings.generation.applyTextures,
        defaultMaterial: settings.generation.defaultMaterial,
        instancing: settings.generation.instancing,
        // Usar unidades generales
        units: settings.general.units,
      }),
    });

    if (!response.ok) {
      throw new Error(`Generation failed: ${response.statusText}`);
    }

    return response.json();
  };

  return { generateFromPrompt };
}
```

---

## Integración Completa: Ejemplo End-to-End

### Escenario: Cambiar unidades a "metros" y regenerar

```tsx
// Paso 1: Usuario abre modal de settings (⚙ icon en top bar)
<SettingsModal open={settingsModalOpen} onOpenChange={setSettingsModalOpen} />

// Paso 2: Cambia units a 'meters'
updateSection('general', { units: 'meters' });

// Paso 3: Se persiste en localStorage
// localStorage['studio3d-settings-v1'] se actualiza automáticamente

// Paso 4: Se sincroniza en componentes observadores
// Inspector vuelve a renderizar con labels "m"
// Viewport recalcula posiciones

// Paso 5: Usuario regenera un modelo
generateFromPrompt('Chair');  // Usa units: 'meters'

// Paso 6: Al recargar página
// Settings se restauran desde localStorage
// Viewport renderiza con backgroundColor correcto
// Grid muestra con tamaño correcto
// Camera tiene FOV correcto
```

---

## Checklist de Integración

Cuando integres en cada módulo, verifica:

### Viewport
- [ ] Camera FOV se aplica
- [ ] Camera near/far planes se aplican
- [ ] Background color se aplica
- [ ] Grid visible/size se aplican
- [ ] Iluminación ambient/directional se aplica
- [ ] Gizmo size/opacity/mode se aplican

### Export
- [ ] Opciones de GLB se pasan al exporter
- [ ] Opciones de STL se pasan
- [ ] Opciones de OBJ se pasan
- [ ] Opciones de STEP (precision) se pasan
- [ ] Opciones de DXF (units, layer) se pasan

### UI/UX
- [ ] Unidades se muestran correctamente en labels
- [ ] Atajos funcionan según configuración
- [ ] Auto-guardado funciona
- [ ] Export automático usa formato guardado

### Persistencia
- [ ] Los cambios persisten al recargar
- [ ] Los cambios se sincronizan entre pestañas
- [ ] Recuperación ante corrupción funciona

---

**Fin de Ejemplos de Integración**
