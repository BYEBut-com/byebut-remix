# Theme System Documentation

**Version**: 1.0.0  
**Phase**: 6 — Theme System  
**Date**: 2026-11-08  
**Status**: Production Ready

---

## Overview

The ByeBut Theme System provides comprehensive theming capabilities including:

- **Dark/Light Mode**: System-aware theme switching with smooth transitions
- **Segment Themes**: Multi-tenant theming for different business verticals
- **Accessibility**: WCAG AA compliant contrast ratios
- **Performance**: Optimized transitions and GPU acceleration
- **Persistence**: localStorage-based user preferences

---

## Architecture

### Core Components

```
landing-next/src/
├── contexts/
│   └── ThemeContext.tsx          # Theme state management
├── components/
│   ├── layout/
│   │   └── ThemeToggle.tsx       # Theme toggle UI components
│   └── segments/
│       └── SegmentSelector.tsx   # Segment theme selector
├── lib/
│   └── segment-themes.ts         # Segment theme definitions
└── styles/
    └── theme-transitions.css     # Smooth transition styles
```

### Verification Tools

```
scripts/
└── verify_light_mode_contrast.js  # Automated contrast verification
```

---

## Usage

### 1. Theme Provider Setup

Wrap your application with the `ThemeProvider`:

```tsx
// app/layout.tsx
import { ThemeProvider } from '@/contexts/ThemeContext';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <ThemeProvider defaultTheme="dark" storageKey="byebut-theme">
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
```

### 2. Using the Theme Hook

```tsx
import { useTheme } from '@/contexts/ThemeContext';

function MyComponent() {
  const { theme, toggleTheme, setTheme } = useTheme();

  return (
    <div>
      <p>Current theme: {theme}</p>
      <button onClick={toggleTheme}>Toggle Theme</button>
      <button onClick={() => setTheme('light')}>Light Mode</button>
    </div>
  );
}
```

### 3. Theme Toggle Component

```tsx
import { ThemeToggle } from '@/components/layout/ThemeToggle';

function Header() {
  return (
    <header>
      <nav>
        {/* Standard toggle */}
        <ThemeToggle size="md" />

        {/* With label */}
        <ThemeToggle showLabel />

        {/* Compact variant */}
        <ThemeToggleCompact />

        {/* Animated variant */}
        <ThemeToggleAnimated />
      </nav>
    </header>
  );
}
```

### 4. Segment Themes

```tsx
import { SegmentSelector } from '@/components/segments/SegmentSelector';

function SettingsPage() {
  const handleSegmentChange = (segmentId: string | null) => {
    console.log('Segment changed:', segmentId);
  };

  return (
    <div>
      {/* Full selector with preview */}
      <SegmentSelector onSegmentChange={handleSegmentChange} />

      {/* Compact dropdown variant */}
      <SegmentSelectorCompact onSegmentChange={handleSegmentChange} />
    </div>
  );
}
```

### 5. Programmatic Segment Theme Control

```ts
import {
  applySegmentTheme,
  loadSegmentTheme,
  resetSegmentTheme,
  getSegmentTheme,
} from '@/lib/segment-themes';

// Apply a segment theme
applySegmentTheme('healthcare', isDarkMode);

// Load from localStorage
const savedSegment = loadSegmentTheme(isDarkMode);

// Reset to default
resetSegmentTheme();

// Get theme details
const theme = getSegmentTheme('corporate');
```

---

## Features

### Keyboard Shortcuts

| Shortcut               | Action                 |
| ---------------------- | ---------------------- |
| `Ctrl/Cmd + Shift + T` | Toggle dark/light mode |

### Smooth Transitions

The system provides smooth color transitions when switching themes:

- **Duration**: 300ms
- **Easing**: `cubic-bezier(0.4, 0, 0.2, 1)`
- **Properties**: `background-color`, `color`, `border-color`, `box-shadow`

Transitions are automatically disabled:

- During theme changes (prevents flash)
- For users with `prefers-reduced-motion`
- During initial page load

### System Theme Detection

The theme system automatically detects and respects the user's OS-level preference:

```tsx
// Automatically uses system preference if no saved preference exists
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
```

It also listens for system theme changes and updates accordingly (if user hasn't set a manual preference).

### Mobile Support

- **Theme Color Meta Tag**: Updates for mobile browser UI
- **Haptic Feedback**: Subtle vibration on theme toggle (if supported)
- **Compact Variants**: Optimized for mobile layouts

---

## Segment Themes

### Available Themes

| Theme          | Primary   | Use Case                 | Icon |
| -------------- | --------- | ------------------------ | ---- |
| **Corporate**  | `#1a56db` | Enterprise businesses    | 🏢   |
| **Education**  | `#047857` | Schools, universities    | 🎓   |
| **Healthcare** | `#0e7490` | Medical, wellness        | ⚕️   |
| **Non-Profit** | `#059669` | Charitable organizations | 💚   |
| **Technology** | `#6366f1` | Tech companies           | 💻   |
| **Retail**     | `#dc2626` | E-commerce               | 🛍️   |

### Color Structure

Each segment theme includes:

```typescript
interface SegmentColors {
  primary: string; // Main brand color
  secondary: string; // Supporting color
  accent: string; // Call-to-action color
  background: string; // Page background
  text: string; // Primary text color
  border?: string; // Border color
  hover?: string; // Hover state color
}
```

### Dark Mode Variants

Each segment theme can have a separate dark mode palette:

```typescript
interface SegmentTheme {
  colors: SegmentColors; // Light mode
  darkColors?: SegmentColors; // Dark mode (optional)
}
```

---

## Accessibility

### WCAG AA Compliance

All themes are designed to meet WCAG AA standards:

- **Normal text**: Minimum 4.5:1 contrast ratio
- **Large text**: Minimum 3:1 contrast ratio
- **UI components**: Minimum 3:1 contrast ratio

### Verification

Run the automated contrast checker:

```bash
node scripts/verify_light_mode_contrast.js
```

This script:

1. Launches a headless browser
2. Forces light mode via `prefers-color-scheme`
3. Runs axe-core accessibility audit
4. Reports all contrast violations
5. Tests multiple routes

### Focus States

All interactive theme controls include visible focus indicators:

```css
*:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
```

### Reduced Motion

Respects user's motion preferences:

```css
@media (prefers-reduced-motion: reduce) {
  * {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
```

---

## CSS Custom Properties

The theme system uses CSS custom properties for dynamic theming:

```css
:root {
  /* Base theme colors (set by dark/light mode) */
  --color-background: #ffffff;
  --color-text: #111827;

  /* Segment theme colors (optional override) */
  --color-primary: #1a56db;
  --color-secondary: #7e3af2;
  --color-accent: #0e7490;
  --color-border: #e5e7eb;
  --color-hover: #1e40af;

  /* Theme transitions */
  --theme-transition-duration: 300ms;
  --theme-transition-timing: cubic-bezier(0.4, 0, 0.2, 1);

  /* Gradients */
  --gradient-primary: linear-gradient(135deg, #1a56db 0%, #7e3af2 100%);
}
```

Use these in your components:

```css
.my-component {
  background-color: var(--color-primary);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  transition: background-color var(--theme-transition-duration) var(--theme-transition-timing);
}
```

---

## Events

The theme system dispatches custom events:

### Theme Change Event

```typescript
// Listen for theme changes
window.addEventListener('theme-change', (e: CustomEvent) => {
  console.log('Theme changed to:', e.detail.theme);
});
```

### Segment Theme Change Event

```typescript
// Listen for segment theme changes
window.addEventListener('segment-theme-change', (e: CustomEvent) => {
  console.log('Segment theme:', e.detail.segmentId);
  console.log('Theme object:', e.detail.theme);
  console.log('Dark mode:', e.detail.isDarkMode);
});
```

---

## Performance

### Optimizations

1. **GPU Acceleration**: Uses `will-change` for smooth transitions
2. **Transition Prevention**: Disables transitions during theme switch
3. **Lazy Loading**: Theme context only loads on client
4. **Memoization**: Theme values are memoized with `useCallback`

### Bundle Size

- **ThemeContext**: ~2KB gzipped
- **ThemeToggle**: ~1KB gzipped
- **SegmentSelector**: ~3KB gzipped
- **segment-themes**: ~2KB gzipped
- **Total**: ~8KB gzipped

---

## Testing

### Manual Testing Checklist

- [ ] Toggle between light and dark mode
- [ ] Verify smooth transitions (no flash)
- [ ] Test keyboard shortcut (⌘⇧T)
- [ ] Check localStorage persistence
- [ ] Test system theme detection
- [ ] Apply each segment theme
- [ ] Verify segment theme persists on reload
- [ ] Test on mobile (theme color meta tag)
- [ ] Verify focus states
- [ ] Test with reduced motion enabled

### Automated Testing

```bash
# Install dependencies
npm install -D playwright @axe-core/playwright

# Run contrast verification
node scripts/verify_light_mode_contrast.js

# Run visual regression tests (if configured)
npx playwright test
```

---

## Migration Guide

### From Manual Theme Switching

**Before:**

```tsx
const [isDark, setIsDark] = useState(false);

<button onClick={() => setIsDark(!isDark)}>Toggle</button>;
```

**After:**

```tsx
import { useTheme } from '@/contexts/ThemeContext';

const { theme, toggleTheme } = useTheme();

<button onClick={toggleTheme}>Toggle</button>;
```

### Adding Segment Theme Support

1. Wrap your app with `ThemeProvider` (if not already done)
2. Add `SegmentSelector` to your settings page
3. Use CSS custom properties in your components:

```css
/* Replace hardcoded colors */
.button {
  /* Before */
  background-color: #1a56db;

  /* After */
  background-color: var(--color-primary);
}
```

---

## Troubleshooting

### Flash of Unstyled Content (FOUC)

**Problem**: Brief flash when theme loads

**Solution**: Ensure `ThemeProvider` is at the root level and loads before content:

```tsx
// app/layout.tsx
export default function RootLayout({ children }) {
  return (
    <html suppressHydrationWarning>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
```

### Theme Not Persisting

**Problem**: Theme resets on page reload

**Solution**: Check localStorage access:

```typescript
// Verify localStorage is available
if (typeof window !== 'undefined' && window.localStorage) {
  localStorage.setItem('byebut-theme', theme);
}
```

### Segment Theme Not Applying

**Problem**: CSS custom properties not updating

**Solution**: Verify the theme is applied after mount:

```typescript
useEffect(() => {
  const saved = loadSegmentTheme(isDarkMode);
  if (saved) {
    applySegmentTheme(saved, isDarkMode);
  }
}, [isDarkMode]);
```

### Contrast Violations

**Problem**: Failed accessibility audit

**Solution**: Use the verification script to identify issues:

```bash
node scripts/verify_light_mode_contrast.js
```

Then adjust colors in `segment-themes.ts` or component styles.

---

## Best Practices

### 1. Always Use Theme Hook

```tsx
// ✅ Good
const { theme } = useTheme();
const bgColor = theme === 'dark' ? 'bg-gray-900' : 'bg-white';

// ❌ Bad
const bgColor = document.documentElement.classList.contains('dark') ? 'bg-gray-900' : 'bg-white';
```

### 2. Use CSS Custom Properties

```tsx
// ✅ Good
<div style={{ color: 'var(--color-primary)' }} />

// ❌ Bad
<div style={{ color: theme === 'dark' ? '#3b82f6' : '#1a56db' }} />
```

### 3. Provide Fallbacks

```css
/* ✅ Good */
.component {
  background-color: #1a56db; /* fallback */
  background-color: var(--color-primary);
}

/* ❌ Bad */
.component {
  background-color: var(--color-primary);
}
```

### 4. Test Both Modes

Always test your components in both light and dark mode:

```tsx
// Use the useThemeValue hook for theme-dependent values
import { useThemeValue } from '@/contexts/ThemeContext';

const iconColor = useThemeValue('#111827', '#f8fafc');
```

---

## API Reference

### ThemeContext

```typescript
interface ThemeContextType {
  theme: 'light' | 'dark';
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  isLoading: boolean;
}
```

### ThemeProvider Props

```typescript
interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: 'light' | 'dark';
  storageKey?: string;
}
```

### ThemeToggle Props

```typescript
interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
  size?: 'sm' | 'md' | 'lg';
}
```

### SegmentSelector Props

```typescript
interface SegmentSelectorProps {
  className?: string;
  onSegmentChange?: (segmentId: string | null) => void;
}
```

### Segment Theme Functions

```typescript
// Apply segment theme
applySegmentTheme(segmentId: string, isDarkMode?: boolean): void

// Load from localStorage
loadSegmentTheme(isDarkMode?: boolean): string | null

// Reset to default
resetSegmentTheme(): void

// Get theme by ID
getSegmentTheme(segmentId: string): SegmentTheme | undefined

// Get all themes
getAllSegmentThemes(): SegmentTheme[]

// Validate segment ID
isValidSegmentId(id: string): boolean
```

---

## Future Enhancements

### Planned Features

- [ ] **Custom Theme Builder**: UI for creating custom segment themes
- [ ] **Theme Preview Mode**: Preview themes without applying
- [ ] **Auto Theme Scheduling**: Automatic dark mode based on time of day
- [ ] **Per-Page Themes**: Different themes for different sections
- [ ] **Theme Analytics**: Track which themes users prefer
- [ ] **Export/Import Themes**: Share custom themes
- [ ] **High Contrast Mode**: Additional accessibility mode
- [ ] **Color Blind Modes**: Specialized palettes for color blindness

### Experimental Features

- **CSS Paint API**: Custom gradient effects
- **CSS Houdini**: Advanced theming capabilities
- **View Transitions API**: Smooth page-to-page theme transitions

---

## Support

For issues or questions about the theme system:

1. Check this documentation
2. Review the [Troubleshooting](#troubleshooting) section
3. Run the verification script
4. Check browser console for errors
5. Review accessibility audit results

---

## Changelog

### Version 1.0.0 (2026-11-08)

- ✅ Initial theme system implementation
- ✅ Dark/light mode with smooth transitions
- ✅ 6 segment themes (Corporate, Education, Healthcare, Non-Profit, Technology, Retail)
- ✅ localStorage persistence
- ✅ System theme detection
- ✅ Keyboard shortcuts
- ✅ Accessibility compliance (WCAG AA)
- ✅ Automated contrast verification
- ✅ Mobile support
- ✅ Reduced motion support
- ✅ Custom events for theme changes

---

**Maintained by**: ByeBut UX Team  
**Last Updated**: 2026-11-08  
**Status**: Production Ready ✅
