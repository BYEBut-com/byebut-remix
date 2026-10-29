# Context API Implementation Plan - ByeBut Remix

## Overview

Current state management in `App.tsx` uses **props drilling**, passing state down through multiple component levels. This causes:

- Unnecessary re-renders
- Difficult debugging
- Hard-to-maintain component hierarchies
- Boilerplate in every intermediate component

## Current State Management Issues

### Props Drilled Through App.tsx

**UI State** (28+ pieces)

````typescript
(showInstallWizard, setShowInstallWizard);
(showOnboarding, setShowOnboarding);
(showGuidedOnboarding, setShowGuidedOnboarding);
(showAuthModal, setShowAuthModal);
(onboardingData, setOnboardingData);
(corporateFormData, setCorporateFormData);
(userType, setUserType);
(customChallenge, setCustomChallenge);
// ... and more

```text
**i18n State**

```typescript
(currentLang, setCurrentLang);
(currentCurrency, setCurrentCurrency);

```text
**Theme State**

```typescript
(theme, setTheme);

```text
**Auth State** (from useAuth hook - partially isolated)

```typescript
(session, user, loading, isAuthenticated, login, logout);

```text
**WebSocket State** (from useWebSocket hook - partially isolated)

```typescript
connectionStatus, clientId, requestCurfewStatus, completeHabit, calculateXp, etc.

```text
## Solution: Context API with Custom Hooks

### Contexts to Create

1. **`AppUIContext`** - Modal, wizard, onboarding state
2. **`I18nContext`** - Language, currency, translations
3. **`ThemeContext`** - Dark/light mode
4. **`AppStateContext`** - Global app state (optional - could use Zustand later)

## Implementation Plan

### Phase 1: Foundation (Week 1)

#### 1.1 Create ThemeContext (Simplest)

```bash
src/contexts/ThemeContext.tsx
src/hooks/useTheme.ts

```text
**Why first?** Simple, well-isolated, no dependencies

#### 1.2 Create I18nContext

```bash
src/contexts/I18nContext.tsx
src/hooks/useI18n.ts

```text
**Features:**

- currentLang, setCurrentLang
- currentCurrency, setCurrentCurrency
- translations selector
- localStorage persistence

#### 1.3 Create AppUIContext

```bash
src/contexts/AppUIContext.tsx
src/hooks/useAppUI.ts

```text
**Features:**

- Modal states (Auth, etc.)
- Wizard states (Install, Onboarding)
- Form data (Corporate, Onboarding)
- userType, customChallenge

### Phase 2: Migration (Week 2-3)

#### 2.1 Update App.tsx

```typescript
// Before
function App() {
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [currentLang, setCurrentLang] = useState('es');
  const [theme, setTheme] = useState('dark');

  return (
    <AppRouter
      showAuthModal={showAuthModal}
      setShowAuthModal={setShowAuthModal}
      currentLang={currentLang}
      setCurrentLang={setCurrentLang}
      theme={theme}
      setTheme={setTheme}
      {...50 more props}
    />
  );
}

// After
function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AppUIProvider>
          <AppRouter />
        </AppUIProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

```text
#### 2.2 Update Consumer Components

```typescript
// Before (FamilyDashboard.tsx)
function FamilyDashboard({ currentLang, setCurrentLang, theme, onOpenAuthModal }) {
  // ...
}

// After
function FamilyDashboard() {
  const { currentLang, setCurrentLang } = useI18n();
  const { theme } = useTheme();
  const { openAuthModal } = useAppUI();
  // ...
}

```text
#### 2.3 Remove Props from Components

Target components for cleanup:

- `AppRouter.tsx` - Remove 40+ props
- `FamilyDashboard.tsx` - Remove 15+ props
- `AuthenticationSystem.tsx` - Remove 10+ props
- `FamilyLanding.tsx` - Remove 10+ props
- All modal/wizard components

### Phase 3: Optimization (Week 4)

#### 3.1 Add useCallback Memoization

```typescript
const { setShowAuthModal } = useAppUI();
const openAuthModal = useCallback(() => setShowAuthModal(true), [setShowAuthModal]);

```text
#### 3.2 Consider Context Splitting

- Split large contexts into smaller ones
- Prevent unnecessary re-renders of unrelated context consumers

#### 3.3 Add TypeScript Types

```typescript
interface ThemeContextType {
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
}

interface I18nContextType {
  currentLang: Language;
  setCurrentLang: (lang: Language) => void;
  currentCurrency: Currency;
  setCurrentCurrency: (currency: Currency) => void;
  t: Translations;
}

```text
## Example Implementation

### ThemeContext.tsx

```typescript
import { createContext, ReactNode, useState, useEffect } from 'react';

interface ThemeContextType {
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
}

export const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const stored = localStorage.getItem('byebut_latam_theme');
    return (stored === 'light' || stored === 'dark') ? stored : 'dark';
  });

  useEffect(() => {
    localStorage.setItem('byebut_latam_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

```text
### useTheme.ts

```typescript
import { useContext } from 'react';
import { ThemeContext } from '../contexts/ThemeContext';

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}

```text
## Benefits

| Metric               | Before    | After  |
| -------------------- | --------- | ------ |
| App.tsx props        | 50+       | 0      |
| AppRouter props      | 30+       | 0      |
| Component coupling   | High      | Low    |
| Re-render efficiency | Poor      | Good   |
| Developer experience | Difficult | Easy   |
| Debugging            | Tedious   | Simple |

## Migration Checklist

- [ ] Create `src/contexts/` directory
- [ ] Implement `ThemeContext` + `useTheme`
- [ ] Implement `I18nContext` + `useI18n`
- [ ] Implement `AppUIContext` + `useAppUI`
- [ ] Update `App.tsx` to use providers
- [ ] Update `AppRouter.tsx` to remove props
- [ ] Update consumer components (FamilyDashboard, etc.)
- [ ] Test all pages for functionality
- [ ] Run type-check: `npm run type-check`
- [ ] Run tests: `npm run test`
- [ ] Visual regression testing

## Future Considerations

### Zustand Alternative

Once context is stable, consider migrating to Zustand for:

- Better performance with large state trees
- DevTools for time-travel debugging
- Easier middleware support

### Redux DevTools

Add DevTools support for debugging contexts:

```typescript
const useStore = create((set) => ({
  // state
}));

```text
## Risks & Mitigations

| Risk                   | Mitigation                            |
| ---------------------- | ------------------------------------- |
| Breaking changes       | Branch → thorough testing → PR review |
| Performance regression | Memoization + benchmarking            |
| Lost functionality     | Comprehensive test suite              |
| Build errors           | Type checking before deploy           |

## Success Criteria

✅ All pages load without errors
✅ Auth flow works (login, logout, callbacks)
✅ Language switching works
✅ Theme switching works
✅ Modals open/close correctly
✅ No console errors
✅ No TypeScript errors
✅ Bundle size not increased significantly

## References

- React Context: [https://react.dev/reference/react/useContext](https://react.dev/reference/react/useContext)
- Custom Hooks: [https://react.dev/learn/reusing-logic-with-custom-hooks](https://react.dev/learn/reusing-logic-with-custom-hooks)
- Context Best Practices: [https://react.dev/learn/passing-data-deeply-with-context](https://react.dev/learn/passing-data-deeply-with-context)

## Timeline

- **Week 1:** Context foundation
- **Week 2:** Component migration
- **Week 3:** Testing & optimization
- **Week 4:** Cleanup & documentation

## Estimated Effort

- Developer time: 20-30 hours
- QA testing: 8-10 hours
- Total: ~40 hours (~1 week for 1-2 developers)

## Approval

- [ ] Frontend Lead
- [ ] Architect
- [ ] QA Lead

## Created

August 2026

## Last Modified

August 2026
````
