'use client';

/**
 * /identity-dev — Playground del módulo de identidad (extraído de exists.global)
 *
 * Solo accesible en desarrollo (NODE_ENV === 'development').
 * El middleware bloquea esta ruta en producción.
 *
 * Muestra las 5 secciones UI del módulo `src/components/identity`:
 *  - IdentityPreview (tarjeta 3D)
 *  - ZkVaultPlayground (pruebas ZK demo)
 *  - VerificationSection (resolver DID)
 *  - AdvancedArchitectureSuite (passkeys/zkTLS/recovery/trust)
 *  - KeyManagementSection (gestión de clave)
 *
 * NOTA: los engines en `core/` son simulaciones de demostración, no
 * criptografía de producción.
 */

import {
  IdentityProvider,
  ToastProvider,
  Toaster,
  IdentityPreview,
  ZkVaultPlayground,
  VerificationSection,
  AdvancedArchitectureSuite,
  KeyManagementSection,
} from '@/components/identity';

export const dynamic = 'force-dynamic';

export default function IdentityDevPage() {
  return (
    <IdentityProvider>
      <ToastProvider>
        <div className="min-h-screen bg-zinc-950 text-white">
          <div className="mx-auto max-w-4xl px-4 pt-10 pb-4 text-center">
            <h1 className="text-2xl font-bold tracking-tight">
              Identity Module — Demo (exists.global → ByeBut)
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              Componentes UI extraídos de exists.global. Los engines criptográficos son
              simulaciones de demostración, no producción.
            </p>
          </div>

          <IdentityPreview />
          <ZkVaultPlayground />
          <VerificationSection />
          <AdvancedArchitectureSuite />
          <KeyManagementSection />

          <footer className="border-t border-zinc-800/50 py-8 text-center text-xs text-zinc-500">
            Esta página solo es visible en desarrollo. No se incluye en el build de producción.
          </footer>
        </div>
        <Toaster />
      </ToastProvider>
    </IdentityProvider>
  );
}
