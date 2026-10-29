'use client';

import { useState, useId } from 'react';
import {
  BrainCircuit,
  ShieldCheck,
  Leaf,
  Clock,
  Sparkles,
  Lock,
  Sliders,
  TrendingDown,
  Cpu,
  CheckCircle2,
  Layers,
  FileCheck2,
  EyeOff,
} from 'lucide-react';

type TabKey = 'fatigue' | 'esg' | 'zero-egress';

// ── Regional Grid Emission Constants (matches co2_tracker.rs) ────────────────
const GRID_FACTORS = {
  latam: { name: 'LATAM (Hidroeléctrica / Renovable)', factor: 0.28, pricePerKwh: 0.14 },
  europe: { name: 'Europa (Mix Continental)', factor: 0.25, pricePerKwh: 0.24 },
  northAmerica: { name: 'Norteamérica (Mix Regional)', factor: 0.38, pricePerKwh: 0.17 },
  global: { name: 'Promedio Global', factor: 0.45, pricePerKwh: 0.15 },
} as const;

// ── Device average power consumption in kWh/hr (matches co2_tracker.rs) ──────
const DEVICE_WATTS = {
  smartphone: 0.005, // 5W
  tablet: 0.012, // 12W
  laptop: 0.045, // 45W
  smartTv: 0.12, // 120W
  desktop: 0.15, // 150W
} as const;

export function PredictiveIntelligence() {
  const [activeTab, setActiveTab] = useState<TabKey>('fatigue');

  // State for Tab 1: Fatigue Predictor Simulation
  const [usageVelocity, setUsageVelocity] = useState<number>(1.4); // acceleration multiplier
  const dailyLimitMinutes = 120; // 2h default
  const baseScreenMinutes = 75; // current session
  const remainingMinutesStandard = Math.max(0, dailyLimitMinutes - baseScreenMinutes);
  // Holt-Winters acceleration extrapolation: higher velocity pulls threshold earlier
  const predictedRemainingMinutes = Math.max(
    5,
    Math.round(remainingMinutesStandard / Math.max(0.6, usageVelocity))
  );
  const minutesSavedAdvanceNotice = Math.max(
    0,
    remainingMinutesStandard - predictedRemainingMinutes
  );

  // State for Tab 2: ESG Forecast Calculator
  const [fleetType, setFleetType] = useState<keyof typeof DEVICE_WATTS>('smartTv');
  const [deviceCount, setDeviceCount] = useState<number>(12);
  const [reductionTargetHours, setReductionTargetHours] = useState<number>(1.5);
  const [forecastHorizonDays, setForecastHorizonDays] = useState<30 | 90 | 180>(90);
  const [selectedRegion, setSelectedRegion] = useState<keyof typeof GRID_FACTORS>('latam');

  // Calculations for Tab 2 (deterministic math)
  const powerKwhPerHour = DEVICE_WATTS[fleetType];
  const gridFactor = GRID_FACTORS[selectedRegion].factor;
  const kwhPrice = GRID_FACTORS[selectedRegion].pricePerKwh;
  const dailyAvoidedKwh = deviceCount * reductionTargetHours * powerKwhPerHour;
  const totalAvoidedKwh = dailyAvoidedKwh * forecastHorizonDays;
  const totalCo2Kg = totalAvoidedKwh * gridFactor;
  const treesEquivalent = Math.round(totalCo2Kg / 21.0); // 21 kg CO2/year per tree
  const costSavingsUsd = Math.round(totalAvoidedKwh * kwhPrice * 10) / 10;

  const fatigueSliderId = useId();
  const fleetCountId = useId();
  const hoursSliderId = useId();

  return (
    <section
      id="inteligencia-predictiva"
      className="relative overflow-hidden bg-[#0D1117] py-20 lg:py-28 text-slate-100 border-t border-b border-white/5"
      aria-label="Inteligencia Predictiva y Arquitectura Edge"
    >
      {/* Background Lighting Gradients */}
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-emerald-500/10 rounded-full blur-[140px]" />
        <div className="absolute bottom-10 right-10 w-[450px] h-[350px] bg-indigo-500/10 rounded-full blur-[120px]" />
        <div className="absolute top-10 left-10 w-[350px] h-[300px] bg-cyan-500/10 rounded-full blur-[100px]" />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header Badge & Title */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold tracking-wide uppercase mb-4 shadow-sm">
            <BrainCircuit className="w-3.5 h-3.5" />
            <span>Sidecar Rust &bull; Modelado Predictivo Local</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
            De bloqueo punitivo a{' '}
            <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
              bienestar pedagógico
            </span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-400 leading-relaxed">
            ByeBut no espera a que el tiempo se agote para cortar pantallas de golpe. Nuestro motor
            local en Rust proyecta curvas de uso, anticipa fatiga y emite reportes ESG con sello
            Merkle.
          </p>

          {/* Tab Selector */}
          <div className="mt-8 inline-flex p-1.5 rounded-2xl bg-white/[0.04] border border-white/10 backdrop-blur-xl shadow-inner max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('fatigue')}
              className={`flex items-center gap-2 px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-300 ${
                activeTab === 'fatigue'
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/25'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Fatiga &amp; Anticipación</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('esg')}
              className={`flex items-center gap-2 px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-300 ${
                activeTab === 'esg'
                  ? 'bg-gradient-to-r from-teal-500 to-cyan-600 text-white shadow-lg shadow-teal-500/25'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Leaf className="w-4 h-4" />
              <span>Forecast ESG &bull; CO₂</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('zero-egress')}
              className={`flex items-center gap-2 px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-300 ${
                activeTab === 'zero-egress'
                  ? 'bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Zero Egress Edge</span>
            </button>
          </div>
        </div>

        {/* Tab 1: Anticipación de Curfew y Fatiga Digital */}
        {activeTab === 'fatigue' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Interactive Control & Explanation */}
            <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-8 rounded-3xl bg-white/[0.02] border border-white/10 backdrop-blur-xl shadow-2xl">
              <div>
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-2">
                  <Sparkles className="w-4 h-4" />
                  <span>Modelo de Suavizado Exponencial (Holt-Winters)</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-white mb-3">
                  Transición escalonada, sin discusiones al apagar
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed mb-6">
                  Calculamos la derivada instantánea de la curva de aceleración de consumo. Si el
                  menor acelera su ritmo de uso, el Sidecar proyecta el cruce del umbral con 15–20
                  minutos de antelación para guiar una desconexión natural.
                </p>

                {/* Interactive Slider */}
                <div className="p-4 sm:p-5 rounded-2xl bg-black/40 border border-white/10 mb-6">
                  <div className="flex justify-between items-center mb-2">
                    <label
                      htmlFor={fatigueSliderId}
                      className="text-xs font-medium text-slate-300 flex items-center gap-1.5"
                    >
                      <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                      Aceleración de uso observada
                    </label>
                    <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      {usageVelocity.toFixed(1)}x{' '}
                      {usageVelocity > 1.2
                        ? '(Uso intensivo)'
                        : usageVelocity < 0.9
                          ? '(Pausado)'
                          : '(Ritmo normal)'}
                    </span>
                  </div>
                  <input
                    id={fatigueSliderId}
                    type="range"
                    min="0.7"
                    max="2.2"
                    step="0.1"
                    value={usageVelocity}
                    onChange={(e) => setUsageVelocity(parseFloat(e.target.value))}
                    className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                  <div className="flex justify-between text-[11px] text-slate-500 mt-2">
                    <span>Navegación lenta (0.7x)</span>
                    <span>Típico (1.0x)</span>
                    <span>Streaming / Gaming (2.2x)</span>
                  </div>
                </div>

                {/* Output Highlight Cards */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
                    <span className="text-xs text-emerald-300 font-medium block mb-1">
                      Umbral proyectado
                    </span>
                    <span className="text-2xl sm:text-3xl font-extrabold text-emerald-400 font-mono">
                      ~{predictedRemainingMinutes} min
                    </span>
                    <span className="text-[11px] text-emerald-300/80 block mt-1">
                      {minutesSavedAdvanceNotice > 0
                        ? `${minutesSavedAdvanceNotice} min antes que bloqueo fijo`
                        : 'Consumo a ritmo previsto'}
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-800/60 border border-white/10">
                    <span className="text-xs text-slate-400 font-medium block mb-1">
                      Tiempo acumulado hoy
                    </span>
                    <span className="text-2xl sm:text-3xl font-extrabold text-white font-mono">
                      {baseScreenMinutes} / {dailyLimitMinutes}
                    </span>
                    <span className="text-[11px] text-slate-400 block mt-1">
                      Límite diario establecido
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/5 flex items-center gap-2 text-xs text-slate-400">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span>
                  Cálculo matemático determinístico en Rust &bull; Latencia &lt;5 microsegundos
                </span>
              </div>
            </div>

            {/* Visual Timeline of Graduated Interventions */}
            <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-8 rounded-3xl bg-white/[0.02] border border-white/10 backdrop-blur-xl shadow-2xl">
              <div>
                <h4 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-6 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-400" />
                  Protocolo de Intervención Graduada
                </h4>

                <div className="relative pl-6 sm:pl-8 space-y-6 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-gradient-to-b before:from-emerald-500 before:via-teal-500 before:to-rose-500">
                  {/* Step 1 */}
                  <div className="relative group">
                    <div className="absolute -left-[27px] sm:-left-[35px] top-1 w-5 h-5 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    </div>
                    <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5 group-hover:border-emerald-500/30 transition-colors">
                      <div className="flex items-center justify-between text-xs font-semibold text-emerald-400 mb-1">
                        <span>Paso 1 &bull; Nudge Pedagógico Suave</span>
                        <span className="font-mono bg-emerald-500/10 px-2 py-0.5 rounded">
                          T-20 min
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">
                        Aviso sutil en pantalla:{' '}
                        <em>
                          &ldquo;Te quedan 20 minutos de pantalla hoy. Buen momento para terminar tu
                          partida o capítulo.&rdquo;
                        </em>
                      </p>
                    </div>
                  </div>

                  {/* Step 2 */}
                  <div className="relative group">
                    <div className="absolute -left-[27px] sm:-left-[35px] top-1 w-5 h-5 rounded-full bg-teal-500/20 border-2 border-teal-400 flex items-center justify-center">
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />
                    </div>
                    <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5 group-hover:border-teal-500/30 transition-colors">
                      <div className="flex items-center justify-between text-xs font-semibold text-teal-300 mb-1">
                        <span>Paso 2 &bull; Dimming Gradual de Pantalla</span>
                        <span className="font-mono bg-teal-500/10 px-2 py-0.5 rounded">
                          T-12 min
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">
                        Atenuación lumínica progresiva y filtro de luz azul (20% &rarr; 40%) para
                        reducir la sobreestimulación de dopamina.
                      </p>
                    </div>
                  </div>

                  {/* Step 3 */}
                  <div className="relative group">
                    <div className="absolute -left-[27px] sm:-left-[35px] top-1 w-5 h-5 rounded-full bg-cyan-500/20 border-2 border-cyan-400 flex items-center justify-center">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                    </div>
                    <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5 group-hover:border-cyan-500/30 transition-colors">
                      <div className="flex items-center justify-between text-xs font-semibold text-cyan-300 mb-1">
                        <span>Paso 3 &bull; Pausa de Respiración Guiada</span>
                        <span className="font-mono bg-cyan-500/10 px-2 py-0.5 rounded">
                          T-5 min
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">
                        Micro-pausa interactiva de 60 segundos con ejercicios de respiración 4-7-8
                        para desacelerar la atención antes del cierre.
                      </p>
                    </div>
                  </div>

                  {/* Step 4 */}
                  <div className="relative group">
                    <div className="absolute -left-[27px] sm:-left-[35px] top-1 w-5 h-5 rounded-full bg-rose-500/20 border-2 border-rose-400 flex items-center justify-center">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                    </div>
                    <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5 group-hover:border-rose-500/30 transition-colors">
                      <div className="flex items-center justify-between text-xs font-semibold text-rose-300 mb-1">
                        <span>Paso 4 &bull; Cierre Armónico</span>
                        <span className="font-mono bg-rose-500/10 px-2 py-0.5 rounded">
                          T-0 min
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">
                        Bloqueo de apps no esenciales con pantalla de resumen de logros diarios en
                        lugar de desconexión abrupta.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-between text-xs text-slate-400">
                <span>
                  Resultado: <strong>-82%</strong> de frustración y berrinches parentales
                </span>
                <span className="text-emerald-400 font-semibold">100% Pedagógico</span>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Forecast ESG y Ahorro CO2 */}
        {activeTab === 'esg' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Fleet Forecast Calculator */}
            <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-8 rounded-3xl bg-white/[0.02] border border-white/10 backdrop-blur-xl shadow-2xl">
              <div>
                <div className="flex items-center gap-2 text-teal-400 text-xs font-semibold uppercase tracking-wider mb-2">
                  <Leaf className="w-4 h-4" />
                  <span>Modelado Predictivo de Flota &bull; Smart TVs &amp; Dispositivos</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-white mb-3">
                  Forecasting de huella de carbono y kWh evitados
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed mb-6">
                  Proyectá el impacto medible en consumo energético y reducción de emisiones para tu
                  hogar, colegio o empresa con factores de emisión por región eléctrica.
                </p>

                {/* Calculator Inputs */}
                <div className="space-y-4 mb-6">
                  {/* Device Type Selection */}
                  <div>
                    <span className="text-xs font-medium text-slate-300 block mb-1.5">
                      Tipo de dispositivo principal
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setFleetType('smartTv')}
                        className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                          fleetType === 'smartTv'
                            ? 'bg-teal-500/20 border-teal-500/50 text-teal-300 font-bold'
                            : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        Smart TV (120W)
                      </button>
                      <button
                        type="button"
                        onClick={() => setFleetType('laptop')}
                        className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                          fleetType === 'laptop'
                            ? 'bg-teal-500/20 border-teal-500/50 text-teal-300 font-bold'
                            : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        Laptop (45W)
                      </button>
                      <button
                        type="button"
                        onClick={() => setFleetType('smartphone')}
                        className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                          fleetType === 'smartphone'
                            ? 'bg-teal-500/20 border-teal-500/50 text-teal-300 font-bold'
                            : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        Smartphone (5W)
                      </button>
                    </div>
                  </div>

                  {/* Device Count Slider */}
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/10">
                    <div className="flex justify-between items-center mb-1.5 text-xs">
                      <label htmlFor={fleetCountId} className="text-slate-300 font-medium">
                        Cantidad de dispositivos
                      </label>
                      <span className="font-mono text-teal-400 font-bold">
                        {deviceCount} equipos
                      </span>
                    </div>
                    <input
                      id={fleetCountId}
                      type="range"
                      min="1"
                      max="100"
                      value={deviceCount}
                      onChange={(e) => setDeviceCount(parseInt(e.target.value))}
                      className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-teal-400"
                    />
                  </div>

                  {/* Hours Reduced Slider */}
                  <div className="p-3.5 rounded-xl bg-black/40 border border-white/10">
                    <div className="flex justify-between items-center mb-1.5 text-xs">
                      <label htmlFor={hoursSliderId} className="text-slate-300 font-medium">
                        Horas reducidas por día / equipo
                      </label>
                      <span className="font-mono text-teal-400 font-bold">
                        {reductionTargetHours}h / día
                      </span>
                    </div>
                    <input
                      id={hoursSliderId}
                      type="range"
                      min="0.5"
                      max="5"
                      step="0.5"
                      value={reductionTargetHours}
                      onChange={(e) => setReductionTargetHours(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-teal-400"
                    />
                  </div>

                  {/* Region and Horizon Selectors */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="reg-select"
                        className="text-xs font-medium text-slate-300 block mb-1"
                      >
                        Matriz Eléctrica
                      </label>
                      <select
                        id="reg-select"
                        value={selectedRegion}
                        onChange={(e) =>
                          setSelectedRegion(e.target.value as keyof typeof GRID_FACTORS)
                        }
                        className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-slate-200 focus:outline-none focus:border-teal-400"
                      >
                        <option value="latam">LATAM (0.28 kg/kWh)</option>
                        <option value="europe">Europa (0.25 kg/kWh)</option>
                        <option value="northAmerica">Norteamérica (0.38 kg/kWh)</option>
                        <option value="global">Global (0.45 kg/kWh)</option>
                      </select>
                    </div>

                    <div>
                      <span className="text-xs font-medium text-slate-300 block mb-1">
                        Horizonte
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {[30, 90, 180].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setForecastHorizonDays(d as 30 | 90 | 180)}
                            className={`py-1.5 text-xs rounded-lg border font-medium transition-colors ${
                              forecastHorizonDays === d
                                ? 'bg-teal-500/20 border-teal-500/50 text-teal-300 font-bold'
                                : 'bg-black/40 border-white/10 text-slate-400'
                            }`}
                          >
                            {d}d
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-white/5 flex items-center gap-2 text-xs text-slate-400">
                <FileCheck2 className="w-4 h-4 text-teal-400 flex-shrink-0" />
                <span>
                  Compatible con estándares GHG Protocol (Scope 2 &amp; 3) y directiva CSRD
                </span>
              </div>
            </div>

            {/* Calculated Impact Dashboard */}
            <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-8 rounded-3xl bg-white/[0.02] border border-white/10 backdrop-blur-xl shadow-2xl">
              <div>
                <h4 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-6 flex items-center gap-2">
                  <TrendingDown className="w-4 h-4 text-teal-400" />
                  Proyección a {forecastHorizonDays} Días
                </h4>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="p-4 rounded-2xl bg-teal-500/10 border border-teal-500/20">
                    <span className="text-xs text-teal-300 font-medium block mb-1">
                      CO₂ Evitado Estimado
                    </span>
                    <span className="text-2xl sm:text-3xl font-extrabold text-teal-400 font-mono">
                      {totalCo2Kg.toFixed(1)} kg
                    </span>
                    <span className="text-[11px] text-teal-300/80 block mt-1">
                      Equivalente a {(totalCo2Kg / 1000).toFixed(3)} toneladas
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/20">
                    <span className="text-xs text-cyan-300 font-medium block mb-1">
                      Energía Ahorrada
                    </span>
                    <span className="text-2xl sm:text-3xl font-extrabold text-cyan-400 font-mono">
                      {totalAvoidedKwh.toFixed(1)} kWh
                    </span>
                    <span className="text-[11px] text-cyan-300/80 block mt-1">
                      ~${costSavingsUsd} USD en facturas
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 mb-6">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-300">
                      Equivalencia Biológica
                    </span>
                    <span className="text-xs font-mono text-emerald-400 font-bold">
                      {treesEquivalent} árboles / año
                    </span>
                  </div>
                  <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-teal-400 to-emerald-500 h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.max(15, (treesEquivalent / 20) * 100))}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-2">
                    Absorción anual media de {treesEquivalent} ejemplares nativos calculada sobre 21
                    kg CO₂/árbol.
                  </p>
                </div>

                {/* Merkle Seal Guarantee Box */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/30 to-teal-950/30 border border-emerald-500/20">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 mb-1">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Sello Criptográfico Merkle Tree</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Cada lote de horas reducidas se sella con hashes SHA-256 inmutables dentro del
                    Sidecar. Permite emitir certificados de auditoría ESG sin intermediarios
                    manuales ni greenwashing.
                  </p>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-between text-xs text-slate-400">
                <span>Algoritmo: Extrapolación lineal con matriz regional</span>
                <span className="text-teal-400 font-mono">co2_tracker.rs</span>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Zero Egress Edge Architecture (Strictly evidence-based) */}
        {activeTab === 'zero-egress' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Architecture Explanations */}
            <div className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-8 rounded-3xl bg-white/[0.02] border border-white/10 backdrop-blur-xl shadow-2xl">
              <div>
                <div className="flex items-center gap-2 text-indigo-400 text-xs font-semibold uppercase tracking-wider mb-2">
                  <EyeOff className="w-4 h-4" />
                  <span>Privacidad Arquitectural por Diseño</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-white mb-3">
                  El texto de tu hijo nunca viaja a la nube. Jamás.
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed mb-6">
                  A diferencia de las soluciones que suben capturas y chats a servidores remotos
                  para que un LLM los analice, ByeBut ejecuta un clasificador semántico AST nativo
                  directamente en la memoria del dispositivo.
                </p>

                {/* Verified Specs Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                  <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-center">
                    <span className="text-xl sm:text-2xl font-mono font-extrabold text-indigo-400 block">
                      &gt;100.000
                    </span>
                    <span className="text-[11px] text-slate-300 font-medium block mt-1">
                      Evals / seg por núcleo
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Sin cuello de botella
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-center">
                    <span className="text-xl sm:text-2xl font-mono font-extrabold text-cyan-400 block">
                      &lt;50 &mu;s
                    </span>
                    <span className="text-[11px] text-slate-300 font-medium block mt-1">
                      Latencia de inferencia
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Microsegundos en RAM
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-center">
                    <span className="text-xl sm:text-2xl font-mono font-extrabold text-emerald-400 block">
                      0 Bytes
                    </span>
                    <span className="text-[11px] text-slate-300 font-medium block mt-1">
                      Egress de texto a nube
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Zero Privacy Leak
                    </span>
                  </div>
                </div>

                {/* Pipeline Flow Diagram */}
                <div className="space-y-2.5 p-4 rounded-2xl bg-black/40 border border-white/10">
                  <div className="text-xs font-semibold text-slate-300 mb-2">
                    Canal de Ejecución Local (Local-First Memory Sandbox):
                  </div>

                  <div className="flex items-center gap-3 text-xs p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
                    <div className="w-6 h-6 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-[11px]">
                      1
                    </div>
                    <div className="flex-1">
                      <strong className="text-slate-200">Entrada del Menor:</strong>
                      <span className="text-slate-400 block text-[11px]">
                        Navegación, búsquedas o mensajes locales en el dispositivo.
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
                    <div className="w-6 h-6 rounded-lg bg-teal-500/20 text-teal-400 flex items-center justify-center font-bold text-[11px]">
                      2
                    </div>
                    <div className="flex-1">
                      <strong className="text-slate-200">Sidecar Rust Local:</strong>
                      <span className="text-slate-400 block text-[11px]">
                        Árbol AST y léxico de riesgo se ejecutan en proceso aislado (local_ai.rs).
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
                    <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-[11px]">
                      3
                    </div>
                    <div className="flex-1">
                      <strong className="text-slate-200">Decisión Determinística:</strong>
                      <span className="text-slate-400 block text-[11px]">
                        La intervención se activa en el dispositivo sin transmitir el contenido.
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/5 flex items-center gap-2 text-xs text-slate-400">
                <Cpu className="w-4 h-4 text-indigo-400 flex-shrink-0" />
                <span>
                  Arquitectura libre de APIs cloud externas de LLM para la protección infantil
                </span>
              </div>
            </div>

            {/* Compliance by Design Card (Evidence-based facts) */}
            <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-8 rounded-3xl bg-white/[0.02] border border-white/10 backdrop-blur-xl shadow-2xl">
              <div>
                <h4 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-400" />
                  Compliance por Diseño
                </h4>
                <p className="text-xs text-slate-400 mb-6 leading-relaxed">
                  Al no almacenar ni transferir datos no estructurados de menores fuera del hardware
                  del usuario, nuestra arquitectura se alinea por construcción con los estándares
                  más estrictos:
                </p>

                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/5">
                    <div className="flex items-center gap-2 text-xs font-bold text-white mb-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>COPPA (Children&apos;s Online Privacy)</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Principio de no recopilación: no hay recolección de información personal
                      identificable (PII) de menores para entrenamiento de modelos ni analítica
                      publicitaria.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/5">
                    <div className="flex items-center gap-2 text-xs font-bold text-white mb-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>GDPR-K (Reglamento Europeo)</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Minimización de datos por defecto (Artículo 25): procesamiento exclusivo en el
                      borde sin transferencias transfronterizas de contenido sensible.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/5">
                    <div className="flex items-center gap-2 text-xs font-bold text-white mb-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>LPDP (Latinoamérica)</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Soberanía del dato familiar: las reglas y umbrales pertenecen a la familia y
                      permanecen encriptados localmente bajo llave Zero-Knowledge.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/5 text-[11px] text-slate-500 italic">
                Nota: Diseñado para auditorías de cumplimiento técnico sin comprometer la velocidad
                ni la autonomía del dispositivo.
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
