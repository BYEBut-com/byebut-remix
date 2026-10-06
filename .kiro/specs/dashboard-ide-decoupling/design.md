# Dashboard IDE Decoupling - Design Document

## Feature Overview

El IDE debe desacoplarse completamente del Dashboard para tener viewports independientes. Actualmente, `/dashboard/ide/` renderiza el IDE dentro del contexto de DashboardShell (hereda layout grid, overflow issues, interfaz confusa). El objetivo es que `/dashboard/ide/` lance el IDE con contexto visual completamente independiente, mientras se preserva la funcionalidad existente de `/ide/` (ruta pública).

---

## 1. Bug Condition Specification

### isBugCondition(input)

**Inputs que gatillan el bug:**

- `pathname = "/dashboard/ide/"` WHILE `viewportWidth < 1280px`
- `pathame = "/dashboard/ide/"` AND `DashboardShell` is rendered as parent

**Condiciones que se cumplen cuando el bug está presente:**

1. IDE renderizado dentro de DashboardShell grid context
2. No hay scroll horizontal funcional para overflow
3. Contenido (File Explorer, Editor, Terminal) se corta visualmente
4. Redimensionamiento de paneles interfiere con layout del Dashboard
5. Jerarquía visual confunde: "dashboard dentro de dashboard"

---

## 2. Expected Behavior (Properties)

### P1: Visual Independence

- WHEN usuario accede a `/dashboard/ide/` THEN IDE tiene su propio viewport independiente
- AND contenido no hereda constraints del Dashboard grid
- AND scroll horizontal funciona correctamente para overflow
- AND panel redimensionamiento afecta solo el IDE, no el Dashboard

### P2: Layout Integrity

- WHEN IDE se renderiza THEN estructura visual es clara: IDE es módulo separado
- AND no hay "dashboards dentro de dashboards"
- AND File Explorer, Code Editor, Terminal ocupan viewport sin truncamiento

### P3: Navigation & Context

- WHEN usuario está en `/dashboard/ide/` THEN puede navegar a otras rutas del dashboard
- AND navegación lateral (breadcrumb, links) continúa visible/accesible
- OR usuario entiende que entra a contexto de "IDE standalone" dentro de dashboard

### P4: Router & Redirects

- WHEN usuario accede a `/dashboard/ide/` THEN routing y auth chains funcionan idénticamente a `/ide/`
- AND ambas rutas comparten la misma lógica de autorización
- AND ambas rutas renderan IDEDashboard sin diferencia funcional

---

## 3. Preservation Requirements (¬C(X))

### Non-bug inputs (deben preservarse):

#### PR-1: Ruta pública `/ide/` intacta

- WHEN usuario accede a `/ide/` THEN renderiza IDEDashboard con su propio layout sin cambios
- AND autorización, editor, terminal, panels funcionan exactamente igual que antes
- AND no hay side effects en otras rutas

#### PR-2: Dashboard rutas normales intactas

- WHEN usuario accede a `/dashboard/`, `/dashboard/devices`, `/dashboard/carbon`, etc. THEN DashboardShell continúa proporcionando navegación lateral
- AND widgets, rendering, interacciones sin cambios
- AND no hay impacto en layout, scroll, o redimensionamiento

#### PR-3: IDEDashboard component sin cambios internos

- WHEN IDEDashboard se renderiza (desde `/ide/` o `/dashboard/ide/`) THEN lógica interna, state management, UI del IDE es idéntica
- AND funcionalidad de archivos, editor, terminal, tabs, git changes, etc. sin cambios
- AND component props y exports idénticos

#### PR-4: Auth & session handling

- WHEN usuario accede a `/dashboard/ide/` THEN auth chain idéntica a `/ide/`
- AND session validation, redirects a `/auth?mode=login` funcionan igual
- AND no hay cambios en `authorizeIDEAccess` o lógica de cookies

#### PR-5: API & data fetching

- WHEN IDE fetches data (archivos, terminales, git changes, etc.) THEN endpoints y data contracts idénticos
- AND no hay cambios en requests, responses, o error handling

---

## 4. Implementation Strategy

### High-Level Approach

1. **Create IDE Root Layout** (`landing-next/src/app/ide/layout.tsx`)
   - Full-viewport layout SIN DashboardShell
   - Proveer contexto de autorización si es necesario
   - NO cambios en IDEDashboard component

2. **Modify Dashboard IDE Route** (`landing-next/src/app/dashboard/ide/page.tsx`)
   - Remove DashboardShell wrapper (currently inherits from dashboard/layout.tsx)
   - Renderizar IDEDashboard en contexto independiente
   - OPCIÓN: Renderizar en overlay/modal que escapa del Dashboard grid
   - OPCIÓN: Renderizar en nuevo layout que sobrescribe dashboard/layout.tsx

3. **Update Dashboard Navigation** (OPTIONAL)
   - Agregar link en DashboardShell a `/dashboard/ide/` si no existe
   - O documentar la ruta

4. **Preserve All Other Behavior**
   - No cambios en IDEDashboard
   - No cambios en `/ide/` ruta pública
   - No cambios en otras rutas de dashboard

### Next.js App Router Specific Notes

- **Layout inheritance**: `/dashboard/ide/` hereda layout de `dashboard/layout.tsx` (que aplica DashboardShell)
- **Override strategy**: Crear `dashboard/ide/layout.tsx` que provee layout independiente (escapa del DashboardShell wrapper del padre)
- **Dynamic rendering**: Si `/dashboard/ide/` necesita diferente viewport, puede usar su propio layout.tsx que NO renderi DashboardShell

---

## 5. Files to Modify/Create

| File                                                       | Action    | Reason                                                           |
| ---------------------------------------------------------- | --------- | ---------------------------------------------------------------- |
| `landing-next/src/app/ide/layout.tsx`                      | CREATE    | Proveer root layout para ruta pública IDE con full viewport      |
| `landing-next/src/app/dashboard/ide/page.tsx`              | MODIFY    | Remover wrapper, renderizar IDEDashboard directamente            |
| `landing-next/src/app/dashboard/ide/layout.tsx`            | CREATE    | Override dashboard layout para renderizar IDE sin DashboardShell |
| `landing-next/src/components/dashboard/DashboardShell.tsx` | OPTIONAL  | Agregar link o documentar ruta `/dashboard/ide/`                 |
| `landing-next/src/components/ide/IDEDashboard.tsx`         | NO CHANGE | Component logic untouched                                        |

---

## 6. Acceptance Criteria

### AC-1: Visual Decoupling

- [ ] Usuario accede a `/dashboard/ide/` en viewport 1024px
- [ ] IDE visible sin horizontal scroll cutoff
- [ ] File Explorer, Editor, Terminal all visible sin truncamiento
- [ ] Redimensionar panels no afecta Dashboard

### AC-2: Navigation Integrity

- [ ] Dashboard routes (`/dashboard/`, `/dashboard/devices`) continúan funcionando
- [ ] `/ide/` ruta pública funciona sin cambios
- [ ] Auth redirects funcionan en ambas rutas

### AC-3: Component Functionality

- [ ] IDEDashboard feature parity entre `/ide/` y `/dashboard/ide/`
- [ ] File loading, editing, terminal execution, tabs, git changes idénticos
- [ ] No console errors o warnings nuevos

### AC-4: Preservation

- [ ] All existing tests pass (si existen)
- [ ] No regressions en otras rutas de dashboard
- [ ] No breaking changes en DashboardShell, IDEDashboard exports
