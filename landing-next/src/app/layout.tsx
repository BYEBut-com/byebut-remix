import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Inter } from "next/font/google";
import "./globals.css";
import { siteMetadata } from "@/lib/metadata";
import { viewport } from "./viewport";
import { Analytics } from "@/components/Analytics";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
import { ReactQueryProvider } from "@/lib/react-query-provider";
import { ErrorBoundary } from "@/components/error-boundary";
import { ThemeProvider } from "@/components/theme-provider";
import { Web3ConditionalProvider } from "@/components/web3/Web3ConditionalProvider";
import { AuthProvider } from "@/contexts/AuthContext";
import { InitAuthProvider } from "@/contexts/InitAuthProvider";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { I18nProvider } from "@/components/I18nProvider";

// Optimizar fonts con next/font
const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta-sans',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800', '900'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = siteMetadata;
export { viewport };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning className={`${plusJakartaSans.variable} ${inter.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://fonts.googleapis.com" />
        <link rel="dns-prefetch" href="https://fonts.gstatic.com" />
        <meta name="theme-color" content="#0D1117" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />
        <meta name="description" content="Soluciones digitales premium para bienestar familiar, escolar y empresarial" />
        <meta name="keywords" content="control parental, bienestar digital, productividad empresarial, escuelas digitales" />
      </head>
      <body>
        <I18nProvider>
          <ThemeProvider>
            <ErrorBoundary>
              <ReactQueryProvider>
                <Web3ConditionalProvider>
                  <AuthProvider>
                    <InitAuthProvider>
                      <Analytics />
                      <SpeedInsights />
                      <VercelAnalytics />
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
