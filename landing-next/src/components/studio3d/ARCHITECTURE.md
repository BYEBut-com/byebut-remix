# Command Palette - Arquitectura

## Diagrama de Flujo

```
┌──────────────────────────────────────────────────────────────┐
│                    USER INTERACTION                          │
│ Presiona Ctrl+P / Cmd+P                                      │
└────────────────┬─────────────────────────────────────────────┘
                 │
         ┌───────▼────────┐
         │  CommandPalette│ (UI Component)
         │ - Modal        │
         │ - Input search │
         │ - Commands list│
         │ - Keyboard nav │
         └───────┬────────┘
                 │
         ┌───────▼──────────────┐
         │ useCommandPalette    │ (Hook)
         │ - Fuzzy search logic │
         │ - Navigation state   │
         │ - History mgmt       │
         │ - Keyboard handlers  │
         └───────┬──────────────┘
                 │
     ┌───────────┼───────────┐
     │           │           │
┌────▼────┐  ┌──▼─────┐  ┌──▼──────┐
│commands[]│  │fuse.js │  │localStorage
│          │  │        │  │
└──────────┘  └────────┘  └─────────┘
     │
     │ Define 44 commands
     │
┌────▼─────────────────────────┐
│CommandPaletteProvider.tsx      │ (Integration)
│- Crea callbacks                │
│- Instancia hook                │
│- Renderiza CommandPalette      │
│- Envuelve Studio3DEditor       │
└────────────────────────────────┘
```

## Estructura de Datos

### Command Structure
```typescript
interface Command {
  id: string;                      // "export-glb"
  label: string;                   // "Exportar GLB"
  category: CommandCategory;       // "Archivo"
  description?: string;            // "Exportar directamente como GLB"
  icon: string;                    // "FileDown" (Lucide name)
  shortcut?: string;               // "Ctrl+E"
  aliases?: string[];              // ["export", "glb"]
  action: () => void;              // callback
  disabled?: boolean;              // false
}
```

### State Structure
```typescript
interface CommandPaletteState {
  isOpen: boolean;                 // Palette abierto/cerrado
  searchQuery: string;             // "expo"
  selectedIndex: number;           // 0
  filteredCommands: Command[];     // [export-glb, export-stl, ...]
  recentCommands: string[];        // ["export-glb", "save-project"]
}
```

## Component Hierarchy

```
App
 └─ CommandPaletteProvider
     ├─ Callbacks setup
     ├─ Commands creation
     ├─ useCommandPalette hook
     ├─ Command palette portal
     │   └─ CommandPalette UI
     │       ├─ Backdrop
     │       ├─ Search input
     │       ├─ Commands list
     │       │   ├─ Category group
     │       │   │   └─ Command items
     │       │   └─ Category group
     │       └─ Footer
     │
     └─ Children (Studio3DEditor)
         ├─ Viewport
         ├─ Sidebars
         ├─ Inspector
         └─ Timeline
```

## Data Flow

### 1. Opening Palette

```
User presses Ctrl+P
         │
         ▼
Keydown event in window
         │
         ▼
useCommandPalette detects
         │
         ▼
setState({ isOpen: true })
         │
         ▼
CommandPalette renders via createPortal()
         │
         ▼
Input auto-focuses
```

### 2. Search Flow

```
User types "export"
         │
         ▼
onChange on input
         │
         ▼
handleSearch("export")
         │
         ▼
Fuse.search("export")
         │
         ▼
Matches: fuse.js fuzzy search
  - Exact: "Exportar" ✓
  - Alias: "export" ✓
  - Fuzzy: "exp" ✓
         │
         ▼
setState({ filteredCommands: [...], selectedIndex: 0 })
         │
         ▼
UI re-renders with 3 results
```

### 3. Navigation & Execution

```
User presses ArrowDown
         │
         ▼
Keydown event handler
         │
         ▼
handleKeyNavigation('down')
         │
         ▼
selectedIndex++
         │
         ▼
UI highlights next command
         │
         ▼
selectedItemRef.scrollIntoView()

User presses Enter
         │
         ▼
executeCommand(filteredCommands[selectedIndex])
         │
         ▼
command.action() called
         │
         ▼
addToHistory(command.id)
         │
         ▼
localStorage updated
         │
         ▼
Palette closes
```

### 4. History Persistence

```
Command executed
         │
         ▼
addToHistory("export-glb")
         │
         ▼
Prepend to recent list
         │
         ▼
Slice to max 10 items
         │
         ▼
localStorage.setItem(
  'studio3d-command-history',
  JSON.stringify(updated)
)
         │
         ▼
Next session:
useEffect on mount
         │
         ▼
localStorage.getItem()
         │
         ▼
setState({ recentCommands: [...] })
```

## File Dependencies

```
CommandPalette.tsx
  └─ types/command.ts (imports)
  └─ lucide-react (dynamic icons)

CommandPaletteProvider.tsx
  ├─ CommandPalette.tsx
  ├─ useCommandPalette.ts
  ├─ commands.ts
  └─ EditorContext.ts

useCommandPalette.ts
  ├─ types/command.ts
  ├─ fuse.js
  └─ React hooks

commands.ts
  └─ types/command.ts

types/command.ts
  └─ (no dependencies)
```

## Performance Optimization

### Search Debounce
```
User typing "export"
  │
  e ─────────────────── (100ms debounce) ─────────────► search("e")
  ex────────────────► search("ex")
  exp───────────────► search("exp")
  expo──────────────► search("expo")
  export ───────────► search("export")
         │
         ▼ (wait 100ms)
         │
    execute search
```

### Virtual Scrolling (Future)
```
If >100 commands:
- Render only visible items
- Use react-window or similar
- Maintains 60fps scroll
```

### localStorage Limits
```
Max recent: 10 commands
Max command id length: ~20 chars
Max storage: "studio3d-command-history" ~200 bytes
```

## Error Handling

```
Error executing command?
         │
         ▼
try-catch in executeCommand()
         │
         ▼
console.error logged
         │
         ▼
Palette stays open
         │
         ▼
User can retry
```

## Keyboard Event Handling

```
Window keydown event
         │
    ┌────┴────┐
    │          │
 Ctrl+P?    Already open?
    │          │
  YES       ┌──┴──┐
    │       │     │
Toggle   Enter? Arrow?  Escape?
         │      │       │
       exec   navigate close
```

## Testing Strategy

### Unit Tests
```
CommandPalette.tsx
  ├─ Rendering
  ├─ Props handling
  ├─ Click events
  └─ Keyboard events

useCommandPalette.ts
  ├─ Fuzzy search
  ├─ Navigation
  ├─ History persistence
  └─ Keyboard listeners
```

### Integration Tests
```
Full flow:
1. Open palette (Ctrl+P)
2. Type search
3. Navigate (↑↓)
4. Execute (Enter)
5. Verify history updated
6. Close palette (Esc)
```

### Accessibility Tests
```
✓ Keyboard only navigation
✓ Screen reader compatibility
✓ Focus management
✓ ARIA attributes
```

## Browser Support

| Browser | Support | Notes |
|---------|---------|-------|
| Chrome | ✓ Full | Modern features OK |
| Firefox | ✓ Full | Modern features OK |
| Safari | ✓ Full | Modern features OK |
| Edge | ✓ Full | Modern features OK |
| IE11 | ✗ None | Not supported |

## Security Considerations

- [x] No XSS: All text content sanitized by React
- [x] No localStorage injection: Uses JSON.parse/stringify safely
- [x] No command injection: Actions are functions, not strings
- [x] Event delegation safe: Captured at component level

## Styling Approach

### Tailwind Classes

```css
/* Container */
"fixed inset-0 z-50 flex items-start justify-center pt-24"

/* Modal */
"w-full max-w-2xl rounded-xl border border-slate-700/50 bg-slate-900/95"

/* Input */
"bg-transparent outline-none text-slate-100 placeholder-slate-500"

/* Command items */
"px-4 py-2.5 flex items-center gap-3 text-left transition-colors"

/* Selected state */
"bg-indigo-500/20 text-indigo-100"

/* Hover state */
"hover:bg-slate-800/60"
```

## Extensibility

### Adding Custom Commands

```typescript
// 1. Add callback
onMyAction: useCallback(() => { ... }, [deps])

// 2. Add to createCommands
{
  id: 'my-command',
  label: 'Mi Comando',
  category: 'Categoría',
  icon: 'IconName',
  action: callbacks.onMyAction,
}

// 3. Component auto-picks it up
```

### Custom Icons

```typescript
// Built-in: Lucide React icons
icon: 'Plus'       // ✓
icon: 'FileDown'   // ✓
icon: 'Sparkles'   // ✓

// Fallback if not found
icon: 'Invalid'    // → 'Zap' icon
```

## Future Enhancements

### Phase 2
- [ ] Command macros (combine commands)
- [ ] Command groups (submenu)
- [ ] Custom hotkeys (settings)

### Phase 3
- [ ] Analytics integration
- [ ] Command palettes por feature
- [ ] Fuzzy match highlighting
- [ ] Recent files/locations

### Phase 4
- [ ] Multi-language support
- [ ] Dark/light theme toggle
- [ ] Command descriptions multilingual
- [ ] Customizable layout

---

**Architecture Version**: 1.0
**Last Updated**: 2026-12-30
