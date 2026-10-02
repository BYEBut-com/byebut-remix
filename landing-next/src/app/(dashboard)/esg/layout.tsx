import { ReactNode } from 'react';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ESG Dashboard - ByeBut',
  description: 'Environmental, Social & Governance dashboard with GRI 305, SASB, and TCFD reporting',
  robots: 'no-index, no-follow', // Internal dashboard
};

export default function EsgLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
