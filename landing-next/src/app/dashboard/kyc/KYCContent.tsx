'use client';

import { useState, useEffect } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import KYCFlow, { KYCData, KYCStatus, KYCTier } from '@/components/kyc/KYCFlow';
import { AlertCircle, CheckCircle, Clock, XCircle } from 'lucide-react';

export default function KYCContent() {
  const { isAuthenticated, session } = useAuthStore();
  const [currentTier, setCurrentTier] = useState<KYCTier>(1);
  const [kycStatus, setKycStatus] = useState<KYCStatus>('pending');
  const [loading, setLoading] = useState(true);
  // Tier para el que el usuario quiere iniciar una NUEVA verificación real.
  // No modifica currentTier/kycStatus hasta que el backend confirme el envío.
  const [verificationTier, setVerificationTier] = useState<KYCTier | null>(null);

  useEffect(() => {
    if (isAuthenticated) {
      fetchKYCStatus();
    }
  }, [isAuthenticated]);

  const fetchKYCStatus = async () => {
    setLoading(true);
    try {
      const apiUrl =
        process.env.NODE_ENV === 'production'
          ? `${process.env.NEXT_PUBLIC_API_URL || ''}/api/v1/kyc/status`
          : 'http://localhost:3002/api/v1/kyc/status';

      const response = await fetch(apiUrl, {
        headers: session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined,
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        setCurrentTier(data.tier || 1);
        setKycStatus(data.status || 'pending');
      }
    } catch (error) {
      console.error('Error fetching KYC status:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleKYCComplete = (data: KYCData) => {
    // El envío ya fue persistido por KYCFlow contra /api/v1/kyc/tier{n}-submit.
    // Recargamos el estado real desde el backend en vez de confiar en el estado local.
    setVerificationTier(null);
    void fetchKYCStatus();
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debes iniciar sesión para acceder a KYC</p>
          <a href="/auth" className="text-blue-600 hover:underline">
            Ir a autenticación
          </a>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4" />
          <p className="text-slate-400">Cargando estado de verificación...</p>
        </div>
      </div>
    );
  }

  // Si hay una verificación pendiente o el usuario pidió iniciar una nueva
  // (reintento, upgrade de tier), mostrar el flujo real de KYC.
  if (kycStatus === 'pending' || verificationTier !== null) {
    return (
      <KYCFlow
        currentTier={verificationTier ?? currentTier}
        onComplete={handleKYCComplete}
      />
    );
  }

  // Tarjeta de estado (kycStatus ya no puede ser 'pending' acá)
  return (
      <div className="min-h-screen bg-[#0B0F19] py-8">
        <div className="max-w-4xl mx-auto px-4">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-slate-100 mb-2">Estado de Verificación KYC</h1>
            <p className="text-slate-400">
              Revisa el estado actual de tu verificación de identidad
            </p>
          </div>

          {/* Status Card */}
          <div
            className={`rounded-xl p-6 mb-6 ${
              kycStatus === 'approved'
                ? 'bg-emerald-500/10 border-2 border-emerald-500/30'
                : kycStatus === 'rejected'
                  ? 'bg-red-500/10 border-2 border-red-500/30'
                  : 'bg-amber-500/10 border-2 border-amber-500/30'
            }`}
          >
            <div className="flex items-start gap-4">
              {kycStatus === 'approved' && (
                <CheckCircle className="w-8 h-8 text-emerald-400 flex-shrink-0" />
              )}
              {kycStatus === 'rejected' && (
                <XCircle className="w-8 h-8 text-red-400 flex-shrink-0" />
              )}
              {kycStatus === 'in_review' && (
                <Clock className="w-8 h-8 text-amber-400 flex-shrink-0" />
              )}

              <div className="flex-1">
                <h2
                  className={`text-xl font-semibold mb-2 ${
                    kycStatus === 'approved'
                      ? 'text-emerald-300'
                      : kycStatus === 'rejected'
                        ? 'text-red-300'
                        : 'text-amber-300'
                  }`}
                >
                  {kycStatus === 'approved' && 'Verificación Aprobada'}
                  {kycStatus === 'rejected' && 'Verificación Rechazada'}
                  {kycStatus === 'in_review' && 'Verificación en Revisión'}
                </h2>

                <p
                  className={`text-sm mb-4 ${
                    kycStatus === 'approved'
                      ? 'text-emerald-300/80'
                      : kycStatus === 'rejected'
                        ? 'text-red-300/80'
                        : 'text-amber-300/80'
                  }`}
                >
                  {kycStatus === 'approved' &&
                    'Tu verificación ha sido completada exitosamente. Ya puedes utilizar todas las funciones de tu tier actual.'}
                  {kycStatus === 'rejected' &&
                    'Tu verificación ha sido rechazada. Por favor revisa los documentos proporcionados y vuelve a enviar.'}
                  {kycStatus === 'in_review' &&
                    'Tu verificación está siendo revisada por nuestro equipo. Este proceso suele tomar 1-2 días hábiles.'}
                </p>

                <div className="bg-[#151B2E] rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-slate-400">Tier Actual</p>
                      <p className="text-lg font-semibold text-slate-100">Tier {currentTier}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-slate-400">Estado</p>
                      <p
                        className={`text-lg font-semibold ${
                          kycStatus === 'approved'
                            ? 'text-emerald-400'
                            : kycStatus === 'rejected'
                              ? 'text-red-400'
                              : 'text-amber-400'
                        }`}
                      >
                        {kycStatus === 'approved' && 'Aprobado'}
                        {kycStatus === 'rejected' && 'Rechazado'}
                        {kycStatus === 'in_review' && 'En Revisión'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3">
            {kycStatus === 'rejected' && (
              <button
                onClick={() => setVerificationTier(currentTier)}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Reintentar Verificación
              </button>
            )}
            {kycStatus === 'approved' && currentTier < 4 && (
              <button
                onClick={() => setVerificationTier((currentTier + 1) as KYCTier)}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Verificar para Tier {currentTier + 1}
              </button>
            )}
            <button
              onClick={() => setVerificationTier(currentTier)}
              className="px-6 py-3 border border-white/[0.15] text-slate-200 rounded-lg hover:bg-white/[0.05] transition-colors"
            >
              Iniciar Nueva Verificación
            </button>
          </div>
        </div>
      </div>
  );
}
