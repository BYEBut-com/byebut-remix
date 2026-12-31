// i18n Configuration
export const locales = ['en', 'es', 'es-UY', 'pt'] as const;
export const defaultLocale = 'es-UY' as const;

export type Locale = (typeof locales)[number];

// Pathnames configuration for i18n routing
export const pathnames = {
  '/': '/',
  '/dashboard': '/dashboard',
  '/privacy-center': '/privacy-center',
  '/about': '/about',
  '/blog': '/blog',
  '/contact': '/contact',
  '/auth': '/auth',
  '/login': '/login',
  '/signup': '/signup',
  '/onboarding': '/onboarding',
  '/pricing': '/pricing',
  '/factcheck': '/factcheck',
  '/carbon': '/carbon',
  '/developers': '/developers',
  '/mobile': '/mobile',
  '/enterprise': '/enterprise',
  '/partners': '/partners',
  '/press': '/press',
  '/security': '/security',
  '/privacy': '/privacy',
  '/terms': '/terms',
  '/refund-policy': '/refund-policy',
  '/cookies': '/cookies',
  '/gdpr': '/gdpr',
  '/coppa': '/coppa',
} as const;

// i18n middleware configuration
export const i18nConfig = {
  locales,
  defaultLocale,
  pathnames,
  localePrefix: 'as-needed' as const,
};
