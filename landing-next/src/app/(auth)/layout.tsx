import { type ReactNode } from 'react';
import { AuthProvider } from '@/contexts/AuthContext';
import { Logo } from '@/components/brand';
import Link from 'next/link';

/**
 * Auth Layout Group
 * Wraps authentication-related pages (login, register, onboarding)
 * Obsidian + emerald identity, consistent with the landing. `.dark` wrapper
 * activa los tokens shadcn en modo oscuro para Card/Input/Button.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <div className="dark relative min-h-screen flex flex-col bg-[#070A12] text-slate-100 overflow-hidden">
        {/* Aurora estática — sin animaciones de fondo */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-emerald-500/[0.08] blur-[120px]" />
          <div className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-teal-500/[0.06] blur-[120px]" />
          <div className="absolute inset-0 bg-grid-pattern opacity-[0.12]" />
        </div>

        <header className="relative z-10 max-w-6xl mx-auto w-full px-6 py-5 flex items-center justify-between">
          <Link href="/" aria-label="ByeBut — inicio">
            <Logo variant="full" size={32} theme="dark" />
          </Link>
          <Link
            href="/"
            className="text-xs sm:text-sm text-slate-400 hover:text-emerald-300 transition-colors font-medium"
          >
            ← Volver a la landing
          </Link>
        </header>

        {/* Main content area */}
        <main className="relative z-10 flex-1 w-full max-w-md mx-auto px-4 py-8">{children}</main>

        <footer className="relative z-10 pb-6 text-center text-xs text-slate-600">
          <p>© {new Date().getFullYear()} ByeBut. Todos los derechos reservados.</p>
        </footer>
      </div>
    </AuthProvider>
  );
}
