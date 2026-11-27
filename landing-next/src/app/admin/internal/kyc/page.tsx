import { Suspense } from 'react';
import KYCContent from './KYCContent';

export default function KYCPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
          Cargando...
        </div>
      }
    >
      <KYCContent />
    </Suspense>
  );
}
