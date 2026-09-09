import { getRequestConfig } from 'next-intl/server';
import { locales, defaultLocale, type Locale } from './config';

// Re-export for convenience
export { locales, defaultLocale, type Locale } from './config';

export default getRequestConfig(async ({ requestLocale }) => {
  // This is the recommended approach for Next.js 16+
  // requestLocale is the locale from the URL
  let locale = await requestLocale;

  // Validate that the incoming `locale` parameter is valid
  if (!locale || !locales.includes(locale as Locale)) {
    locale = defaultLocale;
  }

  // Load messages synchronously to avoid HTTP access issues
  const messages = (await import(`../i18n/messages.json`)).default;
  
  return {
    locale,
    messages: messages[locale as Locale] || messages[defaultLocale],
  };
});
