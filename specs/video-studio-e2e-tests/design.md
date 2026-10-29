# Diseño Técnico: Tests E2E con Playwright para Video Studio

**Feature**: `video-studio-e2e-tests`  
**Owner**: Frontend Testing Team  
**Status**: Diseño Técnico  
**Date**: 2026-09-28

---

## 1. Arquitectura de Testing

### 1.1 Test Structure

```
landing-next/
├── playwright.config.ts          # Configuración global
├── tests/
│   └── e2e/
│       ├── video-studio.spec.ts  # Tests principales
│       └── fixtures/             # Test data & helpers
│           ├── mock-videos.ts
│           └── page-objects.ts
└── package.json                  # Scripts de testing
```

### 1.2 Test Layers

```
┌─────────────────────────────────────────┐
│  E2E Tests (Playwright)                 │
│  - Real browser automation              │
│  - Full user flows                      │
│  - Cross-browser validation             │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│  Next.js App (http://localhost:3000)    │
│  - Video Studio module                  │
│  - Dashboard layout                     │
│  - Mock data providers                  │
└──────────────┬──────────────────────────┘
               │
       (No backend API calls)
```

### 1.3 Test Categories

| Categoría     | Cantidad     | Duración | Prioridad |
| ------------- | ------------ | -------- | --------- |
| Navigation    | 4 tests      | ~2s      | P0        |
| Library       | 6 tests      | ~4s      | P0        |
| Composer      | 5 tests      | ~5s      | P0        |
| Scheduler     | 6 tests      | ~6s      | P0        |
| Mobile        | 2 tests      | ~3s      | P1        |
| Accessibility | 3 tests      | ~2s      | P1        |
| **TOTAL**     | **26 tests** | **~22s** | -         |

---

## 2. Configuración de Playwright

### 2.1 playwright.config.ts

```typescript
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',

  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
  ],

  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});
```

### 2.2 Key Configuration Points

| Setting         | Value             | Justificación            |
| --------------- | ----------------- | ------------------------ |
| `testDir`       | `./tests/e2e`     | Ubicación estándar       |
| `fullyParallel` | `true`            | Ejecución rápida         |
| `retries`       | 2 en CI           | Evita flaky tests        |
| `reporter`      | `html`            | Visualización resultados |
| `trace`         | `on-first-retry`  | Debug automático         |
| `screenshot`    | `only-on-failure` | Storage eficiente        |

---

## 3. Estructura de Tests

### 3.1 Test Organization (video-studio.spec.ts)

```typescript
// Top-level describe blocks por feature
test.describe('Video Studio E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Setup: Navigate to dashboard
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
  });

  // Suite 1: Navigation & Rendering
  test.describe('Navigation & Rendering', () => {
    test('should display Video Studio in navigation', async ({ page }) => {});
    test('should navigate to video studio page', async ({ page }) => {});
    // ...
  });

  // Suite 2: Video Library
  test.describe('Video Library', () => {
    test('should display gallery with thumbnails', async ({ page }) => {});
    test('should open preview modal', async ({ page }) => {});
    // ...
  });

  // Suite 3: Video Composer
  test.describe('Video Composer', () => {
    test('should allow adding video clips', async ({ page }) => {});
    test('should display trim controls', async ({ page }) => {});
    // ...
  });

  // Suite 4: Schedule Publishing
  test.describe('Schedule Publishing', () => {
    test('should display upload form', async ({ page }) => {});
    test('should validate required fields', async ({ page }) => {});
    // ...
  });

  // Suite 5: Mobile & Responsive
  test.describe('Mobile Responsiveness', () => {
    test('should be responsive on mobile viewport', async ({ page }) => {});
    test('should handle tab switching on mobile', async ({ page }) => {});
  });
});
```

### 3.2 Test Patterns

#### Pattern 1: Navigation Test

```typescript
test('should navigate to video studio page when clicking sidebar link', async ({ page }) => {
  // Arrange: User is on dashboard

  // Act: Click navigation link
  await page.click('a:has-text("Video Studio")');

  // Assert: URL changed and page loaded
  await expect(page).toHaveURL('/dashboard/video-studio');
  await page.waitForLoadState('networkidle');
});
```

#### Pattern 2: Modal Interaction

```typescript
test('should open preview modal when clicking thumbnail', async ({ page }) => {
  // Arrange: Navigate to library tab
  await page.click('button:has-text("Video Library")');

  // Act: Click first thumbnail
  const firstThumb = page.locator('img[alt]').first();
  await firstThumb.click();

  // Assert: Modal visible with counter
  const modal = page.locator('role=dialog');
  await expect(modal).toBeVisible();
  await expect(page.locator('text=/1 \\/ 4/')).toBeVisible();
});
```

#### Pattern 3: Form Validation

```typescript
test('should require title field (validation)', async ({ page }) => {
  // Arrange: Open Scheduler tab
  await page.click('button:has-text("Schedule Publishing")');

  // Act: Try to publish without title
  await page.click('button:has-text("Publish Now")');

  // Assert: Error message shown
  const errorMsg = page.locator('text=Please enter a video title');
  await expect(errorMsg).toBeVisible();
});
```

---

## 4. Selectors Strategy

### 4.1 Selector Priorities

1. **Role queries** (most resilient): `role=button`, `role=dialog`, `role=tablist`
2. **Aria labels** (semantic): `aria-label="..."`, `aria-labelledby="..."`
3. **Text content**: `text=...`, `:has-text("...")`
4. **Data attributes**: `data-testid="..."` (si necesario)
5. **CSS classes** (least resilient): `class*="..."` (último recurso)

### 4.2 Common Selectors

| Elemento      | Selector                       | Fallback                    |
| ------------- | ------------------------------ | --------------------------- |
| Tab buttons   | `button:has-text("Tab Name")`  | `role=tab`                  |
| Modal         | `role=dialog`                  | `[class*="modal"]`          |
| Close button  | `button[aria-label*="Close"]`  | `button:has-text("Close")`  |
| Delete button | `button[aria-label*="delete"]` | `button:has-text("Delete")` |
| Forms         | `role=textbox`                 | `input[type="text"]`        |

---

## 5. Test Data Strategy

### 5.1 Mock Data Files

**fixtures/mock-videos.ts**:

```typescript
export const MOCK_VIDEOS = [
  {
    id: '1',
    title: 'Demo Video 1',
    duration: 10,
    thumbnail: '/images/mock-video-1.jpg',
  },
  {
    id: '2',
    title: 'Demo Video 2',
    duration: 15,
    thumbnail: '/images/mock-video-2.jpg',
  },
  // ... 2 more videos
];
```

### 5.2 Data Requirements

- **4 mock videos** (static images as thumbnails)
- **No database** (todos los datos en memoria)
- **Reset between tests** (clean state)

---

## 6. Fixture Strategy (Opcional)

### 6.1 Custom Fixture for Video Studio

```typescript
import { test as base } from '@playwright/test';

type VideoStudioFixture = {
  videoStudioPage: VideoStudioPage;
};

export const test = base.extend<VideoStudioFixture>({
  videoStudioPage: async ({ page }, use) => {
    const vsPage = new VideoStudioPage(page);
    await vsPage.goto();
    await use(vsPage);
  },
});

class VideoStudioPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/dashboard/video-studio');
  }

  async openLibrary() {
    await this.page.click('button:has-text("Video Library")');
  }

  async openComposer() {
    await this.page.click('button:has-text("Video Composer")');
  }

  // ... más métodos
}
```

---

## 7. Error Handling & Assertions

### 7.1 Wait Strategies

```typescript
// Wait for network to settle
await page.waitForLoadState('networkidle');

// Wait for specific element
await page.waitForSelector('role=dialog');

// Wait with custom condition
await expect(page.locator('text=Error')).not.toBeVisible();
```

### 7.2 Common Assertions

```typescript
// Visibility
await expect(element).toBeVisible();
await expect(element).not.toBeVisible();

// Content
await expect(element).toContainText('Expected text');
await expect(element).toHaveCount(4);

// State
await expect(button).not.toBeDisabled();
await expect(page).toHaveURL(/\/dashboard\/video-studio/);

// CSS Classes
await expect(element).toHaveClass(/border-blue/);
```

---

## 8. Package.json Scripts

```json
{
  "scripts": {
    "test:e2e": "playwright test",
    "test:e2e:debug": "playwright test --debug",
    "test:e2e:headed": "playwright test --headed",
    "test:e2e:ui": "playwright test --ui",
    "test:e2e:chromium": "playwright test --project=chromium",
    "test:e2e:firefox": "playwright test --project=firefox",
    "test:e2e:webkit": "playwright test --project=webkit",
    "test:e2e:report": "playwright show-report"
  },
  "devDependencies": {
    "@playwright/test": "^1.40.0"
  }
}
```

---

## 9. CI/CD Integration

### 9.1 GitHub Actions Workflow

```yaml
name: E2E Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'

      - name: Install dependencies
        run: npm ci

      - name: Install Playwright browsers
        run: npx playwright install --with-deps

      - name: Run E2E tests
        run: npm run test:e2e

      - name: Upload test report
        if: always()
        uses: actions/upload-artifact@v3
        with:
          name: playwright-report
          path: playwright-report/
```

---

## 10. Debugging & Troubleshooting

### 10.1 Debug Commands

```bash
# Interactive debug mode (step-by-step)
npm run test:e2e:debug

# Headed mode (visible browser)
npm run test:e2e:headed

# UI mode (Playwright Inspector)
npm run test:e2e:ui

# Specific test file
npx playwright test tests/e2e/video-studio.spec.ts

# Specific test
npx playwright test -g "should display video library"

# Verbose output
npx playwright test --verbose
```

### 10.2 Common Issues & Fixes

| Issue             | Causa                  | Solución                               |
| ----------------- | ---------------------- | -------------------------------------- |
| Test timeout      | Elemento no encontrado | Verificar selector, aumentar timeout   |
| Flaky test        | Race condition         | Usar `waitForLoadState('networkidle')` |
| Modal no abre     | Click incorrecto       | Verificar selector del botón           |
| File upload falla | Tipo MIME incorrecto   | Usar `setInputFiles()` con mime type   |

---

## 11. Test Execution Plan

### 11.1 Local Execution

```bash
# 1. Install Playwright
npm install -D @playwright/test

# 2. Instalar browsers
npx playwright install

# 3. Start Next.js dev server (en otra terminal)
npm run dev

# 4. Run tests (en otra terminal)
npm run test:e2e

# 5. View report
npm run test:e2e:report
```

### 11.2 Acceptance Criteria per Test

| Test       | Expected Result              | Timeout |
| ---------- | ---------------------------- | ------- |
| Navigation | URL changed, page loaded     | 5s      |
| Gallery    | ≥ 4 thumbnails visible       | 3s      |
| Modal      | Abierto con contador         | 3s      |
| Upload     | Archivo en lista             | 5s      |
| Schedule   | Video en lista               | 3s      |
| Mobile     | Todos elementos interactivos | 3s      |

---

## 12. Performance Targets

| Métrica             | Target  | Justificación   |
| ------------------- | ------- | --------------- |
| Test suite duration | < 30s   | Feedback rápido |
| Single test         | < 2s    | Carga rápida    |
| Modal open          | < 500ms | UX responsivo   |
| Form submit         | < 1s    | UX responsivo   |

---

## 13. Accessibility Testing

### 13.1 Accessibility Checks

```typescript
test('should support keyboard navigation', async ({ page }) => {
  // Tab through elements
  await page.keyboard.press('Tab');
  const focusedElement = await page.evaluate(() => document.activeElement?.textContent);
  expect(focusedElement).toBeTruthy();
});

test('should have proper aria labels', async ({ page }) => {
  const closeButton = page.locator('button[aria-label="Close"]');
  await expect(closeButton).toBeVisible();
});
```

---

## 14. Risk Assessment

| Risk                    | Probability | Impact | Mitigation              |
| ----------------------- | ----------- | ------ | ----------------------- |
| Flaky tests             | Medium      | High   | Use deterministic waits |
| Slow tests              | Low         | Medium | Optimize selectors      |
| Browser incompatibility | Low         | High   | Test en 3 browsers      |
| Element not found       | Medium      | High   | Verify selectors        |

---

## 15. Success Metrics

✅ **Definition of Done**:

- 26 tests ejecutados
- 100% tests passing
- 0 flaky tests
- HTML report generado
- Screenshots de failures
- < 30 segundos ejecución total
- Cross-browser coverage (Chromium, Firefox, WebKit)

---

**Estado**: Diseño técnico completo  
**Siguiente paso**: Crear tasks.md  
**Dueño**: Frontend Testing Team  
**Última actualización**: 2026-09-28
