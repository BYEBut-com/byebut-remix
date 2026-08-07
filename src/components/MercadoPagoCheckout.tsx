import { useState, useEffect } from 'react';
import { Currency, currencyRates, Language, translations } from '../data/i18n';
import { AppSegmentType, MercadoPagoPreference } from '../types';
import { paymentsApi } from '../lib/api';
import SubscriptionStatus from './SubscriptionStatus';
import PaymentConsentGate from './archived/PaymentConsentGate';
import { trackCheckoutStarted, trackSubscriptionActivated } from '../lib/analytics';
import { calculateCorporateTotal, getCorporateTier } from '../lib/pricing';
import {
  CreditCard, CheckCircle2, ShieldCheck, Zap, Download, RefreshCw, Calculator,
  Building2, QrCode, ArrowRight, Repeat, FileText, Check, Copy, Sparkles, DollarSign, Users, AlertCircle, Play, Loader2
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface MercadoPagoCheckoutProps {
  currentLang: Language;
  currentCurrency: Currency;
  onCurrencyChange: (c: Currency) => void;
  selectedSegment?: AppSegmentType;
}

export default function MercadoPagoCheckout({
  currentLang,
  currentCurrency,
  onCurrencyChange,
  selectedSegment = 'enterprise'
}: MercadoPagoCheckoutProps) {
  const [segment, setSegment] = useState<AppSegmentType>(selectedSegment);
  const [companyName, setCompanyName] = useState<string>('');
  const [contactEmail, setContactEmail] = useState<string>('');
  const [taxId, setTaxId] = useState<string>('');
  const [seats, setSeats] = useState<number>(150);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [preference, setPreference] = useState<MercadoPagoPreference | null>(null);
  const [preapprovalPlanId, setPreapprovalPlanId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [webhookSimulated, setWebhookSimulated] = useState<boolean>(false);
  const [copiedPayload, setCopiedPayload] = useState<boolean>(false);
  const [mpConfigured, setMpConfigured] = useState<boolean | null>(null);
  const [dismissedMpBanner, setDismissedMpBanner] = useState<boolean>(false);
  const [showConsentGate, setShowConsentGate] = useState<boolean>(false);

  // Check Mercado Pago configuration on mount
  useEffect(() => {
    checkMpConfig();
  }, []);

  const checkMpConfig = async () => {
    try {
      const response = await paymentsApi.getConfig();
      setMpConfigured(response.data?.configured ?? false);
    } catch (err) {
      console.error('Failed to check Mercado Pago config:', err);
      setMpConfigured(false);
    }
  };

  // Usa la fuente única de verdad (pricing.ts) para calcular tiers corporativos
  const getTierPricing = (n: number) => {
    const t = getCorporateTier(n);
    return { usdMonthlyPerSeat: t.label === 'Custom' ? 0 : t.monthlyPerSeatUSD, tierName: `${t.minSeats}-${t.maxSeats === Infinity ? '∞' : t.maxSeats} seats`, discountPct: t.discountPct };
  };

  const currentTier = getTierPricing(seats);
  const annualMult = billingCycle === 'annual' ? 0.8 : 1.0;
  const rateObj = currencyRates[currentCurrency];
  const unitPrice = currentTier.usdMonthlyPerSeat * rateObj.rateToUSD * annualMult;
  const totalBilling = billingCycle === 'annual' ? unitPrice * seats * 12 : unitPrice * seats;
  const savingsAbs = seats * 42.5;
  const co2Offset = Number((seats * 0.08).toFixed(1));

  const handleGenerate = async () => {
    // Show consent gate first
    setShowConsentGate(true);
  };

  const proceedWithPayment = async () => {
    setIsGenerating(true);
    setWebhookSimulated(false);
    setBackendError(null);
    try {
      const r = await paymentsApi.createSubscriptionPlan({
        reason: `Suscripcion Recurrente ByeBut Enterprise — ${companyName}`,
        payerEmail: contactEmail,
        seats,
        amountPerSeat: Math.round(unitPrice * 100) / 100,
        totalAmount: Math.round(totalBilling),
        currency: currentCurrency,
        billingCycle,
        clientName: companyName,
        segment,
        taxId,
      });
      if (r.error) throw new Error(r.error);
      const { plan, pricing } = r.data!;
      setPreference({
        preferenceId: plan.preapprovalPlanId,
        externalReference: plan.externalReference,
        clientName: companyName,
        segment,
        seatCount: seats,
        currency: currentCurrency,
        amountPerSeat: Math.round(unitPrice * 100) / 100,
        totalAmount: Math.round(totalBilling),
        discountApplied: pricing?.discountPct || currentTier.discountPct,
        initPointUrl: plan.initPoint,
        status: 'pending',
        createdAt: plan.createdAt,
      });
      setPreapprovalPlanId(plan.preapprovalPlanId);
      setShowConsentGate(false);
      // Track checkout started
      trackCheckoutStarted('mercadopago', seats, currentCurrency, Math.round(totalBilling));
    } catch (err: any) {
      setBackendError(err.message || 'Error al crear suscripcion');
    } finally {
      setIsGenerating(false);
    }
  };

  const cancelConsentGate = () => {
    setShowConsentGate(false);
  };

  const handleWebhook = () => {
    if (!preference) return;
    setPreference(p => p ? { ...p, status: 'approved' } : null);
    setWebhookSimulated(true);
    confetti({ particleCount: 85, spread: 75, origin: { y: 0.6 } });
  };

  const handleStatusChange = (status: string) => {
    if (status === 'active' && preference?.status !== 'active') {
      setPreference(p => p ? { ...p, status: 'active' } : null);
      setWebhookSimulated(true);
      confetti({ particleCount: 85, spread: 75, origin: { y: 0.6 } });
      // Track subscription activated
      trackSubscriptionActivated('mercadopago', 'enterprise', Math.round(totalBilling), currentCurrency);
    }
  };

  const segNames: Record<string, string> = {
    enterprise: 'Empresa Corporativa',
    hospital: 'Hospital / Red Médica',
    government: 'Gobierno / Ente Público',
    office: 'Oficina / Pyme',
    family: 'Familia Rodriguez'
  };

  const payload = JSON.stringify({
    reason: `Suscripcion Recurrente ByeBut Enterprise — ${companyName}`,
    external_reference: preference?.externalReference || ('BB-' + companyName.substring(0, 4).toUpperCase() + '-REF'),
    payer_email: contactEmail,
    auto_recurring: {
      frequency: billingCycle === 'annual' ? 12 : 1,
      frequency_type: 'months',
      transaction_amount: Math.round(totalBilling),
      currency_id: currentCurrency,
      billing_day: 1,
      free_trial: { frequency: 14, frequency_type: 'days' }
    },
    back_url: 'https://byebut.app/enterprise/billing/callback',
    status: 'authorized'
  }, null, 2);

  const copyPayload = () => {
    navigator.clipboard.writeText(payload);
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 2000);
  };

  return (
    <div className="space-y-8 animate-fadeIn text-left" id="mercadopago-checkout-engine">
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-white p-8 rounded-3xl border border-slate-800 shadow-2xl relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="bg-sky-500/20 text-sky-400 font-mono text-[10px] font-extrabold px-3 py-1 rounded-full uppercase tracking-wider border border-sky-500/30">Mercado Pago v2 (Backend Real)</span>
              <span className="bg-emerald-500/20 text-emerald-400 font-mono text-[10px] font-extrabold px-2.5 py-1 rounded-full">Facturacion B2B/B2G</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-black font-display tracking-tight text-white">Suscripciones Recurrentes & Simulador de Licencias</h2>
          </div>
          <select value={currentCurrency} onChange={e => onCurrencyChange(e.target.value as Currency)} className="bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-700 cursor-pointer">
            {Object.entries(currencyRates).map(([c, d]) => (
              <option key={c} value={c}>{d.label} ({d.symbol})</option>
            ))}
          </select>
        </div>
      </div>

      {/* Error Banner */}
      {backendError && (
        <div className="bg-red-50 border border-red-200 p-4 rounded-2xl flex items-center gap-3 text-red-800 text-xs font-bold">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-500" />
          <span>Error: {backendError}</span>
          <button onClick={() => setBackendError(null)} className="ml-auto text-red-400 hover:text-red-600 cursor-pointer">&times;</button>
        </div>
      )}

      {/* Payment Consent Gate Modal */}
      {showConsentGate && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-2xl w-full">
            <PaymentConsentGate
              onProceed={proceedWithPayment}
              onCancel={cancelConsentGate}
              isProcessing={isGenerating}
            />
          </div>
        </div>
      )}

      {/* Mercado Pago Configuration Banner */}
      {mpConfigured === false && !dismissedMpBanner && (
        <div className="bg-amber-50 border-2 border-amber-200 rounded-3xl p-6 flex items-start gap-4">
          <div className="p-2 bg-amber-100 rounded-xl text-amber-600 shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="flex-grow">
            <h4 className="font-bold text-amber-900 mb-1">Mercado Pago en Modo Simulación</h4>
            <p className="text-sm text-amber-700 mb-3">
              Mercado Pago no está configurado. El sistema está operando en modo simulación y generando planes falsos. 
              Configure MERCADOPAGO_ACCESS_TOKEN en el backend para habilitar pagos reales.
            </p>
            <button
              onClick={() => setDismissedMpBanner(true)}
              className="text-xs font-bold text-amber-800 hover:text-amber-900 underline"
            >
              Entendido - ocultar este mensaje
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT PANEL: Configurator */}
        <div className="lg:col-span-7 bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center font-bold">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 font-display">Simulador de Licencias Corporativas</h3>
              <p className="text-xs text-slate-500 font-sans">Ajuste empleados activos para escalas tarifarias preferenciales.</p>
            </div>
          </div>

          {/* Segment Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {Object.entries(segNames).map(([id, label]) => (
              <button
                key={id}
                onClick={() => { setSegment(id as AppSegmentType); setCompanyName(label); }}
                className={`p-3 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${segment === id ? 'bg-slate-900 text-white border-slate-950' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}`}
              >
                {id.charAt(0).toUpperCase() + id.slice(1)}
              </button>
            ))}
          </div>

          {/* Company Info */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input id="companyName" name="companyName" type="text" value={companyName} onChange={e => setCompanyName(e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold" placeholder="Empresa" autoComplete="organization" />
            <input id="taxId" name="taxId" type="text" value={taxId} onChange={e => setTaxId(e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-mono font-bold" placeholder="CUIT/RFC" autoComplete="off" />
            <input id="contactEmail" name="contactEmail" type="email" value={contactEmail} onChange={e => setContactEmail(e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold" placeholder="Email facturacion" autoComplete="email" />
          </div>

          {/* Seats Slider */}
          <div className="bg-sky-50/60 border border-sky-100 p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-800 block">Empleados Activos (Seats):</span>
                <span className="text-[10px] text-sky-700 font-mono font-bold">{currentTier.tierName}</span>
              </div>
              <span className="text-xl font-black text-sky-700 font-mono bg-white px-3.5 py-1 rounded-xl border border-sky-200">{seats.toLocaleString()} Licencias</span>
            </div>
            <input id="seatsSlider" name="seatsSlider" type="range" min="10" max="2500" step="10" value={seats} onChange={e => setSeats(Number(e.target.value))} className="w-full accent-sky-600 h-2 bg-slate-200 rounded-lg cursor-pointer" />
          </div>

          {/* Billing Cycle */}
          <div className="flex bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
            <button
              onClick={() => setBillingCycle('monthly')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${billingCycle === 'monthly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Mensual
            </button>
            <button
              onClick={() => setBillingCycle('annual')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${billingCycle === 'annual' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Anual
              <span className="bg-amber-400 text-slate-950 text-[9px] font-black px-1.5 py-0.2 rounded-full">-20%</span>
            </button>
          </div>

          {/* Generate Button */}
          <button
            onClick={handleGenerate}
            disabled={isGenerating}
            className="w-full py-4 bg-gradient-to-r from-sky-500 via-sky-600 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-black text-sm rounded-2xl shadow-xl cursor-pointer flex items-center justify-center gap-2 uppercase tracking-wider"
          >
            {isGenerating ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Creando Plan...</>
            ) : (
              <><Zap className="w-4 h-4" /> Generar Plan (API Real)</>
            )}
          </button>
        </div>

        {/* RIGHT PANEL: Price & Result */}
        <div className="lg:col-span-5 space-y-6">
          {/* Price Breakdown */}
          <div className="bg-slate-900 text-white p-6 rounded-3xl border border-slate-800 shadow-xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-sky-400" />
                <span className="text-xs font-black uppercase font-mono tracking-wider text-slate-300">Cotizacion</span>
              </div>
              <span className="text-[10px] bg-slate-800 text-sky-300 px-2.5 py-1 rounded-full font-mono font-bold">{currentCurrency} ({rateObj.symbol})</span>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between text-slate-400"><span>Cliente:</span><span className="font-bold text-white">{companyName}</span></div>
              <div className="flex justify-between text-slate-400"><span>CUIT/ID Fiscal:</span><span className="font-mono text-slate-300">{taxId}</span></div>
              <div className="flex justify-between text-slate-400"><span>Licencias:</span><span className="font-bold text-white">{seats.toLocaleString()}</span></div>
              <div className="flex justify-between text-slate-400"><span>Tarifa/seat:</span><span className="font-bold text-white">{rateObj.symbol} {unitPrice.toLocaleString('es-AR', { maximumFractionDigits: 2 })}</span></div>
              <div className="flex justify-between text-slate-400"><span>Ciclo:</span><span className="font-bold text-sky-400 capitalize">{billingCycle}</span></div>
              {billingCycle === 'annual' && <div className="flex justify-between text-amber-400 font-bold"><span>Dto. Anual:</span><span>-20%</span></div>}
            </div>
            {/* ROI */}
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-1 font-mono text-[11px]">
              <span className="text-emerald-400 font-bold block">Ahorro Estimado:</span>
              <div className="text-slate-300 flex justify-between"><span>Reduccion Ausentismo:</span><strong className="text-emerald-400">${savingsAbs.toLocaleString()} USD/mes</strong></div>
              <div className="text-slate-300 flex justify-between"><span>Mitigacion CO2 Anual:</span><strong className="text-sky-400">{co2Offset} Tn CO2/anio</strong></div>
            </div>
            <div className="pt-4 border-t border-slate-800 flex items-baseline justify-between">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-mono block">Cargo Recurrente:</span>
                <span className="text-2xl font-black font-mono text-emerald-400">{rateObj.symbol} {totalBilling.toLocaleString('es-AR', { maximumFractionDigits: 0 })}</span>
              </div>
              <span className="text-[10px] text-slate-400 font-sans">{billingCycle === 'annual' ? '/ anio' : '/ mes'}</span>
            </div>
          </div>

          {/* Result Card */}
          {preference ? (
            <div className="bg-white p-6 rounded-3xl border border-sky-200 shadow-xl space-y-4 animate-fadeIn">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-sky-500 text-white flex items-center justify-center font-black text-xs font-mono">MP</div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900 font-mono">{preapprovalPlanId}</h4>
                    <p className="text-[10px] text-slate-500 font-mono">Ref: {preference.externalReference}</p>
                  </div>
                </div>
                <span className={`text-[10px] font-extrabold px-3 py-1 rounded-full uppercase font-mono ${preference.status === 'approved' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-amber-100 text-amber-800 border border-amber-300 animate-pulse'}`}>
                  {preference.status === 'approved' ? 'Activa' : 'Pendiente'}
                </span>
              </div>

              {/* Checkout Link */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 flex items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 font-mono">Link MP:</span>
                  <a href={preference.initPointUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-sky-600 hover:underline flex items-center gap-1">Abrir MP <ArrowRight className="w-3.5 h-3.5" /></a>
                </div>
                <div className="w-12 h-12 bg-white rounded-xl border border-slate-300 flex items-center justify-center shrink-0">
                  <QrCode className="w-9 h-9 text-slate-800" />
                </div>
              </div>

              {/* Subscription Status */}
              <SubscriptionStatus 
                externalReference={preference.externalReference}
                onStatusChange={handleStatusChange}
                autoPoll={true}
                pollInterval={5000}
              />

              {/* Payload */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-[10px] font-mono text-slate-500 font-bold">
                  <span>Payload /v1/preapproval_plan:</span>
                  <button onClick={copyPayload} className="text-sky-600 hover:underline flex items-center gap-1 cursor-pointer">
                    {copiedPayload ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    {copiedPayload ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
                <pre className="p-3 bg-slate-900 text-emerald-400 rounded-xl font-mono text-[10px] overflow-x-auto max-h-36 border border-slate-800">{payload}</pre>
              </div>

              {/* Real-time Status Note */}
              <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl">
                <div className="flex items-center gap-2 text-blue-800 text-xs font-bold">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Estado en tiempo real via webhooks de Mercado Pago</span>
                </div>
                <p className="text-[10px] text-blue-600 mt-1">
                  El estado se actualiza automáticamente cuando Mercado Pago notifica el pago.
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 p-8 rounded-3xl border border-dashed border-slate-300 text-center space-y-3">
              <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" />
              <h4 className="text-xs font-bold text-slate-700 font-sans">Sin plan de suscripcion activo</h4>
              <p className="text-[11px] text-slate-500 font-sans max-w-xs mx-auto">Haga clic en "Generar Plan" para crear la suscripcion via backend real.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
