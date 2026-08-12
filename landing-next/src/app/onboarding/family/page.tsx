'use client';

import { useAuthStore } from '@/contexts/auth-store';
import FamilyOnboardingWizard from '@/components/onboarding/family-onboarding/FamilyOnboardingWizard';

export default function FamilyOnboardingPage() {
  const { isAuthenticated, user } = useAuthStore();

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4 text-slate-900 dark:text-white">
            Inicia sesión primero
          </h1>
          <p className="text-slate-600 dark:text-slate-400 mb-6">
            Necesitas estar autenticado para configurar tu familia.
          </p>
          <a 
            href="/auth" 
            className="inline-block bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-lg font-medium transition-colors"
          >
            Ir a iniciar sesión
          </a>
        </div>
      </div>
    );
  }

  // Verificar si el usuario ya completó el onboarding
  if (user?.user_metadata?.onboarding_completed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4 text-slate-900 dark:text-white">
            ¡Ya completaste el onboarding!
          </h1>
          <p className="text-slate-600 dark:text-slate-400 mb-6">
            Tu familia ya está configurada.
          </p>
          <a 
            href="/dashboard" 
            className="inline-block bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-lg font-medium transition-colors"
          >
            Ir al dashboard
          </a>
        </div>
      </div>
    );
  }

  return <FamilyOnboardingWizard />;
}