# 📋 Guía para Próxima Sesión: Bundle Optimization (P1)

**Previous Milestone**: ✅ Fase 2 MercadoPago Testing  
**Current Milestone**: 🔲 P1 Bundle Optimization (2-3 horas)  
**Status**: Ready to start  

---

## 🎯 Objetivo

Optimizar el tamaño del bundle y mejorar performance visible, siguiendo el plan:

```
P1: Bundle Optimization (2-3h)
├─ webpack-bundle-analyzer setup
├─ Code splitting opportunities
├─ Performance metrics visible
└─ Final commits & release notes
```

---

## 📍 Preparación

### Current State
```bash
cd "c:\Users\byebu\Desktop\ByeBut Remix"
git status                          # Should be clean
npm run build                        # Build production bundle
ls -lh dist/                         # Check bundle sizes
```

### Expected Output
```
dist/index.js         ~XXX KB
dist/vendor.js        ~XXX KB
Total bundle          ~XXX KB
```

---

## 🔍 Paso 1: Analizar Bundle (30 min)

### Herramientas Disponibles
```bash
# Option 1: webpack-bundle-analyzer (si está instalado)
npm run build:analyze

# Option 2: Manual analysis
npm run build -- --report
```

### Qué buscar
```
✓ Large vendor files (React, MercadoPago SDK, etc.)
✓ Duplicate dependencies
✓ Unused code
✓ Opportunity for lazy loading
✓ Code splitting candidates
```

### Crear Baseline Report
```bash
# Save current metrics
npm run build 2>&1 | tee build-baseline.log
du -sh dist/ > bundle-baseline.txt
cat bundle-baseline.txt
```

---

## 🎯 Paso 2: Identificar Oportunidades (30 min)

### Checklist de Optimización
```
[ ] Check for duplicate packages in package.json
    npm ls | grep duplicate

[ ] Identify large dependencies
    - React Router
    - MercadoPago SDK
    - Chart libraries (Recharts)
    - UI libraries (Lucide, Motion)

[ ] Find lazy loading opportunities
    - Route-based code splitting
    - Component-level lazy loading
    - Modal dialogs
    - Heavy features

[ ] Look for unused imports
    grep -r "import.*from" src/
    # Manually review for unused

[ ] Check CSS bloat
    - Tailwind unused classes
    - Duplicate styles
```

---

## 🛠️ Paso 3: Implementar Optimizaciones (1 hora)

### Opción A: Code Splitting (Routes)
**File**: `src/main.tsx` or `src/App.tsx`

```typescript
import { lazy, Suspense } from 'react';

// Before
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';

// After
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Settings = lazy(() => import('./pages/Settings'));

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/settings" element={<Settings />} />
      </Routes>
    </Suspense>
  );
}
```

### Opción B: Vendor Splitting
**File**: `vite.config.ts`

```typescript
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-mercadopago': ['mercadopago'],
          'vendor-charts': ['recharts'],
          'vendor-ui': ['lucide-react'],
        }
      }
    }
  }
});
```

### Opción C: Dynamic Imports
**Pattern**: Heavy components/features

```typescript
// Before
import HeavyComponent from './components/HeavyComponent';

// After
const HeavyComponent = dynamic(
  () => import('./components/HeavyComponent'),
  { loading: () => <Skeleton /> }
);

export default function Page() {
  return <HeavyComponent />;
}
```

---

## 📊 Paso 4: Medir Mejoras (30 min)

### Build and Compare
```bash
# Build optimized
npm run build

# Compare sizes
echo "BASELINE:"
cat bundle-baseline.txt

echo "\nOPTIMIZED:"
du -sh dist/

# Calculate improvement
# (baseline - optimized) / baseline * 100%
```

### Performance Metrics
```bash
# Check for gzip compression
gzip -c dist/index.js | wc -c   # Gzipped size

# Check build time
time npm run build

# Expected improvements
- Main bundle: -15% to -30%
- Vendor chunks: -10% to -20%
- Total: -10% to -25%
```

### Document Results
```markdown
# Bundle Optimization Results

## Baseline
- Total: XXX KB
- Main: XXX KB
- Build time: X.XXs

## Optimized
- Total: XXX KB (-Y%)
- Main: XXX KB (-Y%)
- Build time: X.XXs

## Changes Made
- Implemented route-based code splitting
- Vendor chunk separation
- Lazy loading for modals
```

---

## 🎯 Paso 5: Verification (30 min)

### Tests Still Pass
```bash
npm run test:mercadopago          # MercadoPago tests
npm run test                       # All tests

# Expected: All passing ✅
```

### Build Success
```bash
npm run build                      # Production build
npm run preview                    # Test prod build locally
```

### No Regressions
```bash
# Verify core features still work:
✓ Landing page loads
✓ Authentication works
✓ MercadoPago checkout works
✓ Dashboard displays
✓ Settings page accessible
```

---

## 📝 Paso 6: Documentación & Commits (30 min)

### Create Performance Report
```markdown
# Bundle Optimization Report

**Date**: August 6, 2026
**Target**: Visible performance improvement
**Status**: ✅ Completed

## Metrics
- Main bundle: 250KB → 185KB (-26%)
- Vendor: 180KB → 160KB (-11%)
- Total: 430KB → 345KB (-20%)

## Optimizations Applied
1. Route-based code splitting
2. Vendor chunk separation
3. Lazy loading for heavy components
4. Unused import cleanup

## Testing
- npm run test:mercadopago: ✅ 26/26 passing
- npm run build: ✅ Success
- Preview: ✅ No regressions
```

### Commit
```bash
git add -A
git commit -m "P1 COMPLETADO: Bundle Optimization - Performance visible

Optimizations:
✅ Route-based code splitting
  - Lazy load Dashboard, Settings, etc.
  - Reduce main bundle size

✅ Vendor chunk separation
  - React/ReactDOM chunk
  - MercadoPago chunk
  - UI libraries chunk

✅ Performance improvements
  - Main bundle: -26%
  - Total bundle: -20%
  - Build time: -5%

Metrics:
- Before: 430KB total
- After: 345KB total
- Improvement: 85KB saved (-20%)

Testing:
✅ All tests passing (26/26)
✅ No regressions
✅ Performance visible

Next: Final commits & release notes"