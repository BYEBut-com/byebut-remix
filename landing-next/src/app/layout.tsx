import type { Metadata } from 'next';
import './globals.css';
import { siteMetadata } from '@/lib/metadata';
import { viewport } from './viewport';
import { ReactQueryProvider } from '@/lib/react-query-provider';
import { ErrorBoundary } from '@/components/error-boundary';
import { ThemeProvider } from '@/components/theme-provider';
import { Web3ConditionalProvider } from '@/components/web3/Web3ConditionalProvider';
import { AuthProvider } from '@/contexts/AuthContext';
import { InitAuthProvider } from '@/contexts/InitAuthProvider';
import { ServiceWorkerRegistration } from '@/components/ServiceWorkerRegistration';
import { I18nProvider } from '@/components/I18nProvider';
import { PWAInstallPrompt } from '@/components/PWAInstallPrompt';
import { ScrollToTop } from '@/components/ScrollToTop';
import { StructuredData } from '@/components/StructuredData';
import { Analytics } from '@/components/Analytics';

// SEO: Enhanced metadata with structured data
const enhancedMetadata: Metadata = {
  ...siteMetadata,
  title: 'ByeBut - Control de Uso y Bienestar Digital',
  description:
    'Gestiona dispositivos, límites de uso y bienestar digital en familias, empresas y escuelas. Opcional: mide impacto ambiental. Prueba gratis 7 días.',
  keywords: 'bienestar digital, control de uso, familias, empresas, escuelas, parental control',
  openGraph: {
    ...siteMetadata.openGraph,
    title: 'ByeBut - Control de Uso y Bienestar Digital',
    description:
      'Gestiona dispositivos, límites de uso y bienestar digital en familias, empresas y escuelas. Prueba gratis 7 días.',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'ByeBut - Bienestar Digital Inteligente',
      },
    ],
    locale: 'es_ES',
    type: 'website',
    siteName: 'ByeBut',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ByeBut - Control de Uso y Bienestar Digital',
    description:
      'Gestiona dispositivos y bienestar digital en familias, empresas y escuelas. Prueba gratis 7 días.',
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
    <html lang="es" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#0B0F19" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=5"
        />
        <meta
          name="description"
          content="Gestiona dispositivos, límites de uso y bienestar digital en familias, empresas y escuelas. Opcional: mide impacto ambiental."
        />
        <meta
          name="keywords"
          content="bienestar digital, control de uso, familias, empresas, escuelas, parental control"
        />
        <link rel="manifest" href="/manifest.webmanifest" />
      </head>
      <body>
        {/* Structured Data para SEO */}
        <StructuredData type="Organization" />
        <StructuredData type="WebSite" />
        
        {/* Analytics placeholder */}
        <Analytics />
        
        <I18nProvider>
          <ThemeProvider>
            <ErrorBoundary>
              <ReactQueryProvider>
                <Web3ConditionalProvider>
                  <AuthProvider>
                    <InitAuthProvider>
                      <ScrollToTop />
                      <PWAInstallPrompt />
                      <ServiceWorkerRegistration />
                      {children}
                    </InitAuthProvider>
                  </AuthProvider>
                </Web3ConditionalProvider>
              </ReactQueryProvider>
            </ErrorBoundary>
          </ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
