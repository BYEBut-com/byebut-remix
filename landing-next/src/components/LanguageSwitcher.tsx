'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { useTransition } from 'react';
import { Globe } from 'lucide-react';

const locales = [
  { code: 'en', name: 'English', flag: '🇺🇸' },
  { code: 'es', name: 'Español', flag: '🇪🇸' },
  { code: 'pt', name: 'Português', flag: '🇧🇷' },
];

export default function LanguageSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const handleLanguageChange = (newLocale: string) => {
    if (newLocale === locale) return;

    startTransition(() => {
      // Remove the current locale from the pathname
      const pathWithoutLocale = pathname.replace(`/${locale}`, '') || '/';
      // Add the new locale
      const newPathname = `/${newLocale}${pathWithoutLocale}`;
      router.push(newPathname);
      
      // Store locale preference in localStorage
      if (typeof window !== 'undefined') {
        localStorage.setItem('preferredLocale', newLocale);
      }
    });
  };

  const currentLocale = locales.find(l => l.code === locale);

  return (
    <div className="flex items-center gap-2">
      <div className="relative group">
        <button
          className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title="Change language"
        >
          <Globe className="w-4 h-4" />
          <span className="text-sm font-medium">{currentLocale?.flag}</span>
        </button>

        {/* Dropdown Menu */}
        <div className="absolute right-0 mt-1 w-48 bg-white dark:bg-slate-800 rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
          {locales.map((loc) => (
            <button
              key={loc.code}
              onClick={() => handleLanguageChange(loc.code)}
              disabled={isPending || locale === loc.code}
              className={`w-full text-left px-4 py-2 text-sm flex items-center gap-3 transition-colors ${
                locale === loc.code
                  ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-medium'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-700'
              } ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <span>{loc.flag}</span>
              <span>{loc.name}</span>
              {locale === loc.code && (
                <span className="ml-auto text-blue-600 dark:text-blue-400">✓</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
