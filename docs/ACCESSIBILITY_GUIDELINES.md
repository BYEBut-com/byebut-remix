# Accessibility Guidelines

> **Generated**: 2026-11-08 | **Phase 2**: Storybook + Auto-Generator + Dedup

## Overview

This document outlines accessibility best practices for ByeBut components. We aim for WCAG 2.1 Level AA compliance.

## Core Principles

### 1. Perceivable

Information and UI components must be presentable to users in ways they can perceive.

#### Color Contrast

**Minimum Ratios**:

- Normal text (< 18pt): **4.5:1**
- Large text (≥ 18pt or 14pt bold): **3:1**
- UI components and graphics: **3:1**

**Testing**:

```bash
# Run contrast checker in Storybook
npm run storybook
# Navigate to any component
# Open Accessibility panel (A11y addon)
```

**Example**:

```tsx
// Good - sufficient contrast
<p className="text-white bg-[#0066FF]">High contrast text</p>

// Bad - insufficient contrast
<p className="text-gray-400 bg-gray-300">Low contrast text</p>
```

#### Alternative Text

All images must have alt text:

```tsx
// Good
<img src="/hero.png" alt="ByeBut IDE interface showing code editor" />

// Bad
<img src="/hero.png" />

// Decorative images
<img src="/decoration.png" alt="" role="presentation" />
```

#### Text Resizing

Content must be readable at 200% zoom:

```tsx
// Use relative units
<p className="text-base leading-relaxed"> // rem-based
```

### 2. Operable

UI components and navigation must be operable.

#### Keyboard Navigation

All interactive elements must be keyboard accessible:

```tsx
// Good - native button is keyboard accessible
<button onClick={handleClick}>Submit</button>

// Bad - div is not keyboard accessible by default
<div onClick={handleClick}>Submit</div>

// Acceptable - div with proper keyboard support
<div
  role="button"
  tabIndex={0}
  onClick={handleClick}
  onKeyPress={(e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleClick();
    }
  }}
>
  Submit
</div>
```

#### Focus Indicators

Visible focus indicators are required:

```tsx
// Good
<button className="focus:ring-2 focus:ring-blue-500 focus:outline-none">
  Action
</button>

// Bad
<button className="focus:outline-none"> // No alternative indicator
```

#### Skip Links

Provide skip-to-content links:

```tsx
<a
  href="#main-content"
  className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-white focus:text-black"
>
  Skip to main content
</a>

<main id="main-content">
  {/* Page content */}
</main>
```

### 3. Understandable

Information and operation of UI must be understandable.

#### Form Labels

All form inputs must have labels:

```tsx
// Good - explicit label
<label htmlFor="email">Email Address</label>
<input id="email" type="email" />

// Good - aria-label
<input type="search" aria-label="Search products" />

// Bad - no label
<input type="email" placeholder="Email" />
```

#### Error Messages

Provide clear error messages:

```tsx
<div>
  <input
    id="email"
    type="email"
    aria-invalid={hasError}
    aria-describedby={hasError ? 'email-error' : undefined}
  />
  {hasError && (
    <p id="email-error" role="alert" className="text-red-600">
      Please enter a valid email address
    </p>
  )}
</div>
```

#### Consistent Navigation

Navigation must be consistent across pages:

```tsx
// Use consistent menu structure
<nav aria-label="Main navigation">
  <ul>
    <li>
      <a href="/dashboard">Dashboard</a>
    </li>
    <li>
      <a href="/projects">Projects</a>
    </li>
    <li>
      <a href="/settings">Settings</a>
    </li>
  </ul>
</nav>
```

### 4. Robust

Content must be robust enough for interpretation by assistive technologies.

#### Semantic HTML

Use semantic HTML elements:

```tsx
// Good
<header>
  <nav>
    <ul>
      <li><a href="/">Home</a></li>
    </ul>
  </nav>
</header>
<main>
  <article>
    <h1>Title</h1>
    <p>Content</p>
  </article>
</main>
<footer>
  <p>&copy; 2026 ByeBut</p>
</footer>

// Bad
<div className="header">
  <div className="nav">
    <div className="link">Home</div>
  </div>
</div>
```

#### ARIA Attributes

Use ARIA when semantic HTML isn't sufficient:

```tsx
// Modal dialog
<div
  role="dialog"
  aria-labelledby="dialog-title"
  aria-describedby="dialog-description"
  aria-modal="true"
>
  <h2 id="dialog-title">Confirm Action</h2>
  <p id="dialog-description">Are you sure you want to proceed?</p>
  <button onClick={onConfirm}>Confirm</button>
  <button onClick={onCancel}>Cancel</button>
</div>

// Tabs
<div role="tablist">
  <button
    role="tab"
    aria-selected={activeTab === 0}
    aria-controls="panel-0"
    id="tab-0"
  >
    Tab 1
  </button>
</div>
<div
  role="tabpanel"
  id="panel-0"
  aria-labelledby="tab-0"
  hidden={activeTab !== 0}
>
  Panel content
</div>
```

## Component-Specific Guidelines

### Buttons

```tsx
// Icon buttons need labels
<button aria-label="Close" onClick={onClose}>
  <XIcon />
</button>

// Loading state
<button disabled={isLoading} aria-busy={isLoading}>
  {isLoading ? 'Loading...' : 'Submit'}
</button>
```

### Forms

```tsx
// Required fields
<label htmlFor="name">
  Name <span aria-label="required">*</span>
</label>
<input id="name" required aria-required="true" />

// Field groups
<fieldset>
  <legend>Contact Information</legend>
  <input type="email" />
  <input type="tel" />
</fieldset>
```

### Modals

```tsx
import { useEffect, useRef } from 'react';

function Modal({ isOpen, onClose, children }) {
  const modalRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      // Store previous focus
      previousFocus.current = document.activeElement as HTMLElement;

      // Focus modal
      modalRef.current?.focus();

      // Trap focus
      document.body.style.overflow = 'hidden';
    } else {
      // Restore focus
      previousFocus.current?.focus();
      document.body.style.overflow = '';
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          onClose();
        }
      }}
    >
      {children}
    </div>
  );
}
```

### Tables

```tsx
<table>
  <caption>User Statistics</caption>
  <thead>
    <tr>
      <th scope="col">Name</th>
      <th scope="col">Email</th>
      <th scope="col">Role</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <th scope="row">John Doe</th>
      <td>john@example.com</td>
      <td>Admin</td>
    </tr>
  </tbody>
</table>
```

### Carousels

```tsx
<div role="region" aria-label="Featured Products" aria-roledescription="carousel">
  <div role="group" aria-label="Slide 1 of 5">
    {/* Slide content */}
  </div>
  <button aria-label="Previous slide">←</button>
  <button aria-label="Next slide">→</button>
</div>
```

## Testing Tools

### Automated Testing

```bash
# Storybook a11y addon (built-in)
npm run storybook

# axe-core CLI
npm install -g @axe-core/cli
axe http://localhost:3000

# Lighthouse CI
npm install -g @lhci/cli
lhci autorun
```

### Manual Testing

1. **Keyboard Navigation**
   - Tab through all interactive elements
   - Verify focus indicators
   - Test Enter/Space on buttons
   - Test Escape to close modals

2. **Screen Reader**
   - NVDA (Windows - free)
   - JAWS (Windows - paid)
   - VoiceOver (macOS - built-in)
   - TalkBack (Android - built-in)

3. **Zoom**
   - Test at 200% zoom
   - Verify no horizontal scroll
   - Check text wrapping

4. **Color Blindness**
   - Use browser extensions
   - Verify information isn't conveyed by color alone

## Common Issues and Fixes

### Missing Form Labels

```tsx
// Before
<input type="email" placeholder="Email" />

// After
<label htmlFor="email">Email Address</label>
<input id="email" type="email" />
```

### Low Contrast

```tsx
// Before
<p className="text-gray-400 bg-white">Low contrast</p>

// After
<p className="text-gray-700 bg-white">Better contrast</p>
```

### Missing Alt Text

```tsx
// Before
<img src="/logo.png" />

// After
<img src="/logo.png" alt="ByeBut logo" />
```

### Non-accessible Custom Components

```tsx
// Before
<div onClick={handleClick}>Click me</div>

// After
<button onClick={handleClick}>Click me</button>
```

## Resources

- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)
- [MDN Accessibility](https://developer.mozilla.org/en-US/docs/Web/Accessibility)
- [WebAIM](https://webaim.org/)
- [A11y Project](https://www.a11yproject.com/)
- [Storybook A11y Addon](https://storybook.js.org/addons/@storybook/addon-a11y)

## Checklist

Before deploying a component:

- [ ] Color contrast meets 4.5:1 (normal text) or 3:1 (large text)
- [ ] All images have alt text
- [ ] All form inputs have labels
- [ ] Keyboard navigation works
- [ ] Focus indicators are visible
- [ ] Semantic HTML is used
- [ ] ARIA attributes are correct
- [ ] Screen reader announces content correctly
- [ ] Works at 200% zoom
- [ ] No information conveyed by color alone
