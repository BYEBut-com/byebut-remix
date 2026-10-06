'use client';

import { useAuthStore } from '@/contexts/auth-store';
import PrivacyCenter from '@/components/privacy/PrivacyCenter';

export default function PrivacyCenterPage() {
  const { isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-600 mb-4">
            Debes iniciar sesión para acceder al centro de privacidad
          </p>
          <a href="/auth" className="text-emerald-600 hover:underline">
            Ir a autenticación
          </a>
        </div>
      </div>
    );
  }

  return <PrivacyCenter />;
}
