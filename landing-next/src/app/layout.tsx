import type { Metadata } from 'next';
import { DM_Sans, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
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

// SEO: Enhanced metadata with structured data
const enhancedMetadata: Metadata = {
  ...siteMetadata,
  title: 'ByeBut - Plataforma Multiplataforma de Bienestar Digital e Innovación Inteligente',
  description:
    'Plataforma multiplataforma para bienestar digital, gestión de dispositivos, predicción con IA local, criptografía, rule engine, tracking de CO2 y seguridad avanzada. Escalable para familias, escuelas, empresas, gobierno, salud, comercio, gaming responsable y más. Prueba gratis 7 días.',
  keywords:
    'plataforma multiplataforma, bienestar digital, IA local, criptografía, rule engine, tracking CO2, seguridad, familias, escuelas, empresas, gobierno, salud, comercio, gaming, Uruguay, LatAm',
  openGraph: {
    ...siteMetadata.openGraph,
    title: 'ByeBut - Plataforma Multiplataforma de Bienestar Digital e Innovación Inteligente',
    description:
      'Plataforma multiplataforma con IA local, criptografía, rule engine, tracking de CO2 y seguridad avanzada. Para familias, escuelas, empresas, gobierno, salud, comercio y más. Prueba gratis 7 días.',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut - Plataforma Multiplataforma de Bienestar Digital',
      },
    ],
    locale: 'es_ES',
    type: 'website',
    siteName: 'ByeBut',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ByeBut - Plataforma Multiplataforma de Bienestar Digital e Innovación Inteligente',
    description:
      'IA local, criptografía, rule engine, tracking de CO2 y seguridad avanzada. Para familias, escuelas, empresas, gobierno, salud, comercio y más. Prueba gratis 7 días.',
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
  verification: {
    google: 'your-google-verification-code',
  },
};

export const metadata: Metadata = enhancedMetadata;
export { viewport };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${dmSans.variable} ${plusJakarta.variable} ${jetBrainsMono.variable}`}
    >
      <head>
        <meta name="theme-color" content="#09090b" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=5"
        />
        <meta
          name="description"
          content="Plataforma multiplataforma para bienestar digital, gestión de dispositivos, predicción con IA local, criptografía, rule engine, tracking de CO2 y seguridad avanzada. Escalable para familias, escuelas, empresas, gobierno, salud, comercio, gaming responsable y más. Prueba gratis 7 días."
        />
        <meta
          name="keywords"
          content="plataforma multiplataforma, bienestar digital, IA local, criptografía, rule engine, tracking CO2, seguridad, familias, escuelas, empresas, gobierno, salud, comercio, gaming, Uruguay, LatAm"
        />
        <link rel="manifest" href="/manifest.json" />

        {/* Favicon - solo usar iconos de /icons/ */}
        <link rel="icon" href="/favicon.ico" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192x192.png" />
        <link rel="icon" type="image/png" sizes="512x512" href="/icons/icon-512x512.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />

        {/* Open Graph / Facebook */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://byebut.com/" />
        <meta
          property="og:title"
          content="ByeBut - Plataforma Multiplataforma de Bienestar Digital e Innovación Inteligente"
        />
        <meta
          property="og:description"
          content="Plataforma multiplataforma con IA local, criptografía, rule engine, tracking de CO2 y seguridad avanzada. Para familias, escuelas, empresas, gobierno, salud, comercio y más. Prueba gratis 7 días."
        />
        <meta property="og:image" content="/og-image.jpg" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:locale" content="es_ES" />
        <meta property="og:site_name" content="ByeBut" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content="https://byebut.com/" />
        <meta
          name="twitter:title"
          content="ByeBut - Plataforma Multiplataforma de Bienestar Digital e Innovación Inteligente"
        />
        <meta
          name="twitter:description"
          content="IA local, criptografía, rule engine, tracking de CO2 y seguridad avanzada. Para familias, escuelas, empresas, gobierno, salud, comercio y más. Prueba gratis 7 días."
        />
        <meta name="twitter:image" content="/twitter-image.jpg" />
        <meta name="twitter:creator" content="@byebut" />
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
            <ErrorBoundary>
              <ReactQueryProvider>
                <AuthProvider>
                  <InitAuthProvider>
                    <ScrollToTop />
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
