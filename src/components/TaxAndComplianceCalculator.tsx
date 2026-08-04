import { useState } from 'react';
import { Calculator, DollarSign, Building2, Globe, FileCheck2, Percent, Receipt, CheckCircle2 } from 'lucide-react';

interface CountryTaxSpec {
  code: string;
  name: string;
  flag: string;
  vatRate: number; // IVA / VAT
  withholdingIsrRate: number; // ISR Retention
  currency: string;
  symbol: string;
  exchangeRateToUsd: number;
  taxNotes: string;
}

export default function TaxAndComplianceCalculator() {
  const countrySpecs: CountryTaxSpec[] = [
    {
      code: 'MX',
      name: 'México',
      flag: '🇲🇽',
      vatRate: 0.16, // 16% IVA
      withholdingIsrRate: 0.10, // 10% Retención ISR
      currency: 'MXN',
      symbol: '$',
      exchangeRateToUsd: 17.5,
      taxNotes: 'Factura CFDI 4.0 con desglose de IVA 16% y Retención ISR 10% para personas morales.'
    },
    {
      code: 'BR',
      name: 'Brasil',
      flag: '🇧🇷',
      vatRate: 0.18, // ICMS / ISS 18%
      withholdingIsrRate: 0.045, // IRRF / CSLL 4.5%
      currency: 'BRL',
      symbol: 'R$',
      exchangeRateToUsd: 5.0,
      taxNotes: 'Nota Fiscal de Serviços Eletrônica (NFS-e) com retenção de ISS/IRRF para software SaaS.'
    },
    {
      code: 'AR',
      name: 'Argentina',
      flag: '🇦🇷',
      vatRate: 0.21, // 21% IVA
      withholdingIsrRate: 0.06, // Percepción IIBB
      currency: 'ARS',
      symbol: '$',
      exchangeRateToUsd: 920.0,
      taxNotes: 'Factura A electrónica AFIP con IVA 21% y percepciones de Ingresos Brutos según jurisdicción.'
    },
    {
      code: 'ES',
      name: 'España',
      flag: '🇪🇸',
      vatRate: 0.21, // 21% IVA
      withholdingIsrRate: 0.0, // Regimen Intracomunitario / Deducción IRPF
      currency: 'EUR',
      symbol: '€',
      exchangeRateToUsd: 0.92,
      taxNotes: 'Factura intracomunitaria con IVA 21% aplicable o inversión del sujeto pasivo según VIES.'
    },
    {
      code: 'US',
      name: 'Estados Unidos',
      flag: '🇺🇸',
      vatRate: 0.0, // State Sales Tax variable
      withholdingIsrRate: 0.0,
      currency: 'USD',
      symbol: '$',
      exchangeRateToUsd: 1.0,
      taxNotes: 'Formulario W-8BEN-E / W-9 aplicable para clientes corporativos exentos de retención withholding tax.'
    }
  ];

  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('MX');
  const [employeeSeats, setEmployeeSeats] = useState<number>(250);
  const [pricePerSeatUsd] = useState<number>(12); // $12 USD per seat/mo

  const activeCountry = countrySpecs.find(c => c.code === selectedCountryCode) || countrySpecs[0];

  // Base Calculation in USD
  const baseMonthlyUsd = employeeSeats * pricePerSeatUsd;
  const vatUsd = baseMonthlyUsd * activeCountry.vatRate;
  const withholdingIsrUsd = baseMonthlyUsd * activeCountry.withholdingIsrRate;
  const netInvoiceTotalUsd = baseMonthlyUsd + vatUsd - withholdingIsrUsd;

  // Local Currency Conversion
  const baseLocalCurrency = baseMonthlyUsd * activeCountry.exchangeRateToUsd;
  const netInvoiceLocalCurrency = netInvoiceTotalUsd * activeCountry.exchangeRateToUsd;

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="tax-and-compliance-calculator">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Calculadora Fiscal & Deducciones Fiscales Locales (IVA / ISR)
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Simule el costo neto corporativo, impuestos locales y percepciones fiscales según la residencia de su empresa.
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono bg-emerald-100 text-emerald-900 font-extrabold px-3 py-1 rounded-full uppercase self-start sm:self-auto">
          Enterprise Billing Engine
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 5 Cols: Config Parameters */}
        <div className="lg:col-span-5 space-y-4 font-sans text-xs">
          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <label className="font-mono font-bold text-slate-800 uppercase block">
              1. País de Facturación Corporativa:
            </label>
            <div className="grid grid-cols-2 gap-2">
              {countrySpecs.map((country) => (
                <button
                  key={country.code}
                  onClick={() => setSelectedCountryCode(country.code)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                    selectedCountryCode === country.code
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm font-bold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="text-lg">{country.flag}</span>
                  <span className="font-display text-xs">{country.name}</span>
                </button>
              ))}
            </div>

            <div className="pt-2">
              <div className="flex justify-between font-mono font-bold text-slate-700 mb-1">
                <span>Número de Empleados (Licencias):</span>
                <span className="text-emerald-600">{employeeSeats} licencias</span>
              </div>
              <input
                type="range"
                min="50"
                max="2500"
                step="50"
                value={employeeSeats}
                onChange={(e) => setEmployeeSeats(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>
          </div>

          <div className="p-4 bg-emerald-50/70 rounded-2xl border border-emerald-200 text-xs font-sans text-emerald-900 space-y-1">
            <span className="font-mono font-bold block flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-emerald-600" /> Nota Fiscal de Cumplimiento:
            </span>
            <p className="text-[11px] leading-relaxed text-emerald-800">
              {activeCountry.taxNotes}
            </p>
          </div>
        </div>

        {/* Right 7 Cols: Financial Invoice Breakdown */}
        <div className="lg:col-span-7 bg-slate-900 text-slate-100 p-6 rounded-2xl border border-slate-800 space-y-4 text-xs font-mono">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <span className="text-slate-400 font-bold uppercase text-[10px]">
              Resumen Estimado de Facturación ({activeCountry.name})
            </span>
            <span className="text-emerald-400 font-extrabold text-xs">
              Suscripción Enterprise B2B
            </span>
          </div>

          <div className="space-y-2.5">
            <div className="flex justify-between text-slate-300">
              <span>Subtotal ({employeeSeats} x ${pricePerSeatUsd} USD/mes):</span>
              <span className="font-bold">${baseMonthlyUsd.toLocaleString()} USD</span>
            </div>

            <div className="flex justify-between text-slate-300">
              <span>+ Impuesto IVA/VAT ({Math.round(activeCountry.vatRate * 100)}%):</span>
              <span className="text-emerald-400 font-bold">+${vatUsd.toLocaleString()} USD</span>
            </div>

            {activeCountry.withholdingIsrRate > 0 && (
              <div className="flex justify-between text-slate-300">
                <span>- Retención ISR / Impuestos Locales ({Math.round(activeCountry.withholdingIsrRate * 100)}%):</span>
                <span className="text-amber-400 font-bold">-${withholdingIsrUsd.toLocaleString()} USD</span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex justify-between items-center text-sm">
              <span className="text-white font-black font-display">Monto Neto a Pagar Mensual:</span>
              <div className="text-right">
                <span className="text-lg font-black text-emerald-400 block">
                  ${netInvoiceTotalUsd.toLocaleString()} USD
                </span>
                <span className="text-[11px] text-slate-400 block font-normal">
                  ≈ {activeCountry.symbol}{Math.round(netInvoiceLocalCurrency).toLocaleString()} {activeCountry.currency}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
            <span>Pagos procesados de forma segura vía Mercado Pago Enterprise / Stripe B2B</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          </div>
        </div>
      </div>
    </div>
  );
}
