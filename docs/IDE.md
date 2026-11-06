# IDE Documentation - ByeBut Internal Development Dashboard

**Última actualización**: 2026-11-03
**Estado**: LIVE - Funcional y conectado end-to-end

---

## 🎯 PROPÓSITO Y DISTINCIÓN CANÓNICA

Para evitar cualquier inconsistencia o confusión entre las interfaces del sistema, se establece esta distinción estricta:

### 🌓 Tabla Comparativa: /ide vs /dashboard

| Aspecto                    | `/ide` (IDE Dashboard Interno)                                                                                                                                                                                                                                                                                            | `/dashboard` (Dashboard Multi-Vertical de Usuario)                                                                                                                                                                                                                                                                             |
| :------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Audiencia**              | **Exclusivamente Desarrolladores e Ingeniería Interna**                                                                                                                                                                                                                                                                   | **Usuarios Finales y Clientes Multi-Vertical** (Familias, Escuelas, Empresas, Healthcare, Gobierno, Retail, Casino/Gaming, Video Studio, Tech Startups, Web3, ESG)                                                                                                                                                             |
| **Tema Visual**            | **Tema Oscuro / Negro** (`#0B0F19`, estilo VS Code / JetBrains)                                                                                                                                                                                                                                                           | **Tema Claro / Blanco / Multi-vertical adaptable**                                                                                                                                                                                                                                                                             |
| **Componente Core**        | `landing-next/src/components/ide/IDEDashboard.tsx`                                                                                                                                                                                                                                                                        | `landing-next/src/app/(dashboard)/page.tsx` + `WidgetGrid.tsx`                                                                                                                                                                                                                                                                 |
| **Rutas Asociadas**        | `/ide` _(Ruta canónica)_<br>`/dashboard/ide` _(Alias de compatibilidad que monta el mismo `IDEDashboard`)_                                                                                                                                                                                                                | `/dashboard`<br>`/dashboard/family`<br>`/dashboard/schools`<br>`/dashboard/enterprise`<br>`/dashboard/healthcare`<br>`/dashboard/government`<br>`/dashboard/retail`<br>`/dashboard/casino`<br>`/dashboard/video-studio`<br>`/dashboard/esg`<br>`/dashboard/my-apps`                                                            |
| **Funcionalidades**        | - Explorador de archivos del monorepo<br>- Editor de código Monaco<br>- Terminal integrada Rust Shell<br>- Agente Autónomo de Desarrollo (App Generator, Auto Discovery)<br>- Paneles de Predicción (7 motores Rust)<br>- 5 Loops de Aprendizaje Continuo (ContinuousLearningPanel)<br>- DRP y Auditoría de Deuda Técnica | - Métricas específicas de vertical (bienestar, telemetría, gaming responsable, operaciones corporativas)<br>- Seguimiento de huella de carbono (CO₂) y certificados ESG<br>- Gamificación, EcoPoints y hábitos<br>- Gestión de dispositivos unificados (`devices_unified`)<br>- Portafolio de apps generadas y micro-servicios |
| **Seguridad / Exposición** | **NUNCA exponer al público ni al usuario final**                                                                                                                                                                                                                                                                          | **Público y autenticado para clientes según vertical**                                                                                                                                                                                                                                                                         |

> ⚠️ **Aclaración sobre la ruta `/dashboard/ide`**:
> En versiones previas se creó la ruta `/dashboard/ide` como submódulo. Ambas rutas (`/ide` y `/dashboard/ide`) renderizan el mismo componente `IDEDashboard.tsx`. **La ruta canónica, recomendada y oficial de desarrollo interno es `[http://localhost:3000/ide`**.](http://localhost:3000/ide`**.)

---

## 🚨 REGLAS CRÍTICAS (NO ROMPER)

### 1. Environment Variables - CONVENIO ESTRICTO

**✅ CORRECTO (USAR ESTE):**

````typescript
const rustApiUrl = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || '[http://localhost:8080';](http://localhost:8080';)

```text
**❌ INCORRECTO (NO USAR):**

```typescript
const rustApiUrl = process.env.NEXT_PUBLIC_RUST_API_URL || '[http://localhost:8080';](http://localhost:8080';)

```text
**Razón:** `NEXT_PUBLIC_RUST_SIDECAR_URL` es el nombre estándar en todo el proyecto. `NEXT_PUBLIC_RUST_API_URL` es inconsistente y causa errores de conexión.

**Archivos que deben usar `NEXT_PUBLIC_RUST_SIDECAR_URL`:**

- `AutoDiscoveryPanel.tsx`
- `TechnicalDebtPanel.tsx`
- `FullStackPanel.tsx`
- `AppGeneratorPanel.tsx`
- `drp-client.ts`
- `rust-sidecar-api.ts`

### 2. Accesibilidad de Form Fields

**TODO input de formulario debe tener:**

- `id` único
- `name` único
- `title` o `aria-label` si es icon-only

**Ejemplo correcto:**

```tsx
<input
  id="ide-search-input"
  name="ide-search-input"
  type="text"
  value={searchQuery}
  onChange={(e) => setSearchQuery(e.target.value)}
  placeholder="Buscar archivo..."
  className="..."
/>

```text
**Inputs ya arreglados (2026-10-04):**

- `ide-search-input` (IDEDashboard.tsx)
- `ide-terminal-input` (IDEDashboard.tsx)
- `fullstack-goal` (FullStackPanel.tsx)
- `fullstack-app-name` (FullStackPanel.tsx)
- `fullstack-description` (FullStackPanel.tsx)
- `calc-expression` (ScientificCalculatorWidget.tsx)
- `generator-app-name` (GeneratorForm.tsx)

### 3. Endpoint URLs - CONVENIO ESTRICTO

**DRP Client:**

- ❌ NO usar: `/api/v1/drp` (Express proxy que no existe)
- ✅ USAR: `${RUST_SIDECAR_URL}/api/v1/drp` (conexión directa a Rust Sidecar)

**Autonomous Panels:**

- ✅ Todos conectan a: `[http://localhost:8080/api/v1/autonomous/*`](http://localhost:8080/api/v1/autonomous/*`)
- ✅ Variable de entorno: `NEXT_PUBLIC_RUST_SIDECAR_URL`

---

## 🔍 PROBLEMAS RESUELTOS (2026-10-04)

### Problema 1: Conexiones de Endpoints Inconsistentes

**Descripción:**
Los paneles nuevos usaban `NEXT_PUBLIC_RUST_API_URL` en lugar de `NEXT_PUBLIC_RUST_SIDECAR_URL`, causando que las llamadas fallaran cuando la variable no estaba definida.

**Archivos afectados:**

- `AutoDiscoveryPanel.tsx`
- `TechnicalDebtPanel.tsx`
- `FullStackPanel.tsx`

**Solución:**
Cambiar todos a `NEXT_PUBLIC_RUST_SIDECAR_URL` para consistencia.

**Estado:** ✅ RESUELTO

---

### Problema 2: DRP Endpoint 404

**Descripción:**
`drp-client.ts` llamaba a `/api/v1/drp/status` (Express proxy) que retornaba 404 porque el proxy no existía.

**Solución:**
Cambiar base URL de `/api/v1/drp` a `${RUST_SIDECAR_URL}/api/v1/drp` para conexión directa a Rust Sidecar en puerto 8080.

**Estado:** ✅ RESUELTO

---

### Problema 3: Form Fields sin Accesibilidad

**Descripción:**
7 inputs de formulario sin `id` ni `name`, causando advertencias de accesibilidad y problemas de autofill.

**Archivos afectados:**

- `IDEDashboard.tsx` (2 inputs)
- `FullStackPanel.tsx` (3 inputs)
- `ScientificCalculatorWidget.tsx` (1 input)
- `GeneratorForm.tsx` (1 input)

**Solución:**
Agregar `id` y `name` únicos a todos los inputs.

**Estado:** ✅ RESUELTO

---

## 🚀 NUEVAS FUNCIONALIDADES AGREGADAS (2026-10-04)

### 1. Command Palette (Ctrl+Shift+P)

**Descripción:**
Buscador global de comandos para acceso rápido a todas las funciones del IDE.

**Comandos disponibles:**

1. Go to Explorer (Ctrl+P)
2. Go to Search (Ctrl+Shift+F)
3. Go to Diagnostics
4. Go to Activity
5. Go to Predictions
6. Go to App Generator
7. Go to Auto Discovery
8. Go to Technical Debt
9. Go to Full Stack
10. Toggle Sidebar (Ctrl+B)
11. Toggle Terminal (Ctrl+`)
12. Toggle Agent Console
13. Toggle System Health

**Implementación:**

- Estado: `commandPaletteOpen` (boolean)
- Query: `commandPaletteQuery` (string)
- Búsqueda difusa en tiempo real por label, ordenada por relevancia
- Auto-focus al abrir
- Cerrar con ESC

**Estado:** ✅ LIVE

---

### Explorador: filtro y favoritos

- El campo de filtro del explorador busca archivos y carpetas por coincidencia difusa en su ruta y expande las carpetas que contienen resultados.
- El botón de estrella en cada fila agrega o quita archivos y carpetas de Favoritos.
- Los favoritos se guardan localmente en `localStorage` (máximo 100 rutas) y se pueden abrir desde la parte superior del explorador.
- Quick Open y Command Palette comparten puntuación difusa para ordenar resultados por relevancia; Quick Open conserva su límite de 10 resultados.
- El modo Focus conserva y restaura el ancho, la visibilidad de paneles y la altura del terminal al regresar al layout anterior.

---

### Preferencias del editor Monaco

El diálogo de Settings aplica y persiste tamaño de fuente, tema (oscuro, claro o alto contraste), minimapa, números de línea, word wrap, whitespace, colorización de pares, guías de indentación, folding, smooth scrolling y ligaduras. Las opciones se guardan en este navegador y afectan ambos editores, incluido split view. Los controles están conectados al estado efectivo de Monaco.

---

### Terminales independientes

Cada pestaña de terminal mantiene su propio campo de entrada y su propio scrollback en memoria; cambiar o cerrar una pestaña no mezcla la salida con las demás. El scrollback está limitado a las 2.000 líneas más recientes por terminal. Siempre debe quedar al menos una terminal abierta. La sesión no persiste al recargar el IDE.

---

### Pestañas del editor

Las pestañas del editor se pueden reordenar arrastrándolas, cerrar con el botón de cierre o con el botón medio del mouse, y recorrer con las flechas izquierda/derecha cuando una pestaña tiene foco. La pestaña seleccionada conserva su selección al reordenar.

---

### 2. Keyboard Shortcuts Mejorados

**Shortcuts implementados:**

- `Ctrl+Shift+P`: Abrir Command Palette
- `Ctrl+P`: Abrir Command Palette (legacy)
- `Ctrl+B`: Toggle Sidebar
- `Ctrl+``: Toggle Terminal
- `Ctrl+Shift+F`: Ir a Search
- `Escape`: Cerrar Command Palette o panel activo

**Estado:** ✅ LIVE

---

### 3. UX Visual Mejorada

**Mejoras agregadas:**

- Shortcuts visibles en hover de botones (⌘B, ⌘P, ⌘⇧F, ⌘`)
- Ring border en botones activos (estado visual más claro)
- Tooltips informativos en todos los controles
- Group hover para shortcuts (aparecen solo al hacer hover)

**Estado:** ✅ LIVE

---

### 4. Paneles Colapsables/Cerrables

**Funcionalidades:**

- ✅ Sidebar: Colapsar/expandir (botón chevron)
- ✅ Terminal: Colapsar/expandir (botón chevron)
- ✅ System Health: Colapsar/expandir (header clickeable)
- ✅ Paneles laterales: Botón X para cerrar
- ✅ Redimensionar paneles arrastrando bordes

**Estado:** ✅ LIVE

---

## 📊 MAPA DE CONEXIONES END-TO-END

| Panel                    | Endpoint                                 | Método   | Servicio     | Estado                       |
| ------------------------ | ---------------------------------------- | -------- | ------------ | ---------------------------- |
| Explorer                 | `/api/ide/tree`                          | GET      | Next.js 3000 | ✅ 200                       |
| Predictions              | `/api/imperial-intelligence/scan`        | POST     | Rust 8080    | ✅ Funciona                  |
| Auto Discovery           | `/api/v1/autonomous/auto-discover`       | POST     | Rust 8080    | ✅ Conectado                 |
| Technical Debt           | `/api/agent/integrity-audit`             | POST     | Rust 8080    | Manual, local y solo lectura |
| Full Stack               | `/api/v1/autonomous/full-stack-create`   | POST     | Rust 8080    | ✅ Conectado                 |
| App Generator            | `/api/v1/autonomous/apps`                | GET      | Rust 8080    | ✅ Conectado                 |
| App Generator (Delete)   | `/api/v1/autonomous/apps/:id`            | DELETE   | Rust 8080    | ✅ Conectado                 |
| App Generator (Download) | `/api/v1/autonomous/apps/:id/download`   | GET      | Rust 8080    | ✅ Conectado                 |
| DRP Status               | `/api/v1/drp/status`                     | GET      | Rust 8080    | ✅ Conectado                 |
| DRP Smoke Test           | `/api/v1/drp/smoke-test`                 | POST     | Rust 8080    | ✅ Conectado                 |
| Rust Health              | `/health`                                | GET      | Rust 8080    | ✅ Funciona                  |
| Tech Radar Signals       | `/api/v1/predictions/tech-radar/signals` | GET/POST | Rust 8080    | ✅ Conectado                 |
| Agent Capabilities       | `/api/agent/capabilities`                | GET      | Express 3002 | ✅ Funciona                  |

---

## 🏗️ ARQUITECTURA DEL IDE

### Componentes Principales

**IDEDashboard.tsx** (Layout principal):

- Sidebar izquierdo (explorador, search, problems, activity, predictions, autonomous panels)
- Editor central (Monaco)
- Terminal inferior (integrada)
- Agent console derecho (ByeBut Agent)
- System Health / DRP (abajo del editor)

**Paneles Autónomos e Inteligencia:**

- `PredictionsPanel.tsx` - 7 motores de predicción Rust
- `ContinuousLearningPanel.tsx` - 5 loops de aprendizaje continuo y métricas adaptativas
- `TechRadarPanel.tsx` - Monitor de señales de mercado tecnológico en tiempo real conectado al Market Prediction Engine
- `AutoDiscoveryPanel.tsx` - Detección automática de necesidades
- `TechnicalDebtPanel.tsx` - Rastreo de deuda técnica
- `FullStackPanel.tsx` - Workflow full stack end-to-end
- `AppGeneratorPanel.tsx` - Generador de apps (admin-only)

**Utilidades:**

- `rust-sidecar-api.ts` - Cliente API para Rust Sidecar
- `drp-client.ts` - Cliente API para DRP
- `useDRPStatus.ts` - Hook para estado DRP

---

## 🔧 SERVICIOS REQUERIDOS

Para que el IDE funcione correctamente, estos servicios deben estar corriendo:

1. **Next.js Frontend** - Puerto 3000

   ```bash
   cd landing-next
   npm run dev
````

1. **Express Backend** - Puerto 3002

   ```bash
   cd server
   npm run dev
   ```

1. **Rust Sidecar** - Puerto 8080
   ```bash
   cd rust-sidecar
   cargo run
   ```

**Verificación:**

- ✅ Next.js: [http://localhost:3000](http://localhost:3000)
- ✅ Express: [http://localhost:3002](http://localhost:3002)
- ✅ Rust: [http://localhost:8080/health](http://localhost:8080/health)

---

## 📝 CHECKLIST PARA NUEVOS CAMBIOS

Antes de agregar nuevas funcionalidades al IDE:

- [ ] Usar `NEXT_PUBLIC_RUST_SIDECAR_URL` para conexiones a Rust
- [ ] Agregar `id` y `name` a todos los inputs de formulario
- [ ] Agregar keyboard shortcut si es acción frecuente
- [ ] Agregar comando al Command Palette si es acción accesible
- [ ] Verificar que el endpoint exista y responda
- [ ] TypeScript type-check debe pasar
- [ ] No agregar deuda técnica nueva
- [ ] Actualizar este archivo si se agregan nuevas reglas
- [ ] Resize handles deben tener al menos 1.5px de ancho (facilidad de uso)
- [ ] Resize handles deben tener hover feedback visual (`hover:bg-blue-500/20`)
- [ ] Elementos flotantes deben tener z-index apropiado para evitar superposiciones
- [ ] Verificar que nada se superponga ni quede cortado en cualquier estado
- [ ] Resize handles deben ocultarse cuando el elemento está colapsado

---

## 🐛 TROUBLESHOOTING

### El panel X muestra error de conexión

**Posibles causas:**

1. Rust Sidecar no está corriendo (verificar puerto 8080)
2. Environment variable `NEXT_PUBLIC_RUST_SIDECAR_URL` incorrecta
3. Endpoint no existe en Rust Sidecar

**Solución:**

1. Verificar que Rust Sidecar esté corriendo: `curl [http://localhost:8080/health`](http://localhost:8080/health`)
2. Verificar variable de entorno en `.env.local`
3. Verificar que el endpoint esté montado en `rust-sidecar/src/main.rs`

### Keyboard shortcuts no funcionan

**Posibles causas:**

1. Event listener no está montado
2. Otro componente está interceptando el evento

**Solución:**

1. Verificar el `useEffect` en `IDEDashboard.tsx`
2. Verificar que no haya otros `keydown` listeners conflictivos

### Form fields muestran advertencia de accesibilidad

**Solución:**
Agregar `id` y `name` únicos al input (ver sección "Accesibilidad de Form Fields")

### Barra lateral del IDE

La barra lateral del IDE se puede redimensionar con el puntero o, al enfocar su separador, con las flechas izquierda/derecha. `Shift` aplica un ajuste mayor. El ancho se conserva localmente en el navegador y se normaliza al rango soportado (160–480 px); si el almacenamiento local no está disponible, el IDE mantiene el ancho predeterminado. El enlace "Saltar al editor" permite omitir la navegación superior con teclado.

---

## 🌌 TECNOLOGÍAS EXTRAORDINARIAS INTEGRADAS (2026-11-03)

### Multiverse Router (Pistola de Portales)
**Endpoint**: `/api/v1/multiverse/*`
**Narrativa**: "Reality Branches" - Experiencias que trascienden límites
**Capacidades**:
- Fork reality: Crear ramas de experiencia paralelas
- Collapse wave function: Colapsar a la solución óptima
- Wormhole transit: Transiciones zero-copy entre dimensiones
**Integración**:
- ✅ Landing: Reality Branches (Visionary, Efficient, Innovative)
- ✅ Portal Overlay: Experiencia de convergencia
- ⏳ IDE Dashboard: Pendiente integración
- ⏳ Paneles: Pendiente integración

### Quantum Swarm
**Endpoint**: `/v1/quantum/swarm/*`
**Narrativa**: "Swarm Particles" - Fondo orgánico vivo
**Capacidades**:
- Swarm consensus: Descubrimiento de tech stack
- Shark immune: Escaneo de vulnerabilidades
- Mitochondrial: Sistema de energía y apoptosis
**Integración**:
- ✅ Landing: 50 partículas animadas en background
- ⏳ IDE Dashboard: Pendiente integración
- ⏳ Paneles: Pendiente integración

### Quantum Speculative Engine
**Endpoint**: `/api/v1/quantum/speculative/*`
**Narrativa**: "Quantum States" - Convergencia, resonancia, evolución
**Capacidades**:
- Cross-vertical simulation: Simular cambios simultáneos
- Timeline branching: Experimentar sin riesgo
- Multi-dimensional selection: Selección óptima cross-vertical
**Integración**:
- ✅ Landing: Quantum States cards
- ⏳ IDE Dashboard: Pendiente integración
- ⏳ Paneles: Pendiente integración

---

## � MAPA DE CONEXIONES END-TO-END (ACTUALIZADO 2026-11-03)

|| Panel                    | Endpoint                                 | Método   | Servicio     | Estado                       |
|| ------------------------ | ---------------------------------------- | -------- | ------------ | ---------------------------- |
|| Explorer                 | `/api/ide/tree`                          | GET      | Next.js 3000 | ✅ 200                       |
|| Predictions              | `/api/imperial-intelligence/scan`        | POST     | Rust 8080    | ✅ Funciona                  |
|| Auto Discovery           | `/api/v1/autonomous/auto-discover`       | POST     | Rust 8080    | ✅ Conectado                 |
|| Technical Debt           | `/api/agent/integrity-audit`             | POST     | Rust 8080    | Manual, local y solo lectura |
|| Full Stack               | `/api/v1/autonomous/full-stack-create`   | POST     | Rust 8080    | ✅ Conectado                 |
|| App Generator            | `/api/v1/autonomous/apps`                | GET      | Rust 8080    | ✅ Conectado                 |
|| App Generator (Delete)   | `/api/v1/autonomous/apps/:id`            | DELETE   | Rust 8080    | ✅ Conectado                 |
|| App Generator (Download) | `/api/v1/autonomous/apps/:id/download`   | GET      | Rust 8080    | ✅ Conectado                 |
|| DRP Status               | `/api/v1/drp/status`                     | GET      | Rust 8080    | ✅ Conectado                 |
|| DRP Smoke Test           | `/api/v1/drp/smoke-test`                 | POST     | Rust 8080    | ✅ Conectado                 |
|| Rust Health              | `/health`                                | GET      | Rust 8080    | ✅ Funciona                  |
|| Tech Radar Signals       | `/api/v1/predictions/tech-radar/signals` | GET/POST | Rust 8080    | ✅ Conectado                 |
|| Agent Capabilities       | `/api/agent/capabilities`                | GET      | Express 3002 | ✅ Funciona                  |
|| **Multiverse**           | `/api/v1/multiverse/fork`                 | POST     | Rust 8080    | ✅ Funciona                  |
|| **Multiverse**           | `/api/v1/multiverse/collapse`             | POST     | Rust 8080    | ✅ Funciona                  |
|| **Multiverse**           | `/api/v1/multiverse/wormhole`             | POST     | Rust 8080    | ✅ Funciona                  |
|| **Quantum Swarm**         | `/v1/quantum/swarm/discover`              | POST     | Rust 8080    | ✅ Funciona                  |
|| **Quantum Swarm**         | `/v1/quantum/swarm/scan`                 | POST     | Rust 8080    | ✅ Funciona                  |
|| **Quantum Swarm**         | `/v1/quantum/swarm/multiverse`            | POST     | Rust 8080    | ✅ Funciona                  |

---

## �📚 REFERENCIAS

- `AGENTS.md` - Manual operativo general
- `landing-next/CLAUDE.md` - Reglas específicas de Next.js
- `server/README.md` - Endpoints de Express
- `rust-sidecar/src/main.rs` - Endpoints de Rust Sidecar
- `rust-sidecar/src/api/multiverse.rs` - Multiverse Router API
- `rust-sidecar/src/api/quantum_swarm.rs` - Quantum Swarm API
- `rust-sidecar/src/modules/quantum_speculative_engine.rs` - Quantum Speculative Engine

**Dirección:** ByeBut Project Lead
**Mantenido por:** Equipo de Ingeniería ByeBut / Autonomous Rust Agent
**Fecha de creación:** 2026-10-04
**Última revisión:** 2026-11-03 (Integración Multiverse Router, Quantum Swarm, Quantum Speculative Engine)
