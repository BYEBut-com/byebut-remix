# ByeBut UI Components Library

Comprehensive UI component library created in **Phase 4: Visual Polish & Micro-interactions**.

## 📚 Table of Contents

1. [Installation](#installation)
2. [Loading Components](#loading-components)
3. [Interactive Components](#interactive-components)
4. [Animation Components](#animation-components)
5. [Illustrations](#illustrations)
6. [Hooks](#hooks)
7. [CSS Classes](#css-classes)

---

## Installation

Import components from the central index:

```typescript
import {
  Spinner,
  Skeleton,
  ProgressBar,
  RippleButton,
  ScrollAnimatedSection,
  ErrorIllustration,
} from '@/components/ui';
```

Ensure `micro-interactions.css` is imported in `globals.css`:

```css
@import '../styles/micro-interactions.css';
```

---

## Loading Components

### Spinner

Branded loading spinner with 4 sizes.

```typescript
import { Spinner, FullPageSpinner } from '@/components/ui';

// Basic usage
<Spinner size="md" label="Loading..." />

// Sizes: 'sm' | 'md' | 'lg' | 'xl'
<Spinner size="sm" />   // 16px
<Spinner size="md" />   // 32px (default)
<Spinner size="lg" />   // 48px
<Spinner size="xl" />   // 64px

// Full page overlay
<FullPageSpinner label="Processing your request..." />
```

**Props**:

- `size?: 'sm' | 'md' | 'lg' | 'xl'` - Spinner size
- `label?: string` - Optional loading message
- `className?: string` - Additional CSS classes

---

### Skeleton

Placeholder loading states with pulse animation.

```typescript
import {
  Skeleton,
  SkeletonCard,
  SkeletonText,
  SkeletonAvatar,
  SkeletonTable
} from '@/components/ui';

// Basic skeleton
<Skeleton className="h-4 w-3/4" />
<Skeleton circle width={40} height={40} />

// Pre-configured variants
<SkeletonCard />          // Card layout
<SkeletonText lines={5} />  // Multiple text lines
<SkeletonAvatar size={60} /> // Circular avatar
<SkeletonTable rows={5} cols={4} /> // Table layout
```

**Props**:

- `className?: string` - Tailwind classes for size/shape
- `width?: string | number` - Explicit width
- `height?: string | number` - Explicit height
- `circle?: boolean` - Circular shape

---

### ProgressBar

Linear and circular progress indicators.

```typescript
import { ProgressBar, CircularProgress } from '@/components/ui';

// Linear progress bar
<ProgressBar
  progress={75}
  showLabel={true}
  animated={true}
  color="success"
  size="md"
/>

// Circular progress
<CircularProgress
  progress={60}
  size={120}
  strokeWidth={8}
  showLabel={true}
/>
```

**ProgressBar Props**:

- `progress: number` - Progress value (0-100)
- `showLabel?: boolean` - Display percentage
- `size?: 'sm' | 'md' | 'lg'` - Bar height
- `color?: 'accent' | 'success' | 'warning' | 'error'` - Theme color
- `animated?: boolean` - Stripe animation

**CircularProgress Props**:

- `progress: number` - Progress value (0-100)
- `size?: number` - Diameter in pixels (default: 120)
- `strokeWidth?: number` - Circle stroke width (default: 8)
- `showLabel?: boolean` - Display percentage in center

---

## Interactive Components

### RippleButton

Button with Material Design ripple effect.

```typescript
import { RippleButton } from '@/components/ui';

<RippleButton
  onClick={handleClick}
  rippleColor="rgba(255, 255, 255, 0.6)"
  rippleDuration={600}
  className="px-6 py-3 bg-accent text-white rounded-lg"
>
  Click Me!
</RippleButton>
```

**Props**:

- `rippleColor?: string` - CSS color for ripple (default: white)
- `rippleDuration?: number` - Animation duration in ms (default: 600)
- All standard button props (`onClick`, `disabled`, etc.)

---

## Animation Components

### ScrollAnimatedSection

Wrapper that triggers animations on scroll into view.

```typescript
import { ScrollAnimatedSection, StaggeredList } from '@/components/ui';

// Single element animation
<ScrollAnimatedSection
  animation="fade-in-up"
  threshold={0.1}
  delay={200}
>
  <h2>This fades in and slides up</h2>
</ScrollAnimatedSection>

// Available animations
- 'fade-in'
- 'fade-in-up'
- 'slide-in-left'
- 'slide-in-right'
- 'scale-in'

// Staggered list (children animate sequentially)
<StaggeredList staggerDelay={100}>
  <div>Item 1</div>
  <div>Item 2</div>
  <div>Item 3</div>
</StaggeredList>
```

**Props**:

- `animation?: 'fade-in' | 'fade-in-up' | 'slide-in-left' | 'slide-in-right' | 'scale-in'`
- `threshold?: number` - Visibility threshold (0-1, default: 0.1)
- `delay?: number` - Animation delay in ms
- `className?: string`

---

## Illustrations

### ErrorIllustration

Custom SVG illustrations for various states.

```typescript
import { ErrorIllustration } from '@/components/ui';

<ErrorIllustration
  type="404"
  width={400}
  height={300}
  className="mx-auto"
/>
```

**Available Types**:

- `'404'` - Page not found with magnifying glass
- `'500'` - Server error with smoke animation
- `'no-connection'` - Disconnected cable/WiFi
- `'empty'` - Empty state with open box
- `'success'` - Success checkmark with celebration

**Props**:

- `type: '404' | '500' | 'no-connection' | 'empty' | 'success'`
- `width?: number` - Width in pixels (default: 400)
- `height?: number` - Height in pixels (default: 300)
- `className?: string`

All illustrations:

- ✅ Animated for visual appeal
- ✅ Dark/light theme compatible
- ✅ Use CSS custom properties
- ✅ Located in `public/illustrations/`

---

## Hooks

### useScrollAnimation

Detect when an element enters the viewport.

```typescript
import { useScrollAnimation } from '@/hooks/useScrollAnimation';

function MyComponent() {
  const { ref, isVisible, hasBeenVisible } = useScrollAnimation({
    threshold: 0.1,
    rootMargin: '0px',
    triggerOnce: true
  });

  return (
    <div
      ref={ref}
      className={isVisible ? 'animate-in' : 'opacity-0'}
    >
      Content animates when scrolled into view
    </div>
  );
}
```

**Options**:

- `threshold?: number` - Visibility percentage (0-1, default: 0.1)
- `rootMargin?: string` - Margin around viewport (default: '0px')
- `triggerOnce?: boolean` - Only trigger once (default: true)

**Returns**:

- `ref: RefObject<T>` - Attach to element
- `isVisible: boolean` - Current visibility state
- `hasBeenVisible: boolean` - Has ever been visible

---

### useScrollProgress

Track page scroll progress.

```typescript
import { useScrollProgress } from '@/hooks/useScrollAnimation';

function ScrollIndicator() {
  const progress = useScrollProgress(); // 0-100

  return (
    <div className="fixed top-0 left-0 right-0 z-50">
      <ProgressBar progress={progress} size="sm" />
    </div>
  );
}
```

---

### useIntersectionObserver

Low-level Intersection Observer hook.

```typescript
import { useIntersectionObserver } from '@/hooks/useScrollAnimation';

function MyComponent() {
  const ref = useRef<HTMLDivElement>(null);
  const isIntersecting = useIntersectionObserver(ref, {
    threshold: 0.5
  });

  return (
    <div ref={ref}>
      {isIntersecting ? 'Visible' : 'Hidden'}
    </div>
  );
}
```

---

## CSS Classes

Apply micro-interaction classes from `micro-interactions.css`.

### Button Interactions

```html
<button class="btn hover-lift focus-outline">Lifts on hover</button>

<button class="btn-pulse">Pulsing animation</button>
```

**Available Classes**:

- `.btn` - Base button with hover/active effects
- `.hover-lift` - Translates up on hover
- `.hover-grow` - Scales up on hover
- `.hover-brightness` - Increases brightness
- `.btn-pulse` - Continuous pulse animation

---

### Input Focus Effects

```html
<input class="input input-glow" />
```

**Available Classes**:

- `.input` - Base input with focus border
- `.input-glow` - Enhanced glow effect on focus
- `.focus-outline` - Accessible outline for keyboard nav

---

### Card Interactions

```html
<div class="card-hover">Lifts and shadows on hover</div>

<div class="card-tilt">3D tilt effect on hover</div>
```

---

### Scroll Animation Classes

Use with Intersection Observer or `ScrollAnimatedSection`.

```html
<div class="scroll-fade-in-up is-visible">Fades in and slides up</div>

<div class="scroll-scale-in is-visible">Scales in</div>
```

**Available Classes** (prefijo `scroll-` para no colisionar con tailwindcss-animate):

- `.scroll-fade-in` + `.is-visible`
- `.scroll-fade-in-up` + `.is-visible`
- `.scroll-slide-in-left` + `.is-visible`
- `.scroll-slide-in-right` + `.is-visible`
- `.scroll-scale-in` + `.is-visible`

---

### Stagger Animation

Children animate sequentially with delays.

```html
<div>
  <div class="stagger-item">Item 1</div>
  <div class="stagger-item">Item 2</div>
  <div class="stagger-item">Item 3</div>
</div>
```

Delays: nth-child(1) = 0.1s, nth-child(2) = 0.2s, etc.

---

## Accessibility

All components follow WCAG 2.1 AAA standards:

✅ **Reduced Motion**: All animations disabled with `prefers-reduced-motion`

```css
@media (prefers-reduced-motion: reduce) {
  * {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

✅ **Keyboard Navigation**: Focus-visible outlines on all interactive elements

✅ **Screen Readers**: Proper ARIA attributes (`role="status"`, `aria-label`)

✅ **Color Contrast**: All text meets WCAG AAA (7:1 ratio)

---

## Performance

✅ **Intersection Observer**: Used for scroll detection (no scroll listeners)

✅ **CSS Animations**: Hardware-accelerated transforms

✅ **Tree Shaking**: Import only what you use

✅ **No Layout Thrashing**: `will-change` hints for animations

✅ **Proper Cleanup**: All React hooks clean up on unmount

---

## Browser Support

- ✅ Chrome (latest)
- ✅ Firefox (latest)
- ✅ Safari (latest)
- ✅ Edge (latest)
- ✅ Mobile browsers (iOS Safari, Chrome Mobile)

Intersection Observer support: 95%+ (no polyfill needed)

---

## Examples

Visit the live showcase page: `/components-showcase`

Or check the implementation:
`landing-next/src/app/components-showcase/page.tsx`

---

## Dark Mode

All components automatically adapt to dark mode:

```typescript
// Illustrations use currentColor and CSS vars
<ErrorIllustration type="404" />  // Works in light & dark

// Skeletons adjust background
<Skeleton />  // Gray 200 in light, Gray 700 in dark

// Progress bars maintain theme
<ProgressBar progress={75} color="accent" />
```

---

## TypeScript

All components are fully typed with exported interfaces:

```typescript
import type { SpinnerSize, IllustrationType } from '@/components/ui';
```

---

## Contributing

When adding new components:

1. Create component in `src/components/ui/`
2. Add JSDoc documentation
3. Export from `src/components/ui/index.ts`
4. Add to showcase page
5. Update this README

---

## License

Part of ByeBut Platform - Proprietary

---

**Last Updated**: Phase 4 - 2024-11-08
