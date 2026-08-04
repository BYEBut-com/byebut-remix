import { useState } from 'react';
import { ArrowRight, Check, Smartphone, Tablet, Monitor, Sparkles, ShieldCheck } from 'lucide-react';

interface FamilyOnboardingProps {
  onComplete: (data: any) => void;
  onExit?: () => void;
}

export default function FamilyOnboarding({ onComplete, onExit }: FamilyOnboardingProps) {
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  
  // Step 2: Child configuration
  const [childName, setChildName] = useState('');
  const [childAge, setChildAge] = useState<number>(10);
  const [childDevice, setChildDevice] = useState<'phone' | 'tablet' | 'computer'>('phone');
  
  // Step 3: Rules
  const [acceptedRules, setAcceptedRules] = useState<string[]>([]);

  const handleStep1Next = () => {
    setCurrentStep(2);
  };

  const handleStep2Next = () => {
    setCurrentStep(3);
  };

  const handleStep3Complete = () => {
    onComplete({
      childName,
      childAge,
      childDevice,
      acceptedRules
    });
  };

  const toggleRule = (ruleId: string) => {
    setAcceptedRules(prev => 
      prev.includes(ruleId) 
        ? prev.filter(id => id !== ruleId)
        : [...prev, ruleId]
    );
  };

  const getRecommendedRules = () => {
    if (childAge < 8) {
      return [
        { id: 'limit-1h', title: 'Límite de 1 hora diaria', desc: 'Tiempo máximo de pantalla por día' },
        { id: 'no-bed', title: 'Sin pantallas en la cama', desc: 'Dispositivos fuera del dormitorio' },
      ];
    } else if (childAge < 13) {
      return [
        { id: 'limit-2h', title: 'Límite de 2 horas diarias', desc: 'Tiempo máximo de pantalla por día' },
        { id: 'curfew-9pm', title: 'Toque de queda a las 9 PM', desc: 'Apagar dispositivos antes de dormir' },
        { id: 'no-meals', title: 'Sin pantallas en las comidas', desc: 'Momentos familiares sin tecnología' },
      ];
    } else {
      return [
        { id: 'limit-3h', title: 'Límite de 3 horas diarias', desc: 'Tiempo máximo de pantalla por día' },
        { id: 'curfew-10pm', title: 'Toque de queda a las 10 PM', desc: 'Apagar dispositivos antes de dormir' },
      ];
    }
  };

  const recommendedRules = getRecommendedRules();

  return (
    <div className="bg-[#0a0a0a] min-h-screen font-sans text-white">
      {/* Progress Bar */}
      <div className="sticky top-0 z-50 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-slate-800 px-6 py-4">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Paso {currentStep} de 3
            </span>
            {onExit && (
              <button 
                onClick={onExit}
                className="text-xs text-slate-500 hover:text-white transition-colors"
              >
                Saltar
              </button>
            )}
          </div>
          <div className="flex gap-2">
            {[1, 2, 3].map((step) => (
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
          <Step1Welcome onNext={handleStep1Next} />
        )}
        
        {currentStep === 2 && (
          <Step2ChildConfig 
            name={childName}
            age={childAge}
            device={childDevice}
            onNameChange={setChildName}
            onAgeChange={setChildAge}
            onDeviceChange={setChildDevice}
            onNext={handleStep2Next}
          />
        )}
        
        {currentStep === 3 && (
          <Step3Rules 
            rules={recommendedRules}
            accepted={acceptedRules}
            onToggle={toggleRule}
            onComplete={handleStep3Complete}
          />
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   STEP 1: WELCOME
   ========================================================================== */

function Step1Welcome({ onNext }: { onNext: () => void }) {
  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-orange-500/10 text-orange-400 text-xs font-bold rounded-full border border-orange-500/20 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>¡Bienvenido!</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          Listo. Ahora protejamos a tu familia.
        </h1>
        <p className="text-slate-400 text-lg max-w-xl mx-auto">
          En menos de 2 minutos vas a tener las primeras reglas activas para tu hijo. Es simple y lo podés cambiar después.
        </p>
      </div>

      {/* Illustration placeholder */}
      <div className="flex justify-center py-8">
        <div className="w-32 h-32 rounded-full bg-gradient-to-br from-orange-500/20 to-amber-500/20 border-2 border-orange-500/30 flex items-center justify-center">
          <ShieldCheck className="w-16 h-16 text-orange-400" />
        </div>
      </div>

      <div className="flex justify-center pt-4">
        <button
          onClick={onNext}
          className="px-8 py-4 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold rounded-2xl shadow-xl shadow-orange-500/20 hover:shadow-orange-500/30 transition-all flex items-center gap-2 cursor-pointer"
        >
          Configurar mi primer hijo
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

/* ==========================================================================
   STEP 2: CHILD CONFIGURATION
   ========================================================================== */

function Step2ChildConfig({ 
  name, 
  age, 
  device, 
  onNameChange, 
  onAgeChange, 
  onDeviceChange, 
  onNext 
}: { 
  name: string;
  age: number;
  device: 'phone' | 'tablet' | 'computer';
  onNameChange: (name: string) => void;
  onAgeChange: (age: number) => void;
  onDeviceChange: (device: 'phone' | 'tablet' | 'computer') => void;
  onNext: () => void;
}) {
  const devices = [
    { id: 'phone', icon: Smartphone, label: 'Celular' },
    { id: 'tablet', icon: Tablet, label: 'Tablet' },
    { id: 'computer', icon: Monitor, label: 'Computadora' },
  ] as const;

  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-orange-500/10 text-orange-400 text-xs font-bold rounded-full border border-orange-500/20 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Paso 2</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          Configurá el perfil de tu hijo
        </h1>
        <p className="text-slate-400 text-lg">
          Esta información nos ayuda a sugerir las mejores reglas.
        </p>
      </div>

      {/* Name */}
      <div className="space-y-2">
        <label htmlFor="child-name" className="block text-sm font-bold text-slate-400 uppercase tracking-wider">
          Nombre
        </label>
        <input
          id="child-name"
          name="child-name"
          type="text"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 placeholder-slate-600"
          placeholder="Ej: Mateo"
        />
      </div>

      {/* Age */}
      <div className="space-y-2">
        <label htmlFor="child-age" className="block text-sm font-bold text-slate-400 uppercase tracking-wider">
          Edad: {age} años
        </label>
        <input
          id="child-age"
          name="child-age"
          type="range"
          min="4"
          max="18"
          value={age}
          onChange={(e) => onAgeChange(parseInt(e.target.value))}
          className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
        />
        <div className="flex justify-between text-xs text-slate-500">
          <span>4 años</span>
          <span>18 años</span>
        </div>
      </div>

      {/* Device */}
      <div className="space-y-2">
        <label className="block text-sm font-bold text-slate-400 uppercase tracking-wider">
          Dispositivo principal
        </label>
        <div className="grid grid-cols-3 gap-3">
          {devices.map((dev) => {
            const Icon = dev.icon;
            const isSelected = device === dev.id;
            
            return (
              <button
                key={dev.id}
                onClick={() => onDeviceChange(dev.id)}
                className={`p-4 rounded-xl border transition-all flex flex-col items-center gap-2 cursor-pointer ${
                  isSelected 
                    ? 'border-orange-500 bg-orange-500/10' 
                    : 'border-slate-700 bg-slate-800/30 hover:border-slate-600'
                }`}
              >
                <Icon className={`w-6 h-6 ${isSelected ? 'text-orange-400' : 'text-slate-400'}`} />
                <span className={`text-xs font-medium ${isSelected ? 'text-white' : 'text-slate-400'}`}>
                  {dev.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-center pt-4">
        <button
          onClick={onNext}
          disabled={!name}
          className={`px-8 py-4 rounded-2xl font-bold transition-all flex items-center gap-2 cursor-pointer ${
            name 
              ? 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-xl shadow-orange-500/20' 
              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          Continuar
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

/* ==========================================================================
   STEP 3: RULES
   ========================================================================== */

function Step3Rules({ 
  rules, 
  accepted, 
  onToggle, 
  onComplete 
}: { 
  rules: { id: string; title: string; desc: string }[];
  accepted: string[];
  onToggle: (id: string) => void;
  onComplete: () => void;
}) {
  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-orange-500/10 text-orange-400 text-xs font-bold rounded-full border border-orange-500/20 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Último paso</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          Reglas recomendadas
        </h1>
        <p className="text-slate-400 text-lg">
          Basado en la edad, sugerimos estas reglas. Podés aceptarlas o personalizarlas después.
        </p>
      </div>

      {/* Rules */}
      <div className="space-y-3">
        {rules.map((rule) => {
          const isAccepted = accepted.includes(rule.id);
          
          return (
            <button
              key={rule.id}
              onClick={() => onToggle(rule.id)}
              className={`w-full p-5 rounded-xl border transition-all text-left cursor-pointer ${
                isAccepted 
                  ? 'border-orange-500 bg-orange-500/10' 
                  : 'border-slate-700 bg-slate-800/30 hover:border-slate-600'
              }`}
            >
              <div className="flex items-start gap-4">
                <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                  isAccepted ? 'bg-orange-500 text-white' : 'bg-slate-700 text-slate-400'
                }`}>
                  {isAccepted && <Check className="w-4 h-4" />}
                </div>
                <div className="flex-1">
                  <h3 className="font-bold text-white mb-1">{rule.title}</h3>
                  <p className="text-sm text-slate-400">{rule.desc}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex justify-center pt-4">
        <button
          onClick={onComplete}
          disabled={accepted.length === 0}
          className={`px-8 py-4 rounded-2xl font-bold transition-all flex items-center gap-2 cursor-pointer ${
            accepted.length > 0
              ? 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-xl shadow-orange-500/20' 
              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          Activar protección
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>

      <p className="text-center text-xs text-slate-500">
        Podés cambiar estas reglas en cualquier momento desde el panel de control.
      </p>
    </div>
  );
}
