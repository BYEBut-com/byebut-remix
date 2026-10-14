import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';

export const metadata = {
  title: 'BioHeal Mobile',
  description: 'Monitor y auto-recuperación del sistema biological healing',
  viewport: 'width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=5',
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
        backgroundColor: '#0B0F19',
        color: '#ffffff',
        overflow: 'hidden',
      }}
    >
      {children}
    </div>
  );
}
