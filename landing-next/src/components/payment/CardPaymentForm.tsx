/**
 * CardPaymentForm Component
 *
 * Formulario de pago integrado con Mercado Pago Card Token
 * Permite que los usuarios paguen directamente en el dashboard sin redirección
 *
 * Flujo:
 * 1. MercadoPago.js se carga
 * 2. CardForm se inicializa con el monto
 * 3. Usuario ingresa datos de tarjeta (encriptado)
 * 4. Card token es generado automáticamente
 * 5. Token es enviado al backend
 * 6. Backend crea suscripción con card token
 */

'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui';
import { CreditCard, Lock, Check, AlertCircle, Loader2 } from 'lucide-react';

interface CardPaymentFormProps {
  amount: number;
  currency: string;
  onTokenGenerated: (token: string) => void;
  onError?: (error: string) => void;
  onSuccess?: () => void;
  isLoading?: boolean;
  payerEmail?: string;
  billingCycle?: 'monthly' | 'annual';
}

export function CardPaymentForm({
  amount,
  currency,
  onTokenGenerated,
  onError,
  onSuccess,
  isLoading = false,
  payerEmail = '',
  billingCycle = 'annual',
}: CardPaymentFormProps) {
  const [mp, setMp] = useState<any>(null);
  const [cardForm, setCardForm] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [cardInfo, setCardInfo] = useState<{ last4: string; brand: string } | null>(null);

  const cardContainerRef = useRef<HTMLDivElement>(null);
  const publicKey = process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY || '';

  useEffect(() => {
    async function initMercadoPago() {
      try {
        // Load Mercado Pago SDK
        const mp = await loadMercadoPago();
        setMp(mp);

        // Initialize CardForm
        const cardFormInstance = mp.cardForm({
          amount: amount.toString(),
          autoMount: true,
          processingMode: 'aggregator',
          // Se puede usar iframe: true para mayor seguridad
          // iframe: true,
        });

        cardFormInstance.mount('card-container');
        setCardForm(cardFormInstance);

        // Listen for card form events
        cardFormInstance.on('valid', (event: any) => {
          console.log('[CardForm] Card is valid:', event);
        });

        cardFormInstance.on('invalid', (event: any) => {
          console.log('[CardForm] Card is invalid:', event);
        });
      } catch (error) {
        console.error('[CardForm] Error initializing Mercado Pago:', error);
        setError('Error al inicializar el formulario de pago');
        onError?.('Error al inicializar el formulario de pago');
      }
    }

    initMercadoPago();
  }, [amount, onError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!cardForm) {
      setError('El formulario no está inicializado');
      return;
    }

    if (!payerEmail) {
      setError('Se requiere el email del pagador');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Create card token
      const { token, paymentMethod } = await cardForm.createCardToken();

      console.log('[CardForm] Token generated:', token);
      console.log('[CardForm] Payment method:', paymentMethod);

      // Get card info for display
      const last4 = paymentMethod?.last_four_digits || '****';
      const brand = paymentMethod?.payment_method_id || 'unknown';

      setToken(token);
      setCardInfo({ last4, brand });

      // Send token to parent component
      onTokenGenerated(token);

      if (onSuccess) {
        onSuccess();
      }
    } catch (error) {
      console.error('[CardForm] Error creating card token:', error);
      const errorMessage = error instanceof Error ? error.message : 'Error al procesar el pago';
      setError(errorMessage);
      onError?.(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card-payment-form w-full">
      <style jsx>{`
        #card-container {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }
        .card-field {
          height: 45px;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          padding: 0.5rem;
          transition: border-color 0.2s;
        }
        .card-field:focus-within {
          border-color: #3b82f6;
          outline: none;
        }
        .card-field label {
          font-size: 0.75rem;
          color: #64748b;
          margin-bottom: 0.25rem;
          display: block;
        }
        .card-field input {
          height: 30px;
          border: none;
          outline: none;
          width: 100%;
          font-size: 0.875rem;
        }
      `}</style>

      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-blue-600" />
            <h3 className="font-semibold text-slate-900">Método de Pago</h3>
          </div>
          <div className="flex items-center gap-1 text-xs text-slate-500">
            <Lock className="w-3 h-3" />
            <span>Pago seguro</span>
          </div>
        </div>

        {/* Amount Display */}
        <div className="bg-slate-50 rounded-lg p-4 mb-6">
          <div className="flex justify-between items-center">
            <span className="text-sm text-slate-600">Total a pagar</span>
            <span className="text-2xl font-bold text-slate-900">
              {currency === 'USD' ? '$' : 'U$'}
              {amount.toFixed(2)}
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {billingCycle === 'annual' ? 'Facturación anual' : 'Facturación mensual'}
          </div>
        </div>

        {/* Card Form Container */}
        <div id="card-container" ref={cardContainerRef} className="mb-6" />

        {/* Email Input (not in CardForm, needed for Mercado Pago) */}
        <div className="mb-6">
          <label
            className="block text-sm font-medium text-slate-700 mb-2"
            htmlFor="fld-email-del-pagador"
          >
            Email del pagador
          </label>
          <input
            id="fld-email-del-pagador"
            type="email"
            value={payerEmail}
            autoComplete="email"
            readOnly
            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-slate-600"
            placeholder="email@ejemplo.com"
          />
        </div>

        {/* Error Display */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm text-red-800">{error}</p>
            </div>
          </div>
        )}

        {/* Success Display */}
        {token && cardInfo && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6 flex items-start gap-3">
            <Check className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium text-green-800 mb-1">
                Tarjeta procesada exitosamente
              </p>
              <p className="text-xs text-green-700">
                Terminada en ****{cardInfo.last4} ({cardInfo.brand})
              </p>
            </div>
          </div>
        )}

        {/* Submit Button */}
        <Button
          onClick={handleSubmit}
          disabled={loading || isLoading || !!token}
          className="w-full"
          size="lg"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Procesando...
            </>
          ) : token ? (
            <>
              <Check className="w-4 h-4 mr-2" />
              Procesado
            </>
          ) : (
            'Pagar Ahora'
          )}
        </Button>

        {/* Security Notice */}
        <div className="mt-4 text-center">
          <p className="text-xs text-slate-500">
            Tus datos de tarjeta están protegidos con encriptación de 256-bit. ByeBut no almacena
            tus datos de tarjeta.
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Load Mercado Pago SDK
 * Dynamic import to avoid loading SDK until needed
 */
async function loadMercadoPago() {
  if (typeof window === 'undefined') {
    throw new Error('Mercado Pago SDK can only be loaded in the browser');
  }

  // Check if already loaded
  if (window.MercadoPago) {
    return new window.MercadoPago(process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY || '');
  }

  // Load SDK dynamically
  const script = document.createElement('script');
  script.src = 'https://sdk.mercadopago.com/js/v2';
  script.async = true;

  return new Promise((resolve, reject) => {
    script.onload = () => {
      if (window.MercadoPago) {
        const mp = new window.MercadoPago(process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY || '');
        resolve(mp);
      } else {
        reject(new Error('Failed to load Mercado Pago SDK'));
      }
    };

    script.onerror = () => {
      reject(new Error('Failed to load Mercado Pago SDK script'));
    };

    document.head.appendChild(script);
  });
}
