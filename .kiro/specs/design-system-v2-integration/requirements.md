# Requirements Document: Integración Design System v2 en Landing-Next (Pasos 3-6)

## Introduction

Esta especificación documenta los requisitos para completar la integración del Design System v2 en landing-next, consolidando todos los tokens de diseño (colores, tipografía, espaciado, animaciones) en una única fuente de verdad.

Los requisitos cubren:

1. **Paso 3**: Actualizar tailwind.config.ts con tokens completos de design-system-v2
2. **Paso 4**: Simplificar globals.css removiendo CSS vars deprecated e inyectando KEYFRAMES
3. **Paso 5**: Refactorizar HeroPremium.tsx para aplicar design tokens completamente
4. **Paso 6**: Refactorizar HeaderSegmentedTheme.tsx para aplicar design tokens completamente
5. **Paso 7**: Verificación final (type-check, lint, visual)

---

## Glossary

- **Design Token**: Variable reutilizable que define un aspecto visual (color, espaciado, tipografía, animación)
- **Design System v2**: Archivo `src/lib/design-system-v2.ts` que contiene todos los tokens como constantes y funciones
- **Tailwind Config**: Archivo `tailwind.config.ts` que extiende la configuración de Tailwind con colores, espaciados, etc.
- **Globals CSS**: Archivo `src/app/globals.css` que define estilos base, componentes y keyframes globales
- **Deprecated CSS Var**: Variable CSS antigua (--public-_, --color-_) que ya no se debe usar
- **COLORS**: Objeto constante en design-system-v2 con la paleta oficial de ByeBut
- **TYPOGRAPHY**: Objeto constante en design-system-v2 con escalas tipográficas (h1, h2, body, etc.)
- **SPACING**: Objeto constante en design-system-v2 con unidades de espaciado (xs, sm, md, lg, etc.)
- **ANIMATIONS**: Objeto constante en design-system-v2 con estilos de animación (fadeIn, slideInUp, etc.)
- **KEYFRAMES**: String constante en design-system-v2 que contiene definiciones CSS @keyframes
- **getButtonClasses()**: Función en design-system-v2 que retorna clases Tailwind combinadas para botones
- **Inline Styles**: Estilos CSS aplicados directamente en elementos React (style={{ ... }})
- **Component Layer**: Capa Tailwind @layer components para reutilizar estilos

---

## Requirements

### Requirement 1: Tailwind Configuration Verification

**User Story:** As a developer, I want to verify that tailwind.config.ts properly extends the theme with all Design System v2 tokens, so that Tailwind utilities use the official ByeBut color palette and spacing system.

#### Acceptance Criteria

1. WHEN the tailwind.config.ts file is reviewed, THE System SHALL contain color definitions for all COLORS constants from design-system-v2 (byebut-primary, byebut-accent, byebut-cta, byebut-luxury, byebut-dark, byebut-light-gray, byebut-text-primary, byebut-text-secondary, and all light variants)

2. WHEN the tailwind.config.ts file is reviewed, THE System SHALL contain spacing definitions for all SPACING units from design-system-v2 (xs: 4px, sm: 8px, md: 12px, lg: 16px, xl: 24px, 2xl: 32px, 3xl: 48px, 4xl: 64px)

3. WHEN the tailwind.config.ts file is reviewed, THE System SHALL contain keyframes and animations that match all ANIMATIONS from design-system-v2 (fade-in, fade-in-up, fade-in-down, scale-in, slide-in-left, slide-in-right, pulse-slow, float, glow, shine)

4. WHEN npm run type-check is executed, THE System SHALL compile without errors related to Tailwind configuration

5. WHERE color utilities are used in code, THE System SHALL resolve to hex color values from COLORS constant (not CSS var references)

---

### Requirement 2: Remove Deprecated CSS Variables from Global Styles

**User Story:** As a developer, I want to remove deprecated CSS variables (--public-_, --color-_) from globals.css, so that the codebase uses only Design System v2 tokens as the single source of truth.

#### Acceptance Criteria

1. WHEN globals.css is reviewed, THE System SHALL NOT contain :root variables for deprecated public styles (--public-shadow, --public-radius, --public-motion-*, etc.)

2. WHEN globals.css is reviewed, THE System SHALL NOT contain --color-* CSS variables

3. WHEN globals.css is reviewed, THE System SHALL maintain only necessary shadcn/ui backward-compatibility variables for components that depend on them

4. WHEN npm run lint is executed, THE System SHALL NOT produce warnings about unused CSS variables

5. WHEN the landing page is rendered, THE System SHALL apply all styles from Tailwind utilities and inline styles (not from deprecated :root vars)

---

### Requirement 3: Inject Design System Keyframes into Global CSS

**User Story:** As a developer, I want to inject all KEYFRAMES from design-system-v2.ts into globals.css, so that all components can use animation classes without duplication.

#### Acceptance Criteria

1. WHEN globals.css is reviewed, THE System SHALL contain all @keyframes definitions from KEYFRAMES constant in design-system-v2.ts (fadeIn, slideInUp, slideInDown, scaleIn, glowPulse, etc.)

2. WHEN globals.css is reviewed, THE System SHALL NOT contain duplicate @keyframes definitions (each animation defined exactly once)

3. WHEN a component uses className="animate-fade-in", THE System SHALL apply the fadeIn animation defined in KEYFRAMES

4. WHEN npm run build is executed, THE System SHALL include all keyframes in the final CSS bundle

5. WHILE the page is loading, animations defined in KEYFRAMES SHALL be available to all components without additional imports

---

### Requirement 4: Refactor HeroPremium Component with Design System Tokens

**User Story:** As a developer, I want to refactor HeroPremium.tsx to use all Design System v2 tokens (COLORS, TYPOGRAPHY, SPACING, ANIMATIONS), so that the component fully adopts the unified design language.

#### Acceptance Criteria

1. WHEN HeroPremium.tsx is reviewed, THE Component SHALL import all required tokens from design-system-v2 (COLORS, TYPOGRAPHY, SPACING, MOTION, ANIMATIONS, getButtonClasses)

2. WHEN the hero section background is rendered, THE Hero Section background SHALL use COLORS.dark (not inline hex #0f172a)

3. WHEN the hero headline (h1) is rendered, THE Headline fontSize, lineHeight, and fontWeight SHALL match TYPOGRAPHY.h1.desktop for desktop and TYPOGRAPHY.h1.mobile for mobile

4. WHEN the hero subtitle is rendered, THE Subtitle SHALL use TYPOGRAPHY['body-lg'] and COLORS.textSecondary

5. WHEN the primary CTA button is rendered, THE Button className SHALL include result from getButtonClasses('primary', true) for base, hover, active, and disabled states

6. WHEN margins and paddings are applied, THE Component SHALL use SPACING constants (SPACING.lg, SPACING.xl, etc.) instead of hardcoded pixel values

7. WHEN animations are applied, THE Component SHALL use ANIMATIONS or className="animate-fade-in" from design-system keyframes (not custom CSS)

8. WHEN npm run type-check is executed on HeroPremium.tsx, THE System SHALL compile without errors

9. WHEN the component renders, THE Visual result SHALL be identical to the current state (no breaking changes to layout or appearance)

---

### Requirement 5: Refactor HeaderSegmentedTheme Component with Design System Tokens

**User Story:** As a developer, I want to refactor HeaderSegmentedTheme.tsx to use Design System v2 tokens (COLORS, TYPOGRAPHY, getButtonClasses), so that segment colors are consistent and type-safe.

#### Acceptance Criteria

1. WHEN HeaderSegmentedTheme.tsx is reviewed, THE Component SHALL import COLORS and getButtonClasses from design-system-v2

2. WHEN segment colors are mapped (families, schools, enterprise), THE segmentColors object SHALL use COLORS.primary, COLORS.accent, COLORS.cta (not hardcoded hex values like #0284c7)

3. WHEN segment colors are applied to Header, THE Component SHALL use inline styles with COLORS constants for consistency

4. WHEN CTA buttons within Header are rendered, THE Buttons SHALL use getButtonClasses('primary', true) or getButtonClasses('secondary', true) based on context

5. WHEN text labels or titles are rendered, THE Component SHALL apply TYPOGRAPHY scales (h2, body, caption) as appropriate

6. WHEN npm run type-check is executed on HeaderSegmentedTheme.tsx, THE System SHALL compile without errors

7. WHEN the component renders for each segment (families, schools, enterprise), THE Visual result SHALL be consistent with current appearance (no breaking changes)

---

### Requirement 6: Verify Type Safety and Lint

**User Story:** As a developer, I want to run type checking and linting to verify that all refactoring is type-safe and follows code standards.

#### Acceptance Criteria

1. WHEN npm run type-check is executed, THE System SHALL complete successfully with zero TypeScript errors

2. WHEN npm run lint is executed, THE System SHALL complete successfully with zero ESLint warnings or errors

3. WHEN any component imports from design-system-v2, THE TypeScript compiler SHALL enforce correct type usage (ColorToken, TypographyScale, SpacingUnit, ButtonVariant types)

4. WHEN inline styles reference COLORS constants, THE Compiler SHALL NOT produce "string is not assignable to CSSProperties" errors

---

### Requirement 7: Visual Verification and Integration

**User Story:** As a developer, I want to render the landing page and visually verify that all Design System tokens are applied correctly, so that the user-facing experience is correct.

#### Acceptance Criteria

1. WHEN the landing page is rendered (npm run dev), THE Page SHALL load without console errors or warnings

2. WHEN the hero section is displayed, THE Section background color SHALL be #0f172a (COLORS.dark)

3. WHEN the hero headline is displayed, THE Headline color SHALL be white, font size large (56px+ desktop, 40px mobile), font weight bold

4. WHEN the primary CTA button is displayed, THE Button background color SHALL be #f97316 (COLORS.cta), text white, shadow visible

5. WHEN the primary CTA button is hovered, THE Button SHALL scale up slightly (translate-y -1), shadow increase, and cursor indicate interactivity

6. WHEN the header segments (Familias, Escuelas, Empresas) are displayed, THE Segment colors SHALL vary: families=green, schools=teal, enterprise=teal (consistent with segmentColors map)

7. WHEN animations are triggered (fade-in on load, slide-in on scroll), THE Animations SHALL run smoothly at 60fps without jank

8. WHEN the page is resized (mobile → desktop), THE Typography and spacing SHALL respond correctly to breakpoints (mobile: smaller fonts, less spacing; desktop: larger fonts, more spacing)

---

### Requirement 8: Update Design System Documentation

**User Story:** As a developer, I want to document which components use Design System v2 tokens, so that future developers know the status of refactoring.

#### Acceptance Criteria

1. THE System SHALL have documentation or comments indicating that design-system-v2.ts is the single source of truth for design tokens

2. WHEN HeroPremium.tsx is reviewed, THE Component imports statement SHALL clearly show which tokens are used (COLORS, TYPOGRAPHY, SPACING, ANIMATIONS, getButtonClasses)

3. WHEN HeaderSegmentedTheme.tsx is reviewed, THE Component imports statement SHALL clearly show which tokens are used (COLORS, getButtonClasses)

4. WHEN a new component is created in the future, THE Component SHALL follow the same import and usage pattern as HeroPremium and HeaderSegmentedTheme

---

## Summary

This specification ensures that Design System v2 integration is **complete, type-safe, and consistent** across landing-next:

1. **Centralized Tokens**: All design decisions (colors, typography, spacing, animations) come from single source of truth (design-system-v2.ts)
2. **Type Safety**: TypeScript enforces correct token usage (ColorToken, TypographyScale, SpacingUnit types)
3. **No Deprecated Code**: Remove :root CSS vars, use only Tailwind utilities and inline styles
4. **Component Consistency**: All refactored components follow same token-based pattern
5. **Visual Fidelity**: User-facing appearance unchanged, but implementation is cleaner and more maintainable
6. **Performance**: No new dependencies or performance regressions (inline styles + Tailwind is optimal for Next.js)
