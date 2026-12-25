> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Pre-Merge Validation Checklist - August 2026 Changes

## ✅ Validation Before Merging to Main

### Build & Compilation

- [ ] `npm install` completes without errors
- [ ] `npm run build` succeeds (Vite)
- [ ] `npm run type-check` passes (TypeScript)
- [ ] `npx tsc --noEmit` completes (strict mode)
- [ ] No console errors in browser dev tools

### Backend Services

- [ ] `npm run dev:server` starts without errors
- [ ] Backend health check: `curl http://localhost:3001/api/health`
- [ ] Rust sidecar: `cd rust-sidecar && cargo check` succeeds
- [ ] Database migrations: `supabase migration list` shows all migrations

### Frontend Functionality

- [ ] Landing page loads at `http://localhost:3100`
- [ ] Authentication flow works (login, logout, callback)
- [ ] Dashboard accessible after login
- [ ] Language switching works (ES/EN/PT)
- [ ] Theme toggle works (light/dark)
- [ ] No console errors on any page

### Specific Changes

- [ ] `rust-sidecar/` is versionable (not in .gitignore)
- [ ] `src/components/layout/AppRouter.tsx` imports compile
- [ ] MercadoPago throws error if `MERCADOPAGO_ACCESS_TOKEN` missing
- [ ] `migrations/.DEPRECATED/` contains legacy SQL files
- [ ] `supabase/migrations/README.md` explains migration system
- [ ] `landing-next/package.json` uses port 3002
- [ ] React version is 19.2.8 in both root and landing-next
- [ ] Context files exist and export correctly
- [ ] Test utilities properly set up

### Tests

- [ ] `npm run test` passes (unit/integration tests)
- [ ] `npm run test:coverage` generates report
- [ ] `npm run test:e2e` passes (E2E tests)
- [ ] No TypeScript errors in test files
- [ ] Context tests pass (ThemeContext.test.tsx)

### Git Repository

- [ ] `git status` shows expected file changes
- [ ] `git diff` shows correct modifications
- [ ] No unintended file deletions
- [ ] `.gitignore` changes are correct
- [ ] Rust-sidecar directory is visible: `git ls-files | grep "rust-sidecar"`

### Documentation

- [ ] All new docs created with clear sections
- [ ] Code examples are syntactically correct
- [ ] References and links are accurate
- [ ] README updated if needed
- [ ] Changelog entry added

### Performance

- [ ] Page load time acceptable (< 3s)
- [ ] No memory leaks detected
- [ ] No excessive re-renders from Context changes
- [ ] Bundle size not increased significantly

### Security

- [ ] No hardcoded secrets in any files
- [ ] Environment variables properly configured
- [ ] Payment simulation properly disabled
- [ ] Sensitive files not in git history
- [ ] `.env*` files not committed (only `.env.example`)

---

## 🔍 Code Review Checklist

### Rust-sidecar Changes

- [ ] `.gitignore` line 92 correctly references removal
- [ ] CI/CD workflows reference rust-sidecar correctly
- [ ] Build artifacts still excluded (.gitignore)

### Frontend Imports

- [ ] `AppRouter.tsx` only imports existing components
- [ ] All lazy imports resolve to actual files
- [ ] No circular dependencies
- [ ] Type definitions correct

### Payment Changes

- [ ] MercadoPago error path tested
- [ ] Non-production environments can still simulate
- [ ] Webhook handling preserves original behavior
- [ ] API routes return proper error responses

### Migration Consolidation

- [ ] Supabase migrations total: 36 files
- [ ] Legacy migrations archived in `.DEPRECATED/`
- [ ] Migration naming convention consistent (timestamps)
- [ ] README explains usage correctly

### Context Implementation

- [ ] Context providers properly initialized
- [ ] Custom hooks throw errors outside provider
- [ ] localStorage persistence working
- [ ] TypeScript types exported correctly
- [ ] No runtime warnings about stale closures

### Test Coverage

- [ ] Test utils properly wrap with all providers
- [ ] Example test (ThemeContext) passes
- [ ] Coverage config includes critical paths
- [ ] Test helper functions documented

---

## 📊 Metrics Before Merge

| Check             | Expected | Actual | Status |
| ----------------- | -------- | ------ | ------ |
| TypeScript errors | 0        | ?      | ⏳     |
| ESLint warnings   | 0        | ?      | ⏳     |
| Build time        | < 60s    | ?      | ⏳     |
| Test pass rate    | 100%     | ?      | ⏳     |
| Coverage          | 60%+     | ?      | ⏳     |
| Bundle size delta | < 50KB   | ?      | ⏳     |

---

## 🚀 Pre-Production Checks

### Staging Environment

- [ ] Deploy to staging succeeds
- [ ] All tests pass on staging
- [ ] Smoke tests pass (login, payment flow, GDPR operations)
- [ ] Performance benchmarks acceptable
- [ ] Error logging working correctly

### Production Readiness

- [ ] Feature flags configured correctly
- [ ] Environment variables set in production
- [ ] Database migrations applied
- [ ] Rollback plan documented
- [ ] Team on standby for deployment

---

## ✅ Final Sign-Off

### Frontend Lead

- [ ] Code review complete
- [ ] Functionality verified
- [ ] Performance acceptable

### Backend Lead

- [ ] Payment changes validated
- [ ] Migration system tested
- [ ] API changes documented

### QA Lead

- [ ] All test cases passed
- [ ] Regression testing complete
- [ ] E2E scenarios verified

### DevOps/Architect

- [ ] Infrastructure ready
- [ ] CI/CD pipelines configured
- [ ] Rollback procedures documented

---

## 📝 Sign-Off

| Role             | Name              | Date    | Status |
| ---------------- | ----------------- | ------- | ------ |
| Frontend Lead    | _________________ | _______ | ⏳     |
| Backend Lead     | _________________ | _______ | ⏳     |
| QA Lead          | _________________ | _______ | ⏳     |
| DevOps/Architect | _________________ | _______ | ⏳     |

---

## 🔗 Related Documentation

- `docs/AUGUST_2026_RESOLUTION_SUMMARY.md` - Overview of all changes
- `docs/CONTEXT_API_USAGE_GUIDE.md` - How to use new Context API
- `docs/LANDING_PAGES_STRATEGY.md` - Landing page consolidation
- `docs/PORT_ARCHITECTURE.md` - Port configuration
- `docs/TEST_COVERAGE_IMPROVEMENT_PLAN.md` - Testing roadmap

---

## 📞 Support

If any check fails, contact:

- **Frontend issues:** @frontend-lead
- **Backend issues:** @backend-lead
- **Testing issues:** @qa-lead
- **DevOps issues:** @devops-lead

---

## Commands to Run (In Order)

```bash
# 1. Clean install
npm ci

# 2. Type check
npm run type-check

# 3. Build
npm run build

# 4. Unit tests
npm run test

# 5. E2E tests
npm run test:e2e

# 6. Coverage
npm run test:coverage

# 7. Verify git status
git status

# 8. Review changes
git diff --stat

# 9. Final check
npm run validate:security
```

---

## Expected File Changes

### New Files (12 docs + 7 contexts + 1 test utils)

```
docs/AUGUST_2026_RESOLUTION_SUMMARY.md
docs/CONTEXT_API_IMPLEMENTATION_PLAN.md
docs/CONTEXT_API_USAGE_GUIDE.md
docs/LANDING_PAGES_STRATEGY.md
docs/PORT_ARCHITECTURE.md
docs/VERSION_SYNC_GUIDELINES.md
docs/TEST_COVERAGE_IMPROVEMENT_PLAN.md
migrations/MIGRATION_CONSOLIDATION.md
migrations/DEPRECATED_SCRIPTS_README.md
supabase/migrations/README.md
src/contexts/ThemeContext.tsx
src/contexts/I18nContext.tsx
src/contexts/AppUIContext.tsx
src/contexts/index.ts
src/hooks/useTheme.ts
src/hooks/useI18n.ts
src/hooks/useAppUI.ts
src/test/test-utils.tsx
src/contexts/__tests__/ThemeContext.test.tsx
```

### Modified Files (3)

```
.gitignore (rust-sidecar removed)
package.json (React 19.0.1 → 19.2.8)
landing-next/package.json (port 3001 → 3002)
server/services/mercadoPago.ts (payment simulation removed)
src/components/layout/AppRouter.tsx (imports fixed)
migrations/ (reorganized with .DEPRECATED/ subdirectory)
```

---

## Deployment Order

1. **Code Review** → Approve
2. **Testing** → Pass all tests
3. **Staging Deploy** → Verify
4. **Monitoring** → No errors for 1 hour
5. **Production Deploy** → During low-traffic window

---

## Rollback Plan

If issues arise:

1. Revert commit: `git revert [commit-hash]`
2. Push to staging first
3. Verify rollback
4. Deploy rolled-back version to production
5. Investigate root cause
6. Create fix in new PR

---

Created: August 6, 2026
Last Modified: August 6, 2026
Version: 1.0
