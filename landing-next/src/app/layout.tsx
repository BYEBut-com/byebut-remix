import type { Metadata } from 'next';
import { DM_Sans, Plus_Jakarta_Sans, JetBrains_Mono, Fraunces } from 'next/font/google';
import './globals.css';
import { siteMetadata } from '@/lib/metadata';
import { viewport } from './viewport';
import { ReactQueryProvider } from '@/lib/react-query-provider';
import { ErrorBoundary } from '@/components/error-boundary';
import { ThemeProvider } from '@/components/theme-provider';
// Web3ConditionalProvider ya no se monta en el layout raíz: el stack
// Wagmi/RainbowKit (~860KB) solo lo necesitan /web3-dev y /dashboard/nft,
// que lo montan en sus propios layouts anidados.
import { AuthProvider } from '@/contexts/AuthContext';
import { InitAuthProvider } from '@/contexts/InitAuthProvider';
import { ServiceWorkerRegistration } from '@/components/ServiceWorkerRegistration';
import { I18nProvider } from '@/components/I18nProvider';
import { PWAInstallPromptWrapper } from '@/components/PWAInstallPromptWrapper';
import { LiveTranslator } from '@/components/i18n/LiveTranslator';
import { ScrollToTop } from '@/components/ScrollToTop';
import { ChronosRuntime } from '@/components/interactive/ChronosRuntime';
import { CraftThemeBridge } from '@/components/interactive/CraftThemeBridge';
import { Toaster } from '@/components/ui/toaster';
import { OrganizationSchema, WebsiteSchema } from '@/components/seo/StructuredData';
import { Analytics } from '@/components/Analytics';

// Tipografía alineada a exists.global: DM Sans (cuerpo), Plus Jakarta Sans
// (display/títulos), JetBrains Mono (datos/mono). Self-hosted por next/font.
const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dm-sans', display: 'swap' });
const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});
const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono-jb',
  display: 'swap',
});
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-editorial',
  style: ['normal', 'italic'],
  display: 'swap',
});

// SEO: Enhanced metadata with structured data
const enhancedMetadata: Metadata = {
  ...siteMetadata,
  title: 'ByeBut | Herramientas web, agente y CLI',
  description:
    'Herramientas web, agente de dispositivo y CLI. La disponibilidad y el tratamiento de datos dependen de cada módulo y configuración.',
  keywords:
    'herramientas digitales, agentes ia, orquestación multi-agente, byebut cloud, byebut agent, byebut cli, APIs, uruguay, latam',
  openGraph: {
    ...siteMetadata.openGraph,
    title: 'ByeBut | Herramientas web, agente y CLI',
    description:
      'Herramientas web, agente de dispositivo y CLI. La disponibilidad y el tratamiento de datos dependen de cada módulo y configuración.',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut - Controlá tu ecosistema digital y que te ahorre',
      },
    ],
    locale: 'es_UY',
    type: 'website',
    siteName: 'ByeBut',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ByeBut | Herramientas web, agente y CLI',
    description:
      'Herramientas web, agente de dispositivo y CLI. La disponibilidad y el tratamiento de datos dependen de cada módulo y configuración.',
    images: ['/twitter-image.jpg'],
    creator: '@byebut',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION }
    : undefined,
};

export const metadata: Metadata = enhancedMetadata;
export { viewport };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${dmSans.variable} ${plusJakarta.variable} ${jetBrainsMono.variable} ${fraunces.variable}`}
    >
      <head>
        <meta name="theme-color" content="#09090b" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=5"
        />
        {/* Favicon - solo usar iconos de /icons/ */}
        <link rel="icon" href="/favicon.ico" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192x192.png" />
        <link rel="icon" type="image/png" sizes="512x512" href="/icons/icon-512x512.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
      </head>
      <body>
        {/* Structured Data para SEO — Organization/WebSite se emiten UNA sola
            vez acá (global). Las páginas no deben re-emitirlos. */}
        <OrganizationSchema />
        <WebsiteSchema />

        {/* Analytics placeholder */}
        <Analytics />

        <I18nProvider>
          <ThemeProvider>
            <CraftThemeBridge />
            <ErrorBoundary>
              <ReactQueryProvider>
                <AuthProvider>
                  <InitAuthProvider>
                    <ScrollToTop />
                    <ChronosRuntime />
                    <Toaster />
                    <PWAInstallPromptWrapper />
                    <LiveTranslator />
                    <ServiceWorkerRegistration />
                    {children}
                  </InitAuthProvider>
                </AuthProvider>
              </ReactQueryProvider>
            </ErrorBoundary>
          </ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
