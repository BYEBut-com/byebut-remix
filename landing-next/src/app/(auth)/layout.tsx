import { type ReactNode } from 'react';
import { AuthProvider } from '@/contexts/AuthContext';

/**
 * Auth Layout Group
 * Wraps authentication-related pages (login, register, onboarding)
 * Provides a minimal, centered layout without navigation
 */
export default function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthProvider>
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
        {/* Optional: Add a background pattern or logo */}
        <div className="absolute inset-0 bg-[url('/grid.svg')] bg-center [mask-image:linear-gradient(180deg,white,rgba(255,255,255,0))] pointer-events-none" />
        
        {/* Main content area */}
        <main className="relative z-10 w-full max-w-md px-4 py-8">
          {children}
        </main>

        {/* Footer */}
        <footer className="relative z-10 mt-8 text-center text-sm text-slate-600 dark:text-slate-400">
          <p>© {new Date().getFullYear()} ByeBut. All rights reserved.</p>
        </footer>
      </div>
    </AuthProvider>
  );
}
