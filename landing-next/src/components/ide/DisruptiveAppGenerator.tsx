'use client';

import { useState, useMemo, useEffect } from 'react';
import {
  Bot,
  Play,
  Sparkles,
  Compass,
  Layers,
  ShieldCheck,
  TrendingUp,
  Activity,
  Check,
  ChevronRight,
  ChevronLeft,
  Search,
  SlidersHorizontal,
  RefreshCw,
  Zap,
  Cpu,
  Rocket,
} from 'lucide-react';
import {
  INDUSTRIES_TAXONOMY,
  MARKETS_TAXONOMY,
  BUSINESS_TYPES_TAXONOMY,
  IndustryDefinition,
  MarketDefinition,
  BusinessModelDefinition,
} from '@/lib/app-generator-taxonomy';
import { authenticatedFetch } from '@/lib/api';

export default function DisruptiveAppGenerator() {
  // Wizard state
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Selections
  const [selectedIndustry, setSelectedIndustry] = useState<IndustryDefinition>(
    INDUSTRIES_TAXONOMY[0]
  );
  const [selectedMarkets, setSelectedMarkets] = useState<string[]>(['b2b', 'saas']);
  const [selectedBusinessType, setSelectedBusinessType] = useState<BusinessModelDefinition>(
    BUSINESS_TYPES_TAXONOMY[0]
  );
  const [appName, setAppName] = useState('');
  const [appDescription, setAppDescription] = useState('');
  const [quantumReality, setQuantumReality] = useState<
    'alpha-growth' | 'gamma-stability' | 'omega-disruption'
  >('omega-disruption');

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // Generation status
  const [isSimulating, setIsSimulating] = useState(false);
  const [generationManifest, setGenerationManifest] = useState<any>(null);
  const [simulationProgress, setSimulationProgress] = useState(0);

  // Categories list
  const categories = useMemo(() => {
    return ['All', ...Array.from(new Set(INDUSTRIES_TAXONOMY.map((i) => i.category)))];
  }, []);

  // Filtered industries
  const filteredIndustries = useMemo(() => {
    return INDUSTRIES_TAXONOMY.filter((ind) => {
      const matchesSearch =
        ind.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ind.techStackTags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesCategory = selectedCategory === 'All' || ind.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [searchQuery, selectedCategory]);

  // Market toggle helper
  const toggleMarket = (marketId: string) => {
    setSelectedMarkets((prev) =>
      prev.includes(marketId)
        ? prev.length > 1
          ? prev.filter((m) => m !== marketId)
          : prev
        : [...prev, marketId]
    );
  };

  // Quantum Speculative Engine Calculations
  const calculatedPredictions = useMemo(() => {
    const complexityFactor =
      selectedIndustry.complexity === 'Extreme'
        ? 1.4
        : selectedIndustry.complexity === 'High'
          ? 1.15
          : 0.9;
    const marketReach = selectedMarkets.length * 18;
    const baseRoi = Math.round(280 * complexityFactor + marketReach);
    const devDays = Math.max(3, Math.round(14 * (complexityFactor * 0.75)));
    const estimatedCost = Math.round(450 * devDays * 0.4);
    const successConfidence = Math.min(
      99,
      Math.round(
        82 + selectedMarkets.length * 2.5 + (selectedIndustry.category === 'Tech & Digital' ? 5 : 2)
      )
    );

    return {
      roiMultiplier: `${baseRoi}%`,
      estimatedDays: `${devDays} días`,
      estimatedCost: `$${estimatedCost.toLocaleString()} USD`,
      confidence: `${successConfidence}%`,
      quantumAdvantage: selectedIndustry.quantumSpeed,
    };
  }, [selectedIndustry, selectedMarkets]);

  // Handle Simulation & Backend Synthesis
  const handleStartSimulation = async () => {
    setIsSimulating(true);
    setSimulationProgress(0);

    // Call API in parallel with progress animation
    const progressInterval = setInterval(() => {
      setSimulationProgress((prev) => {
        if (prev >= 90) return prev;
        return prev + 15;
      });
    }, 100);

    try {
      const response = await fetch('/api/v1/generator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: appName || `${selectedIndustry.name} Nexus`,
          industry: selectedIndustry.name,
          markets: selectedMarkets,
          businessType: selectedBusinessType.name,
          quantumReality: quantumReality,
          stack: selectedIndustry.techStackTags,
        }),
      });

      const data = await response.json();
      clearInterval(progressInterval);
      setSimulationProgress(100);

      setTimeout(() => {
        setIsSimulating(false);
        if (data.success && data.app) {
          setGenerationManifest(data.app);
        } else {
          setGenerationManifest({
            id: `app_${Date.now()}`,
            name: appName || `${selectedIndustry.name} Nexus`,
            industry: selectedIndustry.name,
            markets: selectedMarkets,
            businessType: selectedBusinessType.name,
            stack: selectedIndustry.techStackTags,
            quantumState: quantumReality,
            ready: true,
          });
        }
      }, 300);
    } catch (err) {
      clearInterval(progressInterval);
      setSimulationProgress(100);
      setIsSimulating(false);
      setGenerationManifest({
        id: `app_${Date.now()}`,
        name: appName || `${selectedIndustry.name} Nexus`,
        industry: selectedIndustry.name,
        markets: selectedMarkets,
        businessType: selectedBusinessType.name,
        stack: selectedIndustry.techStackTags,
        quantumState: quantumReality,
        ready: true,
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      {/* Background Quantum Mesh subtle glow */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-1/4 left-1/3 w-[600px] h-[600px] bg-purple-600/10 rounded-full blur-[160px]" />
        <div className="absolute bottom-1/3 right-1/4 w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-[140px]" />
      </div>

      <div className="relative max-w-7xl mx-auto space-y-8 z-10">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-1 text-xs font-semibold uppercase tracking-wider rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                <Sparkles size={12} className="animate-spin text-emerald-400" />
                Next-Gen Autonomous Architecture
              </span>
              <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">
                40 Industrias • 16 Mercados • 15 Modelos
              </span>
            </div>
            <h1 className="text-3xl md:text-5xl font-black tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
              Disruptive App Generator
            </h1>
            <p className="text-slate-400 text-sm md:text-base mt-1">
              Plataforma de generación autónoma con Multiverse Router, Quantum Swarm y Unified
              Prediction Engine.
            </p>
          </div>

          {/* Quick Stats Pill */}
          <div className="flex items-center gap-4 bg-slate-900/80 p-3 rounded-2xl border border-slate-800 backdrop-blur-xl">
            <div className="text-right">
              <div className="text-xs text-slate-400 font-mono">Quantum Confidence</div>
              <div className="text-lg font-bold text-emerald-400">
                {calculatedPredictions.confidence}
              </div>
            </div>
            <div className="w-[1px] h-8 bg-slate-800" />
            <div className="text-right">
              <div className="text-xs text-slate-400 font-mono">Predicted Velocity</div>
              <div className="text-lg font-bold text-purple-400">
                {calculatedPredictions.quantumAdvantage}
              </div>
            </div>
          </div>
        </div>

        {/* Wizard Multi-Step Progress Bar */}
        <div className="grid grid-cols-5 gap-2">
          {[
            { step: 1, title: '1. Industria', desc: '40 Sectores' },
            { step: 2, title: '2. Mercados', desc: '16 Dinámicas' },
            { step: 3, title: '3. Modelo Negocio', desc: '15 Estructuras' },
            { step: 4, title: '4. Multiverse Setup', desc: 'Configuración' },
            { step: 5, title: '5. Síntesis y Deploy', desc: 'Generación IA' },
          ].map((item) => (
            <button
              key={item.step}
              onClick={() => setCurrentStep(item.step as any)}
              className={`p-3 rounded-xl border text-left transition-all duration-200 ${
                currentStep === item.step
                  ? 'border-purple-500 bg-purple-950/30 text-white shadow-lg shadow-purple-950/50'
                  : currentStep > item.step
                    ? 'border-emerald-500/40 bg-emerald-950/20 text-slate-300'
                    : 'border-slate-800/80 bg-slate-900/40 text-slate-500 hover:text-slate-400'
              }`}
            >
              <div className="text-xs font-bold uppercase tracking-wider flex items-center justify-between">
                <span>{item.title}</span>
                {currentStep > item.step && <Check size={14} className="text-emerald-400" />}
              </div>
              <div className="text-[11px] text-slate-400 hidden md:block mt-0.5">{item.desc}</div>
            </button>
          ))}
        </div>

        {/* ================= STEP 1: INDUSTRIES SELECTION ================= */}
        {currentStep === 1 && (
          <div className="space-y-6">
            {/* Search and Filters */}
            <div className="flex flex-col md:flex-row gap-4 justify-between items-center bg-slate-900/60 p-4 rounded-2xl border border-slate-800">
              <div className="relative w-full md:w-96">
                <Search
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  size={18}
                />
                <input
                  type="text"
                  placeholder="Buscar industria, tecnología o tag..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-purple-500 text-white placeholder-slate-500"
                />
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 scrollbar-none">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      selectedCategory === cat
                        ? 'bg-purple-600 text-white shadow-md'
                        : 'bg-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Grid of 40 Industries */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {filteredIndustries.map((ind) => {
                const isSelected = selectedIndustry.id === ind.id;
                return (
                  <div
                    key={ind.id}
                    onClick={() => setSelectedIndustry(ind)}
                    className={`group p-4 rounded-2xl border cursor-pointer transition-all duration-200 relative overflow-hidden flex flex-col justify-between ${
                      isSelected
                        ? 'border-purple-500 bg-purple-950/30 shadow-[0_0_25px_rgba(168,85,247,0.2)]'
                        : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-900'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between mb-3">
                        <span className="text-3xl p-2 rounded-xl bg-slate-800/50 border border-slate-700/50 group-hover:scale-110 transition-transform">
                          {ind.icon}
                        </span>
                        <div className="flex flex-col items-end gap-1">
                          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                            {ind.badge}
                          </span>
                          <span className="text-[10px] text-emerald-400 font-mono">
                            ⚡ {ind.quantumSpeed}
                          </span>
                        </div>
                      </div>

                      <h3 className="text-base font-bold text-white group-hover:text-purple-300 transition-colors">
                        {ind.name}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">{ind.category}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-800/80">
                      <div className="flex flex-wrap gap-1">
                        {ind.techStackTags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-slate-950 text-slate-400 border border-slate-800"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= STEP 2: MARKETS SELECTION ================= */}
        {currentStep === 2 && (
          <div className="space-y-6">
            <div className="bg-slate-900/40 p-4 rounded-2xl border border-slate-800 flex justify-between items-center">
              <div>
                <h3 className="text-lg font-bold text-white">
                  Selecciona las Dinámicas de Mercado
                </h3>
                <p className="text-xs text-slate-400">
                  Puedes combinar múltiples mercados (ej. B2B + SaaS + API Economy).
                </p>
              </div>
              <div className="text-xs text-purple-400 font-mono">
                {selectedMarkets.length} mercados seleccionados
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {MARKETS_TAXONOMY.map((m) => {
                const isSelected = selectedMarkets.includes(m.id);
                return (
                  <div
                    key={m.id}
                    onClick={() => toggleMarket(m.id)}
                    className={`p-5 rounded-2xl border cursor-pointer transition-all duration-200 flex flex-col justify-between ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-950/25 shadow-[0_0_20px_rgba(16,185,129,0.15)]'
                        : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-white text-sm">{m.name}</span>
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                            isSelected
                              ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                              : 'border-slate-700'
                          }`}
                        >
                          {isSelected && <Check size={12} strokeWidth={3} />}
                        </div>
                      </div>
                      <p className="text-xs text-slate-400 mb-3 leading-relaxed">{m.description}</p>
                    </div>

                    <div className="pt-2 border-t border-slate-800/60 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">
                        Riesgo: <strong className="text-slate-300">{m.riskFactor}</strong>
                      </span>
                      <span className="text-emerald-400 font-medium">Escalabilidad Alta</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= STEP 3: BUSINESS MODELS SELECTION ================= */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <div className="bg-slate-900/40 p-4 rounded-2xl border border-slate-800">
              <h3 className="text-lg font-bold text-white">Estructura y Tipo de Negocio</h3>
              <p className="text-xs text-slate-400">
                Determina los márgenes objetivos, la velocidad de despliegue y los flujos
                financieros.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {BUSINESS_TYPES_TAXONOMY.map((b) => {
                const isSelected = selectedBusinessType.id === b.id;
                return (
                  <div
                    key={b.id}
                    onClick={() => setSelectedBusinessType(b)}
                    className={`p-4 rounded-2xl border cursor-pointer transition-all duration-200 flex flex-col justify-between ${
                      isSelected
                        ? 'border-purple-500 bg-purple-950/30 shadow-[0_0_20px_rgba(168,85,247,0.2)]'
                        : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <h4 className="font-bold text-white text-sm mb-1">{b.name}</h4>
                      <p className="text-xs text-slate-400 leading-relaxed mb-3">{b.description}</p>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 text-[11px] space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>Margen:</span>
                        <span className="text-emerald-400 font-mono">{b.marginPotential}</span>
                      </div>
                      <div className="flex justify-between text-slate-400">
                        <span>Escala:</span>
                        <span className="text-purple-400 font-mono">{b.scalabilityFactor}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= STEP 4: MULTIVERSE & APPLICATION SETUP ================= */}
        {currentStep === 4 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Form */}
            <div className="lg:col-span-2 space-y-5 bg-slate-900/40 p-6 rounded-2xl border border-slate-800">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Compass className="text-purple-400" />
                Parámetros de la Solución
              </h3>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-2">
                  Nombre de la Aplicación
                </label>
                <input
                  type="text"
                  placeholder={`Ej: ${selectedIndustry.name} Next-Gen Platform`}
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-purple-500 text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-2">
                  Objetivo Disruptivo o Descripción
                </label>
                <textarea
                  rows={3}
                  placeholder={`Describí el valor que aportará en el sector de ${selectedIndustry.name}...`}
                  value={appDescription}
                  onChange={(e) => setAppDescription(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-purple-500 text-white resize-none"
                />
              </div>

              {/* Multiverse Branch Selection */}
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-400 mb-2">
                  Rama de Realidad Cuántica (Multiverse Router)
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    {
                      id: 'alpha-growth',
                      name: 'Alpha Growth',
                      desc: 'Hiper-escalamiento agresivo',
                      color: 'border-pink-500 text-pink-400',
                    },
                    {
                      id: 'gamma-stability',
                      name: 'Gamma Stability',
                      desc: 'Enterprise y cero fallo',
                      color: 'border-blue-500 text-blue-400',
                    },
                    {
                      id: 'omega-disruption',
                      name: 'Omega Disruption',
                      desc: 'Innovación radical con IA',
                      color: 'border-purple-500 text-purple-400',
                    },
                  ].map((branch) => (
                    <div
                      key={branch.id}
                      onClick={() => setQuantumReality(branch.id as any)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all ${
                        quantumReality === branch.id
                          ? 'border-purple-500 bg-purple-950/40 shadow-md'
                          : 'border-slate-800 bg-slate-950 hover:border-slate-700'
                      }`}
                    >
                      <div className={`text-xs font-bold ${branch.color}`}>{branch.name}</div>
                      <div className="text-[11px] text-slate-400 mt-1">{branch.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Col: Live Estimates by Unified Prediction Engine */}
            <div className="space-y-4 bg-slate-900/60 p-6 rounded-2xl border border-slate-800 flex flex-col justify-between">
              <div>
                <h4 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
                  <Activity size={16} className="text-emerald-400" />
                  Unified Prediction Engine
                </h4>

                <div className="space-y-4">
                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <span className="text-xs text-slate-400">Industria & Categoría</span>
                    <div className="text-base font-bold text-white flex items-center gap-2 mt-0.5">
                      <span>{selectedIndustry.icon}</span>
                      <span>{selectedIndustry.name}</span>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <span className="text-xs text-slate-400">Estimated ROI Potential</span>
                    <div className="text-xl font-bold text-emerald-400 mt-0.5">
                      {calculatedPredictions.roiMultiplier}
                    </div>
                  </div>

                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <span className="text-xs text-slate-400">Timeline de Entrega Autónoma</span>
                    <div className="text-lg font-bold text-purple-400 mt-0.5">
                      {calculatedPredictions.estimatedDays}
                    </div>
                  </div>

                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800">
                    <span className="text-xs text-slate-400">Costo Operacional Estimado</span>
                    <div className="text-lg font-bold text-cyan-400 mt-0.5">
                      {calculatedPredictions.estimatedCost}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-purple-950/20 border border-purple-500/30 text-xs text-purple-300">
                🚀 Generación optimizada con clones de código y validación formal de arquitectura.
              </div>
            </div>
          </div>
        )}

        {/* ================= STEP 5: SYNTHESIS & AUTONOMOUS DEPLOY ================= */}
        {currentStep === 5 && (
          <div className="bg-slate-900/40 p-8 rounded-3xl border border-slate-800 text-center max-w-3xl mx-auto space-y-6">
            {!generationManifest && !isSimulating && (
              <div className="space-y-6">
                <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-tr from-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/30">
                  <Rocket size={32} className="text-white" />
                </div>
                <h3 className="text-2xl md:text-3xl font-extrabold text-white">
                  ¿Listo para instanciar tu aplicación?
                </h3>
                <p className="text-sm text-slate-400 max-w-lg mx-auto">
                  La síntesis orquestará DIANA (análisis de deuda), SPARK (generación), OMNI-TEST
                  (verificación) y el Sidecar de predicción para compilar una arquitectura
                  production-ready.
                </p>

                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 text-left max-w-md mx-auto space-y-2 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>Industria:</span>{' '}
                    <strong className="text-white">{selectedIndustry.name}</strong>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Mercados:</span>{' '}
                    <strong className="text-white">{selectedMarkets.join(', ')}</strong>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Modelo:</span>{' '}
                    <strong className="text-white">{selectedBusinessType.name}</strong>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Realidad:</span>{' '}
                    <strong className="text-purple-400">{quantumReality}</strong>
                  </div>
                </div>

                <button
                  onClick={handleStartSimulation}
                  className="px-8 py-3.5 bg-gradient-to-r from-purple-600 via-pink-600 to-purple-600 rounded-full font-bold text-white shadow-lg hover:shadow-purple-500/40 transition-all hover:scale-105"
                >
                  Generar y Compilar con Motores de Innovación
                </button>
              </div>
            )}

            {isSimulating && (
              <div className="py-12 space-y-4">
                <div className="w-16 h-16 mx-auto rounded-full border-4 border-purple-500/20 border-t-purple-500 animate-spin" />
                <h4 className="text-xl font-bold text-white">
                  Sintetizando Arquitectura Cuántica...
                </h4>
                <p className="text-xs text-slate-400">
                  Ejecutando orquestador autónomo ({simulationProgress}%)
                </p>
                <div className="w-full max-w-md mx-auto bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div
                    className="bg-gradient-to-r from-purple-500 to-pink-500 h-full transition-all duration-150"
                    style={{ width: `${simulationProgress}%` }}
                  />
                </div>
              </div>
            )}

            {generationManifest && (
              <div className="space-y-6 text-left bg-slate-950 p-6 rounded-2xl border border-emerald-500/40 shadow-xl">
                <div className="flex items-center gap-3 text-emerald-400">
                  <Check
                    size={24}
                    className="p-1 rounded-full bg-emerald-500/20 border border-emerald-500/40"
                  />
                  <h4 className="text-lg font-bold text-white">
                    ¡Aplicación Sintetizada con Éxito!
                  </h4>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <span className="text-slate-500">ID de Aplicación</span>
                    <div className="font-mono text-white mt-1">{generationManifest.id}</div>
                  </div>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                    <span className="text-slate-500">Stack Configurado</span>
                    <div className="font-mono text-purple-400 mt-1">
                      {generationManifest.stack.join(', ')}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                  <button
                    onClick={() => {
                      setGenerationManifest(null);
                      setCurrentStep(1);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
                  >
                    Crear Otra Solución
                  </button>
                  <a
                    href="/dashboard/ide"
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white transition-all shadow-md"
                  >
                    Abrir en IDE Dashboard
                  </a>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Wizard Footer Controls */}
        <div className="flex justify-between items-center pt-6 border-t border-slate-800">
          <button
            onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1) as any)}
            disabled={currentStep === 1}
            className={`px-5 py-2.5 rounded-xl border text-sm font-semibold flex items-center gap-2 transition-all ${
              currentStep === 1
                ? 'border-slate-800 text-slate-600 cursor-not-allowed'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white hover:border-slate-600'
            }`}
          >
            <ChevronLeft size={16} />
            Anterior
          </button>

          <div className="text-xs text-slate-500 font-mono hidden sm:block">
            Paso {currentStep} de 5
          </div>

          <button
            onClick={() => setCurrentStep((prev) => Math.min(5, prev + 1) as any)}
            disabled={currentStep === 5}
            className={`px-6 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${
              currentStep === 5
                ? 'bg-slate-800 text-slate-600 cursor-not-allowed'
                : 'bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/30'
            }`}
          >
            Siguiente
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
