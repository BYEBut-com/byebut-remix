# ✅ Checklist de Verificación — Sistema de Ajustes

Verificá que todo esté funcionando correctamente. Este checklist te guía por cada aspecto.

## 1️⃣ Instalación y Dependencias

- [ ] `zod` está instalado: `npm list zod`
- [ ] `lucide-react` está instalado: `npm list lucide-react`
- [ ] Componentes shadcn-ui existen:
  - [ ] `Dialog`
  - [ ] `Tabs`
  - [ ] `Button`
  - [ ] `Select`
  - [ ] `Input`
  - [ ] `Switch`
  - [ ] `Slider`
  - [ ] `Tooltip`

**Si faltan componentes:**
```bash
npx shadcn-ui@latest add dialog
npx shadcn-ui@latest add tabs
npx shadcn-ui@latest add button
npx shadcn-ui@latest add select
npx shadcn-ui@latest add input
npx shadcn-ui@latest add switch
npx shadcn-ui@latest add slider
npx shadcn-ui@latest add tooltip
```

## 2️⃣ Archivos Creados

Verifica que estos archivos existan:

```
landing-next/src/components/studio3d/
├── types/
│   └── settings.ts              ✓ Creado
├── hooks/
│   ├── useLocalStorage.ts       ✓ Creado
│   └── useSettings.ts           ✓ Creado
├── SettingsContext.tsx          ✓ Creado
├── SettingsModal.tsx            ✓ Creado
├── settings/
│   └── index.ts                 ✓ Creado
├── __tests__/
│   └── settings.test.ts         ✓ Creado
├── SETTINGS_README.md           ✓ Creado
├── SETTINGS_GUIDE.md            ✓ Creado
├── INTEGRATION_EXAMPLES.md      ✓ Creado
└── VERIFY_CHECKLIST.md          ✓ Creado (este archivo)
```

**Command para verificar:**
```bash
ls -la landing-next/src/components/studio3d/types/settings.ts
ls -la landing-next/src/components/studio3d/hooks/useLocalStorage.ts
ls -la landing-next/src/components/studio3d/hooks/useSettings.ts
# ... etc
```

## 3️⃣ Compilación y TypeScript

- [ ] No hay errores de TypeScript:
  ```bash
  npm run type-check
  # Debe pasar sin errors
  ```

- [ ] Los tipos se resuelven correctamente:
  ```bash
  # Verificar que no hay "Cannot find module" o "Type not found"
  npm run type-check | grep -i "settings" || echo "✓ OK"
  ```

## 4️⃣ Tests

Ejecutá los tests:

```bash
npm test -- settings.test.ts
```

**Expected output:**
```
 ✓ settings.test.ts (15 tests)
   ✓ SettingsSchema Validation (6 tests)
   ✓ shortcutToString (5 tests)
   ✓ Default Settings (3 tests)
   ✓ localStorage Persistence (3 tests)
   ✓ Settings Export/Import (2 tests)
   ✓ Conflict Detection (2 tests)

Passed: 15/15 tests
```

**Si algún test falla:**
- Revisa el error
- Verifica que Zod esté instalado
- Verifica los valores en DEFAULT_SETTINGS

## 5️⃣ Integración con Studio3DEditor

Verifica que el SettingsModal se integró:

**En `Studio3DEditor.tsx`:**
- [ ] Import de `SettingsModal`:
  ```tsx
  import { SettingsModal } from './SettingsModal';
  ```

- [ ] State para modal:
  ```tsx
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  ```

- [ ] Botón ⚙ en top bar:
  ```tsx
  <button onClick={() => setSettingsModalOpen(true)}>
    <Settings size={18} />
  </button>
  ```

- [ ] Modal en renderizado:
  ```tsx
  <SettingsModal
    open={settingsModalOpen}
    onOpenChange={setSettingsModalOpen}
  />
  ```

## 6️⃣ Verificación Manual — Inicio del Modal

1. **Levanta la app:**
   ```bash
   npm run dev
   ```

2. **Navega a `/studio/3d`**

3. **Busca el icono ⚙ en la top bar**
   - [ ] El icono ⚙ es visible
   - [ ] Es clickeable
   - [ ] Tiene tooltip "Ajustes"

4. **Click en el icono**
   - [ ] Se abre el modal
   - [ ] El modal tiene título "Ajustes de Studio 3D"
   - [ ] Los tabs son visibles: General, Viewport, Generación, Export, Atajos

## 7️⃣ Verificación Manual — Tabs y Campos

### Tab: General

- [ ] Campo "Unidades" visible (select dropdown)
  - Opciones: Milímetros (mm), Centímetros (cm), Metros (m)
- [ ] Campo "Idioma" visible (select)
  - Opciones: Español, English
- [ ] Campo "Tema" visible (select)
  - Opciones: Oscuro, Claro, Sistema
- [ ] Campo "Auto-guardado" visible (toggle switch)
- [ ] Campo "Formato de export automático" visible (select)
  - Opciones: GLB, STL, OBJ
- [ ] Botón "Resetear sección" visible

### Tab: Viewport

- [ ] Campo "Grid visible" (toggle)
- [ ] Campo "Snap a grid" (toggle)
- [ ] Campo "Tamaño de grid" (select: 1, 5, 10, 50)
- [ ] Campo "Tamaño del gizmo" (slider 0.1-5)
  - Muestra valor numérico
- [ ] Campo "Opacidad del gizmo" (slider 0-1)
  - Muestra porcentaje
- [ ] Campo "Modo gizmo" (select: Local, Global)
- [ ] Campo "FOV Cámara" (slider 45-90)
- [ ] Campo "Near plane" (input numérico)
- [ ] Campo "Far plane" (input numérico)
- [ ] Campo "Intensidad ambiental" (slider 0-2)
- [ ] Campo "Intensidad direccional" (slider 0-2)
- [ ] Campo "Color de fondo" (color picker + input hex)
- [ ] Botón "Resetear sección"

### Tab: Generación

- [ ] Campo "Resolución" (select: Baja, Media, Alta)
- [ ] Campo "Aplicar suavizado" (toggle)
- [ ] Campo "Aplicar texturas" (toggle)
- [ ] Campo "Instancing" (toggle)
- [ ] Campo "Material por defecto" (select: Genérico, Slate, Personalizado)
- [ ] Botón "Resetear sección"

### Tab: Export

- [ ] Sección "GLB":
  - [ ] "Compresión Draco" (toggle)
  - [ ] "Binario" (toggle)
- [ ] Sección "STL":
  - [ ] "Binario" (toggle)
- [ ] Sección "OBJ":
  - [ ] "Incluir materiales" (toggle)
  - [ ] "Incluir normales" (toggle)
- [ ] Sección "STEP (CAD)":
  - [ ] "Precisión" (input numérico, 0.001-0.1)
  - [ ] "Tolerancia angular" (input numérico, 1-10)
- [ ] Sección "DXF":
  - [ ] "Unidades" (select: mm, inch)
  - [ ] "Nombre de layer" (input texto)
- [ ] Botón "Resetear sección"

### Tab: Atajos

- [ ] Tabla visible con "Acción" y "Atajo" como columnas
- [ ] Mínimo 11 atajos listados:
  - Deshacer (Ctrl+Z)
  - Rehacer (Ctrl+Shift+Z)
  - Guardar (Ctrl+S)
  - Exportar (Ctrl+E)
  - Duplicar (Ctrl+D)
  - Eliminar (Delete)
  - Mover (G)
  - Rotar (R)
  - Escalar (S)
  - Enmarcar (F)
  - Play/Pausa (Space)
- [ ] Botón "Resetear atajos"

## 8️⃣ Verificación Manual — Funcionalidad

### Cambiar y Persistir

1. **En tab "General":**
   - [ ] Cambía "Unidades" a "Metros"
   - [ ] Cierra el modal
   - [ ] Recarga la página (`Ctrl+R`)
   - [ ] Abre el modal nuevamente
   - [ ] Verifica que "Unidades" sigue siendo "Metros" ✓

2. **En tab "Viewport":**
   - [ ] Cambia "FOV Cámara" a 75
   - [ ] Recarga la página
   - [ ] Verifica que el slider muestra 75 ✓

3. **En tab "Export":**
   - [ ] Deshabilita "Compresión Draco" (GLB)
   - [ ] Recarga la página
   - [ ] Verifica que el toggle está deshabilitado ✓

### Resetear

1. **Tab "General":**
   - [ ] Cambia "Tema" a "Claro"
   - [ ] Haz click en "Resetear sección"
   - [ ] Verifica que "Tema" vuelve a "Oscuro" ✓

2. **Todo:**
   - [ ] Haz cambios en varios tabs
   - [ ] Click en "Resetear todo" (footer)
   - [ ] Verifica que todos vuelven a defaults ✓

### Export/Import

1. **Exportar:**
   - [ ] Haz cambios en varios campos
   - [ ] Click en "Exportar"
   - [ ] Se descarga un archivo `.json`
   - [ ] Nombre: `studio3d-settings-YYYY-MM-DD.json` ✓

2. **Importar:**
   - [ ] Modifica algo en el JSON descargado
   - [ ] Click en "Importar"
   - [ ] Selecciona el archivo modificado
   - [ ] Aparece mensaje "Ajustes importados correctamente" ✓

3. **Importar inválido:**
   - [ ] Intenta importar un JSON corrupto
   - [ ] Aparece mensaje de error rojo ✓

## 9️⃣ Verificación Manual — Sincronización entre Pestañas

1. **Abre dos pestañas:**
   - Pestaña A: `localhost:3000/studio/3d`
   - Pestaña B: `localhost:3000/studio/3d` (misma URL)

2. **En Pestaña A:**
   - [ ] Abre el modal ⚙
   - [ ] Cambia "Unidades" a "Metros"
   - [ ] Cierra el modal

3. **En Pestaña B:**
   - [ ] Abre el modal ⚙
   - [ ] Verifica que "Unidades" es "Metros" ✓
   - [ ] (Si no, puede ser que el evento `storage` no se haya disparado; recarga)

## 🔟 Verificación Manual — Tooltips y UX

- [ ] Hover en "ℹ" al lado de labels muestra tooltips
- [ ] Tooltips son informativos (ej: "Tamaño de los controles de transformación")
- [ ] Los inputs tienen placeholders o valores por defecto visibles
- [ ] Los sliders muestran el valor numérico al lado
- [ ] Todos los botones son clickeables y tienen feedback visual

## 1️⃣1️⃣ Verificación de Errores en Consola

1. **Abre DevTools** (`F12` o `Right-click > Inspect`)

2. **Tab "Console"**
   - [ ] No hay errores rojos
   - [ ] Si hay warnings, son normales (ej: React strict mode)

3. **Abre el modal ⚙**
   - [ ] No hay nuevos errores en consola ✓

4. **Haz cambios en campos**
   - [ ] No hay errores en consola ✓

5. **Click "Resetear todo"**
   - [ ] No hay errores en consola ✓

## 1️⃣2️⃣ Verificación de Validación

1. **Intenta valores inválidos (si los inputs lo permiten):**
   - [ ] FOV = 150 (mayor a 90): Debe rechazarse
   - [ ] gizmoSize = -5: Debe rechazarse
   - [ ] backgroundColor = "invalid": Debe rechazarse

**Nota:** Algunos inputs tienen validación HTML (min/max). Si bypaseas con DevTools, Zod validará al guardar.

## 1️⃣3️⃣ Verificación de Accesibilidad

1. **Keyboard Navigation:**
   - [ ] Tab para navegar entre campos
   - [ ] Enter para activar botones
   - [ ] Space para toggles
   - [ ] Arrow keys para sliders

2. **Screen Reader (opcional):**
   - [ ] Los labels están asociados a inputs
   - [ ] Los buttons tienen aria-labels

## 1️⃣4️⃣ Integración con Viewport (Próximos Pasos)

Estos pasos requieren modificar `ModelViewport.tsx`:

- [ ] Lee `INTEGRATION_EXAMPLES.md` §Integración con Viewport
- [ ] Implementa aplicación de settings en viewport
- [ ] Verifica que camera FOV cambia al actualizar settings
- [ ] Verifica que grid size cambia
- [ ] Verifica que iluminación cambia

## 1️⃣5️⃣ Integración con Export (Próximos Pasos)

- [ ] Lee `INTEGRATION_EXAMPLES.md` §Integración con Export
- [ ] Implementa uso de export settings
- [ ] Verifica que al exportar GLB se usan los settings guardados

## 1️⃣6️⃣ Estado Final

- [ ] Todos los checks ✓ completados
- [ ] No hay errores de TypeScript
- [ ] Tests pasan (npm test -- settings.test.ts)
- [ ] Modal abre y cierra correctamente
- [ ] Cambios persisten
- [ ] Cambios se sincronizan entre pestañas
- [ ] Export/Import funciona
- [ ] No hay errores en consola

## 🎯 Resultado

Si completaste TODOS los checks con ✓:

✅ **Sistema de Ajustes está 100% funcional**

Próximos pasos:
1. Integración con Viewport (aplica settings a cámara, grid, iluminación)
2. Integración con Export (usa settings para exportación)
3. Integración de atajos de teclado (captura Ctrl+Z, etc.)
4. Testing de cada integración

---

**Fecha de Verificación:** ____________
**Usuario:** ____________
**Estado Final:** ✅ COMPLETADO / ⚠️ EN PROGRESO / ❌ BLOQUEADO

**Notas:**
```




```

---

**Mantén este checklist actualizado a medida que avances con la integración.**
