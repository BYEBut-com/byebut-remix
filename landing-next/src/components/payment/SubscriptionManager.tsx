/**
 * SubscriptionManager Component
 * 
 * Componente para gestión de suscripción en el dashboard del cliente
 * Permite cambiar de plan, actualizar método de pago, ver historial
 */

"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui";
import { CardPaymentForm } from "@/components/payment/CardPaymentForm";
import { CreditCard, Settings, History, Check, AlertCircle, Loader2, Crown, Users } from "lucide-react";
import { paymentsApi } from "@/lib/api";

interface SubscriptionManagerProps {
  isOpen?: boolean;
  userEmail?: string;
  currentPlan?: string;
  onSubscriptionUpdated?: () => void;
  onClose?: () => void;
}

export default function SubscriptionManager({
  isOpen = false,
  userEmail = '',
  currentPlan = 'free',
  onSubscriptionUpdated,
  onClose,
}: SubscriptionManagerProps) {
  const [activeTab, setActiveTab] = useState<'plans' | 'payment' | 'history'>('plans');
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual'>('annual');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [cardToken, setCardToken] = useState<string | null>(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState<any>(null);

  // Pricing configuration
  const pricing = {
    monthly: {
      family: 9.99,
      enterprise: 29.99,
    },
    annual: {
      family: 99.99,
      enterprise: 299.99,
    },
  };

  useEffect(() => {
    loadSubscriptionStatus();
  }, []);

  const loadSubscriptionStatus = async () => {
    try {
      const status = await paymentsApi.getSubscriptionStatus();
      setSubscriptionStatus(status);
    } catch (error) {
      console.error('[SubscriptionManager] Error loading subscription status:', error);
    }
  };

  const handleTokenGenerated = (token: string) => {
    setCardToken(token);
    // Automatically process subscription
    processSubscription(token);
  };

  const processSubscription = async (token: string) => {
    setIsLoading(true);
    setError(null);
    setSuccess(false);

    try {
      // Determine which plan to create based on selection
      const amount = selectedPlan === 'annual' 
        ? pricing.annual.family 
        : pricing.monthly.family;

      const billingCycle = selectedPlan;

      // Call backend to create subscription with card token
      const response = await fetch('/api/payments/family-subscription-with-card', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          payerEmail: userEmail,
          billingCycle,
          currency: 'USD',
          externalReference: `BB-FAM-${Date.now()}`,
          cardTokenId: token,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Error al crear suscripción');
      }

      setSuccess(true);
      loadSubscriptionStatus();
      
      if (onSubscriptionUpdated) {
        onSubscriptionUpdated();
      }

    } catch (error) {
      console.error('[SubscriptionManager] Error processing subscription:', error);
      const errorMessage = error instanceof Error ? error.message : 'Error al procesar la suscripción';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePlanChange = (plan: 'monthly' | 'annual') => {
    setSelectedPlan(plan);
    setCardToken(null);
    setSuccess(false);
    setError(null);
  };

  return (
    <div className="subscription-manager">
      {/* Modal Dialog */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-blue-600" />
                <h3 className="font-semibold text-slate-900">Gestión de Suscripción</h3>
              </div>
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6">
              <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                {/* Header */}
                <div className="border-b border-slate-200 px-6 py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Crown className="w-5 h-5 text-blue-600" />
                      <h3 className="font-semibold text-slate-900">Gestión de Suscripción</h3>
                    </div>
                    {subscriptionStatus?.exists && (
                      <div className="flex items-center gap-1 text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full">
                        <Check className="w-3 h-3" />
                        <span>Activa</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Tabs */}
                <div className="border-b border-slate-200">
                  <div className="flex">
                    <button
                      onClick={() => setActiveTab('plans')}
                      className={`flex-1 px-6 py-3 text-sm font-medium transition-colors ${
                        activeTab === 'plans'
                          ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Users className="w-4 h-4 inline mr-2" />
                      Planes
                    </button>
                    <button
                      onClick={() => setActiveTab('payment')}
                      className={`flex-1 px-6 py-3 text-sm font-medium transition-colors ${
                        activeTab === 'payment'
                          ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 inline mr-2" />
                      Método de Pago
                    </button>
                    <button
                      onClick={() => setActiveTab('history')}
                      className={`flex-1 px-6 py-3 text-sm font-medium transition-colors ${
                        activeTab === 'history'
                          ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <History className="w-4 h-4 inline mr-2" />
                      Historial
                    </button>
                  </div>
                </div>

                {/* Content */}
                <div className="p-6">
                  {activeTab === 'plans' && (
                    <PlansTab
                      selectedPlan={selectedPlan}
                      onPlanChange={handlePlanChange}
                      pricing={pricing}
                      onSuccess={() => setActiveTab('payment')}
                    />
                  )}

                  {activeTab === 'payment' && (
                    <PaymentTab
                      userEmail={userEmail}
                      selectedPlan={selectedPlan}
                      pricing={pricing}
                      onTokenGenerated={handleTokenGenerated}
                      onError={setError}
                      isLoading={isLoading}
                      error={error}
                      success={success}
                    />
                  )}

                  {activeTab === 'history' && (
                    <HistoryTab subscriptionStatus={subscriptionStatus} />
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-6 border-t border-slate-200 bg-slate-50 rounded-b-xl">
              <Button onClick={onClose} variant="secondary" className="w-full">
                Cerrar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Sub-component: Plans Tab
function PlansTab({
  selectedPlan,
  onPlanChange,
  pricing,
  onSuccess,
}: {
  selectedPlan: 'monthly' | 'annual';
  onPlanChange: (plan: 'monthly' | 'annual') => void;
  pricing: any;
  onSuccess: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="text-center mb-6">
        <h4 className="text-lg font-semibold text-slate-900 mb-2">Plan Familiar Premium</h4>
        <p className="text-sm text-slate-600">Elige tu ciclo de facturación</p>
      </div>

      {/* Plan Selection */}
      <div className="grid grid-cols-2 gap-4">
        <button
          onClick={() => onPlanChange('monthly')}
          className={`p-4 border-2 rounded-xl transition-all ${
            selectedPlan === 'monthly'
              ? 'border-blue-600 bg-blue-50'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-center">
            <div className="text-2xl font-bold text-slate-900">
              ${pricing.monthly.family}
            </div>
            <div className="text-xs text-slate-600">/mes</div>
          </div>
        </button>

        <button
          onClick={() => onPlanChange('annual')}
          className={`p-4 border-2 rounded-xl transition-all relative ${
            selectedPlan === 'annual'
              ? 'border-blue-600 bg-blue-50'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="absolute -top-2 -right-2 bg-emerald-500 text-white text-xs px-2 py-0.5 rounded-full">
            29% Ahorro
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-slate-900">
              ${pricing.annual.family}
            </div>
            <div className="text-xs text-slate-600">/año</div>
          </div>
        </button>
      </div>

      {/* Features */}
      <div className="bg-slate-50 rounded-lg p-4">
        <h5 className="font-medium text-slate-900 mb-3">Incluye:</h5>
        <ul className="space-y-2 text-sm text-slate-600">
          <li className="flex items-start gap-2">
            <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
            <span>Hasta 5 dispositivos activos</span>
          </li>
          <li className="flex items-start gap-2">
            <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
            <span>Sincronización E2E (cifrada)</span>
          </li>
          <li className="flex items-start gap-2">
            <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
            <span>Curfew dinámico flexible</span>
          </li>
          <li className="flex items-start gap-2">
            <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
            <span>Monitoreo de hábitos inteligente</span>
          </li>
          <li className="flex items-start gap-2">
            <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
            <span>Soporte prioritario por email</span>
          </li>
          <li className="flex items-start gap-2">
            <Check className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
            <span>30 días de prueba sin cargo</span>
          </li>
        </ul>
      </div>

      <Button onClick={onSuccess} className="w-full" size="lg">
        Continuar al Pago
      </Button>
    </div>
  );
}

// Sub-component: Payment Tab
function PaymentTab({
  userEmail,
  selectedPlan,
  pricing,
  onTokenGenerated,
  onError,
  isLoading,
  error,
  success,
}: {
  userEmail: string;
  selectedPlan: 'monthly' | 'annual';
  pricing: any;
  onTokenGenerated: (token: string) => void;
  onError: (error: string) => void;
  isLoading: boolean;
  error: string | null;
  success: boolean;
}) {
  const amount = selectedPlan === 'annual' ? pricing.annual.family : pricing.monthly.family;

  return (
    <div className="space-y-6">
      {success ? (
        <div className="text-center py-8">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Check className="w-8 h-8 text-green-600" />
          </div>
          <h4 className="text-lg font-semibold text-slate-900 mb-2">
            ¡Suscripción Activada!
          </h4>
          <p className="text-sm text-slate-600">
            Tu suscripción ha sido activada exitosamente.
          </p>
        </div>
      ) : (
        <CardPaymentForm
          amount={amount}
          currency="USD"
          payerEmail={userEmail}
          billingCycle={selectedPlan}
          onTokenGenerated={onTokenGenerated}
          onError={onError}
          isLoading={isLoading}
        />
      )}
    </div>
  );
}

// Sub-component: History Tab
function HistoryTab({ subscriptionStatus }: { subscriptionStatus: any }) {
  return (
    <div className="space-y-4">
      <h4 className="font-semibold text-slate-900 mb-4">Historial de Pagos</h4>
      
      {subscriptionStatus?.exists ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
            <div>
              <p className="font-medium text-slate-900">Suscripción Familiar</p>
              <p className="text-xs text-slate-600">Activa</p>
            </div>
            <div className="text-right">
              <p className="font-medium text-slate-900">
                {subscriptionStatus.subscription?.amount || '$0.00'}
              </p>
              <p className="text-xs text-slate-600">
                {new Date(subscriptionStatus.subscription?.created_at || '').toLocaleDateString()}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center py-8 text-slate-500">
          <CreditCard className="w-12 h-12 mx-auto mb-3 text-slate-300" />
          <p>No hay historial de pagos disponible</p>
        </div>
      )}
    </div>
  );
}