# i18n Configuration (ByeBut Landing)

## Overview

This directory contains the internationalization (i18n) configuration for ByeBut landing page using **next-intl v4.0.2**.

## Supported Locales

- **en** - English
- **es** - Spanish (default)
- **pt** - Portuguese

## Files

### `config.ts`
Central configuration file for i18n settings:
- Locales: `['en', 'es', 'pt']`
- Default locale: `'es'`
- Locale prefix: `'as-needed'` (only shows prefix when not default)
- Pathnames mapping for all major routes

### `request.ts`
Server-side i18n configuration:
- Validates incoming locale parameter
- Loads messages for the current locale
- Falls back to default locale if translation missing

### `messages.json`
Translation strings for all languages:
- **common**: App-wide strings (login, logout, settings, etc.)
- **auth**: Authentication related strings
- **landing**: Landing page specific strings
- **dashboard**: Dashboard page strings
- **privacy**: Privacy center strings

### `hooks.ts`
React hooks for client-side i18n usage:
- `useCurrentLocale()` - Get current locale
- `useI18n()` - Get translation function
- `useI18nContext()` - Get locale + translations + helper flags
- `getLocaleName(locale)` - Get locale name in its own language

### `client.ts`
Client-side utilities:
- `useChangeLocale()` - Hook to change locale
- `getStoredLocale()` - Get locale from localStorage
- `getPreferredLocale()` - Get preferred locale (stored > navigator > default)

## Middleware Integration

The i18n middleware (`middleware.ts`) handles:
- Locale detection from URL path
- Automatic locale prefix injection when needed
- Fallback to default locale
- Locale preference persistence via `localStorage`

### Routing Examples

```
/ → /es (redirects to default)
/en → English version
/en/dashboard → English dashboard
/es/dashboard → Spanish dashboard
/pt/dashboard → Portuguese dashboard
```

## Usage

### Server Components

```tsx
import { useTranslations } from 'next-intl';

export default function Component() {
  const t = useTranslations('dashboard');
  
  return <h1>{t('title')}</h1>; // "Dashboard" or "Dashboard" or "Painel"
}
```

### Client Components

```tsx
'use client';

import { useI18nContext } from '@/i18n/hooks';
import { useChangeLocale } from '@/i18n/client';

export default function LanguageSwitcher() {
  const { locale, t } = useI18nContext();
  const changeLocale = useChangeLocale();
  
  return (
    <button onClick={() => changeLocale('en')}>
      Switch to English
    </button>
  );
}
```

## Adding New Translations

1. Add new keys to `messages.json`:
   ```json
   "en": {
     "section": {
       "key": "English translation"
     }
   }
   ```

2. Add corresponding translations for all languages (en, es, pt)

3. Use in components:
   ```tsx
   const t = useTranslations('section');
   t('key'); // Returns the translation
   ```

## Locale Detection

The middleware detects locale in this order:
1. URL path prefix (`/en`, `/es`, `/pt`)
2. Browser's `Accept-Language` header
3. `localStorage.preferred-locale`
4. Default locale (`es`)

## Fallback Behavior

- If a translation key is missing → falls back to Spanish (default)
- If namespace is missing → returns empty string
- If entire locale is missing → returns English strings

## Performance

- Translations are loaded at request time for server components
- Client-side routing preserves locale context
- Static pages are pre-rendered with default locale
- ISR (Incremental Static Regeneration) supported

## Common Strings (translations/common)

Available in all languages:
- Common UI actions (login, logout, register, settings, etc.)
- Navigation helpers (language switcher, help, etc.)
- Generic status messages (loading, success, error, etc.)

## Testing

To test i18n locally:

```bash
npm run dev

# Test different locales
curl http://localhost:3000/en/dashboard
curl http://localhost:3000/es/dashboard
curl http://localhost:3000/pt/dashboard
```

## Build

The i18n configuration is automatically bundled during build:

```bash
npm run build
```

Translations are statically analyzed and included in the production bundle.
