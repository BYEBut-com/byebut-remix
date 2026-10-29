# Context API Usage Guide - ByeBut Remix

## Quick Start

### 1. Setup Providers in App.tsx

````typescript
import { ThemeProvider, I18nProvider, AppUIProvider } from '@/contexts';

function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AppUIProvider>
          <MainContent />
        </AppUIProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

```text
### 2. Use in Components

```typescript
import { useTheme, useI18n, useAppUI } from '@/hooks';

function MyComponent() {
  const { theme, toggleTheme } = useTheme();
  const { currentLang, setCurrentLang, t } = useI18n();
  const { showAuthModal, openAuthModal } = useAppUI();

  return (
    <div className={theme === 'dark' ? 'bg-black' : 'bg-white'}>
      <h1>{t.family.hero.title}</h1>
      <button onClick={toggleTheme}>Toggle Theme</button>
      <button onClick={openAuthModal}>Login</button>
    </div>
  );
}

```text
## Contexts Available

### 1. ThemeContext

**Purpose:** Manage dark/light mode across the app

**Hook:** `useTheme()`

**API:**

```typescript
interface ThemeContextType {
  theme: 'light' | 'dark'; // Current theme
  setTheme: (theme: 'light' | 'dark') => void; // Set theme
  toggleTheme: () => void; // Toggle between light/dark
}

```text
**Usage Examples:**

```typescript
// In component
const { theme, setTheme, toggleTheme } = useTheme();

// Toggle button
<button onClick={toggleTheme}>
  {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
</button>

// Conditional styling
<div className={theme === 'dark' ? 'bg-slate-900' : 'bg-white'}>
  Content
</div>

// CSS classes (Tailwind)
// .dark class is automatically added/removed from <html>

```text
**Features:**

- ✅ Persists to localStorage
- ✅ Syncs with system preference
- ✅ Updates document.documentElement class
- ✅ Auto-detects prefer-color-scheme

---

### 2. I18nContext

**Purpose:** Manage language, currency, and translations

**Hook:** `useI18n()`

**API:**

```typescript
interface I18nContextType {
  currentLang: Language; // 'es' | 'en' | 'pt'
  setCurrentLang: (lang: Language) => void; // Change language
  currentCurrency: Currency; // 'ARS' | 'USD' | etc.
  setCurrentCurrency: (currency: Currency) => void; // Change currency
  t: (typeof translations)[Language]; // Current language translations
  allTranslations: typeof translations; // All available translations
}

```text
**Usage Examples:**

```typescript
// In component
const { currentLang, setCurrentLang, currentCurrency, setCurrentCurrency, t } = useI18n();

// Display translations
<h1>{t.family.hero.title}</h1>
<p>{t.family.hero.subtitle}</p>

// Language selector
<select value={currentLang} onChange={(e) => setCurrentLang(e.target.value)}>
  <option value="es">Español</option>
  <option value="en">English</option>
  <option value="pt">Português</option>
</select>

// Currency selector
<select value={currentCurrency} onChange={(e) => setCurrentCurrency(e.target.value)}>
  <option value="ARS">ARS (Argentine Peso)</option>
  <option value="USD">USD (US Dollar)</option>
</select>

// Price display with currency
<span>{currentCurrency} {price}</span>

```text
**Features:**

- ✅ Persists to localStorage
- ✅ Automatic translation lookup
- ✅ Support for multiple languages (ES, EN, PT)
- ✅ Support for multiple currencies
- ✅ Easy translation updates via single file

---

### 3. AppUIContext

**Purpose:** Manage modal states, wizards, forms, and UI control

**Hook:** `useAppUI()`

**API:**

```typescript
interface AppUIContextType {
  // Auth Modal
  showAuthModal: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;

  // Install Wizard
  showInstallWizard: boolean;
  openInstallWizard: () => void;
  closeInstallWizard: () => void;

  // Onboarding
  showOnboarding: boolean;
  openOnboarding: () => void;
  closeOnboarding: () => void;

  showGuidedOnboarding: boolean;
  openGuidedOnboarding: () => void;
  closeGuidedOnboarding: () => void;

  // Form Data
  onboardingData: OnboardingData | null;
  setOnboardingData: (data: OnboardingData | null) => void;

  corporateFormData: CorporateFormData | null;
  setCorporateFormData: (data: CorporateFormData | null) => void;

  // User Type & Challenge
  userType: 'family' | 'corporate' | null;
  setUserType: (type: 'family' | 'corporate' | null) => void;

  customChallenge: CustomChallenge | null;
  setCustomChallenge: (challenge: CustomChallenge | null) => void;

  // Utilities
  resetUIState: () => void; // Reset all UI to initial state
}

```text
**Usage Examples:**

```typescript
// In component
const {
  showAuthModal,
  openAuthModal,
  closeAuthModal,
  onboardingData,
  setOnboardingData,
  userType,
  setUserType,
  resetUIState,
} = useAppUI();

// Open auth modal when clicking button
<button onClick={openAuthModal}>Login</button>

// Show modal conditionally
{showAuthModal && (
  <AuthModal onClose={closeAuthModal} />
)}

// Store form data
const handleCorporateForm = (data) => {
  setCorporateFormData(data);
  setUserType('corporate');
};

// Reset everything on logout
const handleLogout = () => {
  resetUIState();
  logout();
};

```text
**Features:**

- ✅ Easy modal/wizard state management
- ✅ Form data persistence across navigation
- ✅ User segment selection (family/corporate)
- ✅ useCallback optimizations to prevent unnecessary re-renders
- ✅ Bulk reset functionality

---

## Migration Examples

### Before (Props Drilling)

```typescript
// App.tsx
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
      // ... 30+ more props
    />
  );
}

// FamilyDashboard.tsx
function FamilyDashboard({
  showAuthModal,
  setShowAuthModal,
  currentLang,
  setCurrentLang,
  theme,
  setTheme,
  // ... 20+ more props
}) {
  return (
    <div>
      <button onClick={() => setShowAuthModal(true)}>Login</button>
      <select value={currentLang} onChange={(e) => setCurrentLang(e.target.value)}>
        {/* options */}
      </select>
      <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        Toggle Theme
      </button>
    </div>
  );
}

```text
### After (Context Hooks)

```typescript
// App.tsx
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

// FamilyDashboard.tsx
function FamilyDashboard() {
  const { showAuthModal, openAuthModal, closeAuthModal } = useAppUI();
  const { currentLang, setCurrentLang } = useI18n();
  const { theme, toggleTheme } = useTheme();

  return (
    <div>
      <button onClick={openAuthModal}>Login</button>
      <select value={currentLang} onChange={(e) => setCurrentLang(e.target.value)}>
        {/* options */}
      </select>
      <button onClick={toggleTheme}>Toggle Theme</button>
      {showAuthModal && <AuthModal onClose={closeAuthModal} />}
    </div>
  );
}

```text
**Result:** Removed 30+ props, cleaner component API, easier to maintain!

---

## Performance Tips

### 1. Use Memoization

```typescript
import { useCallback } from 'react';
import { useAppUI } from '@/hooks';

function MyComponent() {
  const { openAuthModal } = useAppUI();

  // Memoized callback prevents child re-renders
  const handleClick = useCallback(() => {
    openAuthModal();
    // ... other logic
  }, [openAuthModal]);

  return <button onClick={handleClick}>Click me</button>;
}

```text
### 2. Context Splitting

If one part of a context changes frequently:

```typescript
// ❌ Bad: All consumers re-render when any value changes
const { theme, setTheme, toggleTheme } = useTheme();

// ✅ Good: Create separate contexts for different concerns
const { theme } = useThemeValue(); // Only theme
const { setTheme, toggleTheme } = useThemeActions(); // Only actions

```text
### 3. Selective Re-rendering with useMemo

```typescript
import { useMemo } from 'react';

function MyComponent() {
  const { currentLang } = useI18n();

  // Only re-compute when currentLang changes
  const value = useMemo(() => {
    return computeExpensiveValue(currentLang);
  }, [currentLang]);

  return <div>{value}</div>;
}

```text
---

## Common Patterns

### Pattern 1: Modal Management

```typescript
function MyModal() {
  const { showModal, closeModal } = useAppUI();

  if (!showModal) return null;

  return (
    <Modal onClose={closeModal}>
      <p>Modal content</p>
    </Modal>
  );
}

```text
### Pattern 2: Form Submission with Context

```typescript
function FormComponent() {
  const { setCorporateFormData, setUserType } = useAppUI();
  const [form, setForm] = useState({});

  const handleSubmit = async (e) => {
    e.preventDefault();
    // Validate form...
    setCorporateFormData(form);
    setUserType('corporate');
    // Navigate to next step
  };

  return <form onSubmit={handleSubmit}>{/* ... */}</form>;
}

```text
### Pattern 3: Language-based Conditional Rendering

```typescript
function LocalizedContent() {
  const { currentLang, t } = useI18n();

  return (
    <div>
      {currentLang === 'es' && <SpanishContent />}
      {currentLang === 'en' && <EnglishContent />}
      {currentLang === 'pt' && <PortugueseContent />}
    </div>
  );
}

```text
---

## Testing with Context

### Test Component Using Contexts

```typescript
import { render, screen } from '@testing-library/react';
import { ThemeProvider, I18nProvider, AppUIProvider } from '@/contexts';

// Wrapper component with all providers
function AllTheProviders({ children }) {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AppUIProvider>
          {children}
        </AppUIProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

const customRender = (ui) => render(ui, { wrapper: AllTheProviders });

// Use in tests
test('component renders with theme context', () => {
  customRender(<MyComponent />);
  expect(screen.getByText('Hello')).toBeInTheDocument();
});

```text
---

## Troubleshooting

### Error: "useTheme must be used within a <ThemeProvider>"

**Solution:** Ensure component is wrapped with provider:

```typescript
// ❌ Wrong - component not wrapped
<MyComponent />

// ✅ Correct - component wrapped
<ThemeProvider>
  <MyComponent />
</ThemeProvider>

```text
### Component Not Re-rendering When Context Changes

**Possible Causes:**

1. Not wrapped with provider
2. Using wrong hook name
3. Context value not actually changed
4. Memoization preventing updates

**Solution:**

```typescript
// Debug: Log context value
const value = useTheme();
console.log('Theme changed:', value.theme);

```text
---

## References

- React Context: [https://react.dev/reference/react/useContext](https://react.dev/reference/react/useContext)
- Custom Hooks: [https://react.dev/learn/reusing-logic-with-custom-hooks](https://react.dev/learn/reusing-logic-with-custom-hooks)
- Performance: [https://react.dev/learn/passing-data-deeply-with-context#section-optimizing-re-renders](https://react.dev/learn/passing-data-deeply-with-context#section-optimizing-re-renders)

## Created

August 2026

## Status

✅ Production Ready
````
