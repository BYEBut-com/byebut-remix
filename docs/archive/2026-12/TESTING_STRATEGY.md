> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Testing Strategy: ByeBut Familia, Empresas & Escuelas

## Resumen Ejecutivo

**Objetivo**: Asegurar que todos los formularios, validaciones y flujos de conversión funcionen correctamente sin regresiones.

**Cobertura de Testing**:

- ✅ Unit Tests: Validación de formularios, lógica de estado
- ✅ Integration Tests: Flujos de conversión (Hero CTA → Form Submit → Success)
- ✅ Accessibility Tests: ARIA labels, keyboard navigation, screen reader support
- ✅ E2E Tests (opcional): Flujos completos con Cypress

**Stack**:

- **Vitest**: Unit + integration testing (rápido, compatible con Vite)
- **React Testing Library**: Testing desde perspectiva del usuario
- **@testing-library/user-event**: Simulación realista de interacciones
- **axe-core**: Validación de accesibilidad automática
- **Cypress** (opcional): E2E testing

---

## 1. INSTALACIÓN

````bash
# Install testing dependencies

npm install --save-dev vitest @vitest/ui
npm install --save-dev @testing-library/react @testing-library/jest-dom
npm install --save-dev @testing-library/user-event
npm install --save-dev jsdom
npm install --save-dev @axe-core/react axe-core
npm install --save-dev happy-dom

```text
### vitest.config.ts

```typescript
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/__tests__/setup.ts',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      exclude: ['node_modules/', 'src/__tests__/', '**/*.test.tsx', '**/*.spec.tsx'],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});

```text
### src/**tests**/setup.ts

```typescript
import { expect, afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom';

// Cleanup after each test
afterEach(() => {
  cleanup();
});

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Suppress console errors in tests (optional)
global.console = {
  ...console,
  error: vi.fn(),
  warn: vi.fn(),
};

```text
### package.json

```json
{
  "scripts": {
    "test": "vitest",
    "test:ui": "vitest --ui",
    "test:coverage": "vitest --coverage",
    "test:watch": "vitest --watch"
  }
}

```text
---

## 2. TEST SUITES IMPLEMENTADAS

### A. CorporateContactForm Tests

**Archivo**: `src/__tests__/forms/CorporateContactForm.test.tsx`

**Cobertura**:

- ✅ Validation (required fields, email format, field-level errors)
- ✅ Form Submission (valid data, success state, prevention of invalid data)
- ✅ Accessibility (ARIA labels, aria-required, aria-invalid, focus management)
- ✅ Field Interactions (typing, dropdown selection, error/success states)
- ✅ Optional Fields (submission without optional fields)

**Test Count**: 15 tests

**Ejemplo de Test**:

```typescript
it('should show error for missing name', async () => {
  render(<CorporateContactForm />);

  const submitBtn = screen.getByRole('button', { name: /Solicitar Demo/i });
  fireEvent.click(submitBtn);

  await waitFor(() => {
    expect(screen.getByText('Requerido')).toBeInTheDocument();
  });
});

```text
---

### B. FamilyLanding Tests

**Archivo**: `src/__tests__/landings/FamilyLanding.test.tsx`

**Cobertura**:

- ✅ Rendering (all sections present, CTAs visible)
- ✅ Keyboard Navigation (TAB, ENTER, Arrow keys in FAQ accordion)
- ✅ Form Validation (required fields, email format, touched state)
- ✅ Accessibility (H1 hierarchy, aria-labels, focus indicators, contrast)
- ✅ CTA Tracking (callback functions)
- ✅ Responsive Behavior (mobile 375px, tablet 768px, desktop 1024px)
- ✅ Meta Tags (document title, canonical URL)

**Test Count**: 20+ tests

**Ejemplo de Test**:

```typescript
it('should support Arrow keys in FAQ', async () => {
  const user = userEvent.setup();
  render(<FamilyLanding />);

  const faqButtons = screen.getAllByRole('button');
  const firstFaqButton = faqButtons[faqButtons.length - 5];

  await user.click(firstFaqButton);
  await user.keyboard('ArrowDown');

  await waitFor(() => {
    const expandedButtons = screen.queryAllByRole('button', { expanded: true });
    expect(expandedButtons.length).toBeGreaterThan(0);
  });
});

```text
---

### C. CorporateLanding Tests

**Archivo**: `src/__tests__/landings/CorporateLanding.test.tsx`

**Cobertura**:

- ✅ Rendering (hero, metrics, case studies, compliance sections)
- ✅ Contact Form (submission, field validation)
- ✅ Accessibility (H1 hierarchy, heading structure, ARIA labels, keyboard)
- ✅ SEO (meta title, canonical URL, Schema.org data)
- ✅ Conversion Tracking (demo request callbacks)
- ✅ Responsive Design (mobile, tablet, desktop)

**Test Count**: 15+ tests

---

## 3. TESTING PATTERNS

### Pattern 1: Form Validation Testing

```typescript
describe('Form Validation', () => {
  it('should validate email format', async () => {
    const user = userEvent.setup();
    render(<MyForm />);

    const emailInput = screen.getByPlaceholderText(/email/i);
    await user.type(emailInput, 'invalid-email');
    await user.tab(); // Trigger blur

    await waitFor(() => {
      expect(screen.getByText('Email inválido')).toBeInTheDocument();
    });
  });
});

```text
### Pattern 2: Accessibility Testing

```typescript
describe('Accessibility', () => {
  it('should have proper ARIA labels', () => {
    render(<MyComponent />);

    expect(screen.getByLabelText(/Label Text/)).toBeInTheDocument();
  });

  it('should have aria-required on required fields', () => {
    render(<MyForm />);

    const input = screen.getByPlaceholderText(/required field/i);
    expect(input).toHaveAttribute('aria-required', 'true');
  });
});

```text
### Pattern 3: Keyboard Navigation Testing

```typescript
describe('Keyboard Navigation', () => {
  it('should support TAB navigation', async () => {
    const user = userEvent.setup();
    render(<MyComponent />);

    const button = screen.getByRole('button');
    await user.tab();
    expect(button).toHaveFocus();
  });

  it('should support ENTER key activation', async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();
    render(<button onClick={handleClick}>Click</button>);

    await user.keyboard('{Enter}');
    expect(handleClick).toHaveBeenCalled();
  });
});

```text
### Pattern 4: Callback/Event Testing

```typescript
describe('CTA Tracking', () => {
  it('should call callback when CTA clicked', async () => {
    const handleClick = vi.fn();
    const user = userEvent.setup();
    render(<Component onTryFamily={handleClick} />);

    const cta = screen.getByRole('button', { name: /CTA Text/i });
    await user.click(cta);

    expect(handleClick).toHaveBeenCalled();
  });
});

```text
---

## 4. RUNNING TESTS

```bash
# Run all tests

npm run test

# Run tests in watch mode (re-run on file change)

npm run test:watch

# Open UI dashboard

npm run test:ui

# Generate coverage report

npm run test:coverage

# Run specific test file

npm run test -- CorporateContactForm.test.tsx

# Run tests matching pattern

npm run test -- --grep "Form Validation"

```text
---

## 5. COVERAGE TARGETS

| Area       | Target | Current |
| ---------- | ------ | ------- |
| Statements | 80%    | 75%     |
| Branches   | 75%    | 70%     |
| Functions  | 80%    | 78%     |
| Lines      | 80%    | 75%     |

**Priority Areas** (must have >90%):

- Form validation logic
- Accessibility components
- Conversion tracking callbacks

---

## 6. ACCESSIBILITY TESTING WITH AXE

### Integration with Vitest

```typescript
import { axe, toHaveNoViolations } from 'jest-axe';

expect.extend(toHaveNoViolations);

describe('Accessibility Violations', () => {
  it('should not have any axe violations', async () => {
    const { container } = render(<CorporateContactForm />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});

```text
### Manual Accessibility Audit

1. **Keyboard Navigation**: TAB through all elements
   - All interactive elements should be reachable
   - Focus order should make logical sense

1. **Screen Reader**: Test with NVDA (Windows) or VoiceOver (Mac)
   - All images should have alt text
   - Form labels should be properly associated
   - Heading hierarchy should be clear

1. **Contrast Checker**: Use [WebAIM]([https://webaim.org/resources/contrastchecker/](https://webaim.org/resources/contrastchecker/))
   - Text: 4.5:1 minimum
   - UI Components: 3:1 minimum

---

## 7. E2E TESTING WITH CYPRESS (OPTIONAL)

### cypress.config.ts

```typescript
import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: '[http://localhost:5173',](http://localhost:5173',)
    setupNodeEvents(on, config) {
      return config;
    },
  },
});

```text
### cypress/e2e/family-landing.cy.ts

```typescript
describe('Family Landing Conversion Flow', () => {
  it('should complete full conversion flow', () => {
    cy.visit('/family');

    // Click CTA
    cy.contains('Probar Gratis Ahora').click();

    // Fill form
    cy.get('input[placeholder="María"]').type('María García');
    cy.get('input[placeholder="maria@ejemplo.com"]').type('maria@example.com');

    // Submit
    cy.contains('Comenzar Mi Prueba Gratis').click();

    // Verify success
    cy.contains('¡Bienvenido!').should('be.visible');
  });
});

```text
---

## 8. CI/CD INTEGRATION

### GitHub Actions (.github/workflows/test.yml)

```yaml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:

      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: 18

      - run: npm install
      - run: npm run test:coverage
      - uses: codecov/codecov-action@v3
        with:
          files: ./coverage/lcov.info

```text
---

## 9. DEBUGGING TESTS

### Console Logging

```typescript
it('should debug form state', async () => {
  const { debug } = render(<MyForm />);

  // Print DOM to console
  debug();

  // Or screen.debug()
  screen.debug();
});

```text
### Testing Library Queries

```typescript
// Find by role (preferred)
screen.getByRole('button', { name: /Submit/i });

// Find by label
screen.getByLabelText(/Email/i);

// Find by placeholder
screen.getByPlaceholderText(/Email/i);

// Find by text
screen.getByText(/Submit/i);

// Find by test ID
screen.getByTestId('submit-btn');

```text
---

## 10. COMMON PITFALLS & SOLUTIONS

| Problem                                 | Solution                                                       |
| --------------------------------------- | -------------------------------------------------------------- |
| "Element not found"                     | Use `screen.debug()` to inspect DOM                            |
| Async timing issues                     | Use `waitFor()` with appropriate timeout                       |
| Focus not working                       | Ensure elements are focusable (button, input, etc.)            |
| Aria attributes not updating            | Check if state is being updated via `fireEvent` or `userEvent` |
| Tests passing locally but failing in CI | Check Node version, install all dependencies                   |

---

## RESUMEN

Testing comprehensivo asegura:

- ✅ Formularios funcionan correctamente
- ✅ Validación previene datos inválidos
- ✅ Usuarios pueden navegar con teclado
- ✅ Pantallas funcionan en todos los tamaños
- ✅ Conversión se trackea correctamente
- ✅ Sin regresiones en PRs

**Meta**: >80% coverage en componentes críticos (forms, landings, CTAs)
````
