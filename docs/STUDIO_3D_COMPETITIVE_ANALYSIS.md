# Studio 3D — Análisis Competitivo vs Plataformas Similares

**Fecha**: 2026-12-30  
**Versión**: 1.0.0  
**Estado**: Análisis completado, roadmap definido  
**Dueño**: Product Engineering (ByeBut Studio 3D)

---

## Resumen Ejecutivo

ByeBut Studio 3D ocupa un **nicho competitivo único**: es la única plataforma que combina **generación por lenguaje natural + CPU-only + offline + motor propio sin dependencias externas**. Sin embargo, le faltan funcionalidades críticas que plataformas líderes (Spline, Blender web, Meshy) ya tienen, especialmente en **UX del editor visual, colaboración real-time y versionado**.

**Recomendación**: Priorizar P0 gaps (editor visual mejorado, jerarquía, undo/redo) en Sprint 1 para cerrar brecha de usabilidad. Luego atacar P1 gaps (collaboration, version control, API) para acceso programático.

---

## 1. Matriz de Funcionalidades Comparativa

| Funcionalidad | ByeBut 3D | Spline | Meshy | Blender Web | Fusion 360 Web | Onshape |
|---|---|---|---|---|---|---|
| **Generación por NL (texto)** | ✅ Completo | ❌ No | ✅ Completo | ❌ No | ❌ No | ❌ No |
| **Editor visual 3D** | 🟡 Básico (sin gizmo completo) | ✅ Profesional | ✅ Profesional | ✅ Profesional | ✅ Profesional | ✅ Profesional |
| **Transform gizmo (move/rotate/scale)** | ❌ No | ✅ Completo | ✅ Completo | ✅ Completo | ✅ Completo | ✅ Completo |
| **Sistema de layers/jerarquía** | 🟡 Parcial (en componentes) | ✅ Completo | ✅ Completo | ✅ Completo | ✅ Completo | ✅ Completo |
| **Undo/Redo persistente** | ❌ No | ✅ Ilimitado | ✅ Ilimitado | ✅ Ilimitado | ✅ Ilimitado | ✅ Ilimitado |
| **Templates paramétricos** | ✅ 50+ | ❌ No | ❌ No | ❌ No | ✅ Amplio | ✅ Amplio |
| **Export GLB/OBJ/STL** | ✅ Sí | ✅ Sí | ✅ Sí | ✅ Sí | ❌ No | ❌ No |
| **Export STEP/IGES/DXF (CAD)** | ✅ Completo | ❌ No | ❌ No | ❌ No | ✅ Nativo | ✅ Nativo |
| **Texturas PBR procedurales** | ✅ 30+ presets | ✅ Editor visual | ✅ IA-generadas | ✅ Nodo-based | ✅ Nativo | ✅ Nativo |
| **Snap a grid/vertex** | 🟡 Grid (no vertex) | ✅ Ambos | ✅ Ambos | ✅ Ambos | ✅ Ambos | ✅ Ambos |
| **Análisis FEM (esfuerzos)** | ✅ Integrado | ❌ No | ❌ No | ❌ No | ✅ Nativo | ✅ Nativo |
| **Sheet metal (plegado)** | ✅ Integrado | ❌ No | ❌ No | ❌ No | ✅ Nativo | ✅ Nativo |
| **CPU-only (sin GPU)** | ✅ Sí (372ms) | ❌ GPU | ❌ GPU | ❌ GPU | ❌ GPU | ❌ GPU |
| **Offline** | ✅ Sí | ❌ No (cloud) | ❌ No (cloud) | ❌ No (cloud) | ❌ No (cloud) | ❌ No (cloud) |
| **Gratis** | ✅ Sí 100% | 🟡 Freemium | 🟡 Créditos | ✅ Gratis (web) | 🟡 Freemium | 🟡 Freemium |
| **Collaboration real-time** | ❌ No | ✅ Nativo | ❌ No | ❌ No | ✅ Nativo | ✅ Nativo |
| **Version control / History** | ❌ No | ❌ No | ❌ No | ❌ No | ✅ Completo | ✅ Completo |
| **API pública / SDK** | ❌ No | ✅ Oficial | ❌ No | ✅ Python | ✅ Oficial | ✅ REST |
| **Marketplace de contenido** | ❌ No | ✅ Plugin store | ❌ No | ✅ community | ✅ Community | ✅ Community |
| **Animation timeline** | ❌ No | ✅ Avanzado | ❌ No | ✅ Nodo-based | ✅ Nativo | ✅ Nativo |
| **Physics simulation** | ❌ No | 🟡 Básico | ❌ No | ✅ Bullet 3D | ✅ Nativo | ✅ Nativo |
| **Rendering avanzado (raytracing)** | ❌ No | 🟡 Cycles preview | 🟡 AI denoiser | ✅ Cycles | ✅ Nativo | ✅ Nativo |
| **VR/AR preview** | ❌ No | 🟡 WebXR beta | ❌ No | ❌ No | ❌ No | ❌ No |

**Leyenda**: 
- ✅ = Implementado completamente
- 🟡 = Parcial o experimental
- ❌ = No disponible

---

## 2. Análisis de Gaps — Priorizados por Impacto vs Esfuerzo

### P0: CRÍTICO — Mejora directa de usabilidad (2 semanas)

**Impacto**: Alto (bloqueador para profesionales)  
**Esfuerzo**: Bajo-Medio  
**Deadline**: Sprint 1 (fin de semana)

| Gap | Estado actual | Qué falta | Impacto | Esfuerzo | Prioridad |
|---|---|---|---|---|---|
| **1. Editor visual: Gizmo completo** | Componentes base existen | Transform gizmo (move/rotate/scale), drag interactivo | Alto | Medio | P0 |
| **2. Jerarquía de objetos (scene graph)** | Parcial en componentes | Tree view funcional, multi-select, parent/child relationship | Alto | Bajo | P0 |
| **3. Undo/Redo persistente** | No implementado | localStorage persistencia, 50+ pasos, Ctrl+Z/Y shortcuts | Alto | Bajo | P0 |
| **4. Export con opciones avanzadas** | Básico (GLB) | Modal con tolerancias CAD, optimización, embed textures | Medio | Bajo | P0 |

### P1: ALTO — Acceso programático + colaboración (3 semanas)

**Impacto**: Medio-Alto (ventaja competitiva + retención)  
**Esfuerzo**: Medio-Alto  
**Deadline**: Sprint 2

| Gap | Estado actual | Qué falta | Impacto | Esfuerzo | Prioridad |
|---|---|---|---|---|---|
| **5. Collaboration básico** | No implementado | Comentarios en tiempo real, share link, permisos read/write | Medio-Alto | Alto | P1 |
| **6. Version control (historial)** | No implementado | Local history (IndexedDB), branches, diffs visuales | Medio | Medio | P1 |
| **7. API pública REST** | Parcial (endpoints privados) | /api/v1/studio-3d/* para generation programática | Medio-Alto | Medio | P1 |
| **8. Marketplace MVP** | No implementado | Curated templates + community uploads, ratings | Bajo-Medio | Alto | P1 |

### P2: MEDIO — Funcionalidades avanzadas (4 semanas)

**Impacto**: Bajo-Medio (nice-to-have, diferenciador)  
**Esfuerzo**: Alto  
**Deadline**: Sprint 3

| Gap | Estado actual | Qué falta | Impacto | Esfuerzo | Prioridad |
|---|---|---|---|---|---|
| **9. Animation timeline** | No implementado | Keyframe editor, timeline scrubber, curve interpolation | Bajo | Alto | P2 |
| **10. Physics simulation** | No implementado | Rigid body, cloth, constraints; Rapier3D integration | Bajo-Medio | Muy Alto | P2 |
| **11. Rendering avanzado** | CPU local básico | WebGPU raytracing, denoiser IA, IBL | Bajo-Medio | Muy Alto | P2 |
| **12. VR/AR preview** | No implementado | WebXR, immersive mode, hand tracking | Muy Bajo | Muy Alto | P2 |

---

## 3. Diferenciadores Únicos — Ventaja Competitiva

### 3.1 Combo imposible de replicar

**"Generación por NL + CPU-only + Offline + Motor propio"**

Nadie más tiene esto:
- **Spline/Blender Web**: GPU required, cloud-only, no NL generation
- **Meshy**: GPU required, cloud-only, no offline
- **Fusion 360/Onshape**: CAD profesional pero NO NL, NO offline, NO CPU-only

**Implicación**: ByeBut puede penetrar mercados sin acceso a GPU (escuelas, países con ancho de banda limitado, empresas con restricciones on-prem).

### 3.2 Templates paramétricos + manufacturabilidad

**"50+ templates + FEM + Sheet metal + Export STEP"**

Stack completo para makers + engineers:
- Diseñar engranaje → FEM → Export STEP → CNC/impresión 3D
- Pliegue automático → Sheet metal → DXF → laser cutting

**Implicación**: Diferenciación clara vs Spline (puramente visual) y Meshy (puramente IA).

### 3.3 Motor interno (byebut-sculpt)

**"Zero external dependencies + determinismo garantizado"**

Vs:
- **Meshy**: Depende de API externa, latencia variable, no open source
- **Blender**: Binario Wasm, 50MB+, overhead

**Implicación**: Control total, reproducibilidad, posibilidad de edge-deployment.

---

## 4. Roadmap de Implementación (3 Sprints)

### Sprint 1: P0 Gaps — Editor profesional (2 semanas)

**Objetivo**: Cerrar brecha de UX vs Spline/Blender Web

#### Semana 1

**Tarea 1.1**: Refactor editor visual + gizmo completo
- Integrar `@react-three/drei` TransformControls
- Modos: translate / rotate / scale
- Snap a grid configurable
- Drag-and-drop en viewport

**Tarea 1.2**: Jerarquía de objetos (scene graph)
- Tree view funcional (react-dnd)
- Multi-select (Shift+click)
- Parent/child relationship drag
- Visibilidad + lock toggles

**Tarea 1.3**: Undo/Redo persistente
- IndexedDB queue (últimos 50 acciones)
- Ctrl+Z/Ctrl+Y shortcuts
- Deserialization automática en page load

**Estimación**: 1 dev × 5 días (40h)
**Testing**: 20 casos manuales (ver sección 5)
**Verificación**: Usabilidad vs Spline (benchmark)

#### Semana 2

**Tarea 1.4**: Export modal avanzado
- Tolerancias CAD (lineal/angular)
- Optimize geometry checkbox
- Embed textures option
- File naming template

**Tarea 1.5**: Pulido visual
- Keyboard shortcuts cheatsheet
- Tooltips en gizmo
- Error states mejorados
- Performance profiling

**Estimación**: 1 dev × 5 días (40h)
**Testing**: 10 casos E2E

**Output Sprint 1**:
- ✅ Gizmo completo + jerarquía + undo/redo
- ✅ 20+ keyboard shortcuts
- ✅ Export con opciones avanzadas
- ✅ Docs: `landing-next/src/components/studio3d/TESTING.md` actualizado
- ✅ Performance: <100ms transform feedback

---

### Sprint 2: P1 Gaps — Acceso programático + colaboración (3 semanas)

**Objetivo**: API pública + sharing + history básico

#### Semana 1

**Tarea 2.1**: API pública `/api/v1/studio-3d/*`
- `POST /api/v1/studio-3d/generate` (NL → GLB)
- `POST /api/v1/studio-3d/parse-prompt` (NL → spec)
- `GET /api/v1/studio-3d/templates`
- `GET /api/v1/studio-3d/textures`

**Tarea 2.2**: SDK de cliente
- TypeScript client for `/api/v1/studio-3d/*`
- npm package: `@byebut/studio-3d-client`
- Examples: Next.js, React, Node.js

**Estimación**: 1 dev × 5 días (40h)
**Testing**: 50+ test cases (jest + integration)

#### Semana 2

**Tarea 2.3**: Collaboration MVP (comentarios en tiempo real)
- WebSocket channel para comentarios
- Autores + timestamps
- Mention system (@user)
- Persistence en IndexedDB

**Tarea 2.4**: Share link
- Generar link anónimo (uuid)
- Permisos: read-only vs edit
- Expiración (7 días default)
- Analytics: vistas + edits

**Estimación**: 1 dev × 5 días (40h)
**Testing**: 15 casos de collaboration

#### Semana 3

**Tarea 2.5**: Version control local (historial)
- Snapshots de estado (IndexedDB)
- Timestamps + autor
- Diff visual (before/after)
- Restore to previous version

**Tarea 2.6**: Docs + onboarding
- API documentation (OpenAPI spec)
- 10 ejemplos de código
- Video tutorial (2 min)

**Estimación**: 1 dev × 5 días (40h)
**Testing**: 10 casos de version control

**Output Sprint 2**:
- ✅ API pública /api/v1/studio-3d/* (3 endpoints core)
- ✅ Colaboración real-time (comentarios + share)
- ✅ Historial de cambios (últimos 20 snapshots)
- ✅ npm package con tipos TS
- ✅ OpenAPI spec en `server/api-specs/studio-3d.yaml`

---

### Sprint 3: P2 Gaps — Funcionalidades avanzadas (4 semanas)

**Objetivo**: Diferenciación visual + física

#### Semana 1-2

**Tarea 3.1**: Animation timeline
- Keyframe editor
- Timeline UI (scrubber, play/pause)
- Interpolation modes (linear/ease-in-out)
- Export animation a GLB (glTF animations)

**Estimación**: 1-2 devs × 10 días (80h)
**Testing**: 20 casos (keyframe precision, interpolation curves)

#### Semana 2-3

**Tarea 3.2**: Physics simulation básico
- Rapier3D integration
- Rigid body shapes (box/sphere/capsule)
- Gravity + velocity
- Collision preview en viewport
- Export de constraints a STEP (anotaciones)

**Estimación**: 1 dev × 10 días (80h)
**Testing**: 15 casos (physics accuracy)

#### Semana 4

**Tarea 3.3**: Rendering avanzado (WebGPU)
- Path tracing shader
- IBL (image-based lighting)
- Post-processing (bloom, AO)
- Fallback a THREE.js si no hay WebGPU

**Estimación**: 1 dev × 10 días (80h)
**Testing**: 10 casos (visual regression, performance)

**Tarea 3.4**: VR/AR preview (beta)
- WebXR session init
- Hand tracking (opcional)
- Immersive rendering
- Hit test para interacción

**Estimación**: 0.5 dev × 5 días (20h, beta)
**Testing**: 5 casos (device compatibility)

**Output Sprint 3**:
- ✅ Animation timeline + keyframes
- ✅ Physics simulation (Rapier3D)
- ✅ WebGPU raytracing
- ✅ VR/AR preview (beta)
- ✅ Docs + ejemplos

---

## 5. Plan de Implementación Detallado (Sprint 1 — Semana 1)

### 5.1 Gizmo Completo (Día 1-3)

**Archivos a modificar**:
- `landing-next/src/components/studio3d/ModelViewport.tsx` (integrar TransformControls)
- `landing-next/src/components/studio3d/EditorContext.ts` (Add `transformMode: 'translate' | 'rotate' | 'scale'`)
- `landing-next/src/components/studio3d/EditorProvider.tsx` (Action: `setTransformMode`)

**Paso 1**: Instalar dependencias
```bash
npm install @react-three/drei@latest
```

**Paso 2**: Integrar TransformControls en ModelViewport
```tsx
import { TransformControls } from '@react-three/drei';

export function ModelViewport() {
  const editor = useEditor();
  const transformMode = editor.state.transformMode || 'translate';
  
  return (
    <Canvas>
      <TransformControls
        mode={transformMode}
        onChangeStart={() => editor.disableOrbitControls?.(true)}
        onChangeEnd={() => {
          editor.disableOrbitControls?.(false);
          // Dispatch UPDATE_TRANSFORM con nuevas coordenadas
        }}
      >
        {/* Renderizar sceneObjects seleccionados */}
      </TransformControls>
    </Canvas>
  );
}
```

**Paso 3**: Agregar toolbar con mode selector
```tsx
// En Studio3DEditor.tsx
<div className="flex gap-2">
  <button onClick={() => editor.setTransformMode('translate')}>Move</button>
  <button onClick={() => editor.setTransformMode('rotate')}>Rotate</button>
  <button onClick={() => editor.setTransformMode('scale')}>Scale</button>
</div>
```

**Testing** (3 casos):
- [ ] Click gizmo → objeto se mueve
- [ ] Cambiar a rotate mode → gizmo cambia
- [ ] Cambiar a scale mode → gizmo cambia

---

### 5.2 Jerarquía de Objetos (Día 1-2)

**Archivos a modificar**:
- `landing-next/src/components/studio3d/SidebarHierarchy.tsx` (refactor total)
- `landing-next/src/components/studio3d/EditorContext.ts` (Add `sceneGraph` structure)

**Paso 1**: Implementar tree view
```tsx
// SidebarHierarchy.tsx
import { Tree, INode } from 'react-dnd-treeview';

export function SidebarHierarchy() {
  const editor = useEditor();
  const [treeData, setTreeData] = useState<INode[]>([]);

  useEffect(() => {
    // Convertir sceneObjects Map a tree structure
    const root = Array.from(editor.state.sceneObjects.values())
      .filter(obj => !obj.parent)
      .map(obj => ({
        id: obj.id,
        parent: 0,
        droppable: obj.type === 'mesh' || obj.type === 'empty',
        text: obj.name,
        icon: getIconForType(obj.type),
        children: buildTreeChildren(obj.id, editor.state.sceneObjects)
      }));
    setTreeData(root);
  }, [editor.state.sceneObjects]);

  return (
    <div className="w-full h-full overflow-auto">
      <Tree
        tree={treeData}
        rootId={0}
        render={(node) => (
          <TreeNode 
            node={node}
            onSelect={() => editor.selectObject(node.id)}
            onToggleVisibility={() => editor.toggleObjectVisibility(node.id)}
          />
        )}
        onDrop={(tree) => {
          // Actualizar parent relationships
          tree.forEach(node => {
            if (node.parent !== 0) {
              editor.setObjectParent(String(node.id), String(node.parent));
            }
          });
        }}
      />
    </div>
  );
}
```

**Paso 2**: Multi-select
```tsx
// En handleTreeNodeClick
const handleNodeClick = (nodeId: string, multiSelect: boolean) => {
  if (multiSelect && e.ctrlKey) {
    editor.selectObject(nodeId, true); // multi-select mode
  } else {
    editor.selectObject(nodeId, false);
  }
};
```

**Testing** (5 casos):
- [ ] Click en nodo → seleccionado
- [ ] Ctrl+click → multi-select
- [ ] Drag nodo → parent change
- [ ] Eye toggle → visibilidad cambia
- [ ] Lock toggle → objeto locked

---

### 5.3 Undo/Redo Persistente (Día 2-3)

**Archivos a crear/modificar**:
- `landing-next/src/lib/studio/history-manager.ts` (nuevo)
- `landing-next/src/components/studio3d/EditorProvider.tsx` (integración)

**Paso 1**: Implementar HistoryManager
```typescript
// history-manager.ts
interface HistoryEntry {
  id: string;
  timestamp: number;
  action: string;
  state: EditorState;
  metadata?: Record<string, any>;
}

export class HistoryManager {
  private maxHistory = 50;
  private history: HistoryEntry[] = [];
  private currentIndex = -1;
  private dbName = 'byebut-studio-3d-history';

  async init() {
    const stored = await this.loadFromIndexedDB();
    this.history = stored;
    this.currentIndex = stored.length - 1;
  }

  push(action: string, state: EditorState) {
    // Eliminar todo después del índice actual (si undo + nuevo action)
    this.history = this.history.slice(0, this.currentIndex + 1);
    
    this.history.push({
      id: generateId(),
      timestamp: Date.now(),
      action,
      state: structuredClone(state),
    });

    if (this.history.length > this.maxHistory) {
      this.history.shift();
    } else {
      this.currentIndex++;
    }

    this.saveToIndexedDB();
  }

  undo(): EditorState | null {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      return this.history[this.currentIndex].state;
    }
    return null;
  }

  redo(): EditorState | null {
    if (this.currentIndex < this.history.length - 1) {
      this.currentIndex++;
      return this.history[this.currentIndex].state;
    }
    return null;
  }

  private async saveToIndexedDB() {
    const db = await openDB(this.dbName, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('history')) {
          db.createObjectStore('history', { keyPath: 'id' });
        }
      },
    });
    for (const entry of this.history) {
      await db.put('history', entry);
    }
  }

  private async loadFromIndexedDB(): Promise<HistoryEntry[]> {
    // ... similar logic
    return [];
  }
}
```

**Paso 2**: Integrar en EditorProvider
```tsx
// EditorProvider.tsx
useEffect(() => {
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      const prevState = historyManager.undo();
      if (prevState) dispatch({ type: 'RESTORE_STATE', payload: prevState });
    }
    if ((e.ctrlKey && e.shiftKey && e.key === 'z') || (e.ctrlKey && e.key === 'y')) {
      e.preventDefault();
      const nextState = historyManager.redo();
      if (nextState) dispatch({ type: 'RESTORE_STATE', payload: nextState });
    }
  };
  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}, [historyManager]);

// En cada dispatch importante
const dispatchWithHistory = (action) => {
  dispatch(action);
  historyManager.push(action.type, state);
};
```

**Testing** (4 casos):
- [ ] Cambio state → Ctrl+Z → estado anterior
- [ ] Ctrl+Z × 3 → 3 pasos atrás
- [ ] Ctrl+Y después Ctrl+Z → redo funciona
- [ ] Page reload → historial se restaura

---

### 5.4 Export Modal Avanzado (Día 3)

**Archivo a modificar**:
- `landing-next/src/components/studio3d/ExportModal.tsx`

**Paso 1**: Expandir opciones
```tsx
export function ExportModal({ open, onClose, selectedObjects }) {
  const [format, setFormat] = useState<'glb' | 'stl' | 'obj' | 'step'>('glb');
  const [options, setOptions] = useState({
    linearTolerance: 0.001, // mm
    angularTolerance: 0.01, // degrees
    optimize: true,
    embedTextures: true,
  });

  const handleExport = async () => {
    const response = await getStudio3DClient().generate(
      { spec, format, format_options: options },
      (progress) => setProgress(progress)
    );
    
    await getStudio3DClient().downloadModel(response.url, `model.${format}`);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <div className="space-y-4">
          {/* Format selector */}
          <div>
            <label>Formato</label>
            <div className="flex gap-2">
              {(['glb', 'stl', 'obj', 'step'] as const).map(fmt => (
                <button
                  key={fmt}
                  className={cn(
                    'px-4 py-2 rounded',
                    format === fmt ? 'bg-indigo-600' : 'bg-slate-700'
                  )}
                  onClick={() => setFormat(fmt)}
                >
                  {fmt.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* CAD tolerances (solo para STL/STEP) */}
          {['stl', 'step'].includes(format) && (
            <div className="space-y-3 p-3 bg-slate-800 rounded">
              <div>
                <label>Tolerancia lineal (mm)</label>
                <input
                  type="number"
                  value={options.linearTolerance}
                  onChange={(e) => setOptions({
                    ...options,
                    linearTolerance: parseFloat(e.target.value)
                  })}
                  step="0.001"
                  min="0.0001"
                  max="1"
                />
              </div>
              <div>
                <label>Tolerancia angular (grados)</label>
                <input
                  type="number"
                  value={options.angularTolerance}
                  onChange={(e) => setOptions({
                    ...options,
                    angularTolerance: parseFloat(e.target.value)
                  })}
                  step="0.01"
                  min="0.001"
                  max="45"
                />
              </div>
            </div>
          )}

          {/* Checkboxes */}
          <label>
            <input
              type="checkbox"
              checked={options.optimize}
              onChange={(e) => setOptions({ ...options, optimize: e.target.checked })}
            />
            Optimizar geometría
          </label>
          <label>
            <input
              type="checkbox"
              checked={options.embedTextures}
              onChange={(e) => setOptions({ ...options, embedTextures: e.target.checked })}
            />
            Embeber texturas
          </label>

          {/* Export button + progress */}
          <button onClick={handleExport} className="w-full bg-indigo-600 py-3 rounded">
            Exportar
          </button>
          {progress > 0 && <ProgressBar value={progress} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
```

**Testing** (3 casos):
- [ ] Cambiar formato → preview actualiza
- [ ] Tolerancia lineal 0.001 → export con precision
- [ ] Optimize + embed textures → archivo más pequeño

---

## 6. Verificación & Testing — Sprint 1

### 6.1 Criterios de Aceptación

| Feature | Test | Pass Criteria |
|---|---|---|
| Gizmo completo | Move tool | Objeto se mueve en viewport |
| | Rotate tool | Objeto rota en viewport |
| | Scale tool | Objeto escala en viewport |
| Jerarquía | Tree view | 10+ objetos visibles en árbol |
| | Drag parent | Parent relationship cambia |
| | Multi-select | 5 objetos seleccionados simultáneamente |
| Undo/Redo | Ctrl+Z | Estado anterior restaurado |
| | Ctrl+Y | Estado siguiente restaurado |
| | Persistence | Historial persiste después de reload |
| Export | Modal | Opciones de tolerancia visibles |
| | Optimize | Archivo <100KB (vs 200KB sin optimize) |

### 6.2 Test Cases Manuales (20 casos)

```bash
# Correr en landing-next/
npm run test:studio-3d

# O manualmente en 3D viewport
# 1. Gizmo: Move
#    - Cargar modelo
#    - Click gizmo rojo (X) → arrastrar derecha
#    - ✓ Objeto se mueve en eje X
# 2. Gizmo: Rotate
#    - Click mode selector "Rotate"
#    - Arrastrar gizmo circular
#    - ✓ Objeto rota suavemente
# 3. Jerarquía: Tree view
#    - Generar 5 objetos
#    - Verificar aparecen en árbol
#    - ✓ Todos visibles con nombres correctos
# ... (17 casos más)
```

### 6.3 Performance Benchmarks

| Métrica | Target | Actual |
|---|---|---|
| Gizmo drag feedback | <100ms | — |
| Tree render (100 nodes) | <500ms | — |
| Undo restoration | <200ms | — |
| Export modal open | <1s | — |

---

## 7. Métricas de Éxito

### 7.1 Por Sprint

#### Sprint 1 (Editor profesional)
- ✅ Gizmo implementado y funcional
- ✅ Jerarquía de 100+ objetos soportada
- ✅ Undo/Redo con 50+ pasos
- ✅ 20+ keyboard shortcuts documentados

#### Sprint 2 (API + Collaboration)
- ✅ API pública con 10+ endpoints
- ✅ Share link feature con analytics
- ✅ Comentarios real-time
- ✅ 1000+ requests/día en /api/v1/studio-3d/*

#### Sprint 3 (Avanzado)
- ✅ Animation timeline funcional
- ✅ Physics simulation estable
- ✅ WebGPU rendering (si disponible)
- ✅ VR/AR beta testing (10+ usuarios)

### 7.2 Métricas de Negocio

| KPI | Baseline | Target |
|---|---|---|
| Time-to-first-model | >5 min | <2 min |
| User retention (1 semana) | 15% | >40% |
| Feature usage (editor profesional) | — | >60% usuarios |
| NPS (Net Promoter Score) | — | >40 |
| API adoption (devs) | 0 | 50+ |
| Collaboration sessions | 0 | 20% de sesiones |

---

## 8. Riesgos & Mitigación

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| **Performance**: Gizmo drag lag con 1000+ objetos | Media | Alto | Implementar LOD rendering, scene graph culling |
| **Undo memory leak**: IndexedDB crece sin bound | Baja | Medio | Límite 50 pasos, compresión con DEFLATE |
| **Collaboration conflicts**: 2 usuarios editan simultáneamente | Media | Medio | CRDTs (Yjs), server-side merge |
| **Export formats**: STEP generation slow (>10s) | Baja | Medio | Implementar worker thread, caching |
| **WebGPU fallback**: No todos los navegadores soportan | Alta | Bajo | Fallback automático a THREE.js |

---

## 9. Presupuesto & Timeline

### 9.1 Resources

- **Developers**: 2 FTE (1 frontend, 1 backend)
- **QA**: 0.5 FTE (testing + benchmarks)
- **Designer**: 0.25 FTE (UX polish)
- **Total**: 2.75 FTE × 9 semanas = ~220 horas de dev

### 9.2 Timeline

| Sprint | Duración | Hitos |
|---|---|---|
| **Sprint 1** | 2 semanas | Gizmo + jerarquía + undo/redo + export |
| **Sprint 2** | 3 semanas | API pública + collaboration + history |
| **Sprint 3** | 4 semanas | Animation + physics + rendering avanzado |
| **Post-Sprint** | 1 semana | QA, optimización, deploy |
| **TOTAL** | **10 semanas** | **MVP competitivo vs Spline/Blender** |

### 9.3 Hitos Visuales

```
Dec 30    Jan 13    Jan 27    Feb 17    Feb 24
|---------|---------|---------|---------|
Sprint 1  Sprint 2  Sprint 3  QA+Deploy
  ✓ P0      ✓ P1      ✓ P2       Release
Editor    API+Col   Adv        v1.0
Prof.     Hist
```

---

## 10. Decisiones de Arquitectura

### 10.1 Por qué Drei TransformControls vs custom gizmo

| Opción | Pros | Contras | Decisión |
|---|---|---|---|
| **Drei TransformControls** | Estable, debugged, community support | +20KB bundle | ✅ Elegida |
| **Custom gizmo (Three.js)** | Smaller bundle, control total | Tiempo implementación 3x | ❌ |
| **Babylon.js Gizmo** | Powerful, enterprise-ready | Incompatible con React Three Fiber | ❌ |

**Justificación**: Drei TransformControls es el standard de facto en React-based 3D editors. +20KB es aceptable vs 3x tiempo de dev.

### 10.2 Por qué IndexedDB para history vs localStorage

| Storage | Pros | Contras | Decisión |
|---|---|---|---|
| **IndexedDB** | Ilimitado (50MB+), transaccional | Setup más complejo | ✅ Elegida |
| **localStorage** | Simple, integrado | 5-10MB limit, synchronous | ❌ |
| **ServerDB** | Persistencia garantizada | Necesita auth + API | 🟡 Fase 2 |

**Justificación**: IndexedDB permite 50+ pasos de undo con snapshots completos de state.

### 10.3 Por qué Yjs (CRDTs) para collaboration

| Library | Pros | Contras | Decisión |
|---|---|---|---|
| **Yjs** | CRDT, offline-first, production-ready | +50KB bundle | ✅ Recomendada |
| **Automerge** | Rich data types, composable | Slower perf | 🟡 |
| **OT (Operational Transform)** | Simple, traditional | No offline support | ❌ |
| **WebSocket polling** | Lightweight | Race conditions, no conflict resolution | ❌ |

**Justificación**: Yjs es el standard para collaboration en web; usado por Figma, Notion, Codesandbox.

---

## 11. Checklist de Implementación

### Sprint 1

- [ ] **Gizmo completo**
  - [ ] Instalar @react-three/drei
  - [ ] Integrar TransformControls en ModelViewport
  - [ ] Implementar mode selector (translate/rotate/scale)
  - [ ] Keyboard shortcuts (W=translate, E=rotate, R=scale)
  - [ ] Snap a grid configurable
  - [ ] Testing: 5 casos manuales

- [ ] **Jerarquía**
  - [ ] Instalar react-dnd-treeview
  - [ ] Implementar tree rendering
  - [ ] Drag-drop parent relationships
  - [ ] Multi-select (Shift+click, Ctrl+A)
  - [ ] Visibilidad + lock toggles
  - [ ] Testing: 5 casos manuales

- [ ] **Undo/Redo**
  - [ ] Crear HistoryManager
  - [ ] IndexedDB integration
  - [ ] Ctrl+Z/Ctrl+Y handlers
  - [ ] State serialization
  - [ ] Testing: 5 casos manuales

- [ ] **Export Modal**
  - [ ] Expandir opciones (tolerancias, optimize)
  - [ ] Multi-formato (GLB/STL/OBJ/STEP)
  - [ ] Progress bar
  - [ ] Testing: 3 casos manuales

- [ ] **Docs + Testing**
  - [ ] Actualizar `TESTING.md`
  - [ ] Docs: 10 ejemplos de uso
  - [ ] Video tutorial (2 min)
  - [ ] Performance benchmarks

### Sprint 2

- [ ] **API Pública** (`/api/v1/studio-3d/*`)
  - [ ] Endpoints: generate, parse-prompt, templates, textures
  - [ ] OpenAPI spec
  - [ ] Autenticación con JWT
  - [ ] Rate limiting
  - [ ] Testing: 50+ casos

- [ ] **SDK Cliente**
  - [ ] TypeScript client
  - [ ] npm package: @byebut/studio-3d-client
  - [ ] 10 ejemplos
  - [ ] JSDoc completo

- [ ] **Collaboration**
  - [ ] WebSocket channel
  - [ ] Comentarios real-time
  - [ ] Mention system
  - [ ] Persistence

- [ ] **Share Link**
  - [ ] UUID generation
  - [ ] Permisos read/write
  - [ ] Expiración (7 días)
  - [ ] Analytics

- [ ] **Version Control**
  - [ ] Snapshots (IndexedDB)
  - [ ] Diff visual
  - [ ] Restore

### Sprint 3

- [ ] **Animation**
  - [ ] Timeline UI
  - [ ] Keyframe editor
  - [ ] Interpolation curves
  - [ ] Export GLB animations

- [ ] **Physics**
  - [ ] Rapier3D integration
  - [ ] Rigid body simulation
  - [ ] Collision preview
  - [ ] Constraints

- [ ] **Rendering Avanzado**
  - [ ] WebGPU raytracing
  - [ ] IBL
  - [ ] Post-processing

- [ ] **VR/AR**
  - [ ] WebXR init
  - [ ] Immersive mode
  - [ ] Hand tracking (opcional)

---

## 12. Referencias & Inspiración

### Benchmarks Visuales

| Plataforma | GIF/Video | Referencia |
|---|---|---|
| Spline | [spline.design](https://spline.design) | Transform gizmo, inspector |
| Blender Web | [webgpu.dev](https://webgpu.dev) | Hierarchy, shortcuts |
| Figma | [figma.com](https://figma.com) | Collaboration, version control |
| Fusion 360 Web | [fusion360online.com](https://fusion360online.com) | CAD export, physics |

### Papers & Articles

- "Operational Transformation vs CRDTs" (arxiv)
- "Yjs: A CRDT framework" (GitHub docs)
- "Transform Gizmos in WebGL" (Three.js forum)
- "IndexedDB Best Practices" (MDN)

---

## 13. Próximos Pasos

1. **Hoy (Dec 30)**: Presentar análisis al equipo
2. **Mañana (Dec 31)**: Kick-off Sprint 1 planning
3. **Próxima semana (Jan 6)**: Inicio implementación (Tarea 1.1)
4. **13 de Enero**: Revisión Sprint 1 (gizmo completo)
5. **27 de Enero**: Sprint 2 kick-off
6. **24 de Febrero**: MVP competitivo listo

---

## Apéndice: Cambios Propuestos a Docs

### A1. docs/STUDIO_3D_COMPETITIVE_ANALYSIS.md (nuevo)
✅ Creado (este archivo)

### A2. Issues en PENDIENTES.md
```markdown
## Studio 3D — Competitive Analysis & Roadmap

### P0 — Editor profesional (Sprint 1)
- [ ] #001 Gizmo completo (move/rotate/scale)
- [ ] #002 Jerarquía de objetos (tree view)
- [ ] #003 Undo/Redo persistente
- [ ] #004 Export modal avanzado

### P1 — API + Collaboration (Sprint 2)
- [ ] #005 API pública /api/v1/studio-3d/*
- [ ] #006 Share link con permisos
- [ ] #007 Comentarios real-time
- [ ] #008 Version control (historial)

### P2 — Avanzado (Sprint 3)
- [ ] #009 Animation timeline
- [ ] #010 Physics simulation (Rapier3D)
- [ ] #011 WebGPU raytracing
- [ ] #012 VR/AR preview
```

### A3. PRs esperados (Sprint 1)
- `feat/studio-3d-gizmo-transform-controls`
- `feat/studio-3d-hierarchy-scene-graph`
- `feat/studio-3d-undo-redo-indexeddb`
- `feat/studio-3d-export-modal-advanced`

---

**Documento completado**: 2026-12-30 23:45 UYT  
**Revisor**: Equipo ByeBut Product Engineering  
**Aprobación**: Pendiente (Kickoff Sprint 1)

