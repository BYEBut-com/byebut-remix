# Sprint 1 Kickoff — Studio 3D Editor Profesional

**Fecha**: 2026-12-30 (Planning)  
**Inicio real**: 2027-01-06 (Lunes)  
**Duración**: 2 semanas (Lunes 6 — Miércoles 15)  
**Equipo**: 2 devs (1 frontend, 1 backend) + 0.5 QA + 0.25 designer  
**Objetivo**: Gizmo profesional + Jerarquía + Undo/Redo + Export avanzado

---

## 📋 Checklists Pre-Sprint

### Setup Infraestructura (Hoy — Dec 30)

- [ ] **Crear branches de feature**
  ```bash
  git checkout -b feat/studio-3d-gizmo-transform-controls
  git checkout -b feat/studio-3d-hierarchy-scene-graph
  git checkout -b feat/studio-3d-undo-redo-indexeddb
  git checkout -b feat/studio-3d-export-modal-advanced
  ```

- [ ] **Instalar dependencias core**
  ```bash
  cd landing-next
  npm install @react-three/drei@latest
  npm install react-dnd@latest react-dnd-html5-backend@latest
  npm install idb@latest
  npm run type-check
  npm run lint
  ```

- [ ] **Verificar configuración de desarrollo**
  ```bash
  npm run dev
  # Verificar que http://localhost:3000/studio/3d carga sin errores
  ```

- [ ] **Crear documentación de referencia**
  - [ ] Leer: `landing-next/src/components/studio3d/README.md`
  - [ ] Leer: `landing-next/src/components/studio3d/TESTING.md`
  - [ ] Crear: `docs/SPRINT1_TECHNICAL_SPEC.md` (detalles técnicos)

### Team Kickoff (Lunes Jan 6)

- [ ] **Reunión de inicio (1 hora)**
  - Presentar análisis competitivo
  - Detallar 4 tareas de Sprint 1
  - Asignar dueños: Tarea 1.1 (dev-A), Tarea 1.2 (dev-A), Tarea 1.3 (dev-B), Tarea 1.4 (dev-B)
  - Definir daily standup (10:00 AM, 10 min)

- [ ] **Setup de tracking**
  - [ ] Crear Proyecto GitHub (o Jira) para Sprint 1
  - [ ] Crear 4 epics → Tareas → Subtareas
  - [ ] Configurar board (Kanban: TODO → IN PROGRESS → REVIEW → DONE)

---

## 🎯 Desglose de Tareas

### Tarea 1.1: Transform Gizmo (Move/Rotate/Scale)

**Responsable**: Frontend Dev (Dev-A)  
**Duración**: 3 días (Lunes-Miércoles)  
**Esfuerzo**: 24 horas

#### Día 1: Setup + Integración básica

**Files a tocar**:
```
landing-next/src/components/studio3d/
├── ModelViewport.tsx       (integrar TransformControls)
├── EditorContext.ts        (Add transformMode state)
└── EditorProvider.tsx      (Action handlers)
```

**Checklist**:
- [ ] Importar TransformControls de Drei
- [ ] Crear estado `transformMode: 'translate' | 'rotate' | 'scale'`
- [ ] Integrar TransformControls en Canvas de ModelViewport
- [ ] Wireup básico: modo change → gizmo updates
- [ ] Type-check: `npm run type-check` debe pasar

**Verificación**:
```bash
npm run dev
# En http://localhost:3000/studio/3d
# 1. Cargar modelo GLB
# 2. Verifi que aparece gizmo rojo/verde/azul
# 3. Click gizmo → no errors en console
```

#### Día 2: Interactividad + Eventos

**Files**:
```
landing-next/src/components/studio3d/
├── ModelViewport.tsx       (onChangeStart/onChangeEnd handlers)
├── EditorProvider.tsx      (UPDATE_TRANSFORM action)
```

**Checklist**:
- [ ] Implementar `onChangeStart()` / `onChangeEnd()` callbacks
- [ ] Disparar `UPDATE_TRANSFORM` action con nuevas coordenadas
- [ ] Implementar drag feedback visual (outline en objeto)
- [ ] Keyboard shortcuts: W=translate, E=rotate, R=scale
- [ ] Grid snap toggle (Shift+G)
- [ ] Type-check + lint

**Verificación**:
```bash
# 5 casos manuales (ver sección "Testing" abajo)
1. Click gizmo rojo → drag derecha → objeto mueve en X ✓
2. Click gizmo verde → drag arriba → objeto mueve en Y ✓
3. Presionar E → gizmo cambia a rotate mode ✓
4. Presionar R → gizmo cambia a scale mode ✓
5. Shift+G → grid snap activa/desactiva ✓
```

#### Día 3: Polish + Testing

**Files**:
```
landing-next/src/components/studio3d/
├── ModelViewport.tsx       (tooltips, error handling)
├── EditorContext.ts        (RESTORE_TRANSFORM action)
```

**Checklist**:
- [ ] Agregar tooltips en gizmo (move/rotate/scale labels)
- [ ] Error handling: qué pasa si offset inválido
- [ ] Deserialization: si page reload, transformada se restaura
- [ ] Performance: transform feedback <100ms latency
- [ ] Git commit: "feat(studio3d): implement transform gizmo"
- [ ] PR description: qué se implementó + como testear

**Verificación**:
```bash
npm run lint
npm run type-check
npm test -- studio3d  # Si hay tests
```

---

### Tarea 1.2: Jerarquía de Objetos (Scene Graph)

**Responsable**: Frontend Dev (Dev-A)  
**Duración**: 2-3 días (Jueves-Sábado)  
**Esfuerzo**: 20-24 horas

#### Día 1: Tree View básico

**Files**:
```
landing-next/src/components/studio3d/
├── SidebarHierarchy.tsx    (refactor total con react-dnd-treeview)
├── EditorContext.ts        (Add parent/children relationships)
└── EditorProvider.tsx      (tree actions)
```

**Checklist**:
- [ ] Importar `Tree, INode` de react-dnd-treeview
- [ ] Convertir `sceneObjects: Map` a tree structure (recursive)
- [ ] Renderizar tree con iconos (mesh=◇, light=◉, empty=○, camera=📷)
- [ ] Click nodo → `selectObject(nodeId)`
- [ ] Eye icon toggle → `toggleObjectVisibility(nodeId)`
- [ ] Lock icon toggle → `toggleObjectLock(nodeId)`
- [ ] Type-check

**Verificación**:
```bash
npm run dev
# En sidebar:
# 1. Cargar 5 objetos (mix de mesh/light/empty)
# 2. Aparecen en árbol con nombres correctos ✓
# 3. Click nodo → se selecciona (highlight) ✓
# 4. Eye icon → visibilidad en viewport cambia ✓
```

#### Día 2: Drag-drop + Multi-select

**Files**:
```
landing-next/src/components/studio3d/
├── SidebarHierarchy.tsx    (onDrop, multi-select handlers)
├── EditorProvider.tsx      (SET_OBJECT_PARENT action)
```

**Checklist**:
- [ ] Implementar `onDrop()` para drag-drop
- [ ] Disparar `SET_OBJECT_PARENT` action
- [ ] Multi-select: Shift+click agrega a selección
- [ ] Multi-select: Ctrl+A selecciona todo
- [ ] Delete key: borrar objeto + children
- [ ] Rename inline edit: F2 para renombrar
- [ ] Type-check

**Verificación**:
```bash
# 4 casos manuales:
1. Drag nodo "Mesh-2" sobre "Mesh-1" → parent changes ✓
2. Shift+click "Mesh-3" + "Mesh-4" → ambos seleccionados ✓
3. Ctrl+A → 5 objetos seleccionados ✓
4. F2 en nodo → rename input activo ✓
```

#### Día 3: Polish + Performance

**Files**:
```
landing-next/src/components/studio3d/
├── SidebarHierarchy.tsx    (memoization, virtualization)
```

**Checklist**:
- [ ] React.memo() en TreeNode componente
- [ ] Virtualized scrolling si >100 objetos (react-window opcional)
- [ ] Performance benchmark: 100 objetos render <500ms
- [ ] Git commit: "feat(studio3d): implement scene graph with drag-drop"
- [ ] PR: checklist de verificación

---

### Tarea 1.3: Undo/Redo Persistente (IndexedDB)

**Responsable**: Backend Dev (Dev-B)  
**Duración**: 2-3 días (Lunes-Miércoles)  
**Esfuerzo**: 20-24 horas

#### Día 1: History Manager + IndexedDB

**Files**:
```
landing-next/src/lib/studio/
├── history-manager.ts      (nuevo archivo)

landing-next/src/components/studio3d/
├── EditorProvider.tsx      (integración)
```

**Checklist**:
- [ ] Crear clase `HistoryManager` con:
  - `push(action, state)` → guarda snapshot
  - `undo()` → retorna estado anterior
  - `redo()` → retorna estado siguiente
  - `loadFromIndexedDB()` → deserializa al init
  - `saveToIndexedDB()` → persiste
- [ ] Implementar IndexedDB schema (object store: 'history')
- [ ] Max 50 snapshots, oldest evicted si over limit
- [ ] State serialization con `structuredClone(state)`
- [ ] Type-check

**Verificación**:
```bash
npm run type-check
# Verificación manual:
# 1. Crear objeto, cambiar transform
# 2. Open DevTools → IndexedDB → Check 'history' store
# 3. 1 entry visible en DB ✓
```

#### Día 2: Keyboard shortcuts + Restoration

**Files**:
```
landing-next/src/components/studio3d/
├── EditorProvider.tsx      (keyboard listeners)
├── EditorContext.ts        (RESTORE_STATE action)
```

**Checklist**:
- [ ] Listener para Ctrl+Z → dispatch undo
- [ ] Listener para Ctrl+Y (o Ctrl+Shift+Z) → dispatch redo
- [ ] Crear action `RESTORE_STATE` que reapply todos sceneObjects/selectedId
- [ ] Page reload → automáticamente restore último estado
- [ ] Integration test: modify → Ctrl+Z → verify state

**Verificación**:
```bash
# 4 casos manuales:
1. Mover objeto → Ctrl+Z → posición original ✓
2. Ctrl+Y después Ctrl+Z → posición vuelve ✓
3. Ctrl+Z × 3 → 3 pasos atrás ✓
4. Page reload (F5) → estado restaurado ✓
```

#### Día 3: Corruption recovery + UI feedback

**Files**:
```
landing-next/src/components/studio3d/
├── EditorProvider.tsx      (error handling)
├── Studio3DEditor.tsx      (undo/redo buttons en UI)
```

**Checklist**:
- [ ] Try-catch en loadFromIndexedDB()
- [ ] Si corrupted → fallback a estado vacío (log warning)
- [ ] Agregar UI buttons para undo/redo (con keyboard shortcut labels)
- [ ] Deshabilitar buttons si no hay history
- [ ] Git commit: "feat(studio3d): persistent undo/redo with IndexedDB"
- [ ] PR + testing

---

### Tarea 1.4: Export Modal Avanzado

**Responsable**: Backend Dev (Dev-B)  
**Duración**: 1-2 días (Jueves-Viernes)  
**Esfuerzo**: 12-16 horas

#### Día 1: Modal UI + Format selector

**Files**:
```
landing-next/src/components/studio3d/
├── ExportModal.tsx         (ampliación)

server/routes/
├── model3d-generation.ts   (backend: format_options processing)
```

**Checklist (Frontend)**:
- [ ] Expandir ExportModal con 4 format buttons (GLB/STL/OBJ/STEP)
- [ ] Default: GLB
- [ ] Show format description + file size estimate
- [ ] Type-check

**Checklist (Backend)**:
- [ ] Leer format_options del request body
- [ ] Validar `linearTolerance` (0.0001 - 1.0 mm)
- [ ] Validar `angularTolerance` (0.001 - 45 degrees)
- [ ] Validar `optimize` boolean
- [ ] Validar `embedTextures` boolean

**Verificación**:
```bash
npm run type-check
# Manual:
# 1. Click Export button en Studio 3D
# 2. Modal abre ✓
# 3. 4 format buttons visible ✓
# 4. GLB selected by default ✓
```

#### Día 2: CAD Tolerances + Export logic

**Files**:
```
landing-next/src/components/studio3d/
├── ExportModal.tsx         (tolerances inputs)

server/routes/
├── model3d-generation.ts   (pass to byebut-sculpt)
```

**Checklist (Frontend)**:
- [ ] Input fields para linearTolerance (default 0.001)
- [ ] Input field para angularTolerance (default 0.01)
- [ ] Checkbox: "Optimize geometry"
- [ ] Checkbox: "Embed textures" (default true)
- [ ] Show file size estimate (recalc on change)

**Checklist (Backend)**:
- [ ] Pasar format_options a byebut-sculpt como args
- [ ] Logging: qué opciones se usaron
- [ ] Error handling si export falla

**Verificación**:
```bash
# Manual workflow:
# 1. Create gear model ("engranaje")
# 2. Click Export
# 3. Change format to STL
# 4. Set linearTolerance to 0.01
# 5. Check "Optimize geometry"
# 6. Click Export button
# 7. File descarga como "model.stl" ✓
# 8. File size debería ser menor (porque optimize=true)
```

---

## 🧪 Testing & Verificación

### Test Cases Sprint 1 (20 casos)

| # | Feature | Caso | Expected | Actual |
|---|---|---|---|---|
| **Gizmo** | | | | |
| 1 | Move | Click eje X → drag derecha | Objeto mueve en X | ⬜ |
| 2 | Rotate | Click eje Y → drag up | Objeto rota en Y | ⬜ |
| 3 | Scale | Click centro → drag out | Objeto escala | ⬜ |
| 4 | Shortcuts | Presionar W → translate mode | Gizmo cambia | ⬜ |
| 5 | Grid snap | Shift+G → drag | Snap a grid visible | ⬜ |
| **Hierarchy** | | | | |
| 6 | Tree render | 5 objetos creados | Aparecen en árbol | ⬜ |
| 7 | Visibility | Click eye icon | Objeto desaparece viewport | ⬜ |
| 8 | Lock | Click lock icon | Objeto no seleccionable | ⬜ |
| 9 | Drag parent | Drag nodo sobre otro | Parent relationship cambia | ⬜ |
| 10 | Multi-select | Shift+click 2 nodos | Ambos seleccionados | ⬜ |
| **Undo/Redo** | | | | |
| 11 | Undo | Mover → Ctrl+Z | Posición original | ⬜ |
| 12 | Redo | Ctrl+Z → Ctrl+Y | Posición vuelve | ⬜ |
| 13 | Multi-undo | Ctrl+Z × 3 | 3 pasos atrás | ⬜ |
| 14 | Persistence | Ctrl+Z → F5 reload | Estado se restaura | ⬜ |
| 15 | Corruption | IndexedDB corrupted | Fallback a estado vacío | ⬜ |
| **Export** | | | | |
| 16 | Format select | Click STL button | Modal muestra STL options | ⬜ |
| 17 | Tolerance | Set linear=0.01 | Tolerancia visible en request | ⬜ |
| 18 | Optimize | Check "Optimize" | File size reducido | ⬜ |
| 19 | Embed textures | Check "Embed textures" | Texturas incluidas en GLB | ⬜ |
| 20 | Download | Click Export | File descarga a laptop | ⬜ |

### Performance Benchmarks

| Métrica | Target | Verificación |
|---|---|---|
| **Gizmo drag latency** | <100ms | DevTools Perf profiling |
| **Tree render (100 nodos)** | <500ms | React DevTools Profiler |
| **Undo restoration** | <200ms | Date.now() timestamps |
| **Export modal open** | <1s | Date.now() |

---

## 📊 Tracking & Comms

### Daily Standup (10:00 AM, 10 min)

**Formato**:
1. ¿Qué hice ayer? (Dev-A, Dev-B)
2. ¿Qué hago hoy?
3. ¿Blockers?

**Ubicación**: Zoom link: [TBD]

### Status Updates (Fin de cada día)

**Formato**: Slack thread en #studio-3d-sprint1
```
Day 3 (Jan 8):
- Tarea 1.1: ✅ Done (gizmo translate/rotate/scale + shortcuts)
- Tarea 1.2: 🟡 50% (tree view done, drag-drop in progress)
- Tarea 1.3: 🔵 TODO
- Tarea 1.4: 🔵 TODO
- Blockers: None
```

### Sprint Review (Miércoles Jan 15, 4 PM)

**Agenda** (1 hora):
1. Demo de cada tarea (10 min × 4 tareas)
2. Testing results (5 min)
3. Issues found (5 min)
4. Retrospective (5 min)
5. Planning Sprint 2 (5 min)

**Attendees**: Team + Product Manager + Designer

---

## 🚀 Definition of Done

Tarea completada = Todos estos checkmarks:

- [ ] Code escrito según task description
- [ ] Type-check: `npm run type-check` ✅
- [ ] Lint: `npm run lint` ✅
- [ ] Tests manuales pasaron (ver testing matrix)
- [ ] Performance benchmarks OK
- [ ] PR creado con descripción clara
- [ ] Code review aprobado
- [ ] Git commit squashed y mergeado a main
- [ ] Docs actualizados (`TESTING.md`, README.md)
- [ ] No regressions en otras features

---

## 📚 Recursos & Referencias

### Documentación
- `docs/STUDIO_3D_COMPETITIVE_ANALYSIS.md` — Análisis completo
- `landing-next/src/components/studio3d/README.md` — Arquitectura
- `landing-next/src/components/studio3d/TESTING.md` — 100+ test cases
- `landing-next/src/components/studio3d/EditorContext.ts` — Type definitions

### Librerías
- [Drei TransformControls](https://docs.pmnd.rs/drei/abstractions/transform-controls)
- [react-dnd-treeview](https://github.com/minop1205/react-dnd-treeview)
- [idb](https://github.com/jakearchibald/idb)
- [Three.js](https://threejs.org/docs)

### Competitive Reference
- Spline: https://spline.design
- Blender Web: https://webgpu.dev
- Fusion 360: https://fusion360online.com

---

## 🎁 Success Criteria (End of Sprint 1)

✅ **MVP Competitivo** (feature parity con Spline/Blender en UX básica)

- Gizmo completo (move/rotate/scale)
- Jerarquía funcional (100+ objetos, drag-drop)
- Undo/Redo (50+ pasos, persistent)
- Export avanzado (tolerancias CAD, optimize, embed)

✅ **Quality**

- 0 type errors
- 0 lint warnings
- 20/20 test cases pasadas
- Performance benchmarks OK

✅ **Documentation**

- `TESTING.md` actualizado
- 10 ejemplos de código
- Video tutorial (2 min, español)

✅ **Go-to-Market**

- BETA launch (early access, 1K invitados)
- Initial user feedback (NPS >30)
- 10 bugs reportados y priorizados

---

**Documento completado**: 2026-12-30 23:55 UYT  
**Estado**: LISTO PARA KICKOFF  
**Kick-off date**: Lunes, Enero 6, 2027  
**Next milestone**: Miércoles, Enero 15, 2027 (Sprint 1 Review + BETA LAUNCH)

