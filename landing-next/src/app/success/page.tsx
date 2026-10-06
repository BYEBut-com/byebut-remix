/**
 * Success Page - After payment confirmation
 */

import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import SuccessContent from './SuccessContent';

export default function SuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 to-orange-50">
          <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl p-8 text-center">
            <Loader2 className="w-16 h-16 animate-spin text-orange-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-800 mb-2">Cargando...</h1>
          </div>
        </div>
      }
    >
      <SuccessContent />
    </Suspense>
  );
}
