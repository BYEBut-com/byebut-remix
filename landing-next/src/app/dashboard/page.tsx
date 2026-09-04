'use client';

import { useAuthStore } from '@/contexts/auth-store';
import SimplifiedDashboard from '@/components/dashboard/SimplifiedDashboard';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams, useRouter } from 'next/navigation';
import { useToastNotifications } from '@/hooks/useToastNotifications';
import ToastNotification from '@/components/dashboard/dashboard/ToastNotification';

export default function DashboardPage() {
  const { isAuthenticated, user } = useAuthStore();
  const [isMounted, setIsMounted] = useState(false);
  const t = useTranslations();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast, showToast, hideToast } = useToastNotifications();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Handle payment status from Mercado Pago redirect
  useEffect(() => {
    if (!isMounted) return;

    const paymentStatus = searchParams.get('payment_status');
    
    if (paymentStatus === 'success') {
      showToast('¡Suscripción activada!', 'success');
      // Clear query params from URL
      router.replace('/dashboard');
    } else if (paymentStatus === 'failure') {
      showToast('El pago falló', 'error');
      // Clear query params from URL
      router.replace('/dashboard');
    }
  }, [isMounted, searchParams, showToast, router]);

  // Evitar renderizado durante SSR/build
  if (!isMounted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mx-auto"></div>
          <p className="text-slate-600 mt-4">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">{t('dashboard.notAuthenticated')}</h1>
          <p className="text-slate-600 mb-4">{t('dashboard.mustSignIn')}</p>
          <a href="/auth" className="text-emerald-600 hover:underline">{t('dashboard.goToAuth')}</a>
        </div>
      </div>
    );
  }

  return (
    <>
      <SimplifiedDashboard userName={user?.user_metadata?.displayName || user?.email || 'Usuario'} tenantId={user?.id} />
      {toast && (
        <ToastNotification
          message={toast.message}
          type={toast.type}
          onClose={hideToast}
        />
      )}
    </>
  );
}
