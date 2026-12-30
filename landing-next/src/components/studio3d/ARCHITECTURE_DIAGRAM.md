# 🏗️ Diagrama de Arquitectura — Sistema de Ajustes Studio 3D

## 1. Diagrama General del Sistema

```
┌─────────────────────────────────────────────────────────────────┐
│                     Studio 3D Editor                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │                   SettingsProvider (Context)              │ │
│  │  Proveedor de ajustes globales para toda la app           │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                 ▲                                 │
│                                 │                                 │
│  ┌──────────┬────────────┬──────────────┬──────────────┬────────┐ │
│  │          │            │              │              │        │ │
│  ▼          ▼            ▼              ▼              ▼        ▼ │
│ ┌──────┐ ┌──────┐ ┌───────────┐ ┌────────┐ ┌────────┐ ┌──────────┐│
│ │Header│ │Sidebar│ │ Viewport  │ │Inspector│ │Timeline│ │Modal ⚙  ││
│ │(Undo)│ │(Hier..)│ │ (3D View) │ │(Props) │ │(Keyf.) │ │(Settings)││
│ └──────┘ └──────┘ └───────────┘ └────────┘ └────────┘ └──────────┘│
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Flujo de Datos: Lectura

```
┌────────────────────────────────────────────────────────────────┐
│                   localStorage                                  │
│         studio3d-settings-v1 (JSON persistido)                 │
└────────────────────────────────────────────────────────────────┘
                            ▲
                            │ (1. Cargar al iniciar)
                            │
┌────────────────────────────────────────────────────────────────┐
│                    useSettings Hook                             │
│  • Valida con Zod                                              │
│  • Maneja errores                                              │
│  • Retorna: settings, updateSection, resetAll, etc.          │
└────────────────────────────────────────────────────────────────┘
                            ▲
                            │ (2. Proveedor)
                            │
┌────────────────────────────────────────────────────────────────┐
│                   SettingsContext                               │
│  • Provider wrappea la app                                     │
│  • Hook useSettingsContext() para consumir                     │
└────────────────────────────────────────────────────────────────┘
                            ▲
                            │ (3. Consumidores)
                            │
      ┌─────────┬───────────┼────────────┬────────────┐
      ▼         ▼           ▼            ▼            ▼
   Viewport  Export      Timeline    Inspector    SettingsModal
   (aplica  (usa opts)  (muestra     (aplica       (edita)
    FOV,                unidades)   unidades)
    color)
```

---

## 3. Flujo de Datos: Escritura

```
Usuario Interactúa
     ▼
┌────────────────────────────────────────┐
│   SettingsModal Input                  │
│  • Select: units = 'meters'            │
│  • Slider: cameraFOV = 75              │
│  • Toggle: snapToGrid = true           │
└────────────────────────────────────────┘
            ▼
┌────────────────────────────────────────┐
│   updateSection('general', {...})      │
│   updateSection('viewport', {...})     │
└────────────────────────────────────────┘
            ▼
┌────────────────────────────────────────┐
│   useSettings Hook                     │
│  1. Actualiza state con setValue       │
│  2. Valida con Zod                     │
│  3. Persiste en localStorage           │
│  4. Dispara storage event              │
└────────────────────────────────────────┘
            ▼
┌────────────────────────────────────────┐
│   localStorage                         │
│   studio3d-settings-v1 (actualizado)   │
└────────────────────────────────────────┘
            ▼
┌────────────────────────────────────────┐
│   Componentes Escuchan                 │
│  • Context trigger re-render           │
│  • Componentes consumen new settings   │
│  • UI se actualiza                     │
└────────────────────────────────────────┘
            ▼
Viewport FOV = 75 ✓
Grid snap = enabled ✓
```

---

## 4. Estructura Interna: Hooks

```
useLocalStorage
├── window.localStorage (native)
├── Serializar/deserializar JSON
├── Sincronizar entre pestañas (storage event)
└── Manejo de errores

        ▲
        │ (dentro)
        │

useSettings
├── useLocalStorage (wrapper)
├── Zod validation
├── updateSection()
├── resetSection()
├── resetAll()
├── exportSettings()
├── importSettings()
├── downloadSettings()
├── uploadSettings()
└── clearSettings()

        ▲
        │ (dentro)
        │

useSettingsContext
└── Lee de SettingsContext (via React.useContext)
```

---

## 5. Estructura de Datos: Settings

```
Settings (Interface)
│
├── general: GeneralSettings
│   ├── units: 'millimeters' | 'centimeters' | 'meters'
│   ├── language: 'es' | 'en'
│   ├── theme: 'dark' | 'light' | 'system'
│   ├── autoSave: boolean
│   └── autoExportFormat: 'GLB' | 'STL' | 'OBJ'
│
├── viewport: ViewportSettings
│   ├── gridVisible: boolean
│   ├── gridSize: '1' | '5' | '10' | '50'
│   ├── snapToGrid: boolean
│   ├── gizmoSize: number (0.1-5)
│   ├── gizmoOpacity: number (0-1)
│   ├── gizmoMode: 'local' | 'global'
│   ├── cameraFOV: number (45-90)
│   ├── cameraNear: number
│   ├── cameraFar: number
│   ├── ambientIntensity: number (0-2)
│   ├── directionalIntensity: number (0-2)
│   ├── backgroundColor: string (hex #RRGGBB)
│   └── backgroundType: 'solid' | 'gradient' | 'map'
│
├── generation: GenerationSettings
│   ├── resolution: 'low' | 'medium' | 'high'
│   ├── applySmoothing: boolean
│   ├── applyTextures: boolean
│   ├── defaultMaterial: 'generic' | 'slate' | 'custom'
│   └── instancing: boolean
│
├── export: ExportSettings
│   ├── glb: { compressionDraco: boolean, binary: boolean }
│   ├── stl: { binary: boolean }
│   ├── obj: { includeMaterials: boolean, includeNormals: boolean }
│   ├── step: { precision: number, angleTolerance: number }
│   └── dxf: { units: 'mm' | 'inch', layerName: string }
│
├── shortcuts: KeyboardShortcut[]
│   └── [{ id, name, key, ctrl, shift, alt, meta }, ...]
│
└── advanced: AdvancedSettings
    ├── enableDevTools: boolean
    ├── overrideSculptEndpoint: string (optional)
    ├── cacheSizeLimit: number (100-5000)
    └── telemetry: boolean
```

---

## 6. Validación: Zod Schemas

```
SettingsSchema (root)
│
├─ GeneralSettingsSchema (Zod.object)
│  ├─ z.enum(['millimeters', 'centimeters', 'meters'])
│  ├─ z.enum(['es', 'en'])
│  └─ z.boolean()
│
├─ ViewportSettingsSchema
│  ├─ z.boolean()
│  ├─ z.enum(['1', '5', '10', '50'])
│  ├─ z.number().min(0.1).max(5)
│  ├─ z.number().min(0).max(1)
│  ├─ z.number().min(45).max(90)
│  └─ z.string().regex(/^#[0-9A-F]{6}$/i)
│
├─ GenerationSettingsSchema
│  ├─ z.enum(['low', 'medium', 'high'])
│  └─ z.boolean()
│
├─ ExportSettingsSchema
│  └─ z.object (nested objects)
│
├─ KeyboardShortcutsSchema
│  └─ z.array(KeyboardShortcutSchema)
│
└─ AdvancedSettingsSchema
   └─ z.boolean(), z.string().url(), z.number()

Validación automática en:
├─ Cargar desde localStorage
├─ Importar JSON
└─ updateSection() (parcial)
```

---

## 7. Componentes UI: Modal

```
┌──────────────────────────────────────────────────────────────┐
│  SettingsModal                                               │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  Tabs (Tab selector)                                         │
│  ├─ General     (selected)                                   │
│  ├─ Viewport                                                 │
│  ├─ Generation                                               │
│  ├─ Export                                                   │
│  └─ Shortcuts                                                │
│                                                               │
│  Content Area (TabsContent)                                  │
│  │                                                            │
│  ├─ SettingGroup (helper component)                         │
│  │  ├─ Label + Tooltip                                       │
│  │  └─ Input (Select, Slider, Switch, Input, Color)        │
│  │                                                            │
│  ├─ SettingGroup                                             │
│  │  ├─ "Unidades"                                            │
│  │  └─ Select { mm, cm, m }                                 │
│  │                                                            │
│  ├─ SettingGroup                                             │
│  │  ├─ "Tema"                                                │
│  │  └─ Select { dark, light, system }                       │
│  │                                                            │
│  └─ SettingGroup                                             │
│     ├─ "Auto-guardar"                                        │
│     └─ Switch (on/off)                                       │
│                                                               │
│  Footer Actions                                              │
│  ├─ Import (file input)                                     │
│  ├─ Export (descarga JSON)                                   │
│  ├─ Reset All (resetea todo)                                │
│  └─ Done (cierra modal)                                      │
│                                                               │
└──────────────────────────────────────────────────────────────┘
```

---

## 8. Integración: Consumidor Típico

```
┌──────────────────────────────────────────────────┐
│   Componente (ej: StudioModelViewport)           │
├──────────────────────────────────────────────────┤
│                                                   │
│  import { useSettingsContext }                   │
│  from './SettingsContext'                        │
│                                                   │
│  export function StudioModelViewport() {         │
│    const { settings } = useSettingsContext()     │
│                                                   │
│    useEffect(() => {                             │
│      // Aplica settings a Three.js               │
│      camera.fov = settings.viewport.cameraFOV   │
│      scene.background =                          │
│        new Color(settings.viewport.backgroundColor)
│      grid.visible = settings.viewport.gridVisible│
│    }, [settings.viewport])                       │
│                                                   │
│    return <canvas ref={canvasRef} />             │
│  }                                                │
│                                                   │
└──────────────────────────────────────────────────┘
```

---

## 9. Ciclo de Vida: Usuario Cambia Unidades

```
                   Step 1: Usuario interactúa
                            ▼
                    ┌──────────────────┐
                    │  SettingsModal   │
                    │  Select: units   │
                    │  Cambiar a "m"   │
                    └──────────────────┘
                            ▼
                   Step 2: Call updateSection
                            ▼
              ┌────────────────────────────┐
              │  updateSection('general',  │
              │    { units: 'meters' }   │
              │  )                         │
              └────────────────────────────┘
                            ▼
              Step 3: setSettings() (setState)
                            ▼
              ┌────────────────────────────┐
              │  setStoredValue(newVal)    │
              │  (useLocalStorage)         │
              └────────────────────────────┘
                            ▼
              Step 4: Validación + localStorage
                            ▼
              ┌────────────────────────────┐
              │  Zod.parse() ✓ VALID      │
              │  localStorage.setItem()    │
              │  window.dispatchEvent()    │
              └────────────────────────────┘
                            ▼
              Step 5: React re-render
                            ▼
              ┌────────────────────────────┐
              │  SettingsContext value     │
              │  changes (settings.general)
              │  → Consumer components     │
              │    re-render               │
              └────────────────────────────┘
                            ▼
              Step 6: Componentes actualizan UI
                            ▼
              ┌────────────────────────────┐
              │  Inspector: Muestra "m"    │
              │  Viewport: Convierte pos   │
              │  Timeline: Etiqueta cambia │
              └────────────────────────────┘
                            ▼
              Step 7: Usuario recarga página
                            ▼
              ┌────────────────────────────┐
              │  localStorage.getItem()    │
              │  Zod.parse() ✓ VALID      │
              │  useSettings() inicia      │
              │  settings.general.units    │
              │  = 'meters' ✓              │
              └────────────────────────────┘
```

---

## 10. Sincronización Entre Pestañas

```
Pestaña A (localhost:3000/studio/3d)
│
├─ SettingsModal abierto
│
├─ Usuario: Cambiar units → 'meters'
│
├─ setSettings() → setState + localStorage
│
├─ localStorage.setItem('studio3d-settings-v1', JSON)
│
├─ window.dispatchEvent(StorageEvent)
│
└─ ✓ Guardado en Pestaña A
           │
           │ (storage event)
           ▼
Pestaña B (localStorage listener)
│
├─ window.addEventListener('storage', handler)
│
├─ Detecta cambio en 'studio3d-settings-v1'
│
├─ setStoredValue(deserializado)
│
├─ React re-render
│
├─ Consumidores de Context detectan cambio
│
└─ ✓ Sincronizado en Pestaña B
   (units = 'meters' sin refrescar)
```

---

## 11. Error Recovery: localStorage Corrupto

```
localStorage contiene: { invalid JSON }
           ▼
useSettings() inicia
           ▼
useLocalStorage intenta JSON.parse()
           ▼
Catch error: SyntaxError
           ▼
No hace fallback a defaults en deserialize,
porque error puede no ser JSON
           ▼
useSettings() valida: Zod.parse(parsed)
           ▼
Zod.parse() falla
           ▼
Catch ZodError
           ▼
console.warn('Settings validation error')
           ▼
Retorna DEFAULT_SETTINGS
           ▼
Luego setSettings(DEFAULT_SETTINGS)
           ▼
localStorage se actualiza con JSON válido
           ▼
✓ Recuperado automáticamente
```

---

## 12. API: useSettings() Retorna

```
useSettings()
├─ settings: Settings
│  └─ { general, viewport, generation, export, shortcuts, advanced }
│
├─ updateSection<K>(K, Partial<Settings[K]>): void
│  ├─ Merge parcial
│  ├─ Validación automática
│  └─ Persistencia automática
│
├─ resetSection<K>(K): void
│  └─ Reset a DEFAULT_SETTINGS[K]
│
├─ resetAll(): void
│  └─ Reset completamente
│
├─ exportSettings(): string
│  └─ Retorna JSON stringificado
│
├─ importSettings(jsonString): {success, error?}
│  ├─ Parsea JSON
│  ├─ Valida con Zod
│  └─ Actualiza si válido
│
├─ downloadSettings(): void
│  ├─ exportSettings() + JSON.stringify
│  ├─ Crea blob + URL
│  ├─ <a href> click() descarga
│  └─ Nombre: studio3d-settings-YYYY-MM-DD.json
│
├─ uploadSettings(file): Promise<{success, error?}>
│  ├─ FileReader.readAsText()
│  ├─ importSettings() en el contenido
│  └─ Retorna resultado
│
└─ clearSettings(): void
   └─ localStorage.removeItem() + resetea a default
```

---

## 13. Integración: Mapeo de Campos a Componentes

```
settings.general.units
  ├─ Inspector: Convierte posición XYZ
  ├─ Timeline: Etiqueta de unidades
  └─ Viewport: (opcional) Etiqueta del grid

settings.viewport.cameraFOV
  ├─ Viewport: camera.fov = settings.viewport.cameraFOV
  └─ Inspector: (UI hint, no afecta posición)

settings.viewport.gridSize
  ├─ Viewport: GridHelper tamaño
  └─ SettingsModal: Display value

settings.viewport.backgroundColor
  ├─ Viewport: scene.background = new Color(value)
  └─ SettingsModal: Color picker + input hex

settings.export.glb.*
  ├─ ExportModal: Mostrar opciones vigentes
  └─ export(): Pasar a exportGLB()

settings.shortcuts[]
  ├─ useKeyboardShortcuts(): Captar eventos
  └─ SettingsModal: Listar en tabla
```

---

**Diagrama Creado:** 2024-12-30  
**Versión:** 1.0.0
