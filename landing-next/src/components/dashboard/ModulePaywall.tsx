'use client';

import Link from 'next/link';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui';

interface ModulePaywallProps {
  moduleName: string;
}

/**
 * Gate comercial para módulos contratables (ver src/lib/modules.ts).
 * Se muestra cuando la cuenta no tiene el módulo/feature requerido,
 * en lugar del dashboard real — tanto desde el nav como por URL directa.
 */
export default function ModulePaywall({ moduleName }: ModulePaywallProps) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full text-center space-y-5 rounded-3xl border border-white/[0.08] bg-[#151B2E] p-8">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
          <Lock className="w-7 h-7 text-emerald-400" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-slate-100">{moduleName}</h1>
          <p className="text-sm text-slate-400">
            Este módulo está disponible en los planes pagos. Actualizá tu suscripción para
            desbloquearlo.
          </p>
        </div>
        <Link href="/dashboard/billing">
          <Button className="w-full">Ver planes y suscribirme</Button>
        </Link>
      </div>
    </div>
  );
}
