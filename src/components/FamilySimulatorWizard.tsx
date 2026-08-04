import { useState } from 'react';
import { Users, Clock, Smartphone, MessageSquare, Moon, ArrowRight, Check, Sparkles, ShieldCheck, Calendar } from 'lucide-react';

interface Problem {
  id: string;
  icon: any;
  title: string;
  desc: string;
}

interface FamilySimulatorWizardProps {
  onComplete?: () => void;
  onExit?: () => void;
}

export default function FamilySimulatorWizard({ onComplete, onExit }: FamilySimulatorWizardProps) {
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  
  // Step 1: Number of children/devices
  const [childrenCount, setChildrenCount] = useState<number>(2);
  
  // Step 2: Main problem
  const [selectedProblem, setSelectedProblem] = useState<string>('');
  
  // Step 3: Simulation result
  const [simulationResult, setSimulationResult] = useState<{
    beforeHours: number;
    afterHours: number;
    reduction: number;
  } | null>(null);

  const problems: Problem[] = [
    { id: 'time', icon: Clock, title: 'Tiempo excesivo', desc: 'Pasan muchas horas frente a pantallas' },
    { id: 'content', icon: Smartphone, title: 'Contenido inadecuado', desc: 'Preocupación por lo que ven' },
    { id: 'schedules', icon: Moon, title: 'Horarios desordenados', desc: 'No respetan horas de sueño o comidas' },
    { id: 'arguments', icon: MessageSquare, title: 'Discusiones constantes', desc: 'Peleas por límites de pantalla' },
  ];

  const handleStep1Next = () => {
    setCurrentStep(2);
  };

  const handleStep2Next = () => {
    // Calculate simulation result based on problem
    const baseHours = childrenCount * 2.5; // Base calculation
    const reductionMap: Record<string, number> = {
      'time': 0.45,
      'content': 0.35,
      'schedules': 0.40,
      'arguments': 0.50,
    };
    const reduction = reductionMap[selectedProblem] || 0.40;
    
    setSimulationResult({
      beforeHours: baseHours,
      afterHours: baseHours * (1 - reduction),
      reduction: reduction * 100,
    });
    
    setCurrentStep(3);
  };

  const handleStep3Next = () => {
    setCurrentStep(4);
  };

  const handleComplete = () => {
    if (onComplete) onComplete();
  };

  const goBack = () => {
    if (currentStep > 1) {
      setCurrentStep((currentStep - 1) as 1 | 2 | 3 | 4);
    }
  };

  return (
    <div className="bg-[#0a0a0a] min-h-screen font-sans text-white">
      {/* Progress Bar */}
      <div className="sticky top-0 z-50 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-slate-800 px-6 py-4">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Paso {currentStep} de 4
            </span>
            {onExit && (
              <button 
                onClick={onExit}
                className="text-xs text-slate-500 hover:text-white transition-colors"
              >
                Salir
              </button>
            )}
          </div>
          <div className="flex gap-2">
            {[1, 2, 3, 4].map((step) => (
              <div
                key={step}
                className={`flex-1 h-1.5 rounded-full transition-all ${
                  step <= currentStep ? 'bg-orange-500' : 'bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-3xl mx-auto px-6 py-12">
        {currentStep === 1 && (
          <Step1ChildrenCount 
            count={childrenCount}
            onChange={setChildrenCount}
            onNext={handleStep1Next}
          />
        )}
        
        {currentStep === 2 && (
          <Step2ProblemSelection 
            problems={problems}
            selected={selectedProblem}
            onSelect={setSelectedProblem}
            onNext={handleStep2Next}
            onBack={goBack}
          />
        )}
        
        {currentStep === 3 && simulationResult && (
          <Step3SimulationResult 
            result={simulationResult}
            problem={problems.find(p => p.id === selectedProblem)}
            onNext={handleStep3Next}
            onBack={goBack}
          />
        )}
        
        {currentStep === 4 && (
          <Step4CTA 
            onComplete={handleComplete}
            onBack={goBack}
          />
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   STEP 1: CHILDREN COUNT
   ========================================================================== */

function Step1ChildrenCount({ 
  count, 
  onChange, 
  onNext 
}: { 
  count: number; 
  onChange: (count: number) => void; 
  onNext: () => void;
}) {
  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-orange-500/10 text-orange-400 text-xs font-bold rounded-full border border-orange-500/20 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Paso 1</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          ¿Cuántos hijos tienen dispositivos?
        </h1>
        <p className="text-slate-400 text-lg">
          Esto nos ayuda a personalizar la simulación para tu familia.
        </p>
      </div>

      <div className="flex items-center justify-center gap-4 py-8">
        <button
          onClick={() => onChange(Math.max(1, count - 1))}
          className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 hover:border-orange-500/50 text-white font-bold text-2xl transition-all flex items-center justify-center cursor-pointer"
        >
          −
        </button>
        
        <div className="w-32 h-32 rounded-3xl bg-gradient-to-br from-orange-500/20 to-amber-500/20 border-2 border-orange-500/50 flex items-center justify-center">
          <div className="text-center">
            <div className="text-5xl font-black text-white">{count}</div>
            <div className="text-sm text-slate-400 mt-1">hijo{count !== 1 ? 's' : ''}</div>
          </div>
        </div>
        
        <button
          onClick={() => onChange(Math.min(5, count + 1))}
          className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 hover:border-orange-500/50 text-white font-bold text-2xl transition-all flex items-center justify-center cursor-pointer"
        >
          +
        </button>
      </div>

      <div className="flex justify-center pt-4">
        <button
          onClick={onNext}
          className="px-8 py-4 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold rounded-2xl shadow-xl shadow-orange-500/20 hover:shadow-orange-500/30 transition-all flex items-center gap-2 cursor-pointer"
        >
          Continuar
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

/* ==========================================================================
   STEP 2: PROBLEM SELECTION
   ========================================================================== */

function Step2ProblemSelection({ 
  problems, 
  selected, 
  onSelect, 
  onNext, 
  onBack 
}: { 
  problems: Problem[];
  selected: string;
  onSelect: (id: string) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-orange-500/10 text-orange-400 text-xs font-bold rounded-full border border-orange-500/20 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Paso 2</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          ¿Cuál es el principal problema?
        </h1>
        <p className="text-slate-400 text-lg">
          Elegí el desafío que más afecta a tu familia hoy.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {problems.map((problem) => {
          const Icon = problem.icon;
          const isSelected = selected === problem.id;
          
          return (
            <button
              key={problem.id}
              onClick={() => onSelect(problem.id)}
              className={`p-6 rounded-2xl border transition-all text-left space-y-3 cursor-pointer ${
                isSelected 
                  ? 'border-orange-500 bg-orange-500/10' 
                  : 'border-slate-700 bg-slate-800/30 hover:border-slate-600'
              }`}
            >
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                isSelected ? 'bg-orange-500/20 text-orange-400' : 'bg-slate-700 text-slate-400'
              }`}>
                <Icon className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-white">{problem.title}</h3>
                <p className="text-sm text-slate-400">{problem.desc}</p>
              </div>
              {isSelected && (
                <div className="flex items-center gap-1 text-orange-400 text-sm font-bold">
                  <Check className="w-4 h-4" />
                  Seleccionado
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-4">
        <button
          onClick={onBack}
          className="px-6 py-3 bg-transparent border-2 border-slate-700 hover:border-slate-600 text-white font-bold rounded-xl transition-all cursor-pointer"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          disabled={!selected}
          className={`px-8 py-4 rounded-2xl font-bold transition-all flex items-center gap-2 cursor-pointer ${
            selected 
              ? 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-xl shadow-orange-500/20' 
              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          Ver simulación
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

/* ==========================================================================
   STEP 3: SIMULATION RESULT
   ========================================================================== */

function Step3SimulationResult({ 
  result, 
  problem, 
  onNext, 
  onBack 
}: { 
  result: { beforeHours: number; afterHours: number; reduction: number };
  problem?: { icon: any; title: string };
  onNext: () => void;
  onBack: () => void;
}) {
  const formatHours = (hours: number) => {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}h ${m}min`;
  };

  const ProblemIcon = problem?.icon || Clock;

  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-orange-500/10 text-orange-400 text-xs font-bold rounded-full border border-orange-500/20 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Paso 3</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          Así se vería tu familia con ByeBut
        </h1>
        <p className="text-slate-400 text-lg">
          Simulación basada en familias similares a la tuya.
        </p>
      </div>

      {/* Before/After Card */}
      <div className="bg-slate-800/50 p-8 rounded-2xl border border-slate-700 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-400">
            <ProblemIcon className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-white">{problem?.title}</h3>
            <p className="text-sm text-slate-400">Problema seleccionado</p>
          </div>
        </div>

        {/* Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Before */}
          <div className="bg-slate-900/50 p-6 rounded-xl border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 text-slate-400 text-sm font-medium">
              <Clock className="w-4 h-4" />
              <span>Sin ByeBut</span>
            </div>
            <div className="text-4xl font-black text-slate-300">
              {formatHours(result.beforeHours)}
            </div>
            <p className="text-slate-500 text-sm">Tiempo de pantalla diario</p>
          </div>

          {/* After */}
          <div className="bg-orange-500/10 p-6 rounded-xl border border-orange-500/30 space-y-4">
            <div className="flex items-center gap-2 text-orange-400 text-sm font-medium">
              <Check className="w-4 h-4" />
              <span>Con ByeBut</span>
            </div>
            <div className="text-4xl font-black text-orange-400">
              {formatHours(result.afterHours)}
            </div>
            <p className="text-slate-400 text-sm">Tiempo de pantalla diario</p>
          </div>
        </div>

        {/* Reduction highlight */}
        <div className="bg-gradient-to-r from-orange-500/20 to-amber-500/20 p-6 rounded-xl border border-orange-500/30 text-center">
          <div className="text-5xl font-black text-orange-400 mb-2">
            -{result.reduction}%
          </div>
          <p className="text-white font-medium">
            Reducción promedio del tiempo de pantalla
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between pt-4">
        <button
          onClick={onBack}
          className="px-6 py-3 bg-transparent border-2 border-slate-700 hover:border-slate-600 text-white font-bold rounded-xl transition-all cursor-pointer"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="px-8 py-4 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold rounded-2xl shadow-xl shadow-orange-500/20 hover:shadow-orange-500/30 transition-all flex items-center gap-2 cursor-pointer"
        >
          Activar protección ahora
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

/* ==========================================================================
   STEP 4: FINAL CTA
   ========================================================================== */

function Step4CTA({ onComplete, onBack }: { onComplete: () => void; onBack: () => void }) {
  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-orange-500/10 text-orange-400 text-xs font-bold rounded-full border border-orange-500/20 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Último paso</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          Creá tu cuenta gratis
        </h1>
        <p className="text-slate-400 text-lg max-w-xl mx-auto">
          Comenzá a usar ByeBut hoy mismo. Sin tarjeta de crédito, 14 días de prueba premium.
        </p>
      </div>

      {/* Benefits */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { icon: ShieldCheck, text: 'Privacidad garantizada' },
          { icon: Calendar, text: 'Cancelá cuando quieras' },
          { icon: Users, text: 'Soporte 24/7' },
        ].map((benefit, idx) => {
          const Icon = benefit.icon;
          return (
            <div key={idx} className="bg-slate-800/30 p-4 rounded-xl border border-slate-700 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-400 shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-sm text-slate-300">{benefit.text}</span>
            </div>
          );
        })}
      </div>

      {/* CTA Button */}
      <div className="flex flex-col items-center gap-4 pt-4">
        <button
          onClick={onComplete}
          className="w-full max-w-md px-8 py-4 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold rounded-2xl shadow-xl shadow-orange-500/20 hover:shadow-orange-500/30 transition-all text-lg cursor-pointer"
        >
          Crear mi cuenta gratis
        </button>
        
        <div className="flex items-center gap-2 text-slate-500 text-sm">
          <Check className="w-4 h-4 text-orange-400" />
          <span>Sin tarjeta de crédito requerida</span>
        </div>
        <div className="flex items-center gap-2 text-slate-500 text-sm">
          <Check className="w-4 h-4 text-orange-400" />
          <span>14 días de prueba Premium incluidos</span>
        </div>
      </div>

      <div className="flex justify-center pt-4">
        <button
          onClick={onBack}
          className="px-6 py-3 bg-transparent border-2 border-slate-700 hover:border-slate-600 text-slate-400 hover:text-white font-bold rounded-xl transition-all cursor-pointer"
        >
          Volver a la simulación
        </button>
      </div>
    </div>
  );
}
