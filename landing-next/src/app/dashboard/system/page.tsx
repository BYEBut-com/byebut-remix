'use client';

import { useAuthStore } from '@/contexts/auth-store';
import Link from 'next/link';
import SystemPulsePanel from '@/components/dashboard/SystemPulsePanel';

export default function SystemPulsePage() {
  const { isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4 text-white">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debes iniciar sesión para ver el pulso del sistema</p>
          <Link href="/auth" className="text-emerald-400 hover:underline">
            Ir a autenticación
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F19]">
      <SystemPulsePanel />
    </div>
  );
}
