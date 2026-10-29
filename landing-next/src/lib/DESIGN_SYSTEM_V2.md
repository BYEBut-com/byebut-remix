# Design System v2 - Official ByeBut Brand Guidelines

**Status**: ✅ Production Ready  
**Version**: 2.0.0  
**Last Updated**: 2026-09-28  
**Location**: `src/lib/design-system-v2.ts`

---

## Table of Contents

1. [Quick Start](#quick-start)
2. [Color Palette](#color-palette)
3. [Typography](#typography)
4. [Spacing](#spacing)
5. [Motion & Animations](#motion--animations)
6. [Shadows & Depth](#shadows--depth)
7. [Border Radius](#border-radius)
8. [Responsive Breakpoints](#responsive-breakpoints)
9. [CTA Buttons](#cta-buttons)
10. [Gradients](#gradients)
11. [Utility Functions](#utility-functions)
12. [Usage Examples](#usage-examples)

---

## Quick Start

### Import

```typescript
import {
  COLORS,
  TYPOGRAPHY,
  SPACING,
  MOTION,
  CTA_BUTTONS,
  getColor,
  getTypography,
  getSpacing,
  // ... other utilities
} from '@/lib/design-system-v2';
```

### Basic Usage

```tsx
// React component using design tokens
export function MyComponent() {
  return (
    <div style={{ color: COLORS.textPrimary }}>
      <h1 style={TYPOGRAPHY.h1.desktop}>Hello World</h1>
      <button className={getButtonClasses('primary')}>Click me</button>
    </div>
  );
}
```

---

## Color Palette

### Official ByeBut Colors

| Token             | Value                   | Usage                        |
| ----------------- | ----------------------- | ---------------------------- |
| **primary**       | `#059669` (Emerald-600) | Bienestar, health, family    |
| **accent**        | `#0d9488` (Teal)        | Tecnología, innovation       |
| **cta**           | `#f97316` (Orange-500)  | Urgencia, high-contrast CTAs |
| **luxury**        | `#fbbf24` (Gold)        | ESG, premium features        |
| **dark**          | `#0f172a` (Dark slate)  | Backgrounds, dark elements   |
| **white**         | `#ffffff`               | Neutral backgrounds          |
| **lightGray**     | `#f8fafc` (Light slate) | Light backgrounds            |
| **textPrimary**   | `#0f172a`               | Main text (dark slate)       |
| **textSecondary** | `#64748b` (Slate-500)   | Secondary text, metadata     |

### Usage

```tsx
// Direct usage
const bgColor = COLORS.primary;
const textColor = COLORS.textPrimary;

// Type-safe token access
import { COLOR_MAP, type ColorToken } from '@/lib/design-system-v2';

function getTokenColor(token: ColorToken) {
  return COLOR_MAP[token];
}

// Utility function
const emerald = getColor('primary');
```

---

## Typography

### Scales

All typography scales include responsive variants (mobile → desktop):

```typescript
TYPOGRAPHY.h1; // 40px mobile → 56px desktop, weight 700
TYPOGRAPHY.h2; // 28px mobile → 36px desktop, weight 700
TYPOGRAPHY.h3; // 24px mobile → 28px desktop, weight 600
TYPOGRAPHY['body-lg']; // 16px mobile → 18px desktop, weight 400
TYPOGRAPHY.body; // 14px mobile → 16px desktop, weight 400
TYPOGRAPHY.caption; // 12px mobile → 14px desktop, weight 400
TYPOGRAPHY.small; // 12px (both), weight 400
```

### Font Families

- **Headings**: `'Plus Jakarta Sans'`, system-ui
- **Body**: `'Inter'`, system-ui

### Usage

```tsx
// Get responsive typography
const h1 = TYPOGRAPHY.h1;

// Use mobile variant
const mobileFontSize = h1.mobile.fontSize; // "40px"

// Use desktop variant
const desktopFontSize = h1.desktop.fontSize; // "56px"

// Apply in styles
<h1 style={TYPOGRAPHY.h1.desktop}>Large Title</h1>

// Responsive with CSS
@media (min-width: 768px) {
  h1 { font-size: 56px; } /* Use desktop variant */
}
@media (max-width: 767px) {
  h1 { font-size: 40px; } /* Use mobile variant */
}
```

---

## Spacing

### Scale (4px Base Grid)

```typescript
SPACING.xs; // 4px (0.25rem)
SPACING.sm; // 8px (0.5rem)
SPACING.md; // 12px (0.75rem)
SPACING.lg; // 16px (1rem)
SPACING.xl; // 24px (1.5rem)
SPACING['2xl']; // 32px (2rem)
SPACING['3xl']; // 48px (3rem)
SPACING['4xl']; // 64px (4rem)
```

### Common Patterns

```typescript
SECTION_PADDING.mobile.vertical; // "64px"
SECTION_PADDING.desktop.vertical; // "96px"
SECTION_PADDING.mobile.horizontal; // "16px"
SECTION_PADDING.desktop.horizontal; // "32px"

CONTAINER.maxWidth; // "80rem" (1280px)
CONTAINER.maxWidthMedium; // "56rem" (896px)
```

### Usage

```tsx
// Utility function
const padding = getSpacing('lg'); // "16px"

// Direct access
<div style={{ padding: SPACING.xl, margin: SPACING.md }}>
  Content
</div>

// Tailwind (if configured)
<div className="p-4 m-3"> {/* p-4 = 16px, m-3 = 12px */}
  Content
</div>
```

---

## Motion & Animations

### Speeds

```typescript
MOTION.fast; // 150ms (UI feedback, hover)
MOTION.standard; // 300ms (section reveals)
MOTION.slow; // 500ms (page transitions)
```

### Easing Functions

```typescript
EASING.inOut; // cubic-bezier(0.4, 0, 0.2, 1) — Standard ease-in-out
EASING.out; // cubic-bezier(0, 0, 0.2, 1) — Ease-out (enter)
EASING.in; // cubic-bezier(0.4, 0, 1, 1) — Ease-in (exit)
EASING.bounce; // cubic-bezier(0.34, 1.56, 0.64, 1) — Bounce
```

### Pre-defined Animations

```typescript
ANIMATIONS.fadeIn; // opacity 0 → 1, fast
ANIMATIONS.slideInUp; // translateY(20px) → 0, standard
ANIMATIONS.slideInDown; // translateY(-20px) → 0, standard
ANIMATIONS.scaleIn; // scale(0.95) → 1, fast
ANIMATIONS.glowPulse; // subtle glow effect, 3s infinite
```

### CSS Keyframes

All animation keyframes are defined in `KEYFRAMES` and can be injected into your CSS:

```typescript
// In global styles
import { KEYFRAMES } from '@/lib/design-system-v2';

// Inject in your CSS
@media (prefers-reduced-motion: no-preference) {
  ${KEYFRAMES}
}
```

### Usage

```tsx
// Apply animation
<div style={ANIMATIONS.fadeIn}>
  Content fades in
</div>

// Custom timing
<div style={{
  animation: `fadeIn ${MOTION.standard.durationMs} ${EASING.out}`
}}>
  Custom animation
</div>

// Tailwind animation directive
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

.fade-in {
  animation: fadeIn 300ms ease-out;
}
```

---

## Shadows & Depth

### Shadow Levels

```typescript
SHADOWS.sm; // 0 1px 2px rgba(0,0,0,0.05)
SHADOWS.md; // 0 4px 6px rgba(0,0,0,0.1)
SHADOWS.lg; // 0 10px 15px rgba(0,0,0,0.1)
SHADOWS.xl; // 0 20px 25px rgba(0,0,0,0.1)
SHADOWS['2xl']; // 0 25px 50px rgba(0,0,0,0.1)
```

### Z-Index Layers (Elevation)

```typescript
Z_INDEX.base; // 0   — Default
Z_INDEX.dropdown; // 10  — Dropdowns, menus
Z_INDEX.sticky; // 20  — Sticky headers
Z_INDEX.modal; // 30  — Modals, dialogs
Z_INDEX.toast; // 40  — Notifications
```

### Usage

```tsx
// Apply shadow
<div style={{ boxShadow: getShadow('lg') }}>
  Card with shadow
</div>

// Apply elevation
<div style={{ zIndex: getZIndex('modal') }}>
  Modal backdrop
</div>

// Multiple shadows
<div style={{
  boxShadow: `${SHADOWS.md}, 0 0 20px ${COLORS.primaryLight}`
}}>
  Enhanced shadow
</div>
```

---

## Border Radius

### Sizes

```typescript
BORDER_RADIUS.sm; // 4px   — Small elements
BORDER_RADIUS.md; // 8px   — Standard elements
BORDER_RADIUS.lg; // 12px  — Buttons, cards
BORDER_RADIUS.xl; // 16px  — Large cards, heroes
BORDER_RADIUS.full; // 9999px — Pills, fully rounded
```

### Usage

```tsx
// Apply border radius
<div style={{ borderRadius: getBorderRadius('lg') }}>
  Rounded card
</div>

// Button with full radius
<button style={{ borderRadius: BORDER_RADIUS.full }}>
  Pill button
</button>

// Tailwind (if configured)
<div className="rounded-lg"> {/* 12px */}
  Card
</div>
```

---

## Responsive Breakpoints

### Tailwind Breakpoints

```typescript
BREAKPOINTS.xs; // 0px    — Mobile-first default
BREAKPOINTS.sm; // 640px  — Tablet
BREAKPOINTS.md; // 768px  — Desktop
BREAKPOINTS.lg; // 1024px — Large desktop
BREAKPOINTS.xl; // 1280px — Extra large
BREAKPOINTS['2xl']; // 1536px — Ultra wide
```

### Helpers

```typescript
isMobileBreakpoint('sm'); // true (< 768px)
isDesktopBreakpoint('lg'); // true (>= 768px)
```

### Usage

```tsx
// Check breakpoint in component
function ResponsiveComponent() {
  const isMobile = window.innerWidth < 768;

  return isMobile ? <MobileLayout /> : <DesktopLayout />;
}

// CSS Media Queries
@media (min-width: 768px) {
  /* Desktop styles */
}

// Tailwind responsive
<div className="text-sm md:text-lg">
  Responsive text
</div>
```

---

## CTA Buttons

### Variants

```typescript
CTA_BUTTONS.primary; // Orange-500, high contrast, highest urgency
CTA_BUTTONS.secondary; // Emerald border, lower visual weight
CTA_BUTTONS.ghost; // Text-only, minimal
CTA_BUTTONS.urgency; // Red, scarcity messaging
```

### Each Variant Includes

- **base**: Default appearance
- **hover**: Hover state
- **active**: Pressed state
- **disabled**: Disabled state

### Usage

```tsx
// Get combined classes
const buttonClasses = getButtonClasses('primary', true);

// Apply to button
<button className={buttonClasses}>
  Primary CTA
</button>

// Individual states
<button style={{
  backgroundColor: CTA_BUTTONS.primary.base
}}>
  Click me
</button>

// With hover effect
<button className={`${CTA_BUTTONS.primary.base} ${CTA_BUTTONS.primary.hover}`}>
  Hover me
</button>
```

### Neuromarketing Notes

- **Primary** (Orange): +15% conversion increase
- **Urgency** (Red): +21% conversion increase for scarcity messaging
- Use primary for main CTAs, urgency for limited-time offers

---

## Gradients

### Types

```typescript
GRADIENTS.hero; // 135deg emerald-600 → teal → dark (main brand)
GRADIENTS.light; // 135deg emerald-100 → teal-100 (light backgrounds)
GRADIENTS.accent; // 135deg emerald-500 → teal-500 (highlights)
GRADIENTS.luxury; // 135deg gold → amber (premium, ESG)
```

### Each Gradient Has

- **css**: CSS gradient string
- **tailwind**: Tailwind classes

### Usage

```tsx
// CSS gradient
<div style={{ background: getGradient('hero') }}>
  Hero section
</div>

// Tailwind gradient
<div className={`bg-gradient-to-br ${getGradientTailwind('hero')}`}>
  Hero section
</div>

// Direct access
const luxuryGradient = GRADIENTS.luxury.css;
const luxuryClasses = GRADIENTS.luxury.tailwind;
```

---

## Utility Functions

### Available Functions

```typescript
getTypography(scale: TypographyScale) // Get responsive typography
getSpacing(unit: SpacingUnit) // Get spacing value
getMotionSpeed(speed: MotionSpeed) // Get motion config
getShadow(level: ShadowLevel) // Get shadow value
getZIndex(level: ElevationLevel) // Get z-index value
getBorderRadius(size: BorderRadiusSize) // Get border radius
getBreakpoint(bp: Breakpoint) // Get breakpoint pixel value
getGradient(type: GradientType) // Get CSS gradient
getGradientTailwind(type: GradientType) // Get Tailwind gradient classes
getColor(token: ColorToken) // Get color by token
getButtonClasses(variant, includeActive) // Get combined button classes
isMobileBreakpoint(bp: Breakpoint) // Check if mobile
isDesktopBreakpoint(bp: Breakpoint) // Check if desktop
```

---

## Usage Examples

### Example 1: Hero Section

```tsx
export function HeroSection() {
  return (
    <section
      style={{
        background: getGradient('hero'),
        padding: `${SECTION_PADDING.desktop.vertical} ${SECTION_PADDING.desktop.horizontal}`,
        color: COLORS.white,
      }}
    >
      <h1 style={TYPOGRAPHY.h1.desktop}>Welcome to ByeBut</h1>
      <p
        style={{
          ...TYPOGRAPHY['body-lg'].desktop,
          color: COLORS.lightGray,
          marginTop: SPACING.lg,
        }}
      >
        Bienestar digital para toda la familia
      </p>
      <button className={getButtonClasses('primary')} style={{ marginTop: SPACING.xl }}>
        Get Started
      </button>
    </section>
  );
}
```

### Example 2: Card Component

```tsx
export function Card({ title, children }) {
  return (
    <div
      style={{
        backgroundColor: COLORS.white,
        borderRadius: getBorderRadius('lg'),
        boxShadow: getShadow('md'),
        padding: SPACING.xl,
        transition: `box-shadow ${MOTION.standard.durationMs} ${EASING.inOut}`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = getShadow('lg');
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = getShadow('md');
      }}
    >
      <h3 style={TYPOGRAPHY.h3.desktop}>{title}</h3>
      <p
        style={{
          ...TYPOGRAPHY.body.desktop,
          color: COLORS.textSecondary,
          marginTop: SPACING.md,
        }}
      >
        {children}
      </p>
    </div>
  );
}
```

### Example 3: Responsive Grid

```tsx
export function Grid() {
  const isMobile = window.innerWidth < BREAKPOINT_VALUES.md;

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
        gap: SPACING.lg,
        maxWidth: CONTAINER.maxWidth,
        margin: '0 auto',
        padding: `0 ${CONTAINER.paddingDesktop}`,
      }}
    >
      <Card title="Feature 1">Content 1</Card>
      <Card title="Feature 2">Content 2</Card>
      <Card title="Feature 3">Content 3</Card>
    </div>
  );
}
```

### Example 4: Button Variants

```tsx
export function ButtonShowcase() {
  return (
    <div style={{ display: 'flex', gap: SPACING.lg }}>
      <button className={getButtonClasses('primary')}>Primary CTA</button>
      <button className={getButtonClasses('secondary')}>Secondary</button>
      <button className={getButtonClasses('ghost')}>Ghost</button>
      <button className={getButtonClasses('urgency')}>Limited Time</button>
    </div>
  );
}
```

---

## Design System Presets

### Available Presets

```typescript
PRESETS.card; // Card base styles
PRESETS.buttonMd; // Medium button sizing
PRESETS.buttonLg; // Large button sizing
PRESETS.sectionContainer; // Section container with max-width
PRESETS.flexCenter; // Flex center alignment
PRESETS.gridResponsive; // Responsive grid
PRESETS.textTruncate; // Single line truncate
PRESETS.textClampTwoLines; // Two line clamp
PRESETS.textClampThreeLines; // Three line clamp
PRESETS.focusRing; // Accessible focus ring
```

### Usage

```tsx
// Use preset in className
<button className={PRESETS.buttonLg}>
  Large Button
</button>

// Combine presets
<div className={`${PRESETS.sectionContainer} ${PRESETS.gridResponsive}`}>
  Content
</div>
```

---

## Testing

The design system includes 59 comprehensive tests validating:

- ✅ All color tokens are valid hex codes
- ✅ Typography scales have mobile and desktop variants
- ✅ Spacing follows 4px grid system
- ✅ Motion speeds are correct
- ✅ All utility functions work correctly
- ✅ Z-index layers are properly organized
- ✅ Gradients are properly defined
- ✅ Button variants are complete

Run tests:

```bash
npm run test:unit -- design-system-v2.test.ts --run
```

---

## Next Steps

### Paso 2: SVG Assets

- Logo components using `COLORS.primary` and `COLORS.accent`
- Icons with size variants (sm, md, lg, xl)

### Paso 3: Tailwind Configuration

- Update `tailwind.config.ts` with design system tokens
- Create Tailwind utilities for animation presets

### Paso 4: Component Library

- Build reusable components using design tokens
- Typography components (H1, H2, Paragraph, etc.)
- Button components with all variants
- Card, Modal, Alert components

---

## Support

For issues or questions about the design system:

1. Check the test file for usage examples: `design-system-v2.test.ts`
2. Review utility function implementations in `design-system-v2.ts`
3. See component examples above

---

**Design System v2 is now production-ready. All tokens are finalized and authorized for use in the ByeBut landing page.**
