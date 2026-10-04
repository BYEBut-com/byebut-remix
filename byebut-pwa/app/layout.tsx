import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ByeBut - Control de Uso y Bienestar Digital',
  description: 'Aplicación móvil para gestionar bienestar digital. Para familias, empresas y escuelas.',
  keywords: 'bienestar digital, control de uso, familias, empresas, escuelas, parental control',
  viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
  },
  themeColor: '#6366f1',
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body>
        <div className="min-h-screen bg-gray-50">
          {children}
        </div>
      </body>
    </html>
  );
}
