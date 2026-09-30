import { type ReactNode } from 'react';

export default async function Dashboard5AppsLayout({
  children,
}: {
  children: ReactNode;
}) {
  // No auth required for 5apps dashboard - it's a public demo
  return <>{children}</>;
}
