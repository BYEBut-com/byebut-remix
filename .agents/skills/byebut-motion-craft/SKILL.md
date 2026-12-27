---
name: byebut-motion-craft
description: USE WHEN designing or generating landing pages, interactive sections, scrollytelling, scroll-driven animations, spring physics, bento grids, kinetic typography, or microinteractions in ByeBut. Gives creators, codegen agents, and Studio a unified motion & style system.
last_sync: 2026-12-27
sync_status: current
version: 1.0.2
---

# ByeBut Motion Craft — Scrollytelling, Física y Estilos Propios

Doctrina oficial para que los agentes creadores, predictores y generadores de ByeBut produzcan interfaces vivas, rápidas y de nivel agencia internacional sin sacrificar rendimiento.

## 1. Reglas de Rendimiento y Accesibilidad (No negociables)
- **GPU-only**: animar exclusivamente `transform` (`translate`, `scale`, `rotate`) y `opacity`. Prohibido animar `margin`, `padding`, `height`, `width` o `top/left`.
- **`prefers-reduced-motion`**: toda animación de scroll o microinteracción debe respetar `@media (prefers-reduced-motion: reduce)` sirviendo una versión estática limpia.
- **Física de resortes (Spring Physics)**: preferir curvas orgánicas (`stiffness`, `damping`) o `cubic-bezier(0.22, 1, 0.36, 1)` sobre `linear` o `ease` genéricos.
- **Coreografía (Staggering)**: listas y grillas entran en cascada con desfase de `50ms`–`80ms` por ítem.

## 2. Catálogo de Estilos Propios ByeBut
Los agentes pueden seleccionar o combinar según la vertical:
1. **Sovereign Dark** (Default Enterprise / Fintech / Legal): fondo `#090D16` / `#0B0F19`, superficies `#111827`, bordes `#1F2937`, acento `#10B981`, Spotlight borders sutiles.
2. **Eco-Precision** (ESG / Carbon / Agro): énfasis en telemetría viva, reveal progresivo por scroll (`animation-timeline: scroll()`), contadores claros y badges verificables.
3. **Bento Telemetry** (Dashboards / API / Developers): grillas modulares con micro-tilt sutil, bordes reactivos al cursor y transiciones de estado instantáneas.
4. **Editorial Kinetic** (Blog / Storytelling / Campañas): tipografía cinética (`Text Reveal`), *sticky pinning* controlado y *focus pull* (`backdrop-filter: blur`).

## 3. Primitivas Reutilizables en `landing-next`
Importar desde `@/components/interactive/MotionPrimitives`:
- `RevealOnScroll`: entrada GPU-only (`transform` + `opacity`) con `IntersectionObserver` y soporte automático de `prefers-reduced-motion`.
- `SpotlightBentoCard`: tarjeta modular con borde/glow reactivo al puntero del mouse.
