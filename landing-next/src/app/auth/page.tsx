import { Suspense } from 'react';
import AuthenticationForm from '@/components/auth/authentication-form';

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0D1117] flex items-center justify-center text-emerald-400">
          Cargando...
        </div>
      }
    >
      <AuthenticationForm />
    </Suspense>
  );
}
