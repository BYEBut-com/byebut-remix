import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Landing Generator SaaS - Genera landing pages procedimentales',
  description:
    'Herramienta SaaS para generar landing pages procedimentales con preview en tiempo real',
  icons: {
    icon: '/favicon.svg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
