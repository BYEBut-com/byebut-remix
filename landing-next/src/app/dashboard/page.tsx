'use client';

import { useAuthStore } from '@/contexts/auth-store';
import SimplifiedDashboard from '@/components/dashboard/SimplifiedDashboard';
import { useEffect, useState } from 'react';

export default function DashboardPage() {
  const { isAuthenticated, user } = useAuthStore();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Evitar renderizado durante SSR/build
  if (!isMounted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mx-auto"></div>
          <p className="text-slate-600 mt-4">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-600 mb-4">Debes iniciar sesión para acceder al dashboard</p>
          <a href="/auth" className="text-emerald-600 hover:underline">Ir a autenticación</a>
        </div>
      </div>
    );
  }

  return <SimplifiedDashboard userName={user?.user_metadata?.displayName || user?.email || 'Usuario'} tenantId={user?.id} />;
}
