import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Crear cuenta | ByeBut',
  description:
    'Creá tu cuenta de ByeBut: herramientas web, agente de dispositivo y CLI en un solo ecosistema. 7 días de prueba gratis.',
  robots: { index: false, follow: true },
};

export default function SignupLayout({ children }: { children: ReactNode }) {
  return children;
}
