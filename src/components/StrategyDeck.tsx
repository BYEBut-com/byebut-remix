import { useState } from 'react';
import { valueProposition, differentiators, productFlows, extraHighImpactFeatures } from '../data/strategyData';
import { Award, ShieldAlert, Sparkles, User, Users, Compass, BookOpen, Target, ArrowRight, Heart, Star, CheckCircle, RefreshCw } from 'lucide-react';

export default function StrategyDeck() {
  const [activeTab, setActiveTab] = useState<'positioning' | 'flows' | 'extras'>('positioning');
  const [selectedDiffIndex, setSelectedDiffIndex] = useState<number>(0);
  const [selectedFlowActor, setSelectedFlowActor] = useState<'padre' | 'hijo' | 'colaboracion'>('padre');
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});

  const toggleStep = (key: string) => {
    setCompletedSteps(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="bg-slate-50 min-h-[600px] rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden" id="strategy-deck-section">
      {/* Deck Header */}
      <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 p-8 text-white border-b border-slate-850">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="bg-orange-500/30 text-orange-300 text-xs font-semibold px-3 py-1 rounded-full border border-orange-500/20 uppercase tracking-widest font-display">
              Estrategia de Producto (PM Pitch)
            </span>
            <h2 className="text-3xl font-bold font-display mt-2 tracking-tight">
              ByeBut: Bienestar Digital Familiar
            </h2>
            <p className="text-slate-300 text-sm mt-1 max-w-2xl font-sans">
              Estrategia de posicionamiento, lógica relacional de flujos y extras de alta retención para hogares en América Latina.
            </p>
          </div>
          <div className="flex bg-slate-800/80 p-1.5 rounded-xl border border-slate-700/60 shrink-0">
            <button
              onClick={() => setActiveTab('positioning')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'positioning'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
              id="deck-tab-pos"
            >
              <Target className="w-4 h-4" />
              Posicionamiento
            </button>
            <button
              onClick={() => setActiveTab('flows')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'flows'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
              id="deck-tab-flows"
            >
              <Users className="w-4 h-4" />
              Flujos e Interacción
            </button>
            <button
              onClick={() => setActiveTab('extras')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'extras'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
              id="deck-tab-extras"
            >
              <Sparkles className="w-4 h-4" />
              Extras y Retención
            </button>
          </div>
        </div>
      </div>

      {/* Deck Content Area */}
      <div className="p-8">
        {/* TAB 1: POSITIONING & DIFFERENTIATION */}
        {activeTab === 'positioning' && (
          <div className="space-y-8 animate-fadeIn" id="pos-tab-content">
            {/* Value Prop Banner */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col md:flex-row gap-6 items-start">
              <div className="p-4 bg-orange-50 rounded-xl text-orange-600 shrink-0">
                <Sparkles className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <span className="text-xs font-bold text-orange-600 uppercase tracking-widest font-sans">
                  Propuesta de Valor de ByeBut
                </span>
                <blockquote className="text-xl md:text-2xl font-bold text-slate-800 leading-tight font-display">
                  &ldquo;{valueProposition.mainPhrase}&rdquo;
                </blockquote>
                <p className="text-slate-600 text-sm leading-relaxed max-w-4xl">
                  {valueProposition.shortDescription}
                </p>
                <div className="inline-flex items-center gap-2 text-xs bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1 rounded-full font-medium mt-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                  {valueProposition.latamHook}
                </div>
              </div>
            </div>

            {/* Differentiator Matrix */}
            <div>
              <div className="mb-4">
                <h3 className="text-lg font-bold text-slate-900 font-display">
                  ¿Cómo nos diferenciamos del control parental tradicional?
                </h3>
                <p className="text-slate-500 text-xs mt-0.5">
                  Las aplicaciones tradicionales anglosajonas se basan en el bloqueo y la desconfianza. ByeBut reescribe las reglas para LATAM.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Concept Picker (Sidebar) */}
                <div className="lg:col-span-4 space-y-2">
                  {differentiators.map((diff, index) => (
                    <button
                      key={diff.concept}
                      onClick={() => setSelectedDiffIndex(index)}
                      className={`w-full text-left p-4 rounded-xl border transition-all flex items-center justify-between cursor-pointer ${
                        selectedDiffIndex === index
                          ? 'bg-orange-500 border-orange-500 text-white shadow-sm shadow-orange-500/10'
                          : 'bg-white border-slate-200 text-slate-700 hover:text-orange-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-xs font-bold uppercase tracking-wide">{diff.concept}</span>
                      <ArrowRight className={`w-4 h-4 transition-transform ${selectedDiffIndex === index ? 'translate-x-1' : 'opacity-40'}`} />
                    </button>
                  ))}
                </div>

                {/* Concept Comparison Panel */}
                <div className="lg:col-span-8 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div className="space-y-6">
                    <div className="pb-4 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-widest font-sans">
                        Comparación Detallada
                      </span>
                      <span className="bg-orange-100 text-orange-800 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider font-sans">
                        {differentiators[selectedDiffIndex].concept}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Control Parental Tradicional */}
                      <div className="bg-rose-50/50 p-5 rounded-xl border border-rose-100 space-y-2">
                        <div className="flex items-center gap-2 text-rose-700 font-bold text-xs uppercase tracking-wide">
                          <ShieldAlert className="w-4 h-4" />
                          Apps Tradicionales (Punitivas)
                        </div>
                        <p className="text-slate-600 text-xs leading-relaxed font-sans">
                          {differentiators[selectedDiffIndex].traditionalWay}
                        </p>
                      </div>

                      {/* ByeBut Way */}
                      <div className="bg-emerald-50/60 p-5 rounded-xl border border-emerald-100 space-y-2">
                        <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wide">
                          <Award className="w-4 h-4" />
                          El Enfoque ByeBut (Positivo)
                        </div>
                        <p className="text-slate-700 text-xs leading-relaxed font-sans font-medium">
                          {differentiators[selectedDiffIndex].byeButWay}
                        </p>
                      </div>
                    </div>

                    {/* Why LATAM Factor */}
                    <div className="bg-orange-50/50 p-5 rounded-xl border border-orange-100/80 space-y-1.5">
                      <div className="flex items-center gap-2 text-orange-800 font-bold text-xs uppercase tracking-wide">
                        <Heart className="w-4 h-4 text-orange-500 fill-orange-500" />
                        Factor Cultural LATAM (Crianza Respetuosa)
                      </div>
                      <p className="text-slate-600 text-xs leading-relaxed font-sans">
                        {differentiators[selectedDiffIndex].whyLatam}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* LATAM Parents Message Card */}
            <div className="bg-amber-50/40 p-6 rounded-2xl border border-amber-100 space-y-3">
              <h4 className="text-amber-900 font-bold font-display text-sm uppercase tracking-wide flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-600" />
                Mensaje Central Orientado a Madres y Padres de LATAM
              </h4>
              <p className="text-slate-700 text-xs leading-relaxed font-sans">
                Sabemos que en América Latina las familias viven conectadas y valoran enormemente el tiempo juntos (los almuerzos del domingo, la sobremesa, las tardes de juego). ByeBut no habla en lenguaje informático de "bloqueos de puertos" ni "logs de telemetría". Nuestro mensaje apela a la <strong>unión y armonía hogareña</strong>: invitamos a los padres a educar y conectar con sus hijos mediante la autorregulación guiada, mostrándoles que la pantalla no es un enemigo, sino una herramienta que requiere descansos para disfrutar el mundo real en familia.
              </p>
            </div>
          </div>
        )}

        {/* TAB 2: PRODUCT FLOWS & SYNERGY */}
        {activeTab === 'flows' && (
          <div className="space-y-8 animate-fadeIn" id="flows-tab-content">
            <div className="bg-orange-50/50 p-6 rounded-2xl border border-orange-100/80">
              <h3 className="text-lg font-bold text-slate-900 font-display">
                La Sinergia Colaborativa de ByeBut
              </h3>
              <p className="text-slate-600 text-xs mt-1 leading-relaxed max-w-4xl font-sans">
                La plataforma conecta tres actores: el **Padre/Madre** (quien guía y propone desafíos), el **Hijo/Adolescente** (quien asume compromisos de forma voluntaria y gamificada) y opcionalmente la **Escuela/Comunidad** (que refuerza de manera grupal). La colaboración se genera porque **las reglas son mutuas**: los padres también entran en los desafíos (ej. apagar el celular del trabajo) y los hijos ganan autonomía y recompensas reales por cumplir su palabra.
              </p>
            </div>

            {/* Actor Selector Tabs */}
            <div className="flex bg-slate-100 p-1.5 rounded-xl w-fit border border-slate-200">
              <button
                onClick={() => setSelectedFlowActor('padre')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  selectedFlowActor === 'padre'
                    ? 'bg-white text-orange-600 shadow-sm'
                    : 'text-slate-600 hover:text-orange-600'
                }`}
              >
                <User className="w-4 h-4" />
                Flujo del Padre / Madre
              </button>
              <button
                onClick={() => setSelectedFlowActor('hijo')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  selectedFlowActor === 'hijo'
                    ? 'bg-white text-orange-600 shadow-sm'
                    : 'text-slate-600 hover:text-orange-600'
                }`}
              >
                <Compass className="w-4 h-4" />
                Flujo del Hijo / Adolescente
              </button>
              <button
                onClick={() => setSelectedFlowActor('colaboracion')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  selectedFlowActor === 'colaboracion'
                    ? 'bg-white text-orange-600 shadow-sm'
                    : 'text-slate-600 hover:text-orange-600'
                }`}
              >
                <Users className="w-4 h-4" />
                Flujos de Colaboración Real
              </button>
            </div>

            {/* Steps Timeline Visualizer */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {productFlows[selectedFlowActor].map((step, idx) => {
                const stepKey = `${selectedFlowActor}-${idx}`;
                const isDone = completedSteps[stepKey];
                return (
                  <div
                    key={idx}
                    onClick={() => toggleStep(stepKey)}
                    className={`cursor-pointer group relative bg-white p-6 rounded-2xl border transition-all ${
                      isDone
                        ? 'border-emerald-500 bg-emerald-50/10 shadow-sm'
                        : 'border-slate-200 hover:border-orange-300 hover:shadow-sm'
                    }`}
                  >
                    {/* Badge Indicator */}
                    <div className="absolute -top-3 left-4 bg-orange-500 text-white font-display font-bold text-xs px-2.5 py-0.5 rounded-full shadow-sm group-hover:scale-105 transition-transform">
                      Paso 0{idx + 1}
                    </div>

                    <div className="mt-2 space-y-4">
                      <div className="flex items-start justify-between">
                        <h4 className="font-bold text-slate-800 text-sm group-hover:text-orange-600 transition-colors font-display">
                          {step.title}
                        </h4>
                        <div className={`p-1 rounded-full transition-colors ${isDone ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-300'}`}>
                          <CheckCircle className="w-4 h-4" />
                        </div>
                      </div>

                      <p className="text-slate-600 text-xs leading-relaxed font-sans">
                        {step.desc}
                      </p>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Acción de la App
                        </span>
                        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full transition-all ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-orange-50 text-orange-700 group-hover:bg-orange-100'
                        }`}>
                          {step.action}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Click tip */}
            <p className="text-center text-slate-400 text-xs italic">
              💡 Hace clic en los pasos para simular la finalización y ver la validación del flujo en el hogar.
            </p>
          </div>
        )}

        {/* TAB 3: HIGH-IMPACT EXTRAS & RETENTION */}
        {activeTab === 'extras' && (
          <div className="space-y-8 animate-fadeIn" id="extras-tab-content">
            <div className="bg-amber-50/50 p-6 rounded-2xl border border-amber-200/60">
              <h3 className="text-lg font-bold text-amber-950 font-display flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                Estrategias de Retención y Valor de Alto Impacto
              </h3>
              <p className="text-slate-700 text-xs mt-1 leading-relaxed font-sans">
                Para evitar que los usuarios desinstalen la aplicación tras superar la curiosidad inicial (un problema grave en herramientas de control tradicionales), ByeBut introduce mecánicas de retención basadas en la **cohesión familiar** y la **integración comunitaria**.
              </p>
            </div>

            {/* Interactive Grid of Features */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {extraHighImpactFeatures.map((extra) => (
                <div
                  key={extra.id}
                  className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider font-sans">
                      Impacto: {extra.impact}
                    </span>
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  </div>

                  <div className="space-y-2">
                    <h4 className="font-bold text-slate-900 font-display text-base">
                      {extra.title}
                    </h4>
                    <p className="text-slate-600 text-xs leading-relaxed font-sans">
                      {extra.description}
                    </p>
                  </div>

                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100 space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Estrategia de Retención (PM View)
                    </span>
                    <p className="text-slate-600 text-xs font-sans leading-relaxed">
                      {extra.retentionConcept}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
