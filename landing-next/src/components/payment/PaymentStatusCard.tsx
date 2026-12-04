'use client';

import { useEffect, useState } from 'react';
import { CheckCircle, Clock, XCircle, Loader2 } from 'lucide-react';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { supabase } from '@/lib/supabase';

interface PaymentStatus {
  success: boolean;
  payment?: {
    id: string;
    status: 'approved' | 'pending' | 'rejected' | 'cancelled';
    amount: number;
    currency: string;
    date_approved?: string;
    payment_method_id: string;
  };
  subscription?: {
    id: string;
    status: string;
    planType: string;
    activatedAt: string;
    currentPeriodEndsAt: string;
  };
  error?: string;
}

export default function PaymentStatusCard({ paymentId }: { paymentId?: string }) {
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const BACKEND_URL = getBackendBaseUrl();

  useEffect(() => {
    if (!paymentId) {
      setLoading(false);
      return;
    }

    const fetchStatus = async () => {
      try {
        const { data: sessionData } = (await supabase?.auth.getSession()) ?? {
          data: { session: null },
        };
        const accessToken = sessionData.session?.access_token;
        const response = await fetch(`${BACKEND_URL}/api/payments/payment/${paymentId}`, {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        });
        const data = await response.json();
        setStatus(data);
      } catch (error) {
        console.error('Error fetching payment status:', error);
        setStatus({ success: false, error: 'Error al cargar el estado del pago' });
      } finally {
        setLoading(false);
      }
    };

    fetchStatus();
  }, [paymentId, BACKEND_URL]);

  if (loading) {
    return (
      <div className="bg-zinc-950 rounded-lg p-6 mb-8 flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
        <span className="ml-2 text-zinc-400">Cargando estado del pago...</span>
      </div>
    );
  }

  if (!status?.success || status.error) {
    return (
      <div className="bg-yellow-50 rounded-lg p-6 mb-8 border border-yellow-200">
        <p className="text-yellow-800">
          No se pudo verificar el estado del pago. Si completaste el pago, verifica tu dashboard.
        </p>
      </div>
    );
  }

  const payment = status.payment;
  const subscription = status.subscription;

  if (!payment) {
    return null;
  }

  const statusConfig = {
    approved: {
      icon: CheckCircle,
      color: 'text-green-600',
      bgColor: 'bg-green-100',
      label: 'Aprobado',
    },
    pending: {
      icon: Clock,
      color: 'text-yellow-600',
      bgColor: 'bg-yellow-100',
      label: 'Pendiente',
    },
    rejected: {
      icon: XCircle,
      color: 'text-red-600',
      bgColor: 'bg-red-100',
      label: 'Rechazado',
    },
    cancelled: {
      icon: XCircle,
      color: 'text-zinc-400',
      bgColor: 'bg-zinc-900',
      label: 'Cancelado',
    },
  };

  const config = statusConfig[payment.status] || statusConfig.pending;
  const StatusIcon = config.icon;

  return (
    <div className="bg-zinc-950 rounded-lg p-6 mb-8">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-zinc-100">Estado del Pago</h3>
        <div className={`flex items-center gap-2 ${config.color}`}>
          <div className={`p-2 rounded-full ${config.bgColor}`}>
            <StatusIcon className="w-5 h-5" />
          </div>
          <span className="font-medium">{config.label}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <p className="text-zinc-400">ID del pago</p>
          <p className="font-medium text-zinc-100">{payment.id}</p>
        </div>
        <div>
          <p className="text-zinc-400">Monto</p>
          <p className="font-medium text-zinc-100">
            ${payment.amount.toFixed(2)} {payment.currency}
          </p>
        </div>
        <div>
          <p className="text-zinc-400">Método de pago</p>
          <p className="font-medium text-zinc-100 capitalize">{payment.payment_method_id}</p>
        </div>
        {payment.date_approved && (
          <div>
            <p className="text-zinc-400">Fecha de aprobación</p>
            <p className="font-medium text-zinc-100">
              {new Date(payment.date_approved).toLocaleDateString('es-ES')}
            </p>
          </div>
        )}
      </div>

      {subscription && (
        <div className="mt-4 pt-4 border-t border-zinc-800">
          <h4 className="font-medium text-zinc-100 mb-2">Suscripción Activada</h4>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-zinc-400">Plan</p>
              <p className="font-medium text-zinc-100 capitalize">{subscription.planType}</p>
            </div>
            <div>
              <p className="text-zinc-400">Estado</p>
              <p className="font-medium text-zinc-100 capitalize">{subscription.status}</p>
            </div>
            <div>
              <p className="text-zinc-400">Iniciado</p>
              <p className="font-medium text-zinc-100">
                {new Date(subscription.activatedAt).toLocaleDateString('es-ES')}
              </p>
            </div>
            <div>
              <p className="text-zinc-400">Próximo ciclo</p>
              <p className="font-medium text-zinc-100">
                {new Date(subscription.currentPeriodEndsAt).toLocaleDateString('es-ES')}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
