'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import DevicesListClient from '@/components/dashboard/DevicesList';

export default function DevicesPage() {
  const { isAuthenticated, user, loading } = useAuthStore();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Evitar renderizado durante SSR/build
  if (!isMounted || loading) {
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
          <p className="text-slate-600 mb-4">Debes iniciar sesión para acceder a tus dispositivos</p>
          <a href="/auth" className="text-emerald-600 hover:underline">Ir a autenticación</a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Mis Dispositivos</h1>
        <p className="text-gray-500 mt-2">
          Aquí puedes ver todos tus dispositivos registrados
        </p>
      </div>

      <DevicesListClient userId={user?.id || ''} />
    </div>
  );
}
