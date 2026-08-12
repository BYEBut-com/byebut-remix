'use client';

import { useAuthStore } from '@/contexts/auth-store';
import AllDashboardSimplified from '@/components/dashboard/AllDashboardSimplified';

export default function DashboardPage() {
  const { isAuthenticated, user } = useAuthStore();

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

  return <AllDashboardSimplified userName={user?.user_metadata?.displayName || user?.email || 'Usuario'} />;
}
