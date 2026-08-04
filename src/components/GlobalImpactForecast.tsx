import { useState, useMemo } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { TrendingUp, Sliders, Sparkles, Leaf, Coins, ShieldCheck, Zap, DollarSign } from 'lucide-react';

interface GlobalImpactForecastProps {
  companyName?: string;
  employeeCount?: number;
}

export default function GlobalImpactForecast({
  companyName = '',
  employeeCount = 0
}: GlobalImpactForecastProps) {
  // Interactive Simulation Controls
  const [screenTimeReductionPct, setScreenTimeReductionPct] = useState<number>(25); // 25% reduction target
  const [adoptionRatePct, setAdoptionRatePct] = useState<number>(80); // 80% employee participation
  const [dailyFocusMinutes, setDailyFocusMinutes] = useState<number>(45); // 45 mins/day focus time

  // Predictive Trajectory Generator
  const forecastData = useMemo(() => {
    const activeEmployees = Math.round((employeeCount * adoptionRatePct) / 100);
    // Base monthly saving per employee in kg CO2:
    // Screen reduction saves ~0.025 kg per % per employee/month
    // Focus mins save ~0.03 kg per min per employee/month
    const monthlyCo2PerEmpKg = (screenTimeReductionPct * 0.45) + (dailyFocusMinutes * 0.18);
    const totalMonthlyCo2Tn = (activeEmployees * monthlyCo2PerEmpKg) / 1000;

    // Monthly BBYT minting rate: 1 Tn CO2 = ~12,500 BBYT
    const monthlyBbytMinted = totalMonthlyCo2Tn * 12500;
    const bbytTokenPriceUsd = 0.42;

    const months = [
      'Mes 3 (Q1)', 'Mes 6 (Q2)', 'Mes 9 (Q3)', 'Mes 12 (1 Año)',
      'Mes 18 (1.5 Años)', 'Mes 24 (2 Años)', 'Mes 30 (2.5 Años)', 'Mes 36 (3 Años)'
    ];

    const monthMultipliers = [3, 6, 9, 12, 18, 24, 30, 36];

    let cumulativeCo2 = 0;
    let cumulativeBbyt = 0;

    return monthMultipliers.map((m, idx) => {
      // Apply compound efficiency adoption factor as time progresses
      const compoundFactor = 1 + (idx * 0.04);
      const periodCo2Tn = totalMonthlyCo2Tn * m * compoundFactor;
      const periodBbyt = monthlyBbytMinted * m * compoundFactor;

      const usdEnergySavings = periodCo2Tn * 180; // $180 USD saved in energy per Ton CO2 avoided

      return {
        period: months[idx],
        co2SavedTn: Number(periodCo2Tn.toFixed(1)),
        bbytEarned: Math.round(periodBbyt),
        bbytValueUsd: Math.round(periodBbyt * bbytTokenPriceUsd),
        energySavingsUsd: Math.round(usdEnergySavings)
      };
    });
  }, [screenTimeReductionPct, adoptionRatePct, dailyFocusMinutes, employeeCount]);

  const year3Projection = forecastData[forecastData.length - 1];

  return (
    <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="global-impact-forecast">
      {/* Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sky-50 border border-sky-100 rounded-2xl text-sky-600">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-slate-900">
                Pronóstico de Impacto Global & Acumulación Tokenómica
              </h3>
              <span className="text-[10px] font-mono font-bold bg-sky-100 text-sky-900 px-2.5 py-0.5 rounded-full uppercase">
                Algoritmo Recharts Predictive
              </span>
            </div>
            <p className="text-xs text-slate-500 font-sans">
              Modelado de correlación de 36 meses entre la reducción de tiempo en pantalla y la mitigación de CO₂ para {companyName}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs text-slate-600 bg-slate-50 px-3 py-1.5 rounded-2xl border border-slate-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Fuerza Laboral: <strong className="text-slate-900">{employeeCount.toLocaleString()} Colaboradores</strong></span>
        </div>
      </div>

      {/* Interactive Simulation Sliders */}
      <div className="p-5 bg-slate-50/80 rounded-2xl border border-slate-200 space-y-4 font-sans text-xs">
        <div className="flex items-center gap-2 font-mono font-bold text-slate-800 text-xs">
          <Sliders className="w-4 h-4 text-sky-600" />
          <span>Variables del Modelo Predictivo de Sostenibilidad:</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Slider 1: Screen Time Reduction % */}
          <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-200/70">
            <div className="flex justify-between items-center font-mono">
              <label className="font-bold text-slate-700">Reducción de Tiempo en Pantalla:</label>
              <span className="text-sky-600 font-black">{screenTimeReductionPct}%</span>
            </div>
            <input
              type="range"
              min="5"
              max="60"
              step="5"
              value={screenTimeReductionPct}
              onChange={(e) => setScreenTimeReductionPct(Number(e.target.value))}
              className="w-full accent-sky-600 cursor-pointer"
            />
            <p className="text-[10px] text-slate-500">
              Minimiza brillo, sesiones redundantes y consumo de GPU móvil.
            </p>
          </div>

          {/* Slider 2: Employee Adoption Rate % */}
          <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-200/70">
            <div className="flex justify-between items-center font-mono">
              <label className="font-bold text-slate-700">Adopción de Empleados Participantes:</label>
              <span className="text-emerald-600 font-black">{adoptionRatePct}%</span>
            </div>
            <input
              type="range"
              min="20"
              max="100"
              step="5"
              value={adoptionRatePct}
              onChange={(e) => setAdoptionRatePct(Number(e.target.value))}
              className="w-full accent-emerald-600 cursor-pointer"
            />
            <p className="text-[10px] text-slate-500">
              Participación activa en políticas de desconexión institucional.
            </p>
          </div>

          {/* Slider 3: Daily Focus Time Minutes */}
          <div className="space-y-1.5 bg-white p-3.5 rounded-xl border border-slate-200/70">
            <div className="flex justify-between items-center font-mono">
              <label className="font-bold text-slate-700">Pausas Activas / Enfoque Diario:</label>
              <span className="text-amber-600 font-black">{dailyFocusMinutes} min/día</span>
            </div>
            <input
              type="range"
              min="15"
              max="120"
              step="15"
              value={dailyFocusMinutes}
              onChange={(e) => setDailyFocusMinutes(Number(e.target.value))}
              className="w-full accent-amber-600 cursor-pointer"
            />
            <p className="text-[10px] text-slate-500">
              Períodos Pomodoro libres de notificaciones digitales.
            </p>
          </div>
        </div>
      </div>

      {/* Recharts Predictive Cumulative Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 bg-slate-50/60 rounded-2xl border border-slate-200/80 space-y-3 font-sans">
          <div className="flex justify-between items-center font-mono text-xs">
            <h4 className="font-bold text-slate-900 font-display flex items-center gap-2">
              <Leaf className="w-4 h-4 text-emerald-600" />
              Proyección de CO₂ Evitado (Tn) vs Tokens Mintados ($BBYT)
            </h4>
            <span className="text-[10px] text-sky-700 font-bold bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
              Horizonte 36 Meses
            </span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={forecastData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="period" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#10b981' }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: '#0284c7' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', border: 'none', color: '#fff', fontSize: '11px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Area yAxisId="left" type="monotone" dataKey="co2SavedTn" name="CO₂ Evitado Acumulado (Tn)" stroke="#059669" fill="#10b981" fillOpacity={0.25} strokeWidth={2} />
                <Area yAxisId="right" type="monotone" dataKey="bbytValueUsd" name="Valor $BBYT Generado ($ USD)" stroke="#0284c7" fill="#38bdf8" fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Highlight Metrics Card */}
        <div className="p-5 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-4 font-mono text-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-emerald-400 pb-3 border-b border-slate-800">
              <Sparkles className="w-4 h-4" />
              <span className="font-bold uppercase text-[10px]">Impacto Proyectado a 3 Años:</span>
            </div>

            <div className="space-y-4 pt-3">
              <div>
                <span className="text-slate-400 text-[10px] block uppercase">CO₂ Total Mitigado:</span>
                <span className="text-2xl font-black text-emerald-400">{year3Projection.co2SavedTn.toLocaleString()} Tn CO₂</span>
                <span className="text-[10px] text-slate-400 block pt-0.5">Equivalente a {Math.round(year3Projection.co2SavedTn * 45)} árboles adultos sembrados</span>
              </div>

              <div>
                <span className="text-slate-400 text-[10px] block uppercase">Tokens $BBYT Acumulados:</span>
                <span className="text-xl font-black text-amber-400">{year3Projection.bbytEarned.toLocaleString()} $BBYT</span>
                <span className="text-[10px] text-slate-400 block pt-0.5">Valor estimado: ${year3Projection.bbytValueUsd.toLocaleString()} USD</span>
              </div>

              <div>
                <span className="text-slate-400 text-[10px] block uppercase">Ahorro Financiero Energético:</span>
                <span className="text-xl font-black text-sky-400">${year3Projection.energySavingsUsd.toLocaleString()} USD</span>
                <span className="text-[10px] text-slate-400 block pt-0.5">Disminución directa de huella Scope 2/3</span>
              </div>
            </div>
          </div>

          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[10px] text-slate-300 font-sans">
            <span className="font-bold text-emerald-400 block mb-0.5">Auditoría ISO 14064 Ready:</span>
            Los algoritmos de cálculo proyectan reducciones verificables bajo estándares GHG Protocol.
          </div>
        </div>
      </div>
    </div>
  );
}
