import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import type { Viewport } from 'next';

export const metadata = {
  title: 'ByeBut',
  description: 'Bienestar digital inteligente: control parental, enfoque y sostenibilidad',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  maximumScale: 5,
};

export default function MobileLayout({ children }: { children: ReactNode }) {
  // Feature flag: redirigir si ENABLE_MOBILE no está habilitado
  const enableMobile = process.env.ENABLE_MOBILE === 'true';
  if (!enableMobile && process.env.NODE_ENV === 'production') {
    redirect('/dashboard');
  }

  return (
    <div
      style={{
        maxWidth: '100vw',
        minHeight: '100svh',
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
        backgroundColor: '#09090b',
        color: '#ffffff',
        overflow: 'hidden',
      }}
    >
      {children}
    </div>
  );
}
