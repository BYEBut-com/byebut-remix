# Animation Performance Guide

> **Generated**: 2026-11-08 | **Phase 2**: Storybook + Auto-Generator + Dedup

## Overview

This guide covers best practices for performant animations in ByeBut. Smooth animations are critical for user experience, but poorly implemented animations can cause jank and hurt performance.

## Core Principles

### 1. Use GPU-Accelerated Properties

**Prefer**:

- `transform` (translate, scale, rotate)
- `opacity`

**Avoid**:

- `width`, `height`
- `top`, `left`, `right`, `bottom`
- `margin`, `padding`

```tsx
// Good - uses transform
<div className="transition-transform hover:scale-105" />

// Bad - animates width
<div className="transition-all hover:w-64" />
```

### 2. Use will-change Sparingly

`will-change` tells the browser to optimize for animation, but overuse hurts performance.

```tsx
// Good - applied only during animation
<div
  onMouseEnter={() => setHovering(true)}
  onMouseLeave={() => setHovering(false)}
  style={{ willChange: hovering ? 'transform' : 'auto' }}
  className="transition-transform"
/>

// Bad - always active
<div style={{ willChange: 'transform, opacity, width, height' }} />
```

### 3. Limit Concurrent Animations

Too many simultaneous animations cause dropped frames.

```tsx
// Good - stagger animations
const staggerDelay = (index: number) => index * 50;

{
  items.map((item, i) => (
    <div
      key={item.id}
      style={{ animationDelay: `${staggerDelay(i)}ms` }}
      className="animate-fade-in"
    />
  ));
}

// Bad - all animate at once
{
  items.map((item) => <div key={item.id} className="animate-fade-in" />);
}
```

## Animation Techniques

### CSS Transitions

Simple hover effects and state changes:

```tsx
<button
  className="
  transform
  transition-all duration-200 ease-in-out
  hover:scale-105
  hover:shadow-lg
  active:scale-95
"
>
  Hover me
</button>
```

### CSS Animations

Keyframe-based animations:

```css
@keyframes fade-in {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.animate-fade-in {
  animation: fade-in 300ms ease-out;
}
```

```tsx
<div className="animate-fade-in">Content appears smoothly</div>
```

### Framer Motion

Complex, orchestrated animations:

```tsx
import { motion } from 'framer-motion';

<motion.div
  initial={{ opacity: 0, y: 20 }}
  animate={{ opacity: 1, y: 0 }}
  exit={{ opacity: 0, y: -20 }}
  transition={{ duration: 0.3 }}
>
  Animated content
</motion.div>;
```

**Stagger Children**:

```tsx
<motion.ul
  variants={{
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  }}
  initial="hidden"
  animate="show"
>
  {items.map((item) => (
    <motion.li
      key={item.id}
      variants={{
        hidden: { opacity: 0, x: -20 },
        show: { opacity: 1, x: 0 },
      }}
    >
      {item.name}
    </motion.li>
  ))}
</motion.ul>
```

### React Spring

Physics-based animations:

```tsx
import { useSpring, animated } from 'react-spring';

function Component() {
  const [isOpen, setIsOpen] = useState(false);

  const animation = useSpring({
    height: isOpen ? 200 : 0,
    opacity: isOpen ? 1 : 0,
    config: { tension: 200, friction: 20 },
  });

  return <animated.div style={animation}>Content</animated.div>;
}
```

## Performance Patterns

### 1. Virtualize Long Lists

Don't animate items outside viewport:

```tsx
import { FixedSizeList } from 'react-window';

<FixedSizeList height={600} itemCount={items.length} itemSize={50} width="100%">
  {({ index, style }) => (
    <div style={style} className="animate-fade-in">
      {items[index]}
    </div>
  )}
</FixedSizeList>;
```

### 2. Debounce Scroll Animations

```tsx
import { useEffect, useState } from 'react';
import { debounce } from 'lodash';

function useScrollAnimation() {
  const [isScrolling, setIsScrolling] = useState(false);

  useEffect(() => {
    const handleScroll = debounce(() => {
      setIsScrolling(false);
    }, 150);

    const onScroll = () => {
      setIsScrolling(true);
      handleScroll();
    };

    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return isScrolling;
}
```

### 3. Use IntersectionObserver

Animate only when elements enter viewport:

```tsx
import { useEffect, useRef, useState } from 'react';

function useInView(threshold = 0.1) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !inView) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold }
    );

    if (ref.current) {
      observer.observe(ref.current);
    }

    return () => observer.disconnect();
  }, [inView, threshold]);

  return [ref, inView] as const;
}

// Usage
function AnimatedSection() {
  const [ref, inView] = useInView();

  return (
    <div
      ref={ref}
      className={`
        transition-all duration-700
        ${inView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}
      `}
    >
      Content animates when visible
    </div>
  );
}
```

### 4. Reduce Motion for Accessibility

Respect `prefers-reduced-motion`:

```tsx
// Tailwind config
module.exports = {
  theme: {
    extend: {
      animation: {
        'fade-in': 'fade-in 300ms ease-out',
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
```

```tsx
// Component
<div
  className="
  motion-safe:animate-fade-in
  motion-reduce:opacity-100
"
>
  Respects user preference
</div>
```

**CSS Media Query**:

```css
@media (prefers-reduced-motion: reduce) {
  * {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

## Common Patterns

### Modal Enter/Exit

```tsx
import { AnimatePresence, motion } from 'framer-motion';

function Modal({ isOpen, onClose, children }) {
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50"
            onClick={onClose}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 flex items-center justify-center"
          >
            <div className="bg-white rounded-lg p-6">{children}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
```

### Sidebar Slide

```tsx
<motion.aside
  initial={{ x: -300 }}
  animate={{ x: isOpen ? 0 : -300 }}
  transition={{ type: 'spring', damping: 25, stiffness: 200 }}
  className="fixed top-0 left-0 h-full w-64 bg-white shadow-lg"
>
  Sidebar content
</motion.aside>
```

### Loading Spinner

```tsx
<div className="relative w-16 h-16">
  <div
    className="
    absolute inset-0
    border-4 border-gray-200 rounded-full
  "
  />
  <div
    className="
    absolute inset-0
    border-4 border-blue-600 border-t-transparent rounded-full
    animate-spin
  "
  />
</div>
```

### Skeleton Loading

```tsx
<div className="space-y-4">
  <div className="h-4 bg-gray-200 rounded animate-pulse" />
  <div className="h-4 bg-gray-200 rounded animate-pulse w-5/6" />
  <div className="h-4 bg-gray-200 rounded animate-pulse w-4/6" />
</div>
```

## Performance Monitoring

### Measure Animation Performance

```tsx
useEffect(() => {
  const startTime = performance.now();

  return () => {
    const duration = performance.now() - startTime;
    console.log(`Animation duration: ${duration}ms`);
  };
}, []);
```

### Track Frame Rate

```tsx
function useFPS() {
  const [fps, setFps] = useState(60);

  useEffect(() => {
    let frameCount = 0;
    let lastTime = performance.now();

    function countFrames() {
      frameCount++;
      const currentTime = performance.now();

      if (currentTime >= lastTime + 1000) {
        setFps(frameCount);
        frameCount = 0;
        lastTime = currentTime;
      }

      requestAnimationFrame(countFrames);
    }

    const rafId = requestAnimationFrame(countFrames);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return fps;
}
```

### Chrome DevTools

1. Open DevTools
2. Performance tab
3. Record interaction
4. Look for:
   - Frame rate drops (< 60 FPS)
   - Long tasks (> 50ms)
   - Layout thrashing
   - Excessive repaints

## Anti-Patterns

### ❌ Animating Layout Properties

```tsx
// Bad - causes reflow
<div className="transition-all hover:w-96" />

// Good - uses transform
<div className="transition-transform hover:scale-110" />
```

### ❌ Nested Animations

```tsx
// Bad - parent and child both animate
<motion.div animate={{ x: 100 }}>
  <motion.div animate={{ x: 50 }} />
</motion.div>

// Good - single animation point
<motion.div animate={{ x: 100 }}>
  <div />
</motion.div>
```

### ❌ Blocking Main Thread

```tsx
// Bad - expensive calculation during animation
<motion.div
  animate={{
    x: expensiveCalculation(), // Blocks rendering
  }}
/>;

// Good - calculate before animating
const targetX = useMemo(() => expensiveCalculation(), [deps]);
<motion.div animate={{ x: targetX }} />;
```

### ❌ Too Many Simultaneous Animations

```tsx
// Bad - 100 elements animating
{
  items.map((item) => (
    <motion.div key={item.id} animate={{ x: 100, y: 100, rotate: 360, scale: 2 }} />
  ));
}

// Good - stagger and simplify
<motion.div variants={containerVariants}>
  {items.map((item, i) => (
    <motion.div key={item.id} variants={itemVariants} custom={i} />
  ))}
</motion.div>;
```

## Checklist

Before deploying animations:

- [ ] Uses GPU-accelerated properties (transform, opacity)
- [ ] Respects `prefers-reduced-motion`
- [ ] Frame rate stays above 55 FPS
- [ ] No layout thrashing (check DevTools)
- [ ] Animations are purposeful, not decorative
- [ ] Loading states don't block interaction
- [ ] Works smoothly on mobile devices
- [ ] Uses `will-change` only during animation
- [ ] Stagger large lists
- [ ] IntersectionObserver for scroll animations

## Resources

- [MDN: CSS Transforms](https://developer.mozilla.org/en-US/docs/Web/CSS/transform)
- [Framer Motion Documentation](https://www.framer.com/motion/)
- [React Spring Documentation](https://react-spring.dev/)
- [High Performance Animations](https://www.html5rocks.com/en/tutorials/speed/high-performance-animations/)
- [FLIP Technique](https://aerotwist.com/blog/flip-your-animations/)
