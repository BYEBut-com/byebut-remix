"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui";
import { ScrollReveal } from "@/components/ui";
import { 
  calculateCarbonFootprint, 
  calculateCarbonHashrate,
  formatCO2,
  formatEnergy,
  formatCurrency,
  MINER_TYPES,
  type CarbonFootprintResult
} from "@/lib/carbonCalculator";

export function Sustainability() {
  const [screenTimeHours, setScreenTimeHours] = useState(6.0);
  const [selectedMiner, setSelectedMiner] = useState<keyof typeof MINER_TYPES>('basic');
  const [carbonResult, setCarbonResult] = useState<CarbonFootprintResult | null>(null);
  const [showCalculator, setShowCalculator] = useState(false);

  // Calculate carbon footprint when screen time changes
  useEffect(() => {
    const result = calculateCarbonFootprint({
      screenTimeHours,
      deviceType: 'smartphone',
      userCategory: 'adult',
    });
    setCarbonResult(result);
  }, [screenTimeHours]);

  const hashrateCalc = calculateCarbonHashrate(selectedMiner);

  return (
    <section className="py-24 bg-gradient-to-b from-slate-50 to-emerald-50 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-[20%] left-[5%] w-[400px] h-[400px] bg-emerald-500/5 rounded-full blur-[120px]" />
      <div className="absolute bottom-[20%] right-[5%] w-[350px] h-[350px] bg-blue-500/5 rounded-full blur-[100px]" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <ScrollReveal direction="up">
            <span className="text-emerald-600 font-extrabold uppercase tracking-wider text-xs bg-emerald-50 px-3 py-1.5 rounded-md">
              🌍 Carbon Hashrate Mining
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Mina Carbono Desconectándote
            </h2>
            <p className="text-lg text-slate-600">
              Transforma tu desconexión digital en créditos de carbono reales. Como en cripto, pero minando bienestar.
            </p>
          </ScrollReveal>
        </div>

        {/* Interactive Calculator */}
        {!showCalculator ? (
          <ScrollReveal direction="up" delay={200}>
            <div className="text-center mb-16">
              <Button 
                variant="glow" 
                size="lg"
                onClick={() => setShowCalculator(true)}
              >
                💎 Calcular mi Carbon Hashrate
              </Button>
              <p className="text-sm text-slate-500 mt-4">
                Gratis • Sin compromiso • Resultados instantáneos
              </p>
            </div>
          </ScrollReveal>
        ) : (
          <ScrollReveal direction="up" delay={200}>
            <div className="bg-white rounded-2xl p-8 shadow-2xl border border-slate-100 mb-16">
              <h3 className="text-2xl font-bold text-slate-900 mb-6 text-center">
                ⛏️ Calculadora Interactiva de Carbon Hashrate
              </h3>
              
              {/* Screen Time Slider */}
              <div className="mb-8">
                <div className="flex justify-between items-center mb-3">
                  <label className="text-sm font-semibold text-slate-700">
                    Tu tiempo de pantalla diario
                  </label>
                  <span className="text-2xl font-black text-emerald-600">
                    {screenTimeHours.toFixed(1)}h
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="16"
                  step="0.5"
                  value={screenTimeHours}
                  onChange={(e) => setScreenTimeHours(parseFloat(e.target.value))}
                  className="w-full h-3 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
                <div className="flex justify-between text-xs text-slate-500 mt-2">
                  <span>0h (Perfecto)</span>
                  <span>8h (Promedio)</span>
                  <span>16h (Alto)</span>
                </div>
              </div>

              {/* Real-time Results */}
              {carbonResult && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                  <div className="bg-gradient-to-br from-emerald-50 to-green-50 rounded-xl p-6">
                    <h4 className="text-sm font-semibold text-emerald-800 mb-4">
                      💚 Tu Impacto Diario
                    </h4>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600">CO₂ Ahorrado:</span>
                        <span className="font-bold text-emerald-700">
                          {formatCO2(carbonResult.co2SavedKg)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600">Energía Ahorrada:</span>
                        <span className="font-bold">
                          {formatEnergy(carbonResult.energySavedKWh)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600">🌳 Árboles Equiv:</span>
                        <span className="font-bold">
                          {carbonResult.equivalentTrees.toFixed(3)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600">🚗 Car km Evitado:</span>
                        <span className="font-bold">
                          {carbonResult.equivalentCarKm.toFixed(1)} km
                        </span>
                      </div>
                      <div className="flex justify-between pt-3 border-t border-emerald-200">
                        <span className="text-sm font-semibold text-emerald-800">Valor Total:</span>
                        <span className="font-black text-emerald-700">
                          {formatCurrency(carbonResult.energySavingsUSD + carbonResult.productivityValueUSD)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-6">
                    <h4 className="text-sm font-semibold text-blue-800 mb-4">
                      ⛏️ Carbon Miner - {MINER_TYPES[selectedMiner].name}
                    </h4>
                    
                    {/* Miner Type Selector */}
                    <div className="grid grid-cols-3 gap-2 mb-4">
                      {(Object.keys(MINER_TYPES) as Array<keyof typeof MINER_TYPES>).map((type) => (
                        <button
                          key={type}
                          onClick={() => setSelectedMiner(type)}
                          className={`px-2 py-2 text-xs font-semibold rounded-lg transition-all ${
                            selectedMiner === type
                              ? 'bg-blue-600 text-white'
                              : 'bg-white text-slate-700 hover:bg-blue-100'
                          }`}
                        >
                          {MINER_TYPES[type].name}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600">Precio:</span>
                        <span className="font-bold text-blue-700">
                          {formatCurrency(hashrateCalc.priceUSD)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600">Hashrate:</span>
                        <span className="font-bold">
                          {hashrateCalc.hashrateTH} TH/s
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600">Yield Diario:</span>
                        <span className="font-bold">
                          {formatCO2(hashrateCalc.dailyYieldKg)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-slate-600">Yield Anual:</span>
                        <span className="font-bold">
                          {formatCO2(hashrateCalc.annualYieldKg)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-3 border-t border-blue-200">
                        <span className="text-sm font-semibold text-blue-800">ROI:</span>
                        <span className={`font-black ${hashrateCalc.roiPercentage > 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {hashrateCalc.roiPercentage.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="text-center">
                <Button variant="glow" size="lg">
                  🚀 Comenzar a Minar Carbono
                </Button>
              </div>
            </div>
          </ScrollReveal>
        )}

        {/* How Carbon Hashrate Works */}
        <ScrollReveal direction="up" delay={400}>
          <div className="max-w-4xl mx-auto">
            <div className="bg-white rounded-2xl p-8 shadow-lg border border-slate-100">
              <h3 className="text-2xl font-bold text-slate-900 mb-6 text-center">
                ¿Cómo funciona Carbon Hashrate?
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                  {
                    step: "1",
                    emoji: "⛏️",
                    title: "Compra un Miner",
                    description: "Invierte $15-$200 en poder de minado de desconexión (1-20 TH/s)"
                  },
                  {
                    step: "2",
                    emoji: "📱",
                    title: "Desconéctate",
                    description: "Mant&#233;n tu cel apagado o en l&#237;mites saludables para minar CO₂"
                  },
                  {
                    step: "3",
                    emoji: "💰",
                    title: "Recibe Yield",
                    description: "Ganas créditos de carbono verificados que puedes vender o canjear"
                  }
                ].map((item, idx) => (
                  <div key={idx} className="text-center">
                    <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 font-bold flex items-center justify-center text-lg mx-auto mb-3">
                      {item.step}
                    </div>
                    <div className="text-3xl mb-3">{item.emoji}</div>
                    <h4 className="font-bold text-slate-900 mb-2">{item.title}</h4>
                    <p className="text-sm text-slate-600">{item.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* Value Proposition */}
        <ScrollReveal direction="up" delay={500}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-16">
            {[
              {
                icon: "🌍",
                title: "Para el Planeta",
                value: "Menos consumo eléctrico, más vida útil de dispositivos, menos basura electrónica"
              },
              {
                icon: "👨‍👩‍👧",
                title: "Para las Familias",
                value: "Menos ansiedad, mejor sueño, más productividad, mejor salud mental"
              },
              {
                icon: "💼",
                title: "Para Empresas",
                value: "Certificación ESG real, créditos de carbono negociables, ROI verificable"
              }
            ].map((item, idx) => (
              <div key={idx} className="bg-white rounded-2xl p-6 shadow-lg border border-slate-100 text-center">
                <div className="text-4xl mb-3">{item.icon}</div>
                <h4 className="font-bold text-slate-900 mb-2">{item.title}</h4>
                <p className="text-sm text-slate-600">{item.value}</p>
              </div>
            ))}
          </div>
        </ScrollReveal>

      </div>
    </section>
  );
}
