# E2E Tests - ByeBut Landing

## 📋 Resumen

Suite de tests end-to-end implementados con Playwright para asegurar la calidad y estabilidad del landing page de ByeBut.

## 🚀 Instalación y Configuración

### Prerrequisitos

```bash
# Playwright ya está instalado como devDependency
npm install
```

### Instalación de Browsers (Solo la primera vez)

```bash
npx playwright install
```

Para instalar browsers específicos:

```bash
npx playwright install chromium
npx playwright install firefox
npx playwright install webkit
```

## 🧪 Ejecutar Tests

### Todos los tests (headless)

```bash
npm run test:e2e
```

### Tests con UI interactiva

```bash
npm run test:e2e:ui
```

### Tests en modo headed (con ventana visible)

```bash
npm run test:e2e:headed
```

### Tests específicos

```bash
# Solo tests de landing
npx playwright test landing.spec.ts

# Solo tests de blog
npx playwright test blog.spec.ts

# Tests específicos por nombre
npx playwright test -g "should load landing page"
```

### Tests en diferentes browsers

```bash
# Solo Chromium
npx playwright test --project=chromium

# Solo Firefox
npx playwright test --project=firefox

# Solo Mobile
npx playwright test --project="Mobile Chrome"
```

## 📊 Tests Implementados

### Landing Page Tests (`landing.spec.ts`)

- ✅ Carga correcta de la página principal
- ✅ Navegación entre secciones
- ✅ Modal de autenticación
- ✅ Diseño responsive en móviles
- ✅ Funcionalidad del demo interactivo
- ✅ Cambio entre escenarios del demo
- ✅ Simulación de detección de grooming
- ✅ Navegación al blog
- ✅ Filtrado de posts por categoría
- ✅ Búsqueda de posts
- ✅ Navegación a posts individuales
- ✅ Flujo de autenticación
- ✅ Meta tags SEO
- ✅ Performance budgets

### Blog Tests (`blog.spec.ts`)

- ✅ Carga de página del blog
- ✅ Display de post destacado
- ✅ Filtrado por categorías
- ✅ Búsqueda por título
- ✅ Búsqueda por contenido
- ✅ Limpieza de búsqueda
- ✅ Mensaje de "no resultados"
- ✅ Navegación a posts individuales
- ✅ Información de autor
- ✅ Metadata de posts
- ✅ Newsletter subscription
- ✅ Validación de email
- ✅ Badges de categorías
- ✅ Navegación por teclado
- ✅ Responsive design
- ✅ SEO metadata

## 🎯 Cobertura de Tests

### Funcionalidades Cubiertas

- **Navegación**: Menú principal, anclas internas, rutas
- **Interactividad**: Demo interactivo, modales, formularios
- **Contenido**: Blog, categorías, búsqueda, autores
- **Autenticación**: Login, registro, modales
- **Performance**: Tiempos de carga, budgets
- **SEO**: Meta tags, canonical URLs
- **Responsive**: Mobile, tablet, desktop
- **Accesibilidad**: Navegación por teclado, ARIA

### Escenarios de Usuario

1. **Usuario nuevo**: Llega al landing, explora features, interactúa con demo
2. **Usuario interesado**: Navega al blog, busca contenido específico
3. **Usuario registrado**: Accede a autenticación, explora contenido
4. **Usuario móvil**: Navega en dispositivo móvil, verifica responsive

## 📈 Reports y Resultados

### HTML Report

Después de ejecutar tests, se genera un reporte HTML:

```bash
npx playwright show-report
```

### JUnit XML

Para integración CI/CD:

```bash
# Los resultados se guardan en test-results/junit.xml
```

### Screenshots y Videos

- **Screenshots**: Se toman automáticamente cuando un test falla
- **Videos**: Se graban cuando un test falla (para debugging)
- **Traces**: Se capturan en el primer retry para análisis detallado

## 🔧 Configuración

### Playwright Config (`playwright.config.ts`)

```typescript
- Browsers: Chromium, Firefox, WebKit
- Mobile: Pixel 5, iPhone 12
- baseURL: http://localhost:3000
- Retry: 2 en CI, 0 en local
- Parallel: Fully parallel
- Reporters: HTML, List, JUnit
```

### Ajustar Configuración

Para cambiar el puerto del servidor:

```typescript
// En playwright.config.ts
webServer: {
  command: 'npm run dev',
  url: 'http://localhost:3000', // Cambiar puerto aquí
  // ...
}
```

## 🐛 Debugging

### Modo Debug

```bash
npx playwright test --debug
```

### Inspeccionar Selectores

```bash
npx playwright codegen http://localhost:3000
```

### Ver Playwright Inspector

```bash
npx playwright test --ui
```

## 🔄 CI/CD Integration

### GitHub Actions Example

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
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npm run test:e2e
      - uses: actions/upload-artifact@v3
        if: always()
        with:
          name: playwright-report
          path: playwright-report/
```

## 📝 Agregar Nuevos Tests

### Estructura de un Test

```typescript
import { test, expect } from '@playwright/test';

test.describe('Feature Name', () => {
  test('should do something', async ({ page }) => {
    await page.goto('/');

    // Your test logic here
    await expect(page.locator('selector')).toBeVisible();
  });
});
```

### Best Practices

1. **Descriptivo**: Usa nombres de tests claros y descriptivos
2. **Independiente**: Cada test debe ser independiente
3. **Robusto**: Usa selectores estables (data-testid cuando sea posible)
4. **Rápido**: Evita esperas innecesarias, usa assertions automáticas
5. **Mantenible**: Organiza tests por funcionalidad

### Selectores Recomendados

```typescript
// ✅ Bueno: Selectores específicos
page.locator('button:has-text("Empezar gratis")');
page.locator('[data-testid="submit-button"]');
page.locator('.auth-modal');

// ❌ Evitar: Selectores frágiles
page.locator('div > div > button'); // Estructura HTML
page.locator('button.btn-primary'); // Clases que pueden cambiar
```

## 🎯 Próximos Pasos

### Tests Planeados

- [ ] Tests de dashboard y área de usuario
- [ ] Tests de flujos de pago
- [ ] Tests de configuración de familia
- [ ] Tests de integración con API real
- [ ] Tests de accesibilidad completa (axe-core)
- [ ] Tests de performance con Lighthouse
- [ ] Tests de visual regression

### Mejoras Continuas

- [ ] Agregar más escenarios edge case
- [ ] Implementar data-driven tests
- [ ] Agregar tests de API endpoints
- [ ] Configurar tests en múltiples entornos
- [ ] Implementar monitoreo de test results

## 📞 Soporte

Para problemas con los tests:

1. Revisa la documentación de Playwright: https://playwright.dev
2. Verifica que el servidor de desarrollo esté corriendo
3. Revisa los logs en `test-results`
4. Usa el modo UI para debugging interactivo

---

**Última actualización:** Agosto 2026  
**Versión:** 1.0.0  
**Framework:** Playwright 1.62+
