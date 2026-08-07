/**
 * FamilyCheckout — Checkout MercadoPago para Plan Premium Familiar
 * ──────────────────────────────────────────────────────────────────
 * Flujo: email → billing cycle → consentimiento → MercadoPago preapproval
 * Precios: importados de src/lib/pricing.ts (única fuente de verdad)
 */
import { useState, useEffect } from 'react';
import {
  Heart, Sparkles, Shield, CheckCircle2, X, Loader2, Zap,
  ExternalLink, AlertCircle, ArrowLeft, Lock, CreditCard,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { FAMILY_PRICING, type BillingCycle } from '../../lib/pricing';
import { paymentsApi } from '../../lib/api';
import SubscriptionStatus from '../SubscriptionStatus';

interface FamilyCheckoutProps {
  initialCycle?: BillingCycle;
  onClose?: () => void;
  onSuccess?: () => void;
}

type Step = 'form' | 'consent' | 'processing' | 'ready' | 'success' | 'error';

const p = FAMILY_PRICING.premium;

function PriceDisplay({ cycle, className = '' }: { cycle: BillingCycle; className?: string }) {
  const monthly = cycle === 'annual' ? p.annualMonthlyEquivUSD : p.monthlyUSD;
  const suffix  = cycle === 'annual'
    ? `facturado $${p.annualUSD}/año`
    : 'facturado mensualmente';

  return (
    <div className={`text-center ${className}`}>
      <div className="flex items-baseline justify-center gap-1">
        <span className="text-5xl font-black text-white">${monthly.toFixed(2)}</span>
        <span className="text-slate-400 text-sm">/mes</span>
      </div>
      <p className="text-teal-400 text-xs font-semibold mt-1">{suffix}</p>
      {cycle === 'annual' && (
        <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/25 text-amber-300 text-[11px] font-black uppercase">
          Ahorras ${((p.monthlyUSD * 12) - p.annualUSD).toFixed(2)}/año · 30% menos
        </span>
      )}
    </div>
  );
}

export default function FamilyCheckout({
  initialCycle = 'annual',
  onClose,
  onSuccess,
}: FamilyCheckoutProps) {
  const [cycle, setCycle]             = useState<BillingCycle>(initialCycle);
  const [email, setEmail]             = useState('');
  const [emailError, setEmailError]   = useState('');
  const [step, setStep]               = useState<Step>('form');
  const [mpConfigured, setMpConfigured] = useState<boolean | null>(null);
  const [initPointUrl, setInitPointUrl] = useState('');
  const [externalRef, setExternalRef]   = useState('');
  const [errorMsg, setErrorMsg]         = useState('');

  // Verifica config de MP al montar
  useEffect(() => {
    paymentsApi.getConfig()
      .then((r) => setMpConfigured(r.data?.configured ?? false))
      .catch(() => setMpConfigured(false));
  }, []);

  const validateEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateEmail(email)) {
      setEmailError('Ingresá un email válido');
      return;
    }
    setEmailError('');
    setStep('consent');
  };

  const handleProceed = async () => {
    setStep('processing');
    try {
      const totalAmount = cycle === 'annual' ? p.annualUSD : p.monthlyUSD;
      const ref = `BB-FAM-${Date.now().toString().slice(-8)}`;

      const result = await paymentsApi.createFamilySubscription({
        payerEmail: email,
        billingCycle: cycle,
        totalAmount,
        currency: 'USD',
        externalReference: ref,
      });

      if (result.error) throw new Error(result.error);

      setInitPointUrl(result.data?.plan?.initPoint ?? '');
      setExternalRef(ref);
      setStep('ready');
    } catch (err: any) {
      setErrorMsg(err.message ?? 'Error al crear la suscripción. Intentá de nuevo.');
      setStep('error');
    }
  };

  const handleStatusChange = (status: string) => {
    if (status === 'active') {
      setStep('success');
      confetti({ particleCount: 120, spread: 90, origin: { y: 0.55 }, colors: ['#14b8a6', '#10b981', '#f59e0b'] });
      setTimeout(() => onSuccess?.(), 2500);
    }
  };

  // ── STEPS ──────────────────────────────────────────────────────────────────

  const StepForm = () => (
    <form onSubmit={handleSubmitForm} className="space-y-6">
      {/* Aviso simulación */}
      {mpConfigured === false && (
        <div className="flex items-start gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-amber-300 text-xs font-semibold">
            MercadoPago en modo simulación · Pagos no reales
          </p>
        </div>
      )}

      {/* Selector de ciclo */}
      <div>
        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Modalidad de pago</p>
        <div className="flex bg-slate-800 p-1 rounded-2xl border border-slate-700 gap-1">
          <button
            type="button"
            onClick={() => setCycle('monthly')}
            className={`flex-1 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer ${
              cycle === 'monthly' ? 'bg-white text-slate-900 shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Mensual · $5.99/mes
          </button>
          <button
            type="button"
            onClick={() => setCycle('annual')}
            className={`flex-1 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer relative ${
              cycle === 'annual' ? 'bg-teal-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Anual · $4.16/mes
            <span className="absolute -top-2 -right-1 bg-amber-400 text-slate-900 text-[9px] font-black px-1.5 py-0.5 rounded-full">
              -30%
            </span>
          </button>
        </div>
      </div>

      <PriceDisplay cycle={cycle} />

      {/* Trial badge */}
      <div className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-teal-500/10 border border-teal-500/20">
        <Zap className="w-3.5 h-3.5 text-teal-400" />
        <span className="text-teal-300 text-xs font-bold">
          {p.trialDays} días gratis · Sin tarjeta de crédito · Cancela cuando quieras
        </span>
      </div>

      {/* Email */}
      <div>
        <label htmlFor="family-checkout-email" className="block text-xs font-bold text-slate-300 mb-1.5">
          Tu email de facturación
        </label>
        <input
          id="family-checkout-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setEmailError(''); }}
          placeholder="tu@email.com"
          className={`w-full px-4 py-3 rounded-xl bg-slate-800 border text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all ${
            emailError ? 'border-red-500 focus:ring-red-500' : 'border-slate-700'
          }`}
        />
        {emailError && <p className="text-red-400 text-xs mt-1 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{emailError}</p>}
      </div>

      {/* Botón */}
      <button
        id="family-checkout-submit"
        type="submit"
        className="group relative w-full py-4 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-white font-black text-base shadow-xl shadow-teal-500/25 transition-all hover:scale-[1.02] active:scale-95 overflow-hidden cursor-pointer"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
        <span className="relative flex items-center justify-center gap-2">
          <Sparkles className="w-5 h-5" />
          Comenzar {p.trialDays} días gratis
        </span>
      </button>

      {/* Trust */}
      <div className="grid grid-cols-3 gap-3 pt-2">
        {[
          { icon: Shield, label: 'Datos seguros', sub: 'GDPR compliant' },
          { icon: Lock,   label: 'LocalFirst', sub: 'No vemos tus datos' },
          { icon: Heart,  label: 'Sin compromisos', sub: 'Cancela gratis' },
        ].map((item) => (
          <div key={item.label} className="text-center">
            <item.icon className="w-4 h-4 text-teal-400 mx-auto mb-1" />
            <p className="text-white text-[11px] font-bold">{item.label}</p>
            <p className="text-slate-500 text-[10px]">{item.sub}</p>
          </div>
        ))}
      </div>
    </form>
  );

  const StepConsent = () => (
    <div className="space-y-5">
      <button
        onClick={() => setStep('form')}
        className="flex items-center gap-1.5 text-slate-400 hover:text-white text-sm transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Volver
      </button>

      <div className="p-5 rounded-2xl bg-slate-800/60 border border-slate-700 space-y-3 text-sm text-slate-300">
        <p className="font-black text-white text-base">Resumen de tu suscripción</p>
        <div className="flex justify-between border-b border-slate-700 pb-2">
          <span className="text-slate-400">Plan:</span>
          <span className="font-bold text-white">Premium Familiar</span>
        </div>
        <div className="flex justify-between border-b border-slate-700 pb-2">
          <span className="text-slate-400">Modalidad:</span>
          <span className="font-bold text-white capitalize">{cycle === 'annual' ? 'Anual' : 'Mensual'}</span>
        </div>
        <div className="flex justify-between border-b border-slate-700 pb-2">
          <span className="text-slate-400">Importe:</span>
          <span className="font-bold text-teal-300">
            {cycle === 'annual' ? `$${p.annualUSD}/año` : `$${p.monthlyUSD}/mes`}
          </span>
        </div>
        <div className="flex justify-between border-b border-slate-700 pb-2">
          <span className="text-slate-400">Período de prueba:</span>
          <span className="font-bold text-teal-300">{p.trialDays} días gratis</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Email:</span>
          <span className="font-bold text-white text-xs">{email}</span>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
        <p className="text-slate-300 text-xs leading-relaxed">
          Al continuar, aceptás nuestros{' '}
          <a href="/terms" target="_blank" className="text-teal-400 hover:underline">Términos de Servicio</a>{' '}
          y{' '}
          <a href="/privacy" target="_blank" className="text-teal-400 hover:underline">Política de Privacidad</a>.
          Tu suscripción iniciará después del período de prueba de {p.trialDays} días.
          Podés cancelar en cualquier momento.
        </p>
      </div>

      <button
        id="family-checkout-confirm"
        onClick={handleProceed}
        className="group relative w-full py-4 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-white font-black text-base shadow-xl transition-all hover:scale-[1.02] active:scale-95 overflow-hidden cursor-pointer"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
        <span className="relative flex items-center justify-center gap-2">
          <CreditCard className="w-5 h-5" />
          Confirmar y continuar en MercadoPago
        </span>
      </button>
    </div>
  );

  const StepProcessing = () => (
    <div className="flex flex-col items-center justify-center py-16 space-y-4">
      <div className="w-16 h-16 rounded-full bg-teal-500/15 flex items-center justify-center animate-pulse">
        <Loader2 className="w-8 h-8 text-teal-400 animate-spin" />
      </div>
      <p className="text-white font-bold text-lg">Preparando tu suscripción…</p>
      <p className="text-slate-400 text-sm">Conectando con MercadoPago de forma segura</p>
    </div>
  );

  const StepReady = () => (
    <div className="space-y-5">
      <div className="text-center space-y-2">
        <div className="w-16 h-16 rounded-full bg-teal-500/15 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-9 h-9 text-teal-400" />
        </div>
        <p className="text-white font-black text-xl">¡Suscripción creada!</p>
        <p className="text-slate-400 text-sm">Hacé clic para completar el pago en MercadoPago</p>
      </div>

      {initPointUrl && (
        <a
          id="family-mp-payment-link"
          href={initPointUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center justify-center gap-2 w-full py-4 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-black text-base shadow-xl transition-all hover:scale-[1.02] cursor-pointer"
        >
          <svg viewBox="0 0 40 40" className="w-5 h-5 fill-white flex-shrink-0">
            <path d="M20 3.5C10.8 3.5 3.5 10.8 3.5 20S10.8 36.5 20 36.5 36.5 29.2 36.5 20 29.2 3.5 20 3.5zm9.1 14.3l-8.7 10.5c-.4.5-1 .7-1.6.7s-1.2-.3-1.6-.7l-5.2-6.3c-.4-.5-.4-1.2 0-1.7l1.7-1.4c.5-.4 1.2-.4 1.7.1l3.4 4.1 7-8.5c.4-.5 1.2-.6 1.7-.1l1.7 1.4c.4.4.4 1.1-.1 1.9z" />
          </svg>
          Pagar en MercadoPago
          <ExternalLink className="w-4 h-4 opacity-70" />
        </a>
      )}

      {/* Status en tiempo real */}
      {externalRef && (
        <div className="p-4 rounded-xl bg-slate-800/60 border border-slate-700">
          <p className="text-xs font-bold text-slate-400 mb-2">Estado en tiempo real</p>
          <SubscriptionStatus
            externalReference={externalRef}
            onStatusChange={handleStatusChange}
            autoPoll={true}
            pollInterval={4000}
          />
        </div>
      )}

      <p className="text-center text-slate-500 text-xs">
        Tu período de prueba de {p.trialDays} días comenzará al completar el pago.
      </p>
    </div>
  );

  const StepSuccess = () => (
    <div className="flex flex-col items-center justify-center py-12 space-y-4 text-center">
      <div className="w-20 h-20 rounded-full bg-teal-500/20 flex items-center justify-center animate-bounce">
        <Heart className="w-10 h-10 text-teal-400" />
      </div>
      <p className="text-white font-black text-2xl">¡Bienvenido a Premium!</p>
      <p className="text-slate-400 text-sm max-w-xs">
        Tu familia ya tiene acceso completo. Empezá tu pacto familiar ahora.
      </p>
      <button
        id="family-checkout-success-cta"
        onClick={onSuccess}
        className="px-8 py-3.5 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white font-black text-sm transition-all hover:scale-[1.02] cursor-pointer"
      >
        Ir al dashboard familiar
      </button>
    </div>
  );

  const StepError = () => (
    <div className="space-y-5">
      <div className="flex flex-col items-center text-center py-8 space-y-3">
        <div className="w-14 h-14 rounded-full bg-red-500/15 flex items-center justify-center">
          <AlertCircle className="w-7 h-7 text-red-400" />
        </div>
        <p className="text-white font-bold text-lg">Algo salió mal</p>
        <p className="text-slate-400 text-sm max-w-sm">{errorMsg}</p>
      </div>
      <button
        onClick={() => { setStep('form'); setErrorMsg(''); }}
        className="w-full py-3 rounded-2xl border border-slate-600 text-white font-bold text-sm hover:bg-slate-800 transition-all cursor-pointer"
      >
        Intentar de nuevo
      </button>
    </div>
  );

  // ── RENDER ─────────────────────────────────────────────────────────────────

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Checkout Premium Familiar">
      <div className="relative w-full max-w-md bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 rounded-3xl border border-slate-700/60 shadow-2xl overflow-hidden">

        {/* Fondo decorativo */}
        <div className="absolute -top-20 -right-20 w-64 h-64 bg-teal-500/8 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-emerald-500/6 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="relative z-10 flex items-center justify-between px-7 pt-7 pb-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-500/20 flex items-center justify-center">
              <Heart className="w-4 h-4 text-teal-400" />
            </div>
            <div>
              <p className="text-white font-black text-sm">ByeBut Premium Familiar</p>
              <p className="text-teal-400 text-[11px] font-semibold">{p.trialDays} días gratis incluidos</p>
            </div>
          </div>
          {onClose && (
            <button
              id="family-checkout-close"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-all cursor-pointer"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="relative z-10 px-7 pt-6 pb-7">
          {step === 'form'       && <StepForm />}
          {step === 'consent'    && <StepConsent />}
          {step === 'processing' && <StepProcessing />}
          {step === 'ready'      && <StepReady />}
          {step === 'success'    && <StepSuccess />}
          {step === 'error'      && <StepError />}
        </div>
      </div>
    </div>
  );
}
