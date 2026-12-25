> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Auditoría de Microinteracciones, Transiciones y Feedback (`landing-next/src/`)

**Fecha:** 2026-12-04  
**Alcance:** `components/interactive/`, `components/sections/`, `components/blog/`, `components/avatar3d/`

---

## Resumen Ejecutivo

El escaneo estático sobre los directorios auditados revela 4 brechas sistémicas:

1. **`prefers-reduced-motion` = 0% de cobertura:** ninguno de los componentes animados (`ScrollReveal.tsx`, `UnfoldingHeader.tsx`, `Avatar3D.tsx`, `HeroQuantumCanvas.tsx`, `HowItWorks.tsx`, `ProblemDark.tsx`) consulta `prefers-reduced-motion` ni `useReducedMotion()`.
2. **Focus rings (`focus-visible:`) casi ausentes:** solo `UnfoldingHeader.tsx` (12), `FAQ.tsx` (3) y `LandingFAQ.tsx` (3) declaran `focus-visible:`. El resto de botones/links en `sections/` y `blog/` (incluyendo `HeroInnovation`, `PricingExplorer`, `FooterPremium`, `BlogListContainer`, `CopyLinkButton`, `TableOfContents`) tienen `0` clases `focus-visible:`.
3. **Duraciones y easings inconsistentes:** conviven `duration-100`, `duration-150`, `duration-200`, `duration-300`, `duration-500` y `duration-700` sin escala unificada, y uso de `transition-all` en 6 componentes.
4. **Feedback de CTAs y estados:** los botones/links de navegación (`HeroInnovation`, `PricingExplorer`) no muestran feedback inmediato al click (spinner/estado activo) cuando disparan navegación o modales.

---

## 1. Hover States

| Componente                                | `hover:` count | Diagnóstico                            | Recomendación                                                 |
| :---------------------------------------- | :------------: | :------------------------------------- | :------------------------------------------------------------ |
| `UnfoldingHeader.tsx`                     |       27       | Consistente en links y menú            | Mantener; unificar a `transition-colors duration-200`         |
| `FooterPremium.tsx`                       |       31       | Consistente (`transition-colors`)      | Agregar `focus-visible:ring-2 focus-visible:ring-emerald-400` |
| `BlogListContainer.tsx`                   |       11       | Mezcla `duration-300` y `duration-500` | Estandarizar cards a `duration-200`                           |
| `PricingExplorer.tsx`                     |       6        | Tiene hover en tabs/botones            | Agregar `hover:border-emerald-500/50` en cards de planes      |
| `HeroInnovation.tsx`                      |       2        | Solo CTA principal y link secundario   | Agregar `hover:border-zinc-700` en las mini-cards del preview |
| `Header.tsx` / `HeaderSegmentedTheme.tsx` |       0        | Sin hover propio (o delegado)          | Verificar links internos y asegurar `hover:text-emerald-400`  |

---

## 2. Transitions (Duración y Propiedades)

**Inconsistencias detectadas:**

- **Escala de duraciones dispersa:**
  - `100ms`: `ReadingProgress.tsx` (correcto para barra de scroll)
  - `150ms–300ms`: `UnfoldingHeader.tsx`, `FAQ.tsx`
  - `300ms`: `LandingFAQ.tsx`, `ProblemDark.tsx`, `FamilySchemeSection.tsx`
  - `500ms`: `BenefitsPremium.tsx`, `BlogListContainer.tsx`
  - `700ms`: `SocialProofReal.tsx` (demasiado lento para UI interactiva)
- **Uso de `transition-all` (penaliza rendimiento/layout):**
  - `UnfoldingHeader.tsx` (3), `LandingFAQ.tsx` (3), `FAQ.tsx` (2), `ProblemDark.tsx` (2), `BenefitsPremium.tsx` (1), `SocialProofReal.tsx` (1).

**Estándar recomendado:**

- Microinteracciones (hover, focus, botones): `transition-colors duration-150` o `transition-transform duration-200`.
- Acordeones/drawers (`FAQ`, `LandingFAQ`): `transition-[grid-template-rows,opacity] duration-200 ease-out` en lugar de `transition-all duration-300`.
- Eliminar `duration-700` en `SocialProofReal.tsx` → bajar a `duration-300`.

---

## 3. Scroll & Reveals

- **`ScrollReveal.tsx`:** maneja reveals con `IntersectionObserver`, pero **no** desactiva la animación cuando `prefers-reduced-motion: reduce` está activo.
- **`ReadingProgress.tsx` (`blog/`):** buen indicador de progreso de lectura (`duration-100`). Falta un indicador equivalente en páginas largas como `/pricing` o `/families` si se mantienen extensas.
- **`UnfoldingHeader.tsx`:** reacciona al scroll, pero conviene asegurar que el cambio de fondo/altura use `transition-[background-color,backdrop-filter] duration-200` en lugar de `transition-all`.

---

## 4. Loading, Empty & Error States

- **CTAs principales (`HeroInnovation.tsx`, `PricingExplorer.tsx`):** al hacer click en CTAs que abren auth modal o navegan, no hay estado `pending`/`pressed` (`active:scale-[0.98]`).
- **Estados de carga presentes:** `FooterPremium.tsx` (newsletter), `SocialProofReal.tsx`, `PredictedRecommendations.tsx`, `Avatar3D.tsx`, `AvatarVault.tsx` sí contemplan estados de carga (`isLoading`/`animate-pulse`).
- **Recomendación:** agregar `active:scale-[0.98] transition-transform duration-100` en todos los botones CTA primarios para feedback táctil inmediato.

---

## 5. Focus States (Accesibilidad por Teclado)

**Brecha crítica:** fuera de `UnfoldingHeader.tsx` (12), `FAQ.tsx` (3) y `LandingFAQ.tsx` (3), **ningún componente de `sections/` ni `blog/` tiene `focus-visible:`**.

**Componentes prioritarios a corregir:**

1. `HeroInnovation.tsx`: agregar `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950` en el CTA principal y link secundario.
2. `PricingExplorer.tsx`: agregar `focus-visible:ring-2` en tabs de segmento, toggle mensual/anual y botones de plan.
3. `BlogListContainer.tsx`, `CopyLinkButton.tsx`, `TableOfContents.tsx`: agregar `focus-visible:ring-2` en pills de filtro, botón de copiar enlace y links del índice.
4. `FooterPremium.tsx`: agregar `focus-visible:ring-2` en los 31 links del footer.

---

## 6. Reduced Motion (`prefers-reduced-motion`)

**Resultado del escaneo:** `0` archivos en `interactive/`, `sections/`, `blog/` y `avatar3d/` implementan `prefers-reduced-motion` o `useReducedMotion()`.

**Plan de remediación:**

1. **`ScrollReveal.tsx`:** leer `window.matchMedia('(prefers-reduced-motion: reduce)').matches` (o `useReducedMotion()` de `motion/react`); si es `true`, renderizar `opacity: 1, transform: 'none'` inmediatamente sin observer ni transición.
2. **`UnfoldingHeader.tsx`:** desactivar transiciones de altura/despliegue bajo `reduce`.
3. **`Avatar3D.tsx` & `HeroQuantumCanvas.tsx`:** pausar el loop `requestAnimationFrame` o renderizar un frame estático cuando `prefers-reduced-motion: reduce` esté activo.
4. **CSS global (`globals.css`):** asegurar la regla base:
   ```css
   @media (prefers-reduced-motion: reduce) {
     *,
     *::before,
     *::after {
       animation-duration: 0.01ms !important;
       transition-duration: 0.01ms !important;
     }
   }
   ```
