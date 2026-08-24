'use client';

import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  Zap, 
  Globe, 
  ShieldCheck, 
  Check, 
  X, 
  ArrowRight, 
  Sparkles, 
  Copy, 
  CheckCircle2, 
  ExternalLink,
  QrCode,
  Lock,
  Coins
} from 'lucide-react';
import Logo from '@/components/brand/brand/Logo';

interface GlobalCheckoutProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail?: string;
  defaultPlan?: 'monthly' | 'annual' | 'enterprise';
  onPaymentSuccess?: (method: string, details: any) => void;
}

type PaymentTab = 'stripe' | 'pix' | 'solana';

export default function GlobalUniversalCheckoutModal({
  isOpen,
  onClose,
  userEmail = 'usuario@byebut.com',
  defaultPlan = 'annual',
  onPaymentSuccess,
}: GlobalCheckoutProps) {
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual' | 'enterprise'>(defaultPlan);
  const [activeTab, setActiveTab] = useState<PaymentTab>('stripe');
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  // Data states
  const [solanaData, setSolanaData] = useState<any>(null);
  const [pixData, setPixData] = useState<any>(null);

  const plans = {
    monthly: { id: 'monthly', name: 'Plan Mensual', priceUSD: 9.99, priceBRL: 49.90, period: '/mes', badge: 'Flexible' },
    annual: { id: 'annual', name: 'Plan Anual Pro', priceUSD: 99.99, priceBRL: 499.00, period: '/año', badge: 'Ahorra 20%' },
    enterprise: { id: 'enterprise', name: 'Plan Enterprise & Flotas', priceUSD: 299.99, priceBRL: 1499.00, period: '/año', badge: 'ESG Scope 2' },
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
    try {
      setIsLoading(true);
      const res = await fetch('/api/payments/solana-pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountUSD: currentPlan.priceUSD,
          planId: currentPlan.id,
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
    try {
      setIsLoading(true);
      const res = await fetch('/api/payments/pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountBRL: currentPlan.priceBRL,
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

  const handleStripeCheckout = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/payments/stripe-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: currentPlan.id,
          amountUSD: currentPlan.priceUSD,
          userEmail,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.checkoutUrl) {
          window.location.href = data.checkoutUrl;
        }
      }
    } catch (e) {
      console.error('Error iniciando Stripe Checkout:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleSimulatePayment = (method: string) => {
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      setPaymentSuccess(true);
      onPaymentSuccess?.(method, { plan: currentPlan });
    }, 1500);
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

        {paymentSuccess ? (
          /* Payment Success View */
          <div className="py-10 text-center space-y-4 animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-3xl bg-emerald-950/60 border border-[#10B981] text-[#10B981] flex items-center justify-center mx-auto shadow-xl shadow-emerald-950/50">
              <CheckCircle2 className="w-10 h-10 text-[#10B981]" />
            </div>
            <h3 className="text-2xl font-black text-white">¡Suscripción Activada con Éxito!</h3>
            <p className="text-sm text-slate-300 max-w-md mx-auto">
              Tu cuenta ha sido actualizada al <strong className="text-[#10B981]">{currentPlan.name}</strong>. Ya tienes acceso a todas las funciones premium y telemetría de carbono.
            </p>
            <button
              onClick={onClose}
              className="mt-4 px-6 py-3 bg-[#1A5F1A] hover:bg-[#238636] text-white text-sm font-bold rounded-xl transition-all shadow-lg"
            >
              Ir al Dashboard
            </button>
          </div>
        ) : (
          /* Main Checkout Stage */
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
            <div className="grid grid-cols-3 gap-2.5 mb-6">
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
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">{plan.badge}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-100">{plan.name}</p>
                      <p className="text-sm font-black text-white font-mono mt-0.5">
                        ${plan.priceUSD} <span className="text-[10px] font-normal text-slate-300">{plan.period}</span>
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Payment Method Tabs */}
            <div className="flex items-center gap-1.5 p-1 bg-[#0D1117] rounded-2xl border border-slate-800 mb-6">
              <button
                type="button"
                onClick={() => setActiveTab('stripe')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  activeTab === 'stripe'
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>Tarjeta & Apple Pay</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pix')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  activeTab === 'pix'
                    ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span>Pix & LATAM</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('solana')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  activeTab === 'solana'
                    ? 'bg-gradient-to-r from-purple-600 to-amber-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Coins className="w-4 h-4 text-amber-300" />
                <span>Solana Pay (300ms)</span>
              </button>
            </div>

            {/* TAB CONTENT */}
            <div className="p-5 rounded-2xl bg-[#0D1117] border border-slate-800">
              
              {/* 1. STRIPE GLOBAL */}
              {activeTab === 'stripe' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Total a facturar:</span>
                    <span className="text-base font-black text-white font-mono">${currentPlan.priceUSD} USD</span>
                  </div>

                  <p className="text-xs text-slate-400">
                    Procesado de forma segura con encriptación TLS de nivel bancario. Soporta Visa, Mastercard, AMEX, Apple Pay, Google Pay y Link en 1 clic.
                  </p>

                  <button
                    onClick={handleStripeCheckout}
                    disabled={isLoading}
                    className="w-full py-3 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:opacity-95 text-white text-sm font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isLoading ? 'Conectando con pasarela...' : `Pagar $${currentPlan.priceUSD} USD con Tarjeta / Apple Pay`}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* 2. PIX BRASIL / LATAM */}
              {activeTab === 'pix' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Monto en Reales (Pix Brasil):</span>
                    <span className="text-base font-black text-emerald-400 font-mono">R$ {currentPlan.priceBRL.toFixed(2)}</span>
                  </div>

                  {pixData && (
                    <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-[#161B22] rounded-xl border border-slate-800">
                      <div className="p-2 bg-white rounded-xl shadow-md shrink-0">
                        <img src={pixData.qrCodeUrl} alt="Pix QR" className="w-28 h-28" />
                      </div>
                      <div className="text-left text-xs space-y-2 flex-1">
                        <p className="text-slate-300">
                          Abre tu app bancaria (Nubank, Itaú, Bradesco, etc.) y escanea el QR o copia el código:
                        </p>
                        <div className="flex items-center gap-2">
                          <input
                            readOnly
                            value={pixData.pixCopiaECola}
                            className="w-full px-2.5 py-1.5 bg-[#0D1117] border border-slate-700 rounded-lg text-[10px] font-mono text-slate-300 truncate"
                          />
                          <button
                            onClick={() => handleCopy(pixData.pixCopiaECola)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copied ? 'Copiado' : 'Copiar'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    onClick={() => handleSimulatePayment('Pix')}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirmar Pago Pix</span>
                  </button>
                </div>
              )}

              {/* 3. SOLANA PAY */}
              {activeTab === 'solana' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-amber-400" />
                      Solana Pay (USDC Instantáneo):
                    </span>
                    <div className="text-right">
                      <span className="text-base font-black text-amber-400 font-mono">${currentPlan.priceUSD} USDC</span>
                      <span className="block text-[10px] text-slate-400">Comisión de red: $0.00025 USD • 350ms</span>
                    </div>
                  </div>

                  {solanaData && (
                    <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-[#161B22] rounded-xl border border-amber-500/30">
                      <div className="p-2 bg-white rounded-xl shadow-md shrink-0">
                        <img 
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(solanaData.solanaPayUrl)}`} 
                          alt="Solana Pay QR" 
                          className="w-28 h-28" 
                        />
                      </div>
                      <div className="text-left text-xs space-y-2 flex-1">
                        <p className="text-slate-300">
                          Escanea desde tu wallet (Phantom, Solflare, Backpack) para pagar en <strong>0.3 segundos</strong> sin comisiones bancarias.
                        </p>
                        <div className="p-2 rounded-lg bg-[#0D1117] border border-slate-800 text-[11px] text-slate-400 font-mono">
                          Treasury: <span className="text-amber-300">{solanaData.treasuryAddress.slice(0, 10)}...{solanaData.treasuryAddress.slice(-8)}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    onClick={() => handleSimulatePayment('Solana Pay')}
                    className="w-full py-2.5 bg-gradient-to-r from-purple-600 via-amber-600 to-emerald-600 hover:opacity-95 text-white text-xs font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Coins className="w-4 h-4 text-amber-300" />
                    <span>Pagar con Phantom / Solflare (Solana Pay)</span>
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
        )}
      </div>
    </div>
  );
}
