> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Auditoría Responsive y Mobile-First (`landing-next/src/`)

**Fecha:** 2026-12-04  
**Viewports evaluados:** `360px` (Mobile), `768px` (Tablet), `1024px` (Laptop), `1440px` (Desktop)

---

## 1. Análisis por Breakpoint

### `360px` (Mobile)

- **Header (`UnfoldingHeader.tsx`):**
  - El menú desktop está oculto (`hidden md:flex`) y se muestra el menú hamburguesa.
  - **Riesgo:** verificar que los dropdowns/mega-menús móviles no excedan `100vw` ni generen overflow horizontal.
- **Elementos `fixed` (colisión en zona inferior):**
  - `ConciergeLayer.tsx` (`fixed bottom-4 right-4 z-50 w-[min(92vw,400px)]`): en `360px` ocupa `331px` de ancho (casi toda la pantalla inferior).
  - `Avatar3D.tsx` (`fixed z-45`): puede solaparse con `ConciergeLayer` o tapar CTAs en scroll.
  - `UnfoldingHeader.tsx` back-to-top (`fixed bottom-6 left-6 z-40 w-12 h-12`): convive con `ConciergeLayer` en la misma franja inferior.
- **Tablas (`pricing/page.tsx`):**
  - Envuelta en `<div className="overflow-x-auto">`, evita romper el layout, pero obliga a scroll horizontal en `360px`.
- **Touch targets (<44px):**
  - Botón cerrar de `ConciergeLayer.tsx` usa `p-1` (~24px).
  - Pills de segmentos/filtros en `BlogListContainer.tsx` y `SegmentSelector` (`py-1.5` / `py-2`) quedan por debajo de `44px` de alto.

### `768px` (Tablet)

- **Header:** activa `md:flex` en `UnfoldingHeader.tsx`. Si hay muchos items en el nav central, pueden quedar apretados entre `768px` y `900px`.
- **Grids:** `md:grid-cols-3` en `HowItWorks.tsx` y `families/page.tsx` pasa a 3 columnas; en `768px` cada card tiene ~210px de ancho, lo cual es justo si hay textos largos.
- **TOC del Blog (`TableOfContents.tsx`):** oculto (`hidden xl:block`), no estorba.

### `1024px` (Laptop)

- **Hero (`HeroInnovation.tsx`):** `lg:grid-cols-12` (`lg:col-span-7` + `lg:col-span-5`) muestra correctamente el copy a la izquierda y el preview del panel a la derecha.
- **About (`about/page.tsx`):** `lg:grid-cols-4` en el timeline visual funciona limpio sin apretar el texto.

### `1440px` (Desktop)

- **Contenedores:** `max-w-7xl` (`1280px`) y `max-w-6xl` (`1152px`) mantienen line-lengths legibles (`max-w-2xl` en subtítulos).
- **TOC del Blog:** visible (`xl:block`, `fixed right-8 top-1/2`), sin solapamiento con el contenido central.

---

## 2. Fixes Recomendados (Priorizados)

1. **[P0 — Mobile `360px`] Evitar colisión de elementos `fixed`:**
   - Ocultar o colapsar `Avatar3D` en `<640px` (`hidden sm:block`) o moverlo cuando `ConciergeLayer` está abierto.
   - En `ConciergeLayer.tsx`, aumentar el botón de cerrar de `p-1` a `p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center`.
2. **[P1 — Touch targets] Cumplir `44px` mínimo:**
   - Agregar `min-h-[44px]` a los botones de `SegmentSelector`, pills de `BlogListContainer.tsx` y tabs de `PricingExplorer.tsx` en móvil.
3. **[P1 — Tablas en móvil] `pricing/page.tsx`:**
   - Mostrar vista de cards apiladas en `<640px` (`sm:hidden`) y mantener la `<table>` con `overflow-x-auto` desde `sm:block` para evitar scroll horizontal en `360px`.
4. **[P2 — Tablet `768px`] Grids de 3 columnas:**
   - Cambiar `md:grid-cols-3` a `sm:grid-cols-2 lg:grid-cols-3` en `HowItWorks.tsx` y `families/page.tsx` para dar más aire en `768px`.
