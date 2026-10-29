# Requisitos: Tests E2E con Playwright para Video Studio

**Feature**: `video-studio-e2e-tests`  
**Owner**: Frontend Testing Team  
**Status**: Especificación de Requisitos  
**Date**: 2026-09-28

---

## 1. Introducción

Este documento especifica los requisitos funcionales y no funcionales para la implementación de tests E2E (end-to-end) con Playwright para el módulo Video Studio en la aplicación Next.js ByeBut.

## 2. Glosario

- **E2E Tests**: Pruebas que validan el flujo completo del usuario desde la interfaz de usuario
- **Playwright**: Framework de testing cross-browser automatizado
- **Video Studio**: Módulo de gestión de videos con 3 tabs: Library, Composer, Scheduler
- **Video Library**: Tab que muestra galería de videos con modal preview
- **Video Composer**: Tab para editar y componer videos con transiciones
- **Schedule Publishing**: Tab para programar publicación de videos
- **Cross-browser**: Ejecución en Chromium, Firefox, WebKit

## 3. Requisitos

### Requirement 1: Configuración de Playwright

**User Story**: Como tester automatizado, quiero tener Playwright correctamente configurado para ejecutar tests E2E en múltiples navegadores.

#### Acceptance Criteria

1. **Config File**: WHEN se revisa `landing-next/playwright.config.ts`, THE sistema SHALL incluir:
   - Base URL: `http://localhost:3000`
   - Test directory: `./tests/e2e`
   - Browsers: Chromium, Firefox, WebKit
   - Retry logic: 2 retries en CI, 0 en local

2. **Reporters**: WHEN se ejecuta Playwright, THE sistema SHALL generar:
   - HTML reporter con screenshots
   - Traces para debugging
   - Screenshots solo en failures

3. **Web Server**: WHEN se ejecutan tests, THE sistema SHALL:
   - Levantar servidor Next.js en puerto 3000 automáticamente
   - Reutilizar servidor existente si está corriendo (local)
   - Crear uno nuevo en CI

4. **Dependencies**: WHEN se ejecuta `npm install`, THE sistema SHALL instalar:
   - `@playwright/test` (versión stable)
   - Dependencies resueltos sin conflictos

### Requirement 2: Navigation & Rendering Tests

**User Story**: Como desarrollador de Video Studio, quiero verificar que el módulo se renderiza correctamente y es navegable.

#### Acceptance Criteria

1. **Sidebar Link**: WHEN el usuario accede al dashboard, THE sistema SHALL:
   - Mostrar "Video Studio" en el sidebar
   - Incluir icono correcto (Film icon)
   - Ser clickeable y navegar a `/dashboard/video-studio`

2. **Page Rendering**: WHEN se navega a `/dashboard/video-studio`, THE página SHALL:
   - Cargar completamente sin errores
   - Mostrar 3 tabs: Video Library, Video Composer, Schedule Publishing
   - Mostrar breadcrumb navigation (Home > Dashboard > Video Studio)

3. **Tab Navigation**: WHEN se hace click en un tab, THE sistema SHALL:
   - Cambiar contenido visible
   - Mantener estado en local storage (persistencia)
   - Responder en < 500ms

### Requirement 3: Video Library Tab

**User Story**: Como usuario, quiero navegar por mi biblioteca de videos con preview individual.

#### Acceptance Criteria

1. **Gallery Rendering**: WHEN se abre el tab Library, THE sistema SHALL:
   - Mostrar galería con thumbnails (≥ 4 videos de mock)
   - Cargar imágenes sin errores 404
   - Mostrar loading state mientras carga (opcional)

2. **Thumbnail Selection**: WHEN se hace click en un thumbnail, THE sistema SHALL:
   - Resaltar el thumbnail seleccionado (border or background color)
   - Mantener estado de selección
   - Permitir deseleccionar con click en otro thumbnail

3. **Preview Modal**: WHEN se hace click en un thumbnail, THE sistema SHALL:
   - Abrir modal con full-screen preview
   - Incluir botones de navegación (Prev / Next)
   - Mostrar contador (N / M)
   - Incluir botón Close

4. **Modal Navigation**: WHEN el usuario hace click en Prev/Next, THE sistema SHALL:
   - Navegar entre videos en la galería
   - Actualizar contador
   - Deshabilitar Prev en primer video
   - Deshabilitar Next en último video

5. **Modal Closure**: WHEN se hace click en Close o presiona Escape, THE sistema SHALL:
   - Cerrar el modal
   - Mantener thumbnail seleccionado
   - Limpiar listeners de teclado

### Requirement 4: Video Composer Tab

**User Story**: Como editor de contenido, quiero editar y componer videos con transiciones.

#### Acceptance Criteria

1. **Upload Functionality**: WHEN se hace click en "Add Video Clip", THE sistema SHALL:
   - Mostrar file input con filtro `accept="video/*"`
   - Permitir seleccionar archivo local
   - Agregar clip a lista de edición

2. **Clip Selection & Editing**: WHEN se selecciona un clip de la lista, THE sistema SHALL:
   - Resaltar el clip seleccionado
   - Mostrar controles de trim (start, end, duration)
   - Actualizar preview en tiempo real (si aplica)

3. **Trim Controls**: WHEN el usuario ingresa valores en trim inputs, THE sistema SHALL:
   - Aceptar valores numéricos en segundos
   - Validar que start < end
   - Actualizar duración total

4. **Transition Effects**: WHEN se tiene un clip seleccionado, THE sistema SHALL:
   - Mostrar botones de transición: fade, slide, wipe
   - Permitir seleccionar una transición
   - Resaltar transición seleccionada
   - Guardar estado de transición

5. **Export Composition**: WHEN se hace click en "Export Composition", THE sistema SHALL:
   - Compilar composición en archivo
   - Triggear download del navegador
   - Sugerir nombre de archivo: `composition-TIMESTAMP.mp4`
   - Deshabilitar botón si no hay clips

### Requirement 5: Schedule Publishing Tab

**User Story**: Como community manager, quiero programar la publicación de videos para fechas futuras.

#### Acceptance Criteria

1. **Schedule Form**: WHEN se abre el tab Scheduler, THE sistema SHALL:
   - Mostrar input para título del video
   - Mostrar date picker (HTML5 input type="date")
   - Mostrar time picker (HTML5 input type="time")
   - Mostrar botones "Publish Now" y "Schedule for Later"

2. **Validation**: WHEN se intenta programar sin completar campos, THE sistema SHALL:
   - Mostrar mensaje de error: "Please enter a video title"
   - No permitir envío del formulario
   - Mantener foco en campo inválido

3. **Future Date Validation**: WHEN se ingresa una fecha pasada, THE sistema SHALL:
   - Mostrar mensaje de error: "Scheduled time must be in the future"
   - Prevenir envío del formulario
   - Sugerir fecha mínima (hoy + 1 minuto)

4. **Scheduled Videos List**: WHEN se programa un video, THE sistema SHALL:
   - Mostrar lista de "Scheduled Videos"
   - Listar título, fecha, hora de publicación
   - Mostrar icono de status (purple calendar para scheduled)
   - Mostrar botón de delete (X) por video

5. **Delete Scheduled Video**: WHEN se hace click en delete button, THE sistema SHALL:
   - Mostrar confirmación (opcional)
   - Remover video de lista
   - Actualizar UI instantáneamente
   - Mostrar confirmación toast (opcional)

### Requirement 6: Mobile Responsiveness

**User Story**: Como usuario mobile, quiero usar Video Studio en viewport pequeño (375px).

#### Acceptance Criteria

1. **Mobile Viewport**: WHEN se accede en viewport 375x812 (iPhone), THE sistema SHALL:
   - Mostrar todos los tabs (stacked o horizontal scroll)
   - Hacer scroll vertical disponible
   - Mantener buttons clickeables (≥ 44px target size)

2. **Tab Switching**: WHEN se cambia de tab en mobile, THE sistema SHALL:
   - Mostrar transición suave
   - No reloaders innecesarios
   - Mantener estado de input

3. **Form Elements**: WHEN se rellenan formularios en mobile, THE sistema SHALL:
   - Mostrar date/time pickers nativos del browser
   - Permitir input sin teclado externo
   - Validar inputs correctamente

### Requirement 7: Error Handling & Edge Cases

**User Story**: Como tester de QA, quiero verificar que Video Studio maneja errores y edge cases gracefully.

#### Acceptance Criteria

1. **Empty States**: WHEN la galería está vacía, THE sistema SHALL:
   - Mostrar mensaje "No videos available"
   - No crashear
   - Permitir agregar primer video (en Composer)

2. **Network Errors**: WHEN hay error de red (thumbnail 404), THE sistema SHALL:
   - Mostrar placeholder o error image
   - Log error sin afectar UI
   - Mantener galería funcional

3. **Modal Boundary Conditions**: WHEN se abre modal en último video, THE sistema SHALL:
   - Deshabilitar botón Next
   - Permitir ir atrás con Prev
   - Manejar correctamente

4. **File Upload Errors**: WHEN se intenta subir archivo inválido, THE sistema SHALL:
   - Validar tipo de archivo (video/* solamente)
   - Mostrar mensaje de error específico
   - No corromper estado del formulario

### Requirement 8: Performance & Accessibility

**User Story**: Como líder técnico, quiero asegurar que Video Studio cumple estándares de performance y accesibilidad.

#### Acceptance Criteria

1. **Load Time**: WHEN se accede a `/dashboard/video-studio`, THE página SHALL cargar en:
   - < 3 segundos (first contentful paint)
   - < 5 segundos (fully interactive)

2. **Accessibility**: WHEN un usuario usa screen reader, THE sistema SHALL:
   - Proveer labels para inputs (aria-label, label tag)
   - Tener navegación con Tab key funcional
   - Incluir aria-current en tab activo
   - Incluir role="dialog" en modal

3. **Keyboard Navigation**: WHEN se presiona Tab, THE sistema SHALL:
   - Navegar entre elementos interactivos
   - Mostrar focus outline visible (outline: 2px)
   - Permitir cerrar modal con Escape

4. **Screen Reader Announcements**: WHEN cambia contenido dinámico, THE sistema SHALL:
   - Usar aria-live="polite" para cambios
   - Anunciar contador en modal (aria-label)
   - Describir botones accionables

### Requirement 9: Cross-browser Compatibility

**User Story**: Como equipo QA, quiero validar que Video Studio funciona en múltiples navegadores.

#### Acceptance Criteria

1. **Chromium**: WHEN se ejecutan tests en Chromium, THE todos los tests SHALL pasar
2. **Firefox**: WHEN se ejecutan tests en Firefox, THE todos los tests SHALL pasar
3. **WebKit**: WHEN se ejecutan tests en WebKit, THE todos los tests SHALL pasar
4. **No Browser-specific Workarounds**: THE código NO debe incluir hacks específicos de navegador (salvo si documentados)

---

## 4. Non-Functional Requirements

| Aspecto             | Requisito                                | Justificación                   |
| ------------------- | ---------------------------------------- | ------------------------------- |
| **Performance**     | Tests ejecutan en < 30s (suite completa) | Feedback rápido para developers |
| **Stability**       | 0 flaky tests (100% determinísticos)     | CI confiable                    |
| **Maintainability** | Page Object Model o similar              | Fácil actualizar si UI cambia   |
| **Coverage**        | ≥ 80% de flujos críticos                 | Confianza en cambios futuros    |
| **Reproducibility** | Tests pasan en múltiples ejecuciones     | Evitar falsos positivos         |

---

## 5. Out of Scope

- [ ] Tests de performance (load testing, stress testing)
- [ ] Tests de seguridad (penetration testing)
- [ ] Tests de API backend (solo UI layer)
- [ ] Integración con base de datos (usar mocks)
- [ ] Tests de analytics o telemetría
- [ ] Internacionalización (i18n) - asumimos EN

---

## 6. Success Criteria

✅ **Definition of Done**:

1. Todos los tests pasan localmente (yarn/npm run test:e2e)
2. Todos los tests pasan en CI (GitHub Actions)
3. Reporte HTML generado y funcional
4. Screenshots de failures disponibles
5. Coverage ≥ 80% de flujos críticos
6. 0 flaky tests
7. Documentación de cómo ejecutar tests
8. Code review aprobado

---

## 7. Acceptance Test Plan

### Test Scenarios

| Escenario                | Steps                                    | Expected Result                | Priority |
| ------------------------ | ---------------------------------------- | ------------------------------ | -------- |
| Navigate to Video Studio | Click sidebar link → Check URL           | URL = /dashboard/video-studio  | P0       |
| View video library       | Open Library tab → Check gallery         | ≥ 4 thumbnails visible         | P0       |
| Open preview modal       | Click thumbnail → Open modal             | Modal appears, counter 1/4     | P0       |
| Add video clip           | Click "Add Video Clip" → Upload file     | File appears in list           | P0       |
| Schedule video           | Fill form → Click Schedule → Verify list | Video en lista scheduled       | P0       |
| Mobile responsive        | Change viewport 375x812 → Interact       | All interactable elements work | P1       |
| Error handling           | Try invalid input → Check message        | Error displayed, no crash      | P1       |

---

## 8. Test Data Requirements

**Mock Videos** (4 videos de prueba):

- video-1.mp4 (10 seconds, title: "Demo Video 1")
- video-2.mp4 (15 seconds, title: "Demo Video 2")
- video-3.mp4 (8 seconds, title: "Demo Video 3")
- video-4.mp4 (12 seconds, title: "Demo Video 4")

**Mock Scheduled Videos**:

- Previous scheduled videos (for UI testing)

---

**Estado**: Requisitos completos  
**Siguiente paso**: Crear diseño técnico  
**Dueño**: Frontend Testing Team  
**Última actualización**: 2026-09-28
