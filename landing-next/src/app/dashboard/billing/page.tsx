import { Suspense } from 'react';
import BillingContent from './BillingContent';

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">Cargando...</div>
      }
    >
      <BillingContent />
    </Suspense>
  );
}
