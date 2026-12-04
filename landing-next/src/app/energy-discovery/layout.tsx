import type { Metadata } from 'next';

// Herramienta interna/experimental — fuera del índice de buscadores.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function EnergyDiscoveryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
