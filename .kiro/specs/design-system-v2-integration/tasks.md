# Implementation Plan: Design System v2 Integration en Landing-Next (Pasos 3-6)

## Overview

Completar la integración del Design System v2 en landing-next removiendo CSS vars deprecated, refactorizando componentes para usar design tokens, y verificando que todo funcione correctamente.

**Approach**: Incremental refactoring con verificación a cada paso.
**Target**: `npm run type-check` + `npm run lint` + visual verification todos en verde.

---

## Tasks

- [ ] 1. Paso 3: Verificar y completar tailwind.config.ts
  - Verificar que COLORS estén extendidos (primary, accent, cta, luxury, dark, light-gray, text-primary, text-secondary, y light variants)
  - Verificar que SPACING esté extendido (xs, sm, md, lg, xl, 2xl, 3xl, 4xl)
  - Verificar que KEYFRAMES y ANIMATIONS estén definidos en tailwind.config.ts
  - Ejecutar: `npm run type-check` → sin errores
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [ ] 2. Paso 4: Refactorizar globals.css
  - [ ] 2.1 Remover deprecated :root CSS variables
    - Remover: --public-shadow, --public-radius, --public-motion-*
    - Remover: --color-* variables (si existen)
    - Mantener: shadcn/ui backward-compatibility variables (--background, --foreground, --primary, etc.)
    - _Requirements: 2.1, 2.2_
  
  - [ ] 2.2 Inyectar KEYFRAMES de design-system-v2
    - Importar KEYFRAMES string desde design-system-v2.ts
    - Inyectar @keyframes en @layer utilities o en raíz del CSS
    - Verificar: Todas las keyframes (fadeIn, slideInUp, slideInDown, scaleIn, glowPulse, etc.)
    - _Requirements: 3.1, 3.2, 3.3_
  
  - [ ] 2.3 Verificar que no hay keyframes duplicadas
    - Remover keyframes que ya estén en design-system-v2 (pero mantener las del tailwind.config si están en tailwind config)
    - Resultado: Cada @keyframes definida exactamente una vez
    - _Requirements: 3.2_
  
  - [ ] 2.4 Ejecutar type-check y lint
    - `npm run type-check` → sin errores
    - `npm run lint` → sin warnings
    - _Requirements: 2.3, 3.4_

- [ ] 3. Paso 5: Refactorizar HeroPremium.tsx
  - [ ] 3.1 Verificar imports de design-system-v2
    - Verificar que están: COLORS, TYPOGRAPHY, SPACING, MOTION, ANIMATIONS, getButtonClasses
    - _Requirements: 4.1_
  
  - [ ] 3.2 Aplicar COLORS a background y text
    - section: style={{ background: COLORS.dark }} (ya debería estar)
    - h1: color: white (verificar, ya debería estar)
    - Badges/labels: color COLORS.primary (ya debería estar)
    - CTA button: backgroundColor COLORS.cta (ya debería estar)
    - _Requirements: 4.2, 4.3, 4.5_
  
  - [ ] 3.3 Aplicar TYPOGRAPHY a headings
    - h1: style={{ ...TYPOGRAPHY.h1.desktop }} (incluir fontSize, lineHeight, fontWeight)
    - p (subtitle): style={{ ...TYPOGRAPHY['body-lg'].desktop }}
    - Responsive: usar mobile variant en md: breakpoint o inferior
    - _Requirements: 4.3, 4.4_
  
  - [ ] 3.4 Aplicar SPACING a margins/paddings
    - Identificar mb-*, px-*, py-* hardcodeados
    - Reemplazar con SPACING constants: SPACING.lg = '16px', SPACING.xl = '24px', etc.
    - Ejemplo: mb-8 (32px) → style={{ marginBottom: SPACING['2xl'] }}
    - _Requirements: 4.6_
  
  - [ ] 3.5 Verificar ANIMATIONS en className
    - Verificar que animate-fade-in, etc. están disponibles en tailwind.config.ts
    - Verificar que animationDelay usa motion speeds correctamente
    - _Requirements: 4.7_
  
  - [ ] 3.6 Ejecutar type-check y lint
    - `npm run type-check` en src/components/sections/HeroPremium.tsx → sin errores
    - `npm run lint` en HeroPremium.tsx → sin warnings
    - _Requirements: 4.8_
  
  - [ ] 3.7 Visual verification
    - `npm run dev` → página carga sin errores en console
    - Hero section: fondo oscuro, headline blanco, CTA naranja visible
    - Botones: hover state funciona (scale, shadow)
    - Animaciones: fade-in al cargar, suave sin jank
    - _Requirements: 4.9_

- [ ] 4. Paso 6: Refactorizar HeaderSegmentedTheme.tsx
  - [ ] 4.1 Verificar imports de design-system-v2
    - Verificar que están: COLORS, getButtonClasses
    - Agregar TYPOGRAPHY si labels/titles necesitan aplicarse
    - _Requirements: 5.1_
  
  - [ ] 4.2 Refactorizar segmentColors map
    - families: primary=COLORS.primary, secondary=COLORS.accent, cta=COLORS.cta
    - schools: primary=COLORS.accent (teal, no azul), secondary=COLORS.primary, cta=COLORS.cta
    - enterprise: primary=COLORS.accent (teal), secondary=COLORS.primary, cta=COLORS.cta
    - Remover hardcoded hex #0284c7, usar solo COLORS constants
    - _Requirements: 5.2_
  
  - [ ] 4.3 Aplicar getButtonClasses() a CTA buttons
    - Identificar buttons en Header que necesitan styles
    - Reemplazar inline styles con: getButtonClasses('primary', true) o getButtonClasses('secondary', true)
    - _Requirements: 5.3, 5.4_
  
  - [ ] 4.4 Aplicar TYPOGRAPHY a text labels
    - Si existen labels o titles en Header, aplicar TYPOGRAPHY.h2, TYPOGRAPHY.body, etc.
    - _Requirements: 5.4_
  
  - [ ] 4.5 Ejecutar type-check y lint
    - `npm run type-check` en src/components/sections/HeaderSegmentedTheme.tsx → sin errores
    - `npm run lint` en HeaderSegmentedTheme.tsx → sin warnings
    - _Requirements: 5.5_
  
  - [ ] 4.6 Visual verification
    - `npm run dev` → header carga sin errores
    - Familias: verde primario
    - Escuelas: teal (no azul)
    - Empresas: teal
    - Buttons: hover state funciona
    - _Requirements: 5.6_

- [ ] 5. Paso 7: Checkpoint Final - Verificación completa
  - [ ] 5.1 Type-check global
    - `npm run type-check` en toda la app → sin errores
    - _Requirements: 6.1_
  
  - [ ] 5.2 Lint global
    - `npm run lint` en toda la app → sin warnings
    - _Requirements: 6.2_
  
  - [ ] 5.3 Visual end-to-end
    - `npm run dev` → acceder a http://localhost:3000
    - Hero section: colores, tipografía, espaciado correctos
    - Header: segmento colors correctos
    - CTA buttons: hover/active states funciona
    - Animaciones: suave, sin lag
    - Responsive: mobile/tablet/desktop funcionan
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8_
  
  - [ ] 5.4 Documentación
    - Verificar que los imports en componentes están documentados
    - Verificar que design-system-v2.ts es identificado como single source of truth
    - _Requirements: 8.1, 8.2, 8.3, 8.4_

---

## Notes

- **Design System v2 ya existe**: No crear nuevos archivos, solo usar `@/lib/design-system-v2.ts`
- **Tailwind ya está parcialmente integrado**: Verificar, no reescribir completamente
- **Sin nuevas dependencias**: Usar solo tailwindcss, tailwindcss-animate que ya están instalados
- **Backward compatibility**: Mantener shadcn/ui vars en globals.css para compatibilidad
- **Incremental approach**: Completar un paso por vez, tipo-check después de cada paso
- **No breaking changes**: La apariencia visual debe ser idéntica antes/después

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3"] },
    { "id": 2, "tasks": ["2.4"] },
    { "id": 3, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5"] },
    { "id": 4, "tasks": ["3.6"] },
    { "id": 5, "tasks": ["3.7"] },
    { "id": 6, "tasks": ["4.1", "4.2", "4.3", "4.4"] },
    { "id": 7, "tasks": ["4.5"] },
    { "id": 8, "tasks": ["4.6"] },
    { "id": 9, "tasks": ["5.1", "5.2", "5.3", "5.4"] }
  ]
}
```

---

## Success Criteria (Paso 7)

✅ **DONE cuando**:
- [ ] `npm run type-check` → sin errores
- [ ] `npm run lint` → sin warnings
- [ ] Landing page visible en http://localhost:3000
- [ ] Hero section: colores + tipografía + espaciado correctos
- [ ] Header: segment colors correctos (familias=verde, escuelas=teal, empresas=teal)
- [ ] CTA buttons: estados hover/active funciona
- [ ] Animaciones: fade-in, slide-in suaves
- [ ] Responsive: mobile/desktop funcionan correctamente
- [ ] No console errors o warnings
- [ ] Todos los componentes importan de design-system-v2 consistentemente
