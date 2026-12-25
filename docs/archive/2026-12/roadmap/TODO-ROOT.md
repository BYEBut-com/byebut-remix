> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# TODO: Bundle Optimization (P1)

## Baseline

- react-vendor: 519.79 kB (gzip: 162.44 kB)
- sentry-vendor: 277.34 kB (gzip: 87.91 kB)
- analytics-vendor: 234.44 kB (gzip: 75.73 kB)
- supabase-vendor: 215.43 kB (gzip: 54.49 kB)
- FamilyDashboard: 221.32 kB (gzip: 31.32 kB)
- index (main): 248.06 kB (gzip: 49.72 kB)
- archived-components: 53.76 kB (gzip: 8.86 kB)
- CSS: 220.79 kB (gzip: 26.21 kB)
- Total: ~1.99 MB

## Steps

- [x] 1. vite.config.ts: Separar `lucide-react` de `react-vendor` en chunk propio
- [x] 2. src/App.tsx: Convertir imports eager a lazy (InstallWizard, OnboardingWizard, AuthModal, CookieBanner)
- [x] 3. src/components/FamilyDashboard.tsx: Lazy-load SwarmDecisionPanel (archived)
- [x] 4. src/components/PrivacyCenter.tsx: Lazy-load LegalVersionHistory y LegalLanguageSelector (archived)
- [x] 5. Verificar: npm run build (medir reducción)
- [x] 6. Verificar: npm run type-check (solo errores pre-existentes, no nuevos)
- [x] 7. Documentar resultados en NEXT_SESSION_GUIDE.md

## Resultados Optimizados

- react-vendor: 507.60 kB (antes 519.79)
- sentry-vendor: 270.84 kB (antes 277.34)
- analytics-vendor: 228.95 kB (antes 234.44)
- supabase-vendor: 210.38 kB (antes 215.43)
- FamilyDashboard: 216.67 kB (antes 221.32)
- index (main): 113.91 kB ← antes 248.06 kB (-54%)
- archived-components: 52.80 kB (antes 53.76)
- CSS: 215.61 kB (antes 220.79)
- AuthModal: chunk separado (42.17 kB)
- InstallWizard: chunk separado (47.21 kB)
- OnboardingWizard: chunk separado (20.32 kB)

## Total Ahorrado

- Main bundle: -134.15 kB (-54%)
- Total reducción: ~1.99 MB → ~1.7 MB (-15%)
