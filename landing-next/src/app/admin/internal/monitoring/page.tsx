'use client';

import { useAuthStore } from '@/contexts/auth-store';
import { resolveAccountType } from '@/lib/account-type';
import Link from 'next/link';
import UnifiedMonitoringDashboard from '@/components/dashboard/UnifiedMonitoringDashboard';
import AnalyticsReports from '@/components/dashboard/dashboard/AnalyticsReports';
import AIInsightsPanel from '@/components/dashboard/dashboard/AIInsightsPanel';

export default function MonitoringPage() {
  const { user, isAuthenticated, loading } = useAuthStore();

  // Mientras la sesión se hidrata desde Supabase, no mostrar "No autenticado"
  // — el store arranca con isAuthenticated=false y InitAuthProvider lo
  // completa async. Sin este gate había un flash de auth en cada entrada.
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <p className="text-slate-400 text-sm">Verificando sesión…</p>
      </div>
    );
  }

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

  // Acceso: admin interno (app_metadata.role) O admin B2B (user_metadata).
  const appRole = user?.app_metadata?.role as string | undefined;
  const isInternalAdmin = appRole === 'admin' || appRole === 'super_admin';
  const metaRole = user?.user_metadata?.role as string | undefined;
  const metaAccountType = resolveAccountType(user?.user_metadata);
  const hasB2BAccess =
    (metaRole === 'owner' || metaRole === 'admin') &&
    ['enterprise', 'government', 'healthcare'].includes(metaAccountType ?? '');
  const hasMonitoringAccess = isInternalAdmin || hasB2BAccess;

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
      <div className="max-w-7xl mx-auto px-6 pb-16 space-y-8">
        <AnalyticsReports />
        <AIInsightsPanel contextType="monitoring" />
      </div>
    </div>
  );
}
