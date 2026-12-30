# 🎨 Command Palette - Visual Guide

## UI Layout

### Closed State
```
Studio 3D Editor
┌─────────────────────────────────────┐
│                                     │
│         Presiona Ctrl+P ►           │
│         para abrir paleta           │
│                                     │
│    Viewport 3D                      │
│    [Modelo en pantalla]             │
│                                     │
│    Sidebars, Inspector, Timeline    │
│                                     │
└─────────────────────────────────────┘
```

### Open State (Empty)
```
┌─────────────────────────────────────────────────────────────┐
│  ◄─── Backdrop blur (clicable para cerrar)             ───► │
│                                                             │
│         ┌────────────────────────────────────────┐          │
│         │ 🔍 Escribe un comando...  33 resultados │          │
│         ├────────────────────────────────────────┤          │
│         │ ARCHIVO                                │          │
│         │  ➕ Nuevo proyecto                     │          │
│         │  📂 Abrir proyecto                     │          │
│         │  💾 Guardar proyecto       Ctrl+S     │          │
│         │  📤 Exportar               Ctrl+E     │          │
│         │                                        │          │
│         │ EDITAR                                 │          │
│         │  ↶ Deshacer               Ctrl+Z     │          │
│         │  ↷ Rehacer                Ctrl+Y     │          │
│         │  📋 Duplicar              Ctrl+D     │          │
│         │                                        │          │
│         │ ... (scroll para ver más) ...          │          │
│         ├────────────────────────────────────────┤          │
│         │ ↑↓ Navegar   Enter Ejecutar  Esc Esc  │          │
│         └────────────────────────────────────────┘          │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### With Search
```
┌──────────────────────────────────────────────────────┐
│ 🔍 export                            3 resultados   │
├──────────────────────────────────────────────────────┤
│ ARCHIVO                                              │
│  📤 Exportar                                         │
│  📥 Exportar GLB                      [reciente]     │
│  📋 Exportar STL                                     │
│                                                     │
│ ↑↓ Navegar   Enter Ejecutar   Esc Cerrar            │
└──────────────────────────────────────────────────────┘
```

### With Selection
```
┌──────────────────────────────────────────────────────┐
│ 🔍 export                            3 resultados   │
├──────────────────────────────────────────────────────┤
│ ARCHIVO                                              │
│  📤 Exportar                                         │
│  ➤ 📥 Exportar GLB              ◄──  SELECCIONADO  │
│  📋 Exportar STL                                     │
│    (bg: indigo-500/20, text: indigo-100)           │
│                                                     │
│ ↑↓ Navegar   Enter Ejecutar   Esc Cerrar            │
└──────────────────────────────────────────────────────┘
```

---

## 🎮 Interacción por Pasos

### 1️⃣ Abrir Paleta
```
Usuario: Presiona Ctrl+P (o Cmd+P en Mac)
                          │
                          ▼
Paleta se abre con backdrop blur
Input auto-focused (cursor parpadeando)
Se muestran últimos comandos usados primero
```

### 2️⃣ Escribir Búsqueda
```
Usuario: Escribe "exp"
                  │
                  ▼
Fuse.js busca en:
  - Labels: "Exportar", "Exportar GLB", etc ✓
  - Aliases: "export", "exportar" ✓
  - Descriptions: "Exportar directamente" ✓
                  │
                  ▼
Filtra a 3 resultados en tiempo real
```

### 3️⃣ Navegar
```
Usuario: Presiona ArrowDown
                    │
                    ▼
selectedIndex++
Scroll automático al elemento
Highlighting cambia de comando
```

### 4️⃣ Ejecutar
```
Usuario: Presiona Enter
                 │
                 ▼
Ejecuta command.action()
  → callback específica
  → Si es async, espera
                 │
                 ▼
addToHistory(command.id)
  → Prepend a lista reciente
  → Slice to max 10
  → localStorage.setItem()
                 │
                 ▼
Paleta cierra
```

### 5️⃣ Cierra
```
Usuario: Presiona Escape
              │
              ▼
Paleta cierra
Input se limpia
selectedIndex reset
```

---

## 🎨 Estados Visuales

### Input Focus
```
┌─────────────────────────────────────┐
│ 🔍 [cursor aquí]            33 resu │
│ ↑                                   │
│ Input auto-focused al abrir         │
└─────────────────────────────────────┘
```

### Command Hover
```
┌─────────────────────────────────────┐
│ ... 📂 Abrir proyecto    ◄─ hover   │
│     (bg-slate-800/60)                │
└─────────────────────────────────────┘
```

### Command Selected
```
┌─────────────────────────────────────┐
│ ... 📂 Abrir proyecto    ◄─ selected│
│     (bg-indigo-500/20)               │
│     (text-indigo-100)                │
│     (focus visible)                  │
└─────────────────────────────────────┘
```

### Command Disabled
```
┌─────────────────────────────────────┐
│ ... 📥 Importar (beta)   ◄─ disabled│
│     (opacity-50)                     │
│     (cursor-not-allowed)             │
│     (hover no hace nada)             │
└─────────────────────────────────────┘
```

### Recent Badge
```
┌─────────────────────────────────────┐
│ 📤 Exportar GLB [reciente]           │
│                 ↑                    │
│         Badge pequeño gris           │
│         (text-xs, bg-slate-700/60)   │
└─────────────────────────────────────┘
```

---

## 📱 Responsiveness

### Desktop (1920px)
```
┌───────────────────────────────────────────────────┐
│                                                   │
│  ┌─────────────────────────────────────────────┐  │
│  │ 🔍 comando...                               │  │
│  │ [Max-width: 2xl, centered]                  │  │
│  └─────────────────────────────────────────────┘  │
│                                                   │
└───────────────────────────────────────────────────┘
```

### Tablet (768px)
```
┌───────────────────────────────────┐
│                                   │
│  ┌─────────────────────────────┐  │
│  │ 🔍 comando...               │  │
│  │ [Full width con padding]    │  │
│  └─────────────────────────────┘  │
│                                   │
└───────────────────────────────────┘
```

### Mobile (375px)
```
┌─────────────────────┐
│                     │
│ ┌─────────────────┐ │
│ │ 🔍 comando... │ │
│ │ [Max width]   │ │
│ └─────────────────┘ │
│                     │
└─────────────────────┘
```

---

## 🌈 Color Palette

### Light Elements
```
Input background:        bg-slate-800/50
                        rgba(30, 41, 59, 0.5)

Modal background:        bg-slate-900/95
                        rgba(15, 23, 42, 0.95)

Text primary:           text-slate-100
                        rgb(241, 245, 249)
```

### Interactive Elements
```
Hover state:            hover:bg-slate-800/60
                        rgba(30, 41, 59, 0.6)

Selected state:         bg-indigo-500/20
                        rgba(99, 102, 241, 0.2)

Selected text:          text-indigo-100
                        rgb(224, 231, 255)
```

### Muted Elements
```
Text muted:             text-slate-500
                        rgb(100, 116, 139)

Borders:               border-slate-700/50
                        rgba(51, 65, 85, 0.5)

Badges:                bg-slate-700/60
                        rgba(51, 65, 85, 0.6)
```

### Status Colors
```
Disabled:              opacity-50
                       cursor-not-allowed

Reciente:              bg-slate-700/60
                       text-slate-400
```

---

## ⌨️ Keyboard Shortcuts Visual

### Key Indicators
```
┌──────────┐    ┌──────────┐    ┌──────────┐
│    ↑↓    │    │  Enter   │    │   Esc    │
├──────────┤    ├──────────┤    ├──────────┤
│ Navegar  │    │ Ejecutar │    │ Cerrar   │
└──────────┘    └──────────┘    └──────────┘

      ┌────────────────────┐
      │  Ctrl+P / Cmd+P    │
      ├────────────────────┤
      │  Abrir/Cerrar      │
      └────────────────────┘
```

### Shortcut Display in List
```
│ ↶ Deshacer              Ctrl+Z   │
│                         ↑        │
│               Badge derecha      │
│        (px-2 py-1 bg-slate-800) │
```

---

## 🎞️ Animation States

### Fade In
```
Duration:   150ms
Easing:     ease-in-out

Backdrop:   opacity 0 → 1
Modal:      opacity 0 → 1 + scale 0.95 → 1
```

### Smooth Scroll
```
Active item scrolls into view
behavior: 'smooth'
block: 'nearest'

Prevents jarring jumps
```

### Input Focus Ring
```
On focus:
  ring-2 ring-indigo-500/50
  transition-colors
```

---

## 📊 Layout Grid

### Modal Structure
```
┌─────────────────────────────────────┐  ↑
│  🔍 Input | Search icon | Counter   │  │ 56px (py-3, px-4, gap-3)
├─────────────────────────────────────┤  ↓ (border-b)
│                                     │  
│  Category 1                         │  ↑ Sticky header
│  ┌─────────────────────────────────┐│  │ py-2
│  │  ARCHIVO (text-xs uppercase)    ││  ↓
│  ├─────────────────────────────────┤│
│  │  Command item                   ││  ↑
│  │  (py-2.5, px-4, gap-3)         ││  │ 40px each
│  │  (hover: bg-slate-800/60)      ││  ↓
│  │  (selected: bg-indigo-500/20)  ││
│  │                                 ││
│  │  ... more items ...             ││
│  └─────────────────────────────────┘│
│                                     │  ↑ max-h-96
│  Category 2                         │  │ overflow-y-auto
│  ...                                │  ↓
│                                     │
├─────────────────────────────────────┤  ↑
│  ↑↓ Nav | Enter Exec | Esc Esc      │  │ Footer
│                              Ctrl+P  │  ↓ (py-2, px-4, text-xs)
└─────────────────────────────────────┘
```

---

## 🚀 Performance Visual Cues

### Search Happening
```
Typing "export"
     e ─────────────────────────────────► 
    ex ─────────────────────────────► 100ms debounce
   exp ─────────────────────────────►
  expo ─────────────────────────────►
 expor ────────────────────────────►
export ◄────────── (wait) ◄────────── execute search
       │
       ▼
   Show results instantly
   (all visible, no lag)
```

### Scroll Performance
```
Frame 1: User presses Arrow Down
Frame 2-3: Calculate new index
Frame 4-5: Render highlight change
Frame 6-7: Scroll animation begins
Frame 8+: Smooth scroll at 60fps
```

---

## 🎓 Accessibility Visual Guide

### Focus Indicators
```
When tabbing into input:
┌─────────────────────────┐
│ 🔍 comando...           │  ← Ring 2 indigo-500
│ [focus visible]         │
└─────────────────────────┘

When selecting command:
┌─────────────────────────┐
│ ➤ 📤 Exportar          │  ← Focus outline visible
│   [focus outline]       │
└─────────────────────────┘
```

### Screen Reader Experience
```
<input aria-label="Search for a command">
  Input value announced as typed

<button aria-disabled="false">
  State announced

<div role="listbox">
  <div role="option">Command Label</div>
  Structure clear to AT
```

---

## 🔄 State Transitions Diagram

```
┌─────────────┐
│   CLOSED    │
│  (hidden)   │
└──────┬──────┘
       │ Ctrl+P
       ▼
┌─────────────┐
│    OPEN     │
│ (focus)     │
└─────┬───┬──┘
      │   │
      │   └─────────────────┐
      │ type/navigate      ▼
      │              ┌──────────────┐
      │              │  SEARCHING   │
      │              │ (debounced)  │
      │              └──────────────┘
      │
      ├─ Enter → Execute ──┐
      │                    ▼
      │              ┌──────────────┐
      │              │ EXECUTING    │
      │              │ (action run) │
      │              └───────┬──────┘
      │                      │
      │                      ▼
      │              ┌──────────────┐
      │              │   CLOSED     │
      │              │ (hidden)     │
      │              └──────────────┘
      │
      └─ Escape ────────────────────┘
```

---

## 📸 Screenshots Description

### Screenshot 1: Empty Palette
```
Title: "Command Palette - Empty State"
Shows:
- Modal centered on screen
- Blank input with cursor
- All categories visible
- 44 commands listed
- Recent commands at top
```

### Screenshot 2: Searching
```
Title: "Fuzzy Search in Action"
Shows:
- Input with "export"
- 3 filtered results
- Fuzzy matching working
- Icons visible
- Shortcuts displayed
```

### Screenshot 3: Navigation
```
Title: "Keyboard Navigation"
Shows:
- Selected command highlighted (indigo)
- Up/Down navigation
- Keyboard indicators at bottom
- Recent badge visible
```

### Screenshot 4: Mobile View
```
Title: "Responsive Design"
Shows:
- Full width on mobile
- Proper padding/margins
- Touch-friendly sizing
- Readable text
```

---

## 🎯 UX Flow Diagram

```
START
  │
  ├─ Ctrl+P ──────────────────────► Open Palette
  │                                    │
  │                                    ├─ Show all commands
  │                                    ├─ Focus input
  │                                    └─ Show recent first
  │
  ├─ Type search ──────────────────► Fuzzy filter
  │  ("export")                        │
  │                                    └─ Show 3 results
  │
  ├─ Navigate (↑↓) ────────────────► Highlight change
  │                                    │
  │  ┌─ Escape ───────────────────┐   │
  │  │                             │   │
  │  ▼                             ▼   ▼
  │ CLOSE                       EXECUTE
  │  │                             │
  │  ├─ Clear search             ├─ Run action
  │  ├─ Hide palette             ├─ Add to history
  │  └─ Remove focus             ├─ Save to localStorage
  │                               └─ Close palette
  │
  └─────────────────────────────────► END
```

---

**Last Updated**: 2026-12-30
**Version**: 1.0.0
