# Design Document: Integración Design System v2 en Landing-Next (Pasos 3-6)

## Overview

Completar la integración del Design System v2 en landing-next refactorizando:
1. **Paso 3**: Tailwind config (ya integrado con COLORS, agregar TYPOGRAPHY, SPACING, ANIMATIONS)
2. **Paso 4**: globals.css (remover CSS vars deprecated, inyectar KEYFRAMES de design-system-v2)
3. **Paso 5**: HeroPremium.tsx (aplicar tokens de design-system: COLORS, TYPOGRAPHY, SPACING, ANIMATIONS)
4. **Paso 6**: HeaderSegmentedTheme.tsx (aplicar COLORS, TYPOGRAPHY, getButtonClasses())
5. **Paso 7**: Verificación final (type-check, lint, visual check)

Este documento es **PRODUCTION READY** porque:
- Tailwind ya está integrado con COLORS
- design-system-v2.ts ya define todos los tokens (TYPOGRAPHY, SPACING, ANIMATIONS, KEYFRAMES, CTA_BUTTONS, GRADIENTS)
- Componentes ya usan design-system v2 pero no totalmente
- No requiere decisiones arquitectónicas nuevas

---

## Architecture

```
landing-next/
├── src/
│   ├── app/
│   │   └── globals.css          ← PASO 4: Inyectar KEYFRAMES, remover vars deprecated
│   ├── lib/
│   │   └── design-system-v2.ts  ← Single source of truth (COLORES, TIPOGRAFÍA, ESPACIADO, ANIMACIONES)
│   └── components/
│       └── sections/
│           ├── HeroPremium.tsx              ← PASO 5: Aplicar tokens de design-system
│           └── HeaderSegmentedTheme.tsx     ← PASO 6: Aplicar tokens y getButtonClasses()
├── tailwind.config.ts           ← PASO 3: Ya parcialmente integrado, completar
├── postcss.config.mjs           ← Configuración Tailwind (no cambia)
└── tsconfig.json                ← Configuración TypeScript (no cambia)
```

### Data Flow: Design Tokens → Tailwind → Components

```
design-system-v2.ts
├─ COLORS (official palette)
├─ TYPOGRAPHY (scales: h1, h2, h3, body-lg, body, caption, small)
├─ SPACING (xs: 4px, sm: 8px, md: 12px, lg: 16px, xl: 24px, 2xl: 32px, 3xl: 48px, 4xl: 64px)
├─ ANIMATIONS (fadeIn, slideInUp, slideInDown, scaleIn, glowPulse)
├─ KEYFRAMES (CSS keyframes string for globals.css)
├─ CTA_BUTTONS (getButtonClasses function)
└─ GRADIENTS (hero, light, accent, luxury)
         ↓
tailwind.config.ts (extend theme)
├─ colors: byebut-primary, byebut-accent, byebut-cta, byebut-luxury, byebut-dark, byebut-text-*
├─ spacing: xs, sm, md, lg, xl, 2xl, 3xl, 4xl
├─ keyframes: accordion-down, accordion-up, fade-in, fade-in-up, fade-in-down, scale-in, slide-in-left, slide-in-right, pulse-slow, float, glow, shine
└─ animations: accordion-down, accordion-up, fade-in, fade-in-up, fade-in-down, scale-in, slide-in-left, slide-in-right, pulse-slow, float, glow, shine
         ↓
Components (React)
├─ HeroPremium.tsx: style={{ background: COLORS.dark, color: COLORS.primary, ... }}
├─ HeaderSegmentedTheme.tsx: segmentColors map usando COLORS
└─ Global styles: globals.css inyecta KEYFRAMES + Tailwind utilities
```

---

## Components and Interfaces

### Component 1: Design System v2 Token Interface

**File**: `src/lib/design-system-v2.ts`

**Type System**:
```typescript
// Color tokens
export type ColorToken = 'primary' | 'accent' | 'cta' | 'luxury' | 'dark' | 'white' | 'light-gray' | 'text-primary' | 'text-secondary'

// Typography scales
export type TypographyScale = 'h1' | 'h2' | 'h3' | 'body-lg' | 'body' | 'caption' | 'small'

// Spacing units (4px base grid)
export type SpacingUnit = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl'

// Motion speeds
export type MotionSpeed = 'fast' | 'standard' | 'slow'

// Button variants
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'urgency'

// Gradients
export type GradientType = 'hero' | 'light' | 'accent' | 'luxury'
```

**Key Exports**:
```typescript
// Constant objects (single source of truth)
export const COLORS: Record<ColorToken, string>
export const TYPOGRAPHY: Record<TypographyScale, ResponsiveTypography>
export const SPACING: Record<SpacingUnit, string>
export const MOTION: Record<MotionSpeed, { duration, durationMs }>
export const ANIMATIONS: Record<AnimationName, CSSProperties>
export const SHADOWS: Record<ShadowLevel, string>
export const Z_INDEX: Record<ElevationLevel, number>
export const BORDER_RADIUS: Record<BorderRadiusSize, string>
export const CTA_BUTTONS: Record<ButtonVariant, ButtonStyle>
export const GRADIENTS: Record<GradientType, { css, tailwind }>
export const KEYFRAMES: string  // CSS keyframes para inyectar en globals.css

// Utility functions
export function getButtonClasses(variant: ButtonVariant, includeActive?: boolean): string
export function getColor(token: ColorToken): string
export function getSpacing(unit: SpacingUnit): string
export function getTypography(scale: TypographyScale): ResponsiveTypography
// ... más funciones de utilidad
```

**Status**: ✅ PRODUCTION READY (no cambios requeridos)

---

### Component 2: Tailwind Configuration

**File**: `tailwind.config.ts`

**Current State** (PASO 3 - Partial):
- ✅ COLORS extendidos en theme.extend.colors
- ✅ SPACING extendido en theme.extend.spacing
- ✅ KEYFRAMES y ANIMATIONS ya incluidos

**Required Changes**:
```typescript
// Asegurar que TYPOGRAPHY esté completamente integrado (ya lo está en design-system-v2)
// Verificar que KEYFRAMES de design-system-v2 estén en tailwind.config.ts
// Validar que los breakpoints sean correctos (xs: 0px, sm: 640px, md: 768px, lg: 1024px, xl: 1280px, 2xl: 1536px)
```

**Status**: ✅ CASI COMPLETO (verificar, no hay cambios críticos)

---

### Component 3: Global Styles

**File**: `src/app/globals.css`

**Current State** (PASO 4 - ANTES):
- ❌ CSS vars deprecated (:root --public-*, --color-*)
- ❌ Keyframes duplicados (pueden refactorizarse)
- ✅ Tailwind imports presentes

**Required Changes**:
```css
/* REMOVER: */
/* - :root variables deprecated (--public-shadow, --public-radius, --public-motion-*) */
/* - Keyrames que se encuentren en design-system-v2.KEYFRAMES */

/* AGREGAR: */
/* - Inyectar KEYFRAMES de design-system-v2.ts directamente */
/* - Mantener: Tailwind imports, font imports, base styles (html, body, h1-h6, ::selection, focus-visible) */
/* - Mantener: Component layer classes (.public-page, .premium-link, .premium-control, .card-premium) */
```

**Status**: ⏳ PENDIENTE (refactorización necesaria)

---

### Component 4: HeroPremium.tsx

**File**: `src/components/sections/HeroPremium.tsx`

**Current State** (PASO 5 - ANTES):
- ✅ Ya usa COLORS, TYPOGRAPHY, SPACING, MOTION, getButtonClasses()
- ⚠️ Algunos estilos inline todavía pueden optimizarse

**Required Changes**:
```typescript
// Ya está principalmente refactorizado
// Verificar que:
// 1. Todos los COLORS están importados y usados correctamente
// 2. TYPOGRAPHY se aplica en h1, p tags (fontSize, lineHeight, fontWeight)
// 3. SPACING se aplica en mb-*, px-*, py-* margins/paddings
// 4. ANIMATIONS se aplican en animate-fade-in, etc.
// 5. getButtonClasses() se usa para CTA buttons

// Ejemplo de estado actual:
import { COLORS, TYPOGRAPHY, SPACING, MOTION, getButtonClasses } from '@/lib/design-system-v2'

// Componente usaa: style={{ background: COLORS.dark, color: COLORS.primary, ... }}
```

**Status**: ✅ CASI COMPLETO (verificar, no hay refactorización mayor necesaria)

---

### Component 5: HeaderSegmentedTheme.tsx

**File**: `src/components/sections/HeaderSegmentedTheme.tsx`

**Current State** (PASO 6 - ANTES):
- ✅ Ya usa COLORS del design-system
- ⚠️ Los colores por segmento (schools: blue, enterprise: teal) pueden refactorizarse

**Required Changes**:
```typescript
// Aplicar design-system completamente:
// 1. Usar COLORS.primary, COLORS.accent, COLORS.cta consistentemente
// 2. Aplicar TYPOGRAPHY en labels, titles
// 3. Usar getButtonClasses() para CTA buttons
// 4. Aplicar SPACING en paddings/margins

// Map de segmentos mejorado:
const segmentColors = {
  families: {
    primary: COLORS.primary,       // Emerald-600
    secondary: COLORS.accent,      // Teal
    cta: COLORS.cta,               // Orange-500
  },
  schools: {
    primary: COLORS.accent,        // Teal (más corporativo que azul)
    secondary: COLORS.primary,     // Emerald
    cta: COLORS.cta,               // Orange-500
  },
  enterprise: {
    primary: COLORS.accent,        // Teal (corporativo)
    secondary: COLORS.primary,     // Emerald
    cta: COLORS.cta,               // Orange-500
  },
};
```

**Status**: ⏳ PENDIENTE (refactorización necesaria)

---

## Data Models

### Design Token Structure

```typescript
interface TypographyStyle extends CSSProperties {
  fontSize: string
  lineHeight: number | string
  fontWeight: number
  letterSpacing?: string
}

interface ResponsiveTypography {
  mobile: TypographyStyle
  desktop: TypographyStyle
}

interface ButtonStyle {
  base: string          // Tailwind classes
  hover: string         // Hover state
  active: string        // Active/pressed state
  disabled: string      // Disabled state
}
```

### Spacing Grid

```
xs:   4px  (0.25rem)
sm:   8px  (0.5rem)
md:   12px (0.75rem)
lg:   16px (1rem)
xl:   24px (1.5rem)
2xl:  32px (2rem)
3xl:  48px (3rem)
4xl:  64px (4rem)
```

### Color Palette (Official ByeBut)

```
Primary:       #059669 (Emerald-600)   → Bienestar
Accent:        #0d9488 (Teal)         → Tecnología
CTA:           #f97316 (Orange-500)   → Urgencia
Luxury:        #fbbf24 (Gold)         → ESG
Dark:          #0f172a (Dark slate)   → Fondos
Light Gray:    #f8fafc (Light slate)  → Light backgrounds
Text Primary:  #0f172a (Dark slate)   → Primary text
Text Secondary:#64748b (Slate-500)    → Secondary text
```

---

## Correctness Properties

Property-based testing applies to:
1. **Tailwind Color Integration**: For any ColorToken, getColor(token) matches COLORS constant
2. **Typography Responsive**: For any TypographyScale, desktop fontSize >= mobile fontSize
3. **Spacing Grid**: For any SpacingUnit, spacing increments consistently (4px base)
4. **Button Classes**: For any ButtonVariant, getButtonClasses() includes base + hover + active + disabled classes
5. **Gradient Consistency**: For any GradientType, gradient.css equals gradient.tailwind interpretation

---

## Error Handling

### Error Scenario 1: Missing Color Token

**Condition**: Component requests non-existent ColorToken
**Response**: TypeScript compilation error (type safety enforced)
**Recovery**: Add token to COLORS constant in design-system-v2.ts

### Error Scenario 2: Tailwind Class Not Found

**Condition**: tailwind.config.ts missing color/spacing extension
**Response**: CSS class not applied, element renders without style
**Recovery**: Verify theme.extend.colors and theme.extend.spacing in tailwind.config.ts

### Error Scenario 3: CSS Vars Conflict

**Condition**: globals.css contains deprecated :root --public-* vars conflicting with Tailwind
**Response**: CSS specificity issues, styles not applied predictably
**Recovery**: Remove deprecated vars from globals.css, use only Tailwind utilities

### Error Scenario 4: Animation Not Defined

**Condition**: Component uses @keyframes that don't exist in tailwind.config.ts
**Response**: Animation doesn't run, element appears static
**Recovery**: Verify @keyframes in tailwind.config.ts matches ANIMATIONS from design-system-v2

---

## Testing Strategy

### Unit Testing Approach

Test each component after refactoring:
```bash
# HeroPremium.tsx
npm test -- src/components/sections/HeroPremium.tsx

# HeaderSegmentedTheme.tsx
npm test -- src/components/sections/HeaderSegmentedTheme.tsx
```

**Test Cases**:
1. ✅ Component renders without errors
2. ✅ All COLORS are applied (background, text, borders)
3. ✅ All SPACING values are applied (margins, paddings)
4. ✅ TYPOGRAPHY scales are applied correctly
5. ✅ CTA buttons have correct classes from getButtonClasses()
6. ✅ Animations are triggered on mount

### Integration Testing Approach

Test the complete landing page:
```bash
# Type check
npm run type-check

# Lint
npm run lint

# Visual verification
npm run dev
# Visit http://localhost:3000 in browser
# Check: colors, spacing, animations, button states
```

### Property-Based Testing Approach

Not applicable for UI components (use snapshot tests for visual regression instead).

---

## Performance Considerations

1. **CSS Bundle Size**: Removing deprecated CSS vars from globals.css will slightly reduce bundle
2. **Tailwind Purgation**: Ensure unused Tailwind classes are removed in production build
3. **Inline Styles**: Components use inline styles for dynamic colors (design-system tokens); minimal performance impact
4. **Animation Performance**: All animations use CSS (not JavaScript), GPU-accelerated, no performance concerns

---

## Security Considerations

1. **No Injection Risk**: All colors and spacing are constants, no user input
2. **CSS Variables**: Removed deprecated --public-* vars to eliminate potential CSS injection vectors
3. **Type Safety**: TypeScript enforces type-safe design token access

---

## Dependencies

### External Dependencies
- **next**: ^14.0.0 (Next.js 14+, App Router)
- **tailwindcss**: Latest (CSS utility framework)
- **tailwindcss-animate**: Latest (animation plugin)
- **lucide-react**: Latest (icons library)

### Internal Dependencies
- `@/lib/design-system-v2.ts`: Single source of truth for design tokens
- `@/components/brand/brand/Logo`: Used in HeroPremium badge
- `@/components/sections/Header`: Used in HeaderSegmentedTheme wrapper

### No New Dependencies Required
All refactoring uses existing dependencies and design-system-v2 library.

---

## Summary

**Design System v2 Integration** is a **maintenance and consolidation task**:
- ✅ Design system already created (design-system-v2.ts)
- ✅ Tailwind already partially integrated
- ⏳ Remaining work: Remove deprecated CSS vars, complete component refactoring, verify everything works

**Key Decisions**:
1. Keep inline styles for dynamic colors (performance acceptable for landing page)
2. Use TypeScript type system for design token safety
3. Maintain Tailwind utilities for responsive classes and hover states
4. Single source of truth: design-system-v2.ts (all colors, typography, spacing, animations)

**Success Criteria**:
- `npm run type-check` passes with zero errors
- `npm run lint` passes with zero warnings
- Visual check: Landing page renders correctly with all colors, spacing, animations
- All components use design-system-v2 tokens consistently
