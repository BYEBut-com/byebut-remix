# Bugfix Requirements Document

## Introduction

El IDE (File Explorer, Code Editor, Terminal) está actualmente anidado como componente dentro de la ruta `/dashboard/ide/`, lo que causa que herede la estructura visual del Dashboard. Esto resulta en overflow visual, cortes sin scroll funcional, y una interfaz confusa donde "dashboard y IDE compiten por el mismo viewport". El objetivo es desacoplar completamente el IDE del Dashboard para que tengan viewports independientes, permitiendo que ambos funcionen con sus propias dimensiones, scroll y redimensionamiento sin interferencia mutua.

---

## Bug Analysis

### Current Behavior (Defect)

**1.1** WHEN el usuario accede a `/dashboard/ide/` THEN el IDE se renderiza dentro del contexto visual de DashboardShell, heredando su layout grid y causando overflow a la derecha sin scroll horizontal funcional

**1.2** WHEN el viewport no es suficientemente ancho THEN el contenido del IDE (File Explorer, Code Editor, Terminal) se corta visualmente sin opción de scroll horizontal para ver el contenido completo

**1.3** WHEN el usuario intenta redimensionar paneles del IDE (sidebar, editor, terminal) THEN los cambios de dimensión interfieren con la estructura del Dashboard padre, o no funcionan correctamente porque los límites de contenedor están limitados por el layout del Dashboard

**1.4** WHEN el usuario visualiza el IDE dentro del Dashboard THEN la interfaz muestra "dashboards dentro de dashboards", confundiendo la jerarquía visual y la responsabilidad de cada componente

### Expected Behavior (Correct)

**2.1** WHEN el usuario accede a `/dashboard/ide/` THEN el IDE se renderiza con su propio viewport completamente independiente del Dashboard, sin herencia de estructura visual o layout constraints

**2.2** WHEN el IDE requiere espacio horizontal THEN scroll horizontal funciona correctamente permitiendo navegación completa del contenido (File Explorer, código, terminal) sin truncamiento visual

**2.3** WHEN el usuario redimensiona paneles del IDE (sidebar width, editor area, terminal height) THEN los cambios se aplican sin interferencia con componentes del Dashboard, manteniendo dimensiones y comportamientos independientes

**2.4** WHEN el usuario visualiza el IDE THEN la interfaz es clara: el IDE es un módulo visual completamente separado del Dashboard, con su propia estructura y scroll context

### Unchanged Behavior (Regression Prevention)

**3.1** WHEN el usuario accede a `/ide/` (ruta pública independiente) THEN el IDE continúa funcionando exactamente como antes, sin cambios en su lógica interna, funcionalidad de panels, editor, terminal o resizing

**3.2** WHEN el Dashboard se carga en rutas como `/dashboard/`, `/dashboard/devices`, `/dashboard/carbon` THEN continúa funcionando como antes, sin cambios en su navegación, widgets, rendering o interacciones

**3.3** WHEN la ruta `/dashboard/ide/` se accede THEN la funcionalidad del IDE (cargar archivos, editar código, ejecutar terminal, abrir tabs, ver git changes, etc.) permanece ídentica a antes, solo el contexto visual es desacoplado

**3.4** WHEN el usuario navega entre rutas del dashboard THEN DashboardShell continúa proporcionando navegación lateral y contexto visual para todas las rutas excepto `/dashboard/ide/`, que renderiza el IDE de forma independiente

