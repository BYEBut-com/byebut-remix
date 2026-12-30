# Studio 3D — Guía de Testing

## Checklist de Verificación Manual

### 1. Interfaz Principal

- [ ] Top bar está visible con logo, breadcrumbs, controles
- [ ] Left sidebar tiene 2 tabs: "Jerarquía" y "Texturas"
- [ ] Center viewport tiene canvas 3D
- [ ] Right sidebar muestra Inspector
- [ ] Bottom panel tiene tabs: "Timeline" y "Console"
- [ ] All panels are collapsible with toggle buttons

### 2. Jerarquía de Objetos

- [ ] Empty tree view muestra "No hay objetos en la escena"
- [ ] Botón "+" agrega un objeto vacío
- [ ] Objeto aparece en tree con icono ◦
- [ ] Nombre es "Empty" editable (future)
- [ ] Contador al pie muestra "1 objeto"
- [ ] Eye toggle oculta/muestra objeto
- [ ] Lock toggle bloquea/desbloquea objeto
- [ ] Click en objeto lo selecciona (highlight)
- [ ] Expandir/contraer jerarquía funciona

### 3. Inspector de Propiedades

**Transform**:
- [ ] Posición XYZ inputs numéricos (mm)
  - [ ] Cambiar X: se actualiza el campo
  - [ ] Cambiar Y: se actualiza el campo
  - [ ] Cambiar Z: se actualiza el campo
- [ ] Rotación XYZ inputs (grados, con icono chevron)
  - [ ] Cambiar X: se actualiza el campo
  - [ ] Cambiar Y: se actualiza el campo
  - [ ] Cambiar Z: se actualiza el campo
  - [ ] Rango válido: -180 a +180°
- [ ] Escala XYZ inputs
  - [ ] Cambiar X: se actualiza el campo
  - [ ] Cambiar Y: se actualiza el campo
  - [ ] Cambiar Z: se actualiza el campo
  - [ ] Mínimo: 0.01

**Material** (si el objeto tiene material):
- [ ] Color picker funciona
  - [ ] Click abre color picker
  - [ ] Muestra hex value
  - [ ] Cambiar color actualiza preview
- [ ] Metallic slider (0–100%)
  - [ ] Rango 0–1
  - [ ] Muestra % en label
- [ ] Roughness slider (0–100%)
  - [ ] Rango 0–1
  - [ ] Muestra % en label
- [ ] Opacity slider (0–100%)
  - [ ] Rango 0–1
  - [ ] Muestra % en label

**Geometry** (si el objeto tiene mesh):
- [ ] Sección colapsable "Geometría"
- [ ] Muestra vértices (readonly, número formateado)
- [ ] Muestra caras (readonly, número formateado)

### 4. Texturas PBR

- [ ] Tab "Texturas" seleccionable
- [ ] Grid de presets (2 columnas)
- [ ] Categorías filtrable:
  - [ ] Botón "Todas" seleccionado por defecto
  - [ ] Grid 2 columnas: Madera, Metal, Piedra, Sintético
  - [ ] Click en categoría filtra presets
- [ ] Cada preset muestra:
  - [ ] Nombre
  - [ ] Color preview (rectángulo coloreado)
  - [ ] Metallic % en texto pequeño
  - [ ] Roughness % en texto pequeño
- [ ] Click en preset aplica material al objeto seleccionado
- [ ] Si no hay objeto seleccionado, muestra "Seleccioná un objeto"
- [ ] Botón "Subir textura" (future)

### 5. Timeline

- [ ] Tab "Timeline" en bottom panel
- [ ] Si no hay animación: muestra "No hay animación en esta escena"
- [ ] Si hay animación:
  - [ ] Timeline ruler con grid por segundo
  - [ ] Keyframes aparecen como ◯ indigo en timeline
  - [ ] Playhead (línea roja) en posición correcta
  - [ ] Play/Pause button funciona
  - [ ] Restart button reinicia a frame 0
  - [ ] Scrubber (rango) permite scrubbing
  - [ ] Input numérico muestra frame actual
  - [ ] Display muestra: tiempo actual / total (segundos)

### 6. Export Modal

- [ ] Botón "Exportar" abre modal
- [ ] Modal muestra opciones:
  - [ ] 5 botones de formato (GLB, STL, OBJ, STEP, DXF)
  - [ ] 3 botones de resolución (Baja, Media, Alta)
  - [ ] Checkbox "Bake transforms"
  - [ ] Checkbox "Incluir materiales"
  - [ ] Checkbox "Bake animación"
- [ ] Tolerancias CAD (solo STEP/DXF):
  - [ ] Slider precisión lineal (0.001–0.1 mm)
  - [ ] Slider tolerancia angular (0.1–5°)
- [ ] Estimación de tamaño cambia con resolución
- [ ] Botón "Descargar" descarga archivo
- [ ] Botón "Cancelar" cierra modal

### 7. Keyboard Shortcuts

- [ ] Ctrl+Z: Undo (button se deshabilita si no hay historia)
- [ ] Ctrl+Y: Redo (button se deshabilita si no hay historia futura)
- [ ] Ctrl+S: Save (future)
- [ ] Ctrl+E: Export (future)

### 8. Layout Responsivo

- [ ] Left sidebar se colapsa
  - [ ] Botón ☰ en top bar
  - [ ] Viewport expande a full width
  - [ ] Vuelve a abrir al hacer click
- [ ] Right sidebar se colapsa
  - [ ] Botón 👁 en top bar
  - [ ] Grid layout se ajusta
  - [ ] Vuelve a abrir al hacer click
- [ ] Bottom panel se colapsa
  - [ ] Vuelve a abrir al hacer click en tab

### 9. Estilo Visual

- [ ] Fondo #0B0F19 (consistent con IDE)
- [ ] Paneles con `border-slate-800/60`
- [ ] Inputs con focus `border-indigo-500/50`
- [ ] Botones activos: `bg-indigo-600/20`, `border-indigo-500/40`
- [ ] Hover effects en todos los botones interactivos
- [ ] Iconografía Lucide React visible y clara
- [ ] Tooltips en hover (title attribute)

### 10. Accesibilidad

- [ ] Navegación con Tab (todos los botones/inputs accesibles)
- [ ] Enter activa botones
- [ ] Escape cierra modals
- [ ] Focus rings visibles (focus-visible:outline)
- [ ] Labels visibles en inputs
- [ ] Alt text en imágenes (si las hay)
- [ ] Contraste suficiente (WCAG AA)

### 11. Performance

- [ ] Viewport mantiene 60fps con modelo cargado
- [ ] Cambiar propiedades no causa lag
- [ ] Timeline smooth al scrubbing
- [ ] Paneles se abren/cierran sin delay
- [ ] 1000+ objetos en jerarquía loadean sin freeze (future test)

### 12. Integración

- [ ] ModelViewport se integra con Canvas 3D
- [ ] Materiales se aplican al viewport
- [ ] Transformaciones se ven en viewport en tiempo real
- [ ] Export prepara archivos correctamente

---

## Test Cases por Funcionalidad

### Test: Jerarquía Multi-nivel

```
1. Agregar 3 objetos vacíos (Empty1, Empty2, Empty3)
2. Verificar contador muestre "3 objetos"
3. Click en Empty1 → selecciona
4. Click en Empty2 → selecciona (desselecciona Empty1)
5. Shift+Click en Empty1 → multi-select
6. Verificar ambos están resaltados
7. Escape → deseleccionar todos
```

### Test: Transform + Material

```
1. Seleccionar Empty1
2. Cambiar Position X: 10 → verificar campo
3. Cambiar Rotation Y: 45 → verificar conversión a radianes
4. Cambiar Scale: 2 → verificar proporcional
5. Abrir color picker → cambiar color → verificar hex
6. Cambiar Metallic slider → 0.75 → muestra 75%
7. Cambiar Roughness slider → 0.5 → muestra 50%
```

### Test: Texturas PBR

```
1. Con Empty1 seleccionado, ir a tab "Texturas"
2. Click en categoría "Metal"
3. Verificar grid se filtra (solo 4 presets)
4. Click en preset "Acero"
5. Verificar color picker en Inspector cambió a #B0B0B0
6. Verificar Metallic = 0.9 (90%)
7. Verificar Roughness = 0.3 (30%)
8. Click en "Todas" → vuelve a mostrar 36 presets
```

### Test: Undo/Redo

```
1. Cambiar Position X: 10
2. Cambiar Rotation Y: 45
3. Click Undo → vuelve Rotation Y a 0
4. Click Undo → vuelve Position X a 0
5. Verificar Undo button está disabled
6. Click Redo → vuelve Position X a 10
7. Click Redo → vuelve Rotation Y a 45
8. Verificar Redo button está disabled
```

### Test: Export Modal

```
1. Click "Exportar"
2. Seleccionar formato "STEP"
3. Cambiar resolución a "Alta"
4. Habilitar "Bake transforms"
5. Verificar tolerancias CAD aparecen
6. Ajustar slider de precisión a 0.05
7. Click "Descargar"
8. Verificar archivo se descarga como .step
```

---

## Criterios de Aceptación

✅ **Debe cumplir:**
- [ ] Type-check: 0 errores
- [ ] Lint: 0 errores (excepto existing)
- [ ] Compilación: Turbopack sin warnings
- [ ] Layout: responsive, paneles funcionales
- [ ] Interacción: todos los botones/inputs responden
- [ ] Datos: cambios en propiedades se persisten en state
- [ ] Performance: 60fps sin throttling

❌ **No debe:**
- [ ] Consola de errores (excepto warnings pre-existentes)
- [ ] Memory leaks (Future: análisis de DevTools)
- [ ] Re-renders innecesarios (Future: React DevTools Profiler)

---

## Notes for Future

- Timeline con curve editor (Bezier, ease-in-out)
- Drag-and-drop en jerarquía (react-dnd)
- Context menu (right-click en items)
- Shortcuts visibles en menu (Command Palette)
- Colaboración en tiempo real (Future: sync state con servidor)
- Colaboración de CAM (G-code export para CNC)
