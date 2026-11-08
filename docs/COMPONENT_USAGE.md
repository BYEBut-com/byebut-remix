# Component Usage Guidelines

> **Generated**: 2026-11-08 | **Phase 2**: Storybook + Auto-Generator + Dedup

## Overview

This document provides guidelines for using ByeBut's component library effectively. All components are documented in Storybook at `design.byebut.com` (when deployed).

## Component Categories

### 1. Design System Primitives

**Location**: `src/components/ui/`

These are the foundational components that follow our design tokens.

#### Button

```tsx
import { Button } from '@/components/ui/Button';

<Button variant="primary" size="md" onClick={handleClick}>
  Click Me
</Button>;
```

**Props**:

- `variant`: `'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'`
- `size`: `'sm' | 'md' | 'lg'`
- `disabled`: `boolean`
- `loading`: `boolean`

**Best Practices**:

- Use `primary` for main CTAs (max 1 per view)
- Use `secondary` for supporting actions
- Use `outline` for tertiary actions
- Use `ghost` for subtle actions
- Use `danger` only for destructive actions with confirmation

#### Card

```tsx
import { Card } from '@/components/ui/Card';

<Card variant="elevated" padding="md" hoverable>
  <h3>Card Title</h3>
  <p>Card content goes here</p>
</Card>;
```

**Props**:

- `variant`: `'default' | 'elevated' | 'outlined' | 'glass'`
- `padding`: `'none' | 'sm' | 'md' | 'lg'`
- `hoverable`: `boolean`

**Best Practices**:

- Use `elevated` for prominent content
- Use `glass` for overlays and modals
- Use `outlined` for emphasis without elevation
- Set `padding="none"` when adding full-bleed images

### 2. Landing Page Components

**Location**: `src/components/landing/`

#### Hero Section

```tsx
import { HeroSection } from '@/components/landing/HeroSection';

<HeroSection
  title="Welcome to ByeBut"
  subtitle="Revolutionary AI-powered development"
  ctaText="Get Started"
  ctaHref="/signup"
/>;
```

#### Features Grid

```tsx
import { FeaturesGrid } from '@/components/landing/FeaturesGrid';

<FeaturesGrid
  features={[
    {
      icon: <IconComponent />,
      title: 'Feature Name',
      description: 'Feature description',
    },
  ]}
/>;
```

### 3. IDE Components

**Location**: `src/components/ide/`

#### CodeEditor

```tsx
import { CodeEditor } from '@/components/ide/CodeEditor';

<CodeEditor language="typescript" value={code} onChange={setCode} theme="vs-dark" />;
```

#### Terminal

```tsx
import { Terminal } from '@/components/ide/Terminal';

<Terminal output={terminalOutput} onCommand={handleCommand} />;
```

### 4. Dashboard Components

**Location**: `src/components/dashboard/`

#### MetricsCard

```tsx
import { MetricsCard } from '@/components/dashboard/MetricsCard';

<MetricsCard title="Active Users" value="1,234" change="+12%" trend="up" />;
```

## Component Patterns

### Composition Pattern

Prefer composition over configuration for complex components:

```tsx
// Good
<Card>
  <CardHeader>
    <CardTitle>Title</CardTitle>
    <CardActions>
      <Button>Action</Button>
    </CardActions>
  </CardHeader>
  <CardContent>
    Content here
  </CardContent>
</Card>

// Avoid
<Card
  title="Title"
  actions={[{ label: 'Action', onClick: handleClick }]}
  content="Content here"
/>
```

### Render Props

Use render props for customizable components:

```tsx
<DataTable
  data={users}
  renderRow={(user) => (
    <tr key={user.id}>
      <td>{user.name}</td>
      <td>{user.email}</td>
    </tr>
  )}
/>
```

### Controlled Components

All form components should support both controlled and uncontrolled modes:

```tsx
// Controlled
<Input value={value} onChange={setValue} />

// Uncontrolled
<Input defaultValue="initial" />
```

## Styling Guidelines

### Use Tailwind Classes

Prefer Tailwind utility classes over custom CSS:

```tsx
// Good
<div className="flex items-center gap-4 p-6">

// Avoid
<div style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '1.5rem' }}>
```

### Design Tokens

Use design tokens from `lib/design-system-v2.ts`:

```tsx
import { DESIGN_TOKENS } from '@/lib/design-system-v2';

<div style={{ color: DESIGN_TOKENS.COLOR_PRIMARY }}>
```

### Responsive Design

Always consider mobile-first responsive design:

```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
```

## Accessibility

### Semantic HTML

Use semantic HTML elements:

```tsx
// Good
<button onClick={handleClick}>Click</button>

// Avoid
<div onClick={handleClick}>Click</div>
```

### ARIA Labels

Add ARIA labels for screen readers:

```tsx
<button aria-label="Close dialog" onClick={onClose}>
  <XIcon />
</button>
```

### Keyboard Navigation

Ensure all interactive elements are keyboard accessible:

```tsx
<div
  role="button"
  tabIndex={0}
  onClick={handleClick}
  onKeyPress={(e) => e.key === 'Enter' && handleClick()}
>
```

## Performance

### Code Splitting

Use dynamic imports for large components:

```tsx
import dynamic from 'next/dynamic';

const HeavyComponent = dynamic(() => import('@/components/HeavyComponent'), {
  loading: () => <LoadingSpinner />,
});
```

### Memoization

Memoize expensive components:

```tsx
import { memo } from 'react';

export const ExpensiveComponent = memo(({ data }) => {
  // Component logic
});
```

### Virtual Lists

Use virtual scrolling for long lists:

```tsx
import { VirtualList } from '@/components/VirtualList';

<VirtualList items={items} itemHeight={50} renderItem={(item) => <ItemComponent {...item} />} />;
```

## Testing

### Unit Tests

Test components in isolation:

```tsx
import { render, screen } from '@testing-library/react';
import { Button } from './Button';

test('renders button with text', () => {
  render(<Button>Click Me</Button>);
  expect(screen.getByText('Click Me')).toBeInTheDocument();
});
```

### Storybook Stories

Every component should have stories:

```tsx
// Button.stories.tsx
export const Primary: Story = {
  args: {
    variant: 'primary',
    children: 'Primary Button',
  },
};
```

## Common Mistakes

### ❌ Don't hardcode colors

```tsx
// Bad
<div className="text-[#0066FF]">

// Good
<div className="text-primary">
```

### ❌ Don't inline complex logic

```tsx
// Bad
<Button onClick={() => {
  // 50 lines of logic
}}>

// Good
<Button onClick={handleComplexLogic}>
```

### ❌ Don't break composition

```tsx
// Bad
<Card title="..." content="..." footer="..." />

// Good
<Card>
  <CardHeader>...</CardHeader>
  <CardContent>...</CardContent>
  <CardFooter>...</CardFooter>
</Card>
```

## References

- [Storybook Documentation](design.byebut.com)
- [Design System Tokens](../src/lib/design-system-v2.ts)
- [Accessibility Guidelines](./ACCESSIBILITY_GUIDELINES.md)
- [Animation Performance](./ANIMATION_PERFORMANCE.md)
