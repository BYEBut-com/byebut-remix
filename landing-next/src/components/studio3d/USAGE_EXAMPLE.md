# Command Palette - Ejemplo de Uso

## Integración Básica

### Opción 1: Integración Mínima (Recomendada)

Envuelve `Studio3DEditor` con `CommandPaletteProvider`:

```tsx
// studio3d/index.ts
export { CommandPaletteProvider } from './CommandPaletteProvider';

// En tu página/componente
import { Studio3DEditor } from '@/components/studio3d';
import { CommandPaletteProvider } from '@/components/studio3d';

export default function Studio3DPage() {
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  return (
    <CommandPaletteProvider
      onOpenExportModal={() => setExportModalOpen(true)}
      onOpenSettingsModal={() => setSettingsModalOpen(true)}
    >
      <div className="flex flex-col h-screen">
        <Studio3DEditor initialModelUrl="/models/default.glb" />
        
        {exportModalOpen && (
          <ExportModal
            onClose={() => setExportModalOpen(false)}
            onExport={(options) => {
              // Lógica de exportación
              setExportModalOpen(false);
            }}
          />
        )}
        
        {settingsModalOpen && (
          <SettingsModal onClose={() => setSettingsModalOpen(false)} />
        )}
      </div>
    </CommandPaletteProvider>
  );
}
```

## Uso del Command Palette

### Abrir la Paleta

**Keyboard Shortcut**: `Ctrl+P` (Windows/Linux) o `Cmd+P` (Mac)

```
┌─────────────────────────────────────────────────────────────┐
│  🔍 Escribe un comando, alias o descripción...     3 resultados │
├─────────────────────────────────────────────────────────────┤
│                                                                │
│ ARCHIVO                                                        │
│  📥 Guardar proyecto                           Ctrl+S         │
│  📤 Exportar GLB                                              │
│  📥 Abrir proyecto                             Ctrl+O         │
│                                                                │
│ ↑↓ Navegar    Enter Ejecutar    Esc Cerrar   Ctrl+P          │
└─────────────────────────────────────────────────────────────┘
```

### Búsqueda Fuzzy

La búsqueda es tolerante a typos:

```
Input: "expt"       → Encuentra: "Exportar"
Input: "export stl" → Encuentra: "Exportar STL"
Input: "guardaa"    → Encuentra: "Guardar proyecto"
Input: "undo"       → Encuentra: "Deshacer"
```

### Usar Aliases (Sinónimos)

```
Comando: "Exportar"
Aliases: ["exportar", "export", "download"]

// Cualquiera de estas búsquedas funciona:
"export"    ✓
"exportar"  ✓
"download"  ✓
"exp"       ✓ (fuzzy)
```

### Navegación con Teclado

```
Ctrl+P o Cmd+P    Abrir/Cerrar paleta
↑ / ↓             Navegar comandos
Enter             Ejecutar comando seleccionado
Esc               Cerrar paleta
```

## Ejemplos de Flujos

### Workflow 1: Crear y Exportar

```
1. Presionar Ctrl+P          → Abre Command Palette
2. Escribir "nuevo"          → Filtra "Nuevo proyecto"
3. Presionar Enter           → Crea nuevo proyecto
4. Presionar Ctrl+P nuevamente
5. Escribir "export"         → Muestra opciones de exportación
6. Usar flechas para seleccionar "Exportar GLB"
7. Presionar Enter           → Exporta directamente como GLB
```

### Workflow 2: Editar Modelo

```
1. Presionar Ctrl+P
2. Escribir "select"         → Muestra "Herramienta seleccionar"
3. Presionar Enter           → Activa herramienta
4. Presionar Ctrl+P
5. Escribir "mover"          → Muestra "Herramienta mover"
6. Presionar Enter           → Cambia a herramienta mover
7. Presionar Ctrl+P
8. Escribir "frame"          → Muestra opciones de framing
9. Enter                     → Frame al objeto seleccionado
```

### Workflow 3: Usar Historial

Los últimos comandos usados aparecen primero:

```
Sesión anterior:
1. Usaste "Exportar GLB"
2. Usaste "Guardar proyecto"
3. Usaste "Deshacer"

Sesión actual:
Presionar Ctrl+P (sin escribir)
                                ↓
┌─────────────────────────────────────────────┐
│ 🔍                             3 resultados  │
├─────────────────────────────────────────────┤
│ ARCHIVO                                      │
│  📤 Exportar GLB            [reciente]       │
│  💾 Guardar proyecto        [reciente]       │
│ EDITAR                                       │
│  ↶ Deshacer                 [reciente]       │
│  ...resto de comandos...                     │
└─────────────────────────────────────────────┘
```

## Personalización

### Agregar Comando Personalizado

**1. Agregar callback en CommandPaletteProvider.tsx:**

```typescript
onMyCustomAction: useCallback(() => {
  console.log('Mi acción personalizada');
  // Tu lógica aquí
}, [dependencies]),
```

**2. Agregar en createCommands() en commands.ts:**

```typescript
{
  id: 'my-custom-action',
  label: 'Mi Acción Personalizada',
  category: 'Archivo',
  description: 'Ejecuta mi acción personalizada',
  icon: 'Zap', // Lucide icon name
  shortcut: 'Ctrl+Shift+X',
  aliases: ['mi acción', 'custom', 'action'],
  action: callbacks.onMyCustomAction,
},
```

### Agregar Nueva Categoría

**1. Actualizar enum en types/command.ts:**

```typescript
export type CommandCategory = 
  | 'Archivo'
  | 'Editar'
  | 'Vista'
  | 'Herramientas'
  | 'Generación'
  | 'Ajustes'
  | 'Mi Nueva Categoría'; // ← Nueva
```

**2. Agregar comandos con esa categoría en createCommands()**

## API Reference

### CommandPaletteProvider Props

```typescript
interface CommandPaletteProviderProps {
  children: React.ReactNode;
  
  // Callback cuando usuario quiere abrir export modal
  onOpenExportModal?: () => void;
  
  // Callback cuando usuario quiere abrir settings modal
  onOpenSettingsModal?: () => void;
}
```

### useCommandPalette Hook

```typescript
const {
  state,                  // Estado actual (isOpen, searchQuery, etc)
  handleSearch,          // (query: string) => void
  handleKeyNavigation,   // (direction: 'up' | 'down') => void
  executeCommand,        // (command?: Command) => void
  openCommandPalette,    // () => void
  closeCommandPalette,   // () => void
} = useCommandPalette(commands);
```

### Command Interface

```typescript
interface Command {
  id: string;                        // ID único
  label: string;                     // Nombre visible
  category: CommandCategory;         // Categoría
  description?: string;              // Descripción opcional
  icon: string;                      // Nombre de icono Lucide
  shortcut?: string;                 // Ej: "Ctrl+P"
  aliases?: string[];                // Sinónimos para búsqueda
  action: () => void | Promise<void>; // Función a ejecutar
  disabled?: boolean;                // Si está deshabilitado
  hidden?: boolean;                  // Si está oculto
}
```

## Storage & Persistence

### Historial de Comandos

Se guarda automáticamente en `localStorage`:

```javascript
// Acceder al historial
const history = JSON.parse(
  localStorage.getItem('studio3d-command-history') || '[]'
);

// Limpiar historial
localStorage.removeItem('studio3d-command-history');
```

### Límites

- Max 10 comandos recientes
- Se persiste entre sesiones
- Se limpian automáticamente cuando se abre el navegador

## Performance Tips

1. **Búsqueda Debounced**: La búsqueda fuzzy se ejecuta cada 100ms para no ralentizar
2. **Virtualización**: Para >100 comandos, considera usar `react-window`
3. **Lazy Loading**: Cargar iconos de Lucide bajo demanda

## Troubleshooting

### Palette no abre con Ctrl+P

- Verificar que `'use client'` esté en componentes
- Verificar que no hay otro listener de keydown interceptando
- Revisar en DevTools si hay errores de JavaScript

### Búsqueda no funciona

- Verificar que `fuse.js` está instalado: `npm list fuse.js`
- Revisar aliases en cada comando
- Probar con caracteres simples primero

### Historial no se guarda

- Verificar que localStorage está habilitado
- Revisar en DevTools > Application > Local Storage
- No usar en incógnito/private mode

### Icons no aparecen

- Verificar que el nombre del icono es válido (case-sensitive)
- Ver lista completa en [lucide.dev](https://lucide.dev/)
- Fallback automático a `Zap` icon

## Próximas Mejoras

- [ ] Soporte para macros de comandos
- [ ] Configurar hotkeys personalizados
- [ ] Paleta temática
- [ ] Command groups
- [ ] Analytics tracking
- [ ] Fuzzy match highlighting

## Support

Para reportar bugs o sugerencias:
- Revisar `COMMAND_PALETTE_INTEGRATION.md`
- Ver tests en `__tests__/CommandPalette.test.tsx`
- Contactar al equipo de desarrollo
