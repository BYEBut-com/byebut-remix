# Requisitos del Dashboard IDE con Paneles Flotantes

## Introducción

Este documento especifica los requisitos funcionales y no funcionales para transformar el panel del Agente Rust del Dashboard IDE en un panel flotante adaptativo tipo Kiro. El objetivo es mejorar la ergonomía de desarrollo permitiendo al usuario trabajar en el editor con mayor libertad, con el agente disponible pero no invasivo, con capacidad de redimensionamiento fluido y persistencia de preferencias.

## Glossary

- **Panel Flotante**: Componente UI que flota sobre la pantalla, puede colapsarse, expandirse y redimensionarse sin ser fijo en el layout
- **Estado Colapsado**: Panel reducido a un botón flotante mínimo (ej: 48x48px) en una esquina
- **Estado Expandido**: Panel visible completo dividiendo pantalla con editor en layout 50/50 o configurable
- **Layout Split**: Disposición lado a lado (editor + agente) ocupando el espacio disponible proporcionalmente
- **localStorage**: Almacenamiento persistente en navegador para estado de usuario (posición, tamaño, estado expandido/colapsado)
- **Drag Handle**: Área del panel que permite arrastrarlo para cambiar posición
- **Resize Handle**: Área del panel que permite arrastrarlo para cambiar tamaño
- **Viewport**: Dimensiones visibles de la pantalla del usuario
- **Responsive**: Capacidad de adaptarse a diferentes tamaños de pantalla (móvil, tablet, desktop)
- **Circuit Breaker Pattern**: Patrón de UI para detectar cuando el panel es demasiado pequeño y forzar comportamiento
- **A11y (Accesibilidad)**: Soporte para screen readers, navegación por teclado, focus management
- **Floating Action Button (FAB)**: Botón flotante redondo que permanece visible para acciones rápidas
- **Gesture**: Interacción táctil (swipe, pinch, long-press) para dispositivos móviles
- **Persistence Layer**: Sistema que guarda y recupera estado de localStorage
- **Animation/Transition**: Cambios visuales suaves (fade, slide, scale) cuando se expande/colapsa

## Requisitos

### Requirement 1: Panel Colapsado por Defecto

**User Story:** Como desarrollador, quiero que el Agente Rust comience colapsado para no ocupar espacio innecesario en mi editor.

#### Acceptance Criteria

1. WHEN el Dashboard IDE carga por primera vez, THE Agent Panel SHALL comenzar en estado COLLAPSED (solo FAB visible)
2. THE FAB SHALL tener dimensiones 48x48px con icono de Agente Rust visible
3. THE FAB SHALL estar posicionado en la esquina inferior derecha (bottom-right) por defecto con offset de 20px desde edges
4. WHILE el panel está colapsado, THE editor area SHALL ocupar todo el espacio disponible (100% width)
5. THE FAB SHALL tener z-index > 999 para estar siempre visible sobre otros elementos
6. WHERE el usuario no ha guardado preferencias previas, THE system SHALL usar posición bottom-right como default

### Requirement 2: Expandir Panel en Layout Split 50/50

**User Story:** Como desarrollador, quiero hacer clic en el FAB para expandir el panel y tener editor + agente lado a lado sin superposición.

#### Acceptance Criteria

1. WHEN el usuario hace clic en el FAB, THE Agent Panel SHALL expandirse suavemente (transition: 300ms)
2. WHEN el panel se expande, THE layout SHALL cambiar a split 50/50 (editor: 50%, agent: 50%)
3. WHEN el panel se expande, THE FAB SHALL ocultarse y mostrar un botón de colapsar (hamburger o X) en header del panel
4. WHILE el panel está expandido, THE editor area SHALL ajustarse a 50% width
5. THE Agent Panel SHALL ocupar 50% width y 100% height del viewport available
6. WHERE el navegador tiene menos de 800px width, THE layout SHALL comportarse diferente (ver Requirement 10)

### Requirement 3: Redimensionamiento Fluido con Drag

**User Story:** Como desarrollador, quiero arrastrar la frontera entre editor y panel para ajustar el ancho de cada uno según necesite.

#### Acceptance Criteria

1. WHEN el panel está expandido, THE divider entre editor y agente SHALL mostrar un resize handle visible (cursor: col-resize)
2. WHEN el usuario arrastra el resize handle, THE editor y agent panel widths SHALL cambiar suavemente sin reflow abrupt
3. WHILE se arrastra, THE resize SHALL ser smooth (debounce 16ms = 60fps)
4. THE minimum width para editor SHALL ser 300px (no se puede comprimir más)
5. THE minimum width para agent panel SHALL ser 350px (no se puede comprimir más)
6. IF el usuario intenta hacer el panel más ancho que viewport, THE system SHALL clamp a viewport width - 300px (mínimo editor)
7. WHEN el usuario suelta el drag, THE nueva proporción SHALL guardarse en localStorage

### Requirement 4: Persistencia en localStorage

**User Story:** Como desarrollador, quiero que mi preferencia de expandido/colapsado y tamaño del panel se recuerde para próximas sesiones.

#### Acceptance Criteria

1. WHEN el usuario expande/colapsa el panel, THE state SHALL guardarse en localStorage bajo key: `byebut-ide-agent-panel-state`
2. WHEN el usuario redimensiona, THE widths (editor%, agent%) SHALL guardarse en localStorage bajo key: `byebut-ide-panel-widths`
3. WHEN el usuario mueve el FAB a otra posición, THE position (x, y) SHALL guardarse en localStorage bajo key: `byebut-ide-fab-position`
4. THE localStorage data SHALL persistir entre sesiones de navegador (no se borra al cerrar)
5. WHEN el usuario abre el Dashboard en nueva sesión, THE panel SHALL recuperar estado previo (expandido/colapsado, posición, tamaño)
6. IF localStorage está corrompido o vacío, THE system SHALL usar defaults (colapsado, bottom-right, 50/50 widths)

### Requirement 5: Movimiento Fluido del FAB

**User Story:** Como desarrollador, quiero poder mover el FAB a diferentes posiciones mientras está colapsado sin interferir con mi trabajo.

#### Acceptance Criteria

1. WHEN el panel está colapsado, THE FAB SHALL ser draggable a cualquier posición dentro del viewport
2. WHEN el usuario arrastra el FAB, THE position SHALL actualizarse fluidamente en tiempo real
3. THE FAB SHALL tener un "magnetic snap" a las esquinas (si se suelta cerca de una esquina, snap automático)
4. THE FAB SHALL mantener offset mínimo de 10px desde edges del viewport
5. WHILE se arrastra el FAB, THE pointer/cursor SHALL indicar movimiento (grab/grabbing)
6. WHEN el usuario suelta el FAB, THE posición final SHALL guardarse en localStorage

### Requirement 6: Comportamiento en Diferentes Tamaños de Viewport

**User Story:** Como desarrollador que usa diferentes devices, quiero que el panel se adapte responsivamente a pantallas pequeñas, medianas y grandes.

#### Acceptance Criteria

1. WHERE viewport width < 600px (mobile), THE layout SHALL comportarse en modo STACKED (agent panel overlay sobre editor, no split)
2. WHERE viewport width 600px-1200px (tablet), THE layout SHALL usar split 40/60 (editor 60%, agent 40%)
3. WHERE viewport width > 1200px (desktop), THE layout SHALL usar split 50/50 por defecto (pero usuario puede cambiar)
4. WHERE viewport height < 400px (landscape mode), THE agent panel SHALL usar height: 50% en vez de 100%
5. WHILE se redimensiona el navegador (resize window), THE layout SHALL reflow automáticamente según breakpoints
6. IF el usuario estaba en modo split y redimensiona a mobile, THE system SHALL collapsarse automáticamente

### Requirement 7: Transiciones y Animaciones

**User Story:** Como desarrollador, quiero que los cambios de estado (expandir/colapsar/redimensionar) sean visuales y suaves.

#### Acceptance Criteria

1. WHEN el panel se expande/colapsa, THE transition SHALL ser smooth con duration 300ms (ease-in-out)
2. WHEN el panel aparece, THE opacity SHALL animar de 0 a 1
3. WHEN el panel desaparece, THE opacity SHALL animar de 1 a 0
4. WHILE se arrastra, THE resize SHALL NO tener animación (smooth pero sin delay)
5. THE FAB SHALL tener hover effect (scale 1.1, shadow intenso)
6. THE FAB SHALL tener active effect (scale 0.95) al hacer clic
7. THE resize handle SHALL tener visual feedback (highlight/color change) cuando hover
8. WHERE el usuario prefiere motion reducido (prefers-reduced-motion), THE animations SHALL ser instant (0ms)

### Requirement 8: Accesibilidad (A11y)

**User Story:** Como usuario con discapacidad, quiero navegar el Dashboard IDE con teclado y screen reader sin problemas.

#### Acceptance Criteria

1. THE FAB SHALL tener atributo `role="button"` y `aria-label="Expandir panel del agente"`
2. THE FAB SHALL ser focusable y responder a ENTER y SPACE para expandir/colapsar
3. WHEN el panel se expande, THE focus SHALL moverse al header del panel (a11y visible outline)
4. THE resize handle SHALL tener `role="separator"` y `aria-orientation="horizontal"`
5. THE resize handle SHALL ser accesible por teclado (arrow keys para adjust width, ENTER para confirmar)
6. WHERE un screen reader esté activo, THE panel expand/collapse state SHALL anunciarse
7. THE panel header SHALL tener heading tag (h2) con el título "Agente Rust"
8. ALL buttons en el panel SHALL tener visible focus outline (min 2px, color accesible)

### Requirement 9: Gestiones de Cambio Expandido/Colapsado

**User Story:** Como desarrollador, quiero múltiples formas de cambiar entre expandido y colapsado según mi preferencia.

#### Acceptance Criteria

1. WHEN el usuario hace clic en el FAB, THE panel SHALL expandirse (si colapsado)
2. WHEN el usuario hace clic en el botón "Colapsar" en header del panel, THE panel SHALL colapsarse (si expandido)
3. WHEN el usuario presiona ESC (keyboard shortcut), THE panel SHALL colapsarse (si expandido)
4. WHEN el usuario hace clic fuera del panel (en editor area), THE panel SHALL colapsarse (si expandido) — optional based on UX preference
5. WHEN el usuario redimensiona el navegador a mobile, THE panel SHALL colapsarse automáticamente
6. WHERE el panel está colapsado, THE ESC key SHALL no hacer nada (no error, solo ignorar)
7. THE collapse action SHALL ser fast (~100ms) sin delay

### Requirement 10: Comportamiento en Pantallas Pequeñas (Mobile Responsive)

**User Story:** Como usuario en dispositivo móvil, quiero que el Dashboard IDE sea utilizable en pantalla pequeña.

#### Acceptance Criteria

1. WHERE viewport width < 600px, THE agent panel SHALL comenzar colapsado OBLIGATORIAMENTE
2. WHERE viewport width < 600px Y el usuario intenta expandir, THE panel SHALL aparecer como OVERLAY (z-index > 1000, full height, ancho 80% max)
3. WHILE el panel overlay está visible en mobile, THE editor SHALL tener semi-transparent dark overlay (opacity 0.4) para indicar "blocked"
4. WHERE viewport width < 600px, THE FAB SHALL estar siempre visible (no ocultado por overlay)
5. WHEN el usuario hace clic fuera del panel overlay en mobile, THE panel SHALL colapsarse automáticamente
6. WHILE en mobile y panel expandido, THE resize handle SHALL no mostrarse (ancho es fijo 80%)
7. WHERE viewport height < 500px, THE agent panel height SHALL ser máximo 60% del viewport

### Requirement 11: Flujo de Desarrollo Mejorado

**User Story:** Como desarrollador, quiero que el nuevo sistema de paneles flotantes mejore mi flujo de trabajo comparado con el actual.

#### Acceptance Criteria

1. WHEN uso el nuevo dashboard, THE editor area visible SHALL ser > 85% del anterior (cuando panel está colapsado)
2. WHEN el panel está expandido, THE editor SHALL ser claramente visible al lado del agente (no oculto)
3. WHILE cambio entre archivos en el editor, THE agent panel SHALL permanecer en su estado (sin colapsar)
4. WHEN el agente responde con código o sugerencias, THE panel SHALL permanecer expandido (no collapsarse automáticamente)
5. WHERE el usuario quiere solo editor, THE FAB se puede minimizar fácilmente dejando 100% espacio
6. WHERE el usuario quiere solo agente, THE panel se puede expandir a casi 100% (editor mínimo 300px)
7. THE workflow SHALL ser más cómodo que actual (evaluado por usuario feedback)

### Requirement 12: Estado de Sesión y Recuperación

**User Story:** Como desarrollador, quiero que si el navegador se cierra y reabre, mi estado de panel se recupere exactamente igual.

#### Acceptance Criteria

1. THE localStorage keys (state, widths, position) SHALL persistir indefinidamente
2. WHEN el usuario abre Dashboard en nueva sesión, THE panel SHALL estar en el mismo estado (expanded/collapsed)
3. WHEN el usuario abre Dashboard en nueva sesión, THE panel SHALL estar en la misma posición (si FAB)
4. WHEN el usuario abre Dashboard en nueva sesión, THE panel widths SHALL ser los mismos (si split mode)
5. IF el usuario limpia localStorage manualmente, THE system SHALL usar defaults (colapsado, bottom-right)
6. WHERE hay datos corruptos en localStorage, THE system SHALL limpiar y usar defaults (error handling graceful)

### Requirement 13: Interacción con el Contenido del Agente

**User Story:** Como desarrollador, quiero que el contenido dentro del panel del agente (inputs, outputs, buttons) funcione sin problemas.

#### Acceptance Criteria

1. WHILE el panel está expandido, ALL inputs, buttons y elementos interactivos en el agente SHALL funcionar correctamente
2. WHEN escribo en el input del agente, THE text SHALL no estar limitado por tamaño del panel
3. WHEN el agente genera output largo, THE panel SHALL scrollear internamente (no afectar layout exterior)
4. WHILE redimensiono, THE contenido del agente SHALL reflow sin perder estado
5. WHERE el agente panel tiene scrollbar, THE scrollbar SHALL tener visual styling consistente con tema
6. WHEN hago hover sobre elementos del agente, THE hover states SHALL verse correctamente

