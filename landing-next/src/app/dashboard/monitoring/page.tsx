'use client';

import { useAuthStore } from '@/contexts/auth-store';
import Link from 'next/link';
import UnifiedMonitoringDashboard from '@/components/dashboard/UnifiedMonitoringDashboard';

export default function MonitoringPage() {
  const { user, isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debes iniciar sesión para acceder al monitoreo</p>
          <Link href="/auth" className="text-emerald-600 hover:underline">
            Ir a autenticación
          </Link>
        </div>
      </div>
    );
  }

  // Verificar permisos: owner/admin de cuentas B2B (igual que el nav).
  // El rol vive en user_metadata (Supabase User no tiene .role top-level).
  const metaRole = user?.user_metadata?.role as string | undefined;
  const metaAccountType = user?.user_metadata?.account_type as string | undefined;
  const hasMonitoringAccess =
    (metaRole === 'owner' || metaRole === 'admin') &&
    ['enterprise', 'government', 'healthcare'].includes(metaAccountType ?? '');

  if (!hasMonitoringAccess) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Acceso Restringido</h1>
          <p className="text-slate-400 mb-4">
            Solo administradores pueden acceder al dashboard de monitoreo
          </p>
          <Link href="/dashboard" className="text-emerald-600 hover:underline">
            Volver al Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F19]">
      <UnifiedMonitoringDashboard />
    </div>
  );
}
