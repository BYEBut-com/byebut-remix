import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Consulta de snapshot BEDS',
  robots: {
    index: false,
    follow: false,
  },
};

export default function BedsVerificationLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return children;
}
