# Dependency Version Synchronization - August 2026

## Overview

This document establishes guidelines for keeping React and other critical dependencies synchronized across the ByeBut Remix monorepo.

## Current Versions (Synchronized)

### Core Framework

| Package            | Version | Usage              |
| ------------------ | ------- | ------------------ |
| `react`            | 19.2.8  | All React packages |
| `react-dom`        | 19.2.8  | All React packages |
| `@types/react`     | 19.2.17 | Root (main app)    |
| `@types/react-dom` | 19.2.3  | Root (main app)    |

### Next.js (landing-next - DEPRECATED)

| Package     | Version | Note                      |
| ----------- | ------- | ------------------------- |
| `next`      | 16.3.0  | Being deprecated          |
| `react`     | 19.2.8  | ✅ Synchronized with root |
| `react-dom` | 19.2.8  | ✅ Synchronized with root |

## Changes Made (August 2026)

### ✅ Completed

- [x] Updated `package.json` React: 19.0.1 → 19.2.8
- [x] Updated `package.json` react-dom: 19.0.1 → 19.2.8
- [x] Verified `landing-next` is already on 19.2.8

### ⚠️ Type Definitions Mismatch

**Note:** `landing-next` has different `@types/react` versions:

- Root: `@types/react@19.2.17`
- landing-next: `@types/react@19.1.6` (older)

**Decision:** Since `landing-next` is being deprecated, we won't update these. Once `landing-next` is removed, type definitions will be unified.

## Synchronization Rules

### For Core Dependencies (React, react-dom)

1. **Root (`package.json`)** is the source of truth
2. Update root version first
3. Sync all other packages (landing-next, device-agent if applicable)
4. Test locally before committing

### For Type Definitions (@types/*)

1. Keep in sync with React runtime versions when possible
2. Allow minor version differences during transitions
3. Use exact versions (no `^` or `~`) for production stability

### For TypeScript

1. Maintain consistent version across all packages
2. Current target: TypeScript 5.8.3

## Testing After Updates

````bash
# Install dependencies

npm install

# Type check

npm run type-check

# Run tests

npm run test

# Build

npm run build

# Preview

npm run preview

```text
## Future Considerations

### Next.js Transition

Once `landing-next` is deprecated and removed:

1. Remove `landing-next/package.json`
2. Consolidate all React packages to root `package.json`
3. Simplify version management

### Monorepo Tools (Future)

Consider implementing:

- **npm workspaces** - for unified dependency management
- **Nx** - for monorepo orchestration
- **pnpm** - for better disk usage with shared dependencies

## Breaking Changes Timeline

### React 19.x Support

- **Support until:** 2027 (estimated)
- **Action plan:** Monitor React 20 development
- **Communication:** Team will be notified 6 months before breaking change

### Minor Updates

- **Process:** Auto-update via Dependabot
- **Testing:** CI/CD runs all tests before merge
- **Frequency:** Monthly security patches

## When to Sync

1. **Critical Security Patches:** Immediately
2. **Minor Updates:** Monthly review cycle
3. **Major Versions:** Plan 2-4 weeks ahead, test thoroughly

## Validation Checklist

Before committing version changes:

- [ ] npm install succeeds locally
- [ ] npm run type-check passes
- [ ] npm run build succeeds
- [ ] npm run test passes (or test:coverage if applicable)
- [ ] No new ESLint warnings
- [ ] Visual regression testing (if UI changes)

## Who's Responsible?

- **Frontend Lead:** React, React Router, UI libraries
- **DevOps:** TypeScript, build tools, CI/CD
- **Full Stack:** @tanstack/react-query, Supabase client
- **QA:** Regression testing after updates

## References

- React Docs: [https://react.dev](https://react.dev)
- React 19 Upgrade Guide: [https://react.dev/blog/2024/12/05/react-19](https://react.dev/blog/2024/12/05/react-19)
- TypeScript Releases: [https://www.typescriptlang.org/docs/handbook/release-notes/](https://www.typescriptlang.org/docs/handbook/release-notes/)

## Last Updated

August 2026

## Next Review

September 2026
````
