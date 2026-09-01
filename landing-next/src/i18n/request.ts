import { getRequestConfig } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { locales, defaultLocale, type Locale } from './config';

// Re-export for convenience
export { locales, defaultLocale, type Locale } from './config';

export default getRequestConfig(async ({ locale }) => {
  // Validate that the incoming `locale` parameter is valid
  if (!locale || !locales.includes(locale as Locale)) notFound();

  const messages = (await import(`../i18n/messages.json`)).default;
  
  return {
    locale,
    messages: messages[locale as Locale] || messages[defaultLocale],
  };
});
