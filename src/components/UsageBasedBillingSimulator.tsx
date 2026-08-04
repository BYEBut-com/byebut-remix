import { useState } from 'react';
import { CreditCard, DollarSign, Users, Activity, Shield, Sparkles, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import confetti from 'canvas-confetti';
import EnvironmentalImpactAuditLog from './EnvironmentalImpactAuditLog';

export default function UsageBasedBillingSimulator() {
  const [activeUsers, setActiveUsers] = useState<number>(350);
  const [monthlyApiCalls, setMonthlyApiCalls] = useState<number>(250000); // 250k calls
  const [enableBurnoutAiTier, setEnableBurnoutAiTier] = useState<boolean>(true);
  const [enableSsoScimTier, setEnableSsoScimTier] = useState<boolean>(true);
  const [enableDedicatedSlaTier, setEnableDedicatedSlaTier] = useState<boolean>(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');

  // Rates
  const basePricePerUser = 10; // $10/user/mo
  const apiCallCostPerThousand = 0.05; // $0.05 per 1,000 API calls

  // Tiers
  const burnoutAiMonthlyFee = enableBurnoutAiTier ? 250 : 0;
  const ssoScimMonthlyFee = enableSsoScimTier ? 180 : 0;
  const dedicatedSlaMonthlyFee = enableDedicatedSlaTier ? 450 : 0;

  // Base Calculation
  const userSeatsCostMonthly = activeUsers * basePricePerUser;
  const apiUsageCostMonthly = (monthlyApiCalls / 1000) * apiCallCostPerThousand;
  const subtotalMonthly = userSeatsCostMonthly + apiUsageCostMonthly + burnoutAiMonthlyFee + ssoScimMonthlyFee + dedicatedSlaMonthlyFee;

  // Volume discount calculation
  let discountPercentage = 0;
  if (activeUsers >= 1000) discountPercentage = 0.25; // 25% discount
  else if (activeUsers >= 500) discountPercentage = 0.18; // 18% discount
  else if (activeUsers >= 250) discountPercentage = 0.12; // 12% discount

  // Annual discount bonus (20%)
  const annualDiscountPercentage = billingCycle === 'annual' ? 0.20 : 0;
  const totalDiscountPercentage = Math.min(0.40, discountPercentage + annualDiscountPercentage);

  const discountAmountMonthly = subtotalMonthly * totalDiscountPercentage;
  const netMonthlyCost = subtotalMonthly - discountAmountMonthly;
  const totalAnnualCost = netMonthlyCost * 12;

  const handleExportQuotation = () => {
    confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    alert(`Presupuesto Enterprise Generado con éxito:\nTotal estimado: $${Math.round(netMonthlyCost).toLocaleString()} USD/mes ($${Math.round(totalAnnualCost).toLocaleString()} USD/año) para ${activeUsers} empleados.`);
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="usage-based-billing-simulator">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Simulador de Precios Basado en Uso & Volumen (Usage-Based Billing)
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Calcule la inversión proyectada para su organización combinando cuotas de empleados, volumen de llamadas API REST y add-ons Enterprise.
            </p>
          </div>
        </div>

        <div className="flex items-center bg-slate-100 p-1 rounded-xl font-mono text-xs self-start sm:self-auto">
          <button
            onClick={() => setBillingCycle('monthly')}
            className={`px-3 py-1 rounded-lg font-bold cursor-pointer transition-all ${
              billingCycle === 'monthly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Mensual
          </button>
          <button
            onClick={() => setBillingCycle('annual')}
            className={`px-3 py-1 rounded-lg font-bold cursor-pointer transition-all flex items-center gap-1 ${
              billingCycle === 'annual' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            Anual (-20%)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 font-sans text-xs">
        {/* Left 6 Cols: Sliders & Addons */}
        <div className="lg:col-span-6 space-y-4">
          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
            <div>
              <div className="flex justify-between font-mono font-bold text-slate-800 mb-1">
                <span>1. Empleados Activos (Seats):</span>
                <span className="text-emerald-600 text-sm font-black">{activeUsers} usuarios</span>
              </div>
              <input
                type="range"
                min="25"
                max="3000"
                step="25"
                value={activeUsers}
                onChange={(e) => setActiveUsers(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
              {discountPercentage > 0 && (
                <span className="text-[10px] font-mono font-bold text-emerald-700 block mt-1">
                  🎉 Descuento de Volumen por Escala Corporativa: -{Math.round(discountPercentage * 100)}%
                </span>
              )}
            </div>

            <div>
              <div className="flex justify-between font-mono font-bold text-slate-800 mb-1">
                <span>2. Llamadas API Telemetría / Mes:</span>
                <span className="text-slate-900 font-black">{(monthlyApiCalls / 1000).toLocaleString()}k reqs</span>
              </div>
              <input
                type="range"
                min="10000"
                max="2000000"
                step="50000"
                value={monthlyApiCalls}
                onChange={(e) => setMonthlyApiCalls(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>
          </div>

          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <label className="font-mono font-bold text-slate-800 uppercase block">
              3. Módulos & Add-ons Enterprise Incluidos:
            </label>

            <div className="space-y-2">
              <label className="flex items-center justify-between p-3 bg-white rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100/60">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={enableBurnoutAiTier}
                    onChange={(e) => setEnableBurnoutAiTier(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block font-display">Motor AI Predictivo de Burnout</span>
                    <span className="text-[11px] text-slate-500">Alertas de sobrecarga y pausas posturales</span>
                  </div>
                </div>
                <span className="font-mono font-bold text-slate-700">+$250/mes</span>
              </label>

              <label className="flex items-center justify-between p-3 bg-white rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100/60">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={enableSsoScimTier}
                    onChange={(e) => setEnableSsoScimTier(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block font-display">Zero Trust SSO & Aprovisionamiento SCIM v2.0</span>
                    <span className="text-[11px] text-slate-500">Integración con Okta, Entra ID y Google</span>
                  </div>
                </div>
                <span className="font-mono font-bold text-slate-700">+$180/mes</span>
              </label>

              <label className="flex items-center justify-between p-3 bg-white rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100/60">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={enableDedicatedSlaTier}
                    onChange={(e) => setEnableDedicatedSlaTier(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block font-display">Garantía SLA 99.99% & Soporte 24/7 Dédicado</span>
                    <span className="text-[11px] text-slate-500">Respuesta prioritaria en menos de 15 min</span>
                  </div>
                </div>
                <span className="font-mono font-bold text-slate-700">+$450/mes</span>
              </label>
            </div>
          </div>
        </div>

        {/* Right 6 Cols: Projections Summary Card */}
        <div className="lg:col-span-6 bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="font-mono font-bold text-slate-400 text-[10px] uppercase">
                Cotización Estimada de Licencia Enterprise
              </span>
              <span className="text-emerald-400 font-mono font-bold text-xs">
                {billingCycle === 'annual' ? 'Facturación Anual (Ahorro 20%)' : 'Facturación Mensual'}
              </span>
            </div>

            <div className="space-y-2 font-mono text-xs">
              <div className="flex justify-between text-slate-300">
                <span>Costo Usuarios ({activeUsers} seats x $10):</span>
                <span>${userSeatsCostMonthly.toLocaleString()} USD</span>
              </div>

              <div className="flex justify-between text-slate-300">
                <span>Costo Tráfico API ({(monthlyApiCalls/1000).toLocaleString()}k reqs):</span>
                <span>${apiUsageCostMonthly.toFixed(2)} USD</span>
              </div>

              <div className="flex justify-between text-slate-300">
                <span>Add-ons Seleccionados:</span>
                <span>${(burnoutAiMonthlyFee + ssoScimMonthlyFee + dedicatedSlaMonthlyFee).toLocaleString()} USD</span>
              </div>

              {discountAmountMonthly > 0 && (
                <div className="flex justify-between text-emerald-400 font-bold pt-1 border-t border-slate-800">
                  <span>Descuentos Aplicados (-{Math.round(totalDiscountPercentage * 100)}%):</span>
                  <span>-${Math.round(discountAmountMonthly).toLocaleString()} USD</span>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-1">
              <span className="text-slate-400 text-[10px] font-mono block">Inversión Neta Mensual:</span>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-black font-mono text-emerald-400">
                  ${Math.round(netMonthlyCost).toLocaleString()} USD
                </span>
                <span className="text-xs text-slate-400 font-mono">/ mes</span>
              </div>
              <span className="text-[11px] text-slate-400 font-mono block">
                Total Proyectado Anual: ${Math.round(totalAnnualCost).toLocaleString()} USD
              </span>
            </div>
          </div>

          <button
            onClick={handleExportQuotation}
            className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-mono font-black text-xs rounded-xl shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2 uppercase tracking-wider"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Descargar Propuesta en PDF / Cotizador B2B
          </button>
        </div>
      </div>

      {/* ENVIRONMENTAL IMPACT AUDIT LOG FOR BILLING & SECURITY REGULATORY FILINGS */}
      <EnvironmentalImpactAuditLog />
    </div>
  );
}
