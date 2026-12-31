'use client';

/**
 * /signup — wrapper de AuthenticationForm unificado.
 *
 * Antes era un form propio (~700 líneas) que divergía de /auth: sin OAuth,
 * sin captura de referidos, sin MFA y con su propia lógica de plan/país.
 * Ahora monta el mismo componente que /auth con idPrefix='signup' (los specs
 * e2e referencian #signup-fullname/#signup-email/#signup-password) e
 * initialMode='register'. Toda la lógica de ?plan=, ?type=, ?next= y ?ref=
 * vive en AuthenticationForm — una sola fuente.
 */

import { Suspense } from 'react';
import AuthenticationForm from '@/components/auth/authentication-form';

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-[#E8451E]-400">
          <div className="w-8 h-8 border-2 border-[#E8451E]-500/40 border-t-emerald-400 rounded-full animate-spin" />
        </div>
      }
    >
      <AuthenticationForm idPrefix="signup" initialMode="register" />
    </Suspense>
  );
}
