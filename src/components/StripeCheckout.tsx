/**
 * ByeBut - Stripe Checkout Component (International / USD)
 *
 * Renders a USD pricing calculator and redirects to Stripe Checkout.
 * Mirrors the structure of MercadoPagoCheckout for visual consistency.
 */

import { useState, useEffect } from 'react';
import {
  CreditCard, Calculator, Building2, ArrowRight, AlertCircle,
  Loader2, Zap, ShieldCheck, CheckCircle2, Globe, ExternalLink,
} from 'lucide-react';
import { trackCheckoutStarted, trackSubscriptionActivated, trackPricingViewed } from '../lib/analytics';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

// ─── Tier pricing (mirrors backend) ──────────────────────────────────────────
function getTierPricing(seats: number) {
  if (seats >= 1000) return { name: 'Custom Scale', usdMonthlyPerSeat: 2.5, discountPct: 58 };
  if (seats >= 251) return { name: 'Enterprise (251-1000)', usdMonthlyPerSeat: 3.5, discountPct: 41 };
  if (seats >= 51) return { name: 'Mid-Market (51-250)', usdMonthlyPerSeat: 4.5, discountPct: 25 };
  return { name: 'Starter (1-50)', usdMonthlyPerSeat: 6.0, discountPct: 0 };
}

interface StripeConfig {
  configured: boolean;
  simulationMode: boolean;
  publishableKey: string;
  trialDays: number;
}

export default function StripeCheckout() {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [seats, setSeats] = useState(100);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stripeConfig, setStripeConfig] = useState<StripeConfig | null>(null);

  useEffect(() => {
    trackPricingViewed('stripe_usd');
    fetch(`${API_BASE}/api/stripe/config`)
      .then(r => r.json())
      .then(setStripeConfig)
      .catch(() => {});
  }, []);

  const tier = getTierPricing(seats);
  const annualMult = billingCycle === 'annual' ? 0.8 : 1.0;
  const monthlyTotal = tier.usdMonthlyPerSeat * seats * annualMult;
  const totalBilling = billingCycle === 'annual' ? monthlyTotal * 12 : monthlyTotal;

  const handleCheckout = async () => {
    if (!customerName || !customerEmail) {
      setError('Name and email are required');
      return;
    }
    setIsLoading(true);
    setError(null);

    trackCheckoutStarted('stripe', seats, 'USD', Math.round(totalBilling));

    try {
      const response = await fetch(`${API_BASE}/api/stripe/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerEmail,
          customerName,
          seats,
          billingCycle,
          externalReference: `BB-STRIPE-${customerName.replace(/\s+/g, '').toUpperCase().slice(0, 6)}-${Date.now().toString(36).toUpperCase()}`,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.session?.url) {
        throw new Error(data.message || 'Failed to create checkout session');
      }

      // Redirect to Stripe Checkout
      window.location.href = data.session.url;
    } catch (err: any) {
      setError(err.message || 'Checkout failed. Please try again.');
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn text-left" id="stripe-checkout-engine">
      {/* Header */}
      <div className="bg-gradient-to-br from-indigo-950 via-slate-950 to-indigo-950 text-white p-8 rounded-3xl border border-indigo-800 shadow-2xl relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="bg-indigo-500/20 text-indigo-300 font-mono text-[10px] font-extrabold px-3 py-1 rounded-full border border-indigo-500/30 uppercase tracking-wider">Stripe · USD</span>
              <span className="bg-emerald-500/20 text-emerald-400 font-mono text-[10px] font-extrabold px-2.5 py-1 rounded-full">International</span>
              <span className="bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold px-2 py-1 rounded-full">14-day free trial</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-black font-display tracking-tight">International Subscription (USD)</h2>
            <p className="text-sm text-indigo-300">US · EU · LATAM · Global — pay in USD with card or SEPA</p>
          </div>
          <Globe className="w-10 h-10 text-indigo-400 shrink-0 hidden md:block" />
        </div>
      </div>

      {/* Stripe config notice */}
      {stripeConfig && stripeConfig.simulationMode && (
        <div className="bg-amber-50 border-2 border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-900">Stripe Simulation Mode</p>
            <p className="text-xs text-amber-700">Set <code className="bg-amber-100 px-1 rounded">STRIPE_SECRET_KEY</code> and <code className="bg-amber-100 px-1 rounded">FORCE_SIMULATION_MODE=false</code> in your environment for live payments.</p>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
          <span className="text-sm font-bold text-red-800">{error}</span>
          <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-600 cursor-pointer">&times;</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT: Form */}
        <div className="lg:col-span-7 bg-white p-7 rounded-3xl border border-slate-200 shadow-md space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">Enterprise Seat Calculator (USD)</h3>
              <p className="text-xs text-slate-500">Volume pricing · Annual discount · 14-day trial included</p>
            </div>
          </div>

          {/* Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text" value={customerName} onChange={e => setCustomerName(e.target.value)}
              placeholder="Company / Contact name"
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold"
            />
            <input
              type="email" value={customerEmail} onChange={e => setCustomerEmail(e.target.value)}
              placeholder="Billing email"
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-bold"
            />
          </div>

          {/* Seats */}
          <div className="bg-indigo-50/60 border border-indigo-100 p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-800 block">Active Seats:</span>
                <span className="text-[10px] text-indigo-700 font-mono font-bold">{tier.name}</span>
              </div>
              <span className="text-xl font-black text-indigo-700 font-mono bg-white px-3.5 py-1 rounded-xl border border-indigo-200">{seats.toLocaleString()} seats</span>
            </div>
            <input
              type="range" min="10" max="2500" step="10" value={seats}
              onChange={e => setSeats(Number(e.target.value))}
              className="w-full accent-indigo-600 h-2 bg-slate-200 rounded-lg cursor-pointer"
            />
          </div>

          {/* Billing Cycle */}
          <div className="flex bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
            <button
              onClick={() => setBillingCycle('monthly')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${billingCycle === 'monthly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Monthly
            </button>
            <button
              onClick={() => setBillingCycle('annual')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${billingCycle === 'annual' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Annual <span className="bg-amber-400 text-slate-950 text-[9px] font-black px-1.5 rounded-full">-20%</span>
            </button>
          </div>

          {/* CTA */}
          <button
            onClick={handleCheckout}
            disabled={isLoading || !customerName || !customerEmail}
            className="w-full py-4 bg-gradient-to-r from-indigo-500 via-indigo-600 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-sm rounded-2xl shadow-xl cursor-pointer flex items-center justify-center gap-2 uppercase tracking-wider transition-all"
          >
            {isLoading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Creating session...</>
            ) : (
              <><CreditCard className="w-4 h-4" /> Continue to Stripe<ArrowRight className="w-4 h-4" /></>
            )}
          </button>

          <div className="flex flex-wrap gap-3 text-[10px] text-slate-500 font-mono">
            <span className="flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-emerald-500" />PCI-DSS compliant</span>
            <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-500" />14-day free trial</span>
            <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-500" />Cancel anytime</span>
            <a href="https://stripe.com" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-indigo-500 hover:underline">Powered by Stripe<ExternalLink className="w-2.5 h-2.5" /></a>
          </div>
        </div>

        {/* RIGHT: Pricing summary */}
        <div className="lg:col-span-5">
          <div className="bg-slate-900 text-white p-6 rounded-3xl border border-slate-800 shadow-xl space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
              <Building2 className="w-5 h-5 text-indigo-400" />
              <span className="text-xs font-black uppercase font-mono tracking-wider text-slate-300">Quote (USD)</span>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between text-slate-400"><span>Plan:</span><span className="font-bold text-white">{tier.name}</span></div>
              <div className="flex justify-between text-slate-400"><span>Seats:</span><span className="font-bold text-white">{seats.toLocaleString()}</span></div>
              <div className="flex justify-between text-slate-400"><span>Rate/seat/mo:</span><span className="font-bold text-white">${(tier.usdMonthlyPerSeat * annualMult).toFixed(2)}</span></div>
              <div className="flex justify-between text-slate-400"><span>Billing:</span><span className="font-bold text-indigo-400 capitalize">{billingCycle}</span></div>
              {billingCycle === 'annual' && <div className="flex justify-between text-amber-400 font-bold"><span>Annual discount:</span><span>-20%</span></div>}
              {tier.discountPct > 0 && <div className="flex justify-between text-emerald-400 font-bold"><span>Volume discount:</span><span>-{tier.discountPct}%</span></div>}
            </div>
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px]">
              <span className="text-slate-400 block">Includes 14-day free trial</span>
              <span className="text-emerald-400 font-bold">No charge until trial ends</span>
            </div>
            <div className="pt-4 border-t border-slate-800 flex items-baseline justify-between">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-mono block">Recurring charge:</span>
                <span className="text-2xl font-black font-mono text-emerald-400">${totalBilling.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
              </div>
              <span className="text-[10px] text-slate-400 font-sans">{billingCycle === 'annual' ? '/ year' : '/ month'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
