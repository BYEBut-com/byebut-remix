/**
 * Admin Internal Layout
 *
 * Área de herramientas internas de desarrollo/operación (consolas de agentes,
 * motores de innovación, análisis técnico). Separada del dashboard de cliente.
 *
 * Gate: checkAdminAccess() — mismo criterio que /api/admin/access e /ide
 * (admin/super_admin o INTERNAL_IDE_ADMIN_IDS; bypass loopback solo en dev;
 * oculta en producción salvo ENABLE_INTERNAL_IDE=true).
 */

import { type ReactNode } from 'react';
import { notFound, redirect } from 'next/navigation';
import { Shield } from 'lucide-react';
import { checkAdminAccess } from '@/lib/admin-access';
import { InternalNav } from './InternalNav';

export default async function AdminInternalLayout({ children }: { children: ReactNode }) {
  const access = await checkAdminAccess();

  if (access === 'hidden') {
    notFound();
  }

  if (access !== 'allowed') {
    redirect('/admin');
  }

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-200">
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0B0F19]/95 backdrop-blur">
        <div className="flex items-center gap-3 px-4 pt-3">
          <Shield className="h-4 w-4 text-emerald-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            ByeBut · Herramientas internas
          </span>
        </div>
        <InternalNav />
      </header>
      {children}
    </div>
  );
}
