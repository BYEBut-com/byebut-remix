import type { ReactNode } from 'react';

export const metadata = {
  title: 'Offline - ByeBut',
  description: 'Connection lost. Please check your internet connection.',
};

export default function OfflineLayout({ children }: { children: ReactNode }) {
  return children;
}
