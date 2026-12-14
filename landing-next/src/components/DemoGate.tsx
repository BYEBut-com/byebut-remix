'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock, Sparkles } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

interface DemoGateProps {
  /** Nombre de la demo para el titular del gate (ej. "Órbita"). */
  demoName: string;
  /** Una línea de valor para el copy del CTA. */
  pitch?: string;
  children: ReactNode;
}

/**
 * Gate de demos interactivas — modelo híbrido.
 *
 * La landing pública sigue indexable (el contenido de marketing queda
 * server-rendered); solo la EXPERIENCIA interactiva se reemplaza por un
 * CTA de registro cuando no hay sesión. El `next` preserva la ruta para
 * volver a la demo después de crear la cuenta.
 */
export default function DemoGate({ demoName, pitch, children }: DemoGateProps) {
  const { isAuthenticated, isLoading } = useAuth();
  const pathname = usePathname();

  if (isLoading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center text-slate-400 text-sm">
        Cargando…
      </div>
    );
  }

  if (isAuthenticated) return <>{children}</>;

  const signupHref = `/signup?next=${encodeURIComponent(pathname || '/')}`;

  return (
    <div className="min-h-[50vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center space-y-5 rounded-3xl border border-white/[0.08] bg-[#151B2E] p-8">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
          <Lock className="w-7 h-7 text-emerald-400" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-slate-100">{demoName} es para miembros</h2>
          <p className="text-sm text-slate-400">
            {pitch ?? 'Creá tu cuenta gratis y probá la demo completa — sin tarjeta de crédito.'}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Link
            href={signupHref}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            Crear cuenta gratis
          </Link>
          <Link
            href={`/auth?mode=login&next=${encodeURIComponent(pathname || '/')}`}
            className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
          >
            ¿Ya tenés cuenta? Iniciá sesión
          </Link>
        </div>
      </div>
    </div>
  );
}
