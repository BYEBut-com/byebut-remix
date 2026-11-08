import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Code Clone Army — Generá variaciones de código optimizadas',
  description:
    'CLI de escritorio que genera hasta 10 variaciones optimizadas de código fuente (Rust, TypeScript, Python). Licencia lifetime $49 USD.',
};

export default function CodeCloneArmyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
