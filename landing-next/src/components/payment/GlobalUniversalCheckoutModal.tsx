'use client';

import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Zap,
  ShieldCheck,
  Check,
  X,
  ArrowRight,
  Sparkles,
  Copy,
  ExternalLink,
  QrCode,
  Lock,
  Coins,
} from 'lucide-react';
import { Logo } from '@/components/brand';
import { FAMILY_PRICING, HYBRID_PRICING } from '@/lib/pricing';
import { convertCurrency } from '@byebut/pricing';

export type CheckoutPlanId = 'annual' | 'monthly' | 'enterprise';

interface GlobalCheckoutProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail?: string;
  defaultPlan?: CheckoutPlanId;
}

type PaymentTab = 'mercadopago' | 'pix' | 'solana';

export default function GlobalUniversalCheckoutModal({
  isOpen,
  onClose,
  userEmail = 'usuario@byebut.com',
  defaultPlan = 'annual',
}: GlobalCheckoutProps) {
  const [selectedPlan, setSelectedPlan] = useState<CheckoutPlanId>(defaultPlan);
  const [activeTab, setActiveTab] = useState<PaymentTab>('mercadopago');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Sync selected plan when opened or defaultPlan prop changes
  useEffect(() => {
    if (defaultPlan && isOpen) {
      setSelectedPlan(defaultPlan);
    }
  }, [defaultPlan, isOpen]);

  // Data states
  const [solanaData, setSolanaData] = useState<any>(null);
  const [solanaQrUrl, setSolanaQrUrl] = useState<string | null>(null);
  const [pixData, setPixData] = useState<any>(null);

  // QR de Solana Pay generado localmente (paquete `qrcode`) — antes se usaba
  // api.qrserver.com, que recibe la URL de pago en un servicio de terceros.
  useEffect(() => {
    const url = solanaData?.solanaPayUrl;
    if (!url) {
      setSolanaQrUrl(null);
      return;
    }
    let cancelled = false;
    import('qrcode')
      .then((mod) => {
        const QRCode = (mod as any).default ?? mod;
        return QRCode.toDataURL(url, { width: 250, margin: 1 });
      })
      .then((dataUrl) => {
        if (!cancelled) setSolanaQrUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setSolanaQrUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [solanaData?.solanaPayUrl]);

  const plans: Record<
    CheckoutPlanId,
    {
      id: CheckoutPlanId;
      name: string;
      priceUSD: number;
      priceUYU: number;
      priceBRL: number;
      period: string;
      badge: string;
    }
  > = {
    annual: {
      id: 'annual',
      name: 'Plan Anual',
      priceUSD: FAMILY_PRICING.premium.annualUSD,
      priceUYU: FAMILY_PRICING.premium.annualUYU ?? 3900,
      priceBRL: 249.0,
      period: '/año',
      badge: 'Ahorrá 2 meses · Default',
    },
    monthly: {
      id: 'monthly',
      name: 'Plan Mensual',
      priceUSD: FAMILY_PRICING.premium.monthlyUSD,
      priceUYU: FAMILY_PRICING.premium.monthlyUYU ?? 390,
      priceBRL: 29.9,
      period: '/mes',
      badge: 'Flexible',
    },
    enterprise: {
      id: 'enterprise',
      name: 'Enterprise',
      // "Desde" = base mensual del modelo hybrid enterprise del SSOT
      // ($300/mes + $8/persona). No hay precio fijo: es contrato a medida.
      priceUSD: HYBRID_PRICING.enterprise.monthlyBaseUSD,
      priceUYU: Math.round(convertCurrency(HYBRID_PRICING.enterprise.monthlyBaseUSD, 'UYU')),
      priceBRL:
        Math.round(convertCurrency(HYBRID_PRICING.enterprise.monthlyBaseUSD, 'BRL') * 10) / 10,
      period: '/mes',
      badge: 'Flotas & ESG',
    },
  };

  const currentPlan = plans[selectedPlan];

  // Fetch Solana Pay details on tab change
  useEffect(() => {
    if (activeTab === 'solana' && isOpen) {
      fetchSolanaPay();
    } else if (activeTab === 'pix' && isOpen) {
      fetchPixData();
    }
  }, [activeTab, selectedPlan, isOpen]);

  const fetchSolanaPay = async () => {
    if (selectedPlan === 'enterprise') return;
    try {
      setIsLoading(true);
      const res = await fetch('/api/payments/solana-pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: 'family-premium',
          billingCycle: currentPlan.id === 'annual' ? 'annual' : 'monthly',
          userEmail,
          planName: currentPlan.name,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSolanaData(data.data);
      }
    } catch (e) {
      console.error('Error fetching Solana Pay:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchPixData = async () => {
    if (selectedPlan === 'enterprise') return;
    try {
      setIsLoading(true);
      const res = await fetch('/api/payments/pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: 'family-premium',
          billingCycle: currentPlan.id === 'annual' ? 'annual' : 'monthly',
          userEmail,
          planName: currentPlan.name,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setPixData(data.data);
      }
    } catch (e) {
      console.error('Error fetching Pix:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleMercadoPagoCheckout = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      // 1. If it's a family subscription plan (annual or monthly), use family-subscription endpoint
      const isSubscription = selectedPlan === 'annual' || selectedPlan === 'monthly';
      const endpoint = isSubscription ? '/api/payments/family-subscription' : '/api/checkout';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payerEmail: userEmail,
          billingCycle: selectedPlan === 'annual' ? 'annual' : 'monthly',
          currency: 'UYU',
          ...(isSubscription
            ? { planId: 'family-premium' }
            : {
                planId: currentPlan.id,
                planName: currentPlan.name,
                amountUSD: currentPlan.priceUSD,
              }),
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || errData.error || 'Error al conectar con Mercado Pago');
      }

      const data = await res.json();
      const redirectUrl =
        data.order?.init_point ||
        data.order?.initPoint ||
        data.plan?.initPoint ||
        data.checkout_url ||
        data.initPoint ||
        data.init_point;

      if (redirectUrl) {
        window.location.href = redirectUrl;
      } else {
        throw new Error('No se recibió la URL de checkout de Mercado Pago');
      }
    } catch (e: any) {
      console.error('[MercadoPago] Error:', e);
      setErrorMessage(e.message || 'Error al iniciar checkout con Mercado Pago');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-[#161B22] border border-[#1A5F1A]/50 rounded-3xl shadow-2xl overflow-hidden p-6 sm:p-8 text-slate-100 font-sans select-none">
        {/* Glow ambient background */}
        <div className="absolute -top-24 -right-24 w-64 h-64 bg-[#238636]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-[#C9A227]/10 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors z-20 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <>
          {/* Modal Header */}
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-2">
              <Logo variant="icon" size={28} theme="dark" />
              <span className="px-2.5 py-0.5 rounded-full bg-[#1A5F1A]/40 border border-[#10B981]/30 text-[#10B981] text-[11px] font-bold">
                Pasarela Global • 135+ Monedas & Cripto 300ms
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Elige tu Plan & Método de Pago
            </h2>
          </div>

          {/* Plan Selector Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
            {(Object.keys(plans) as Array<keyof typeof plans>).map((key) => {
              const plan = plans[key];
              const isSelected = selectedPlan === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedPlan(key)}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-gradient-to-br from-[#1A5F1A] to-[#238636] border-[#10B981] text-white shadow-lg shadow-emerald-950/60 scale-[1.02]'
                      : 'bg-[#0D1117] border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                      {plan.badge}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-100">{plan.name}</p>
                    <p className="text-sm font-black text-white font-mono mt-0.5">
                      ${plan.priceUSD}{' '}
                      <span className="text-[10px] font-normal text-slate-300">{plan.period}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Payment Method Tabs — Enterprise es contrato custom, no checkout self-service */}
          {selectedPlan !== 'enterprise' && (
            <div className="flex items-center gap-1.5 p-1 bg-[#0D1117] rounded-2xl border border-slate-800 mb-6">
              <button
                type="button"
                onClick={() => setActiveTab('mercadopago')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  activeTab === 'mercadopago'
                    ? 'bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <CreditCard className="w-4 h-4 text-sky-300" />
                <span>Mercado Pago</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pix')}
                disabled
                title="Pago con Pix todavía no está disponible"
                className="flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-not-allowed opacity-50"
              >
                <Zap className="w-4 h-4" />
                <span>Pix · Próximamente</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('solana')}
                disabled
                title="Solana Pay todavía no está disponible"
                className="flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-not-allowed opacity-50"
              >
                <Coins className="w-4 h-4 text-amber-300" />
                <span>Solana Pay · Próximamente</span>
              </button>
            </div>
          )}

          {/* Error banner if payment attempt failed */}
          {errorMessage && (
            <div className="mb-4 p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
              <span>{errorMessage}</span>
            </div>
          )}

          {/* TAB CONTENT */}
          <div className="p-5 rounded-2xl bg-[#0D1117] border border-slate-800">
            {/* ENTERPRISE — sin checkout self-service: va a contacto comercial */}
            {selectedPlan === 'enterprise' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    Plan Enterprise — contrato a medida:
                  </span>
                  <span className="text-base font-black text-white font-mono">
                    desde ${currentPlan.priceUSD} USD
                  </span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  Enterprise incluye flotas de dispositivos, reportes ESG certificados, SSO y
                  onboarding dedicado. El precio final depende de la cantidad de dispositivos y el
                  alcance del contrato — un especialista arma la propuesta.
                </p>

                <div className="grid grid-cols-1 gap-2 text-[11px] text-slate-300 py-2 border-y border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Certificados ESG con prueba Merkle on-chain</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>SSO empresarial y roles por organización</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Soporte prioritario y SLA dedicado</span>
                  </div>
                </div>

                <a
                  href={`/contact?type=enterprise&plan=${currentPlan.id}`}
                  className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-950/50 transition-all flex items-center justify-center gap-2"
                >
                  Hablar con un especialista
                  <ArrowRight className="w-4 h-4" />
                </a>
                <p className="text-[10px] text-slate-500 text-center">
                  Te respondemos en menos de 24 horas hábiles con una propuesta a medida.
                </p>
              </div>
            )}

            {/* 0. MERCADO PAGO LATAM */}
            {selectedPlan !== 'enterprise' && activeTab === 'mercadopago' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="inline-block w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
                    Mercado Pago Checkout Oficial:
                  </span>
                  <span className="text-base font-black text-white font-mono">
                    ${currentPlan.priceUSD} USD
                  </span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  Pagá en tu moneda local (ARS, BRL, MXN, CLP, COP, UYU) con tarjeta de crédito,
                  débito, dinero en cuenta o cuotas. Incluye 7 días de prueba sin cargo en
                  suscripciones.
                </p>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300 py-2 border-y border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Tarjetas de débito y crédito</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Saldo Mercado Pago</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Hasta 12 cuotas</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Activación automática 300ms</span>
                  </div>
                </div>

                <button
                  onClick={handleMercadoPagoCheckout}
                  disabled={isLoading}
                  className="w-full py-3.5 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white text-sm font-bold rounded-xl shadow-lg shadow-sky-950/50 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoading
                    ? 'Conectando con Mercado Pago...'
                    : `Continuar a Mercado Pago ($${currentPlan.priceUSD} USD)`}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* 2. PIX BRASIL / LATAM */}
            {selectedPlan !== 'enterprise' && activeTab === 'pix' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Monto en Reales (Pix Brasil):</span>
                  <span className="text-base font-black text-emerald-400 font-mono">
                    R$ {currentPlan.priceBRL.toFixed(2)}
                  </span>
                </div>

                {pixData && (
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-[#161B22] rounded-xl border border-slate-800">
                    <div className="p-2 bg-white rounded-xl shadow-md shrink-0">
                      <img src={pixData.qrCodeUrl} alt="Pix QR" className="w-28 h-28" />
                    </div>
                    <div className="text-left text-xs space-y-2 flex-1">
                      <p className="text-slate-300">
                        Abre tu app bancaria (Nubank, Itaú, Bradesco, etc.) y escanea el QR o copia
                        el código:
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          readOnly
                          value={pixData.pixCopiaECola}
                          className="w-full px-2.5 py-1.5 bg-[#0D1117] border border-slate-700 rounded-lg text-[10px] font-mono text-slate-300 truncate"
                        />
                        <button
                          onClick={() => handleCopy(pixData.pixCopiaECola)}
                          className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copied ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copied ? 'Copiado' : 'Copiar'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled
                  className="w-full cursor-not-allowed rounded-xl bg-slate-700/60 py-2.5 text-xs font-bold text-slate-400"
                >
                  <span>Confirmación automática de Pix pendiente</span>
                </button>
              </div>
            )}

            {/* 3. SOLANA PAY */}
            {selectedPlan !== 'enterprise' && activeTab === 'solana' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-amber-400" />
                    Solana Pay (USDC Instantáneo):
                  </span>
                  <div className="text-right">
                    <span className="text-base font-black text-amber-400 font-mono">
                      ${currentPlan.priceUSD} USDC
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      Comisión de red: $0.00025 USD • 350ms
                    </span>
                  </div>
                </div>

                {solanaData && (
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-[#161B22] rounded-xl border border-amber-500/30">
                    <div className="p-2 bg-white rounded-xl shadow-md shrink-0">
                      {solanaQrUrl && (
                        <img src={solanaQrUrl} alt="Solana Pay QR" className="w-28 h-28" />
                      )}
                    </div>
                    <div className="text-left text-xs space-y-2 flex-1">
                      <p className="text-slate-300">
                        Escanea desde tu wallet (Phantom, Solflare, Backpack) para pagar en{' '}
                        <strong>0.3 segundos</strong> sin comisiones bancarias.
                      </p>
                      <div className="p-2 rounded-lg bg-[#0D1117] border border-slate-800 text-[11px] text-slate-400 font-mono">
                        Treasury:{' '}
                        <span className="text-amber-300">
                          {solanaData.treasuryAddress.slice(0, 10)}...
                          {solanaData.treasuryAddress.slice(-8)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled
                  className="w-full cursor-not-allowed rounded-xl bg-slate-700/60 py-2.5 text-xs font-bold text-slate-400"
                >
                  <Coins className="w-4 h-4 text-amber-300" />
                  <span>Confirmación de wallet pendiente</span>
                </button>
              </div>
            )}
          </div>

          {/* Bottom Security Assurance */}
          <div className="mt-5 flex items-center justify-between text-[11px] text-slate-500">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
              <span>Garantía de Devolución 30 días</span>
            </div>
            <div className="flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              <span>Encriptación 256-bit</span>
            </div>
          </div>
        </>
      </div>
    </div>
  );
}
