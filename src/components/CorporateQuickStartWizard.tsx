import { useState } from 'react';
import { CorporateQuickStartConfig, AppSegmentType } from '../types';
import { Building2, ShieldCheck, Zap, Award, CheckCircle2, ArrowRight, ArrowLeft, Sparkles, X, Leaf } from 'lucide-react';
import confetti from 'canvas-confetti';

interface CorporateQuickStartWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onCompleteConfig: (config: CorporateQuickStartConfig) => void;
}

export default function CorporateQuickStartWizard({
  isOpen,
  onClose,
  onCompleteConfig
}: CorporateQuickStartWizardProps) {
  const [step, setStep] = useState<number>(1);

  // Form State
  const [companyName, setCompanyName] = useState<string>('');
  const [segment, setSegment] = useState<AppSegmentType>('enterprise');
  const [totalSeats, setTotalSeats] = useState<number>(250);
  const [adminEmail, setAdminEmail] = useState<string>('');

  const [focusBlockMinutes, setFocusBlockMinutes] = useState<number>(25);
  const [enableCurfew, setEnableCurfew] = useState<boolean>(true);
  const [curfewStartTime, setCurfewStartTime] = useState<string>('19:00');

  const [selectedChallenges, setSelectedChallenges] = useState<string[]>([
    'Mañanas Libres de WhatsApp',
    'Pausa Ergonómica cada 2 horas',
    'Viernes Sin Reuniones de Tarde'
  ]);

  const [departmentsTracked, setDepartmentsTracked] = useState<string[]>([
    'Ingeniería & IT',
    'Recursos Humanos',
    'Ventas & Marketing',
    'Operaciones'
  ]);

  const [perksMonthlyBudgetCoin, setPerksMonthlyBudgetCoin] = useState<number>(5000);

  // ESG & CO2 Target States
  const [co2TargetTonsAnnual, setCo2TargetTonsAnnual] = useState<number>(25);
  const [co2CommuteReductionDays, setCo2CommuteReductionDays] = useState<number>(3);
  const [co2DataCenterEnergyGoal, setCo2DataCenterEnergyGoal] = useState<'moderate' | 'aggressive' | 'net_zero'>('aggressive');

  if (!isOpen) return null;

  const challengeOptions = [
    'Mañanas Libres de WhatsApp (9 AM - 11 AM)',
    'Pausa Ergonómica cada 2 horas (Estiramiento)',
    'Viernes Sin Reuniones de Tarde',
    'Almuerzo Saludable Sin Pantallas (12:30 - 13:30)',
    'Curva de Desconexión Nocturna Garantizada'
  ];

  const departmentOptions = [
    'Ingeniería & IT',
    'Recursos Humanos',
    'Ventas & Marketing',
    'Operaciones',
    'Personal Médico / Guardia',
    'Administración & Finanzas'
  ];

  const toggleChallenge = (item: string) => {
    setSelectedChallenges(prev =>
      prev.includes(item) ? prev.filter(c => c !== item) : [...prev, item]
    );
  };

  const toggleDepartment = (dept: string) => {
    setDepartmentsTracked(prev =>
      prev.includes(dept) ? prev.filter(d => d !== dept) : [...prev, dept]
    );
  };

  const handleFinishWizard = () => {
    const config: CorporateQuickStartConfig = {
      companyName,
      segment,
      totalSeats,
      adminEmail,
      focusBlockMinutes,
      enableCurfew,
      curfewStartTime,
      selectedChallenges,
      perksMonthlyBudgetCoin,
      departmentsTracked,
      co2TargetTonsAnnual,
      co2CommuteReductionDays,
      co2DataCenterEnergyGoal
    };

    confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
    onCompleteConfig(config);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn text-left">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative space-y-6 max-h-[90vh] overflow-y-auto">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-6 right-6 p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Wizard Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="bg-orange-100 text-orange-800 text-[10px] font-mono font-extrabold px-3 py-1 rounded-full uppercase">
              Asistente de Configuración Inicial B2B/B2G
            </span>
            <span className="bg-amber-100 text-amber-800 text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full uppercase">PREVIEW</span>
            <span className="text-xs font-mono font-bold text-slate-400">Paso {step} de 5</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black font-display text-slate-900">
            Quick Start: Configuración de Bienestar Corporativo
          </h2>
          <p className="text-xs text-slate-500 font-sans">
            Personalice los objetivos de salud ocupacional, límites de desconexión, metas de descarbonización ESG y catálogo de incentivos para su equipo.
          </p>
        </div>

        {/* Step Bar */}
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((s) => (
            <div
              key={s}
              className={`h-2 flex-1 rounded-full transition-all ${
                s <= step ? 'bg-orange-500' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        {/* STEP 1: ORGANIZATION & SEGMENT */}
        {step === 1 && (
          <div className="space-y-4 animate-fadeIn">
            <h3 className="text-sm font-black font-display text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-orange-500" />
              1. Datos de la Empresa y Licencias (Seats)
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="corp-name" className="font-bold text-slate-700 font-mono block mb-1">Nombre de la Organización:</label>
                <input
                  id="corp-name"
                  name="companyName"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-sans text-xs focus:ring-2 focus:ring-orange-500 bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="corp-segment" className="font-bold text-slate-700 font-mono block mb-1">Segmento Institucional:</label>
                  <select
                    id="corp-segment"
                    name="segment"
                    value={segment}
                    onChange={(e) => setSegment(e.target.value as AppSegmentType)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-sans text-xs focus:ring-2 focus:ring-orange-500 bg-slate-50 cursor-pointer"
                  >
                    <option value="enterprise">Corporativo / Multinacional</option>
                    <option value="hospital">Hospital / Red Médica</option>
                    <option value="government">Gobierno / Ente Público</option>
                    <option value="office">Pyme / Oficina Tech</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="corp-seats" className="font-bold text-slate-700 font-mono block mb-1">Cantidad de Licencias (Seats):</label>
                  <input
                    id="corp-seats"
                    name="totalSeats"
                    type="number"
                    value={totalSeats}
                    onChange={(e) => setTotalSeats(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-sans text-xs focus:ring-2 focus:ring-orange-500 bg-slate-50 font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="corp-email" className="font-bold text-slate-700 font-mono block mb-1">Email del Administrador / RRHH:</label>
                <input
                  id="corp-email"
                  name="adminEmail"
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-sans text-xs focus:ring-2 focus:ring-orange-500 bg-slate-50"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: WELLNESS POLICIES & BURNOUT PREVENTION */}
        {step === 2 && (
          <div className="space-y-4 animate-fadeIn">
            <h3 className="text-sm font-black font-display text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              2. Políticas de Trabajo Enfocado & Desconexión Digital
            </h3>

            <div className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 font-mono block mb-1">Duración de Bloques de Enfoque Profundo:</label>
                <div className="grid grid-cols-3 gap-2">
                  {[15, 25, 50].map((mins) => (
                    <button
                      type="button"
                      key={mins}
                      onClick={() => setFocusBlockMinutes(mins)}
                      className={`py-2.5 rounded-xl font-mono font-extrabold border transition-all cursor-pointer ${
                        focusBlockMinutes === mins
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {mins} Minutos
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900 font-mono block">Curva de Desconexión Digital (Horario Nocturno):</span>
                    <span className="text-[11px] text-slate-500 font-sans">Bloquea alertas laborales y promueve descanso genuino.</span>
                  </div>
                  <input
                    id="corp-curfew"
                    name="enableCurfew"
                    type="checkbox"
                    checked={enableCurfew}
                    onChange={(e) => setEnableCurfew(e.target.checked)}
                    className="w-5 h-5 accent-orange-500 cursor-pointer"
                  />
                </div>

                {enableCurfew && (
                  <div className="pt-2 border-t border-slate-200">
                    <label htmlFor="corp-curfew-time" className="font-bold text-slate-700 font-mono block mb-1">Hora de Inicio de Desconexión:</label>
                    <input
                      id="corp-curfew-time"
                      name="curfewStartTime"
                      type="time"
                      value={curfewStartTime}
                      onChange={(e) => setCurfewStartTime(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs bg-white"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: FOCUS CHALLENGES */}
        {step === 3 && (
          <div className="space-y-4 animate-fadeIn">
            <h3 className="text-sm font-black font-display text-slate-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" />
              3. Desafíos de Enfoque Colectivos
            </h3>

            <p className="text-xs text-slate-600 font-sans">
              Seleccione los hábitos de salud digital que sus empleados podrán completar colaborativamente para ganar ByeBut Coins:
            </p>

            <div className="space-y-2 text-xs">
              {challengeOptions.map((opt, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => toggleChallenge(opt)}
                  className={`w-full p-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    selectedChallenges.includes(opt)
                      ? 'bg-orange-50 border-orange-300 text-orange-950 font-extrabold'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="font-sans">{opt}</span>
                  <CheckCircle2 className={`w-4 h-4 ${selectedChallenges.includes(opt) ? 'text-orange-600' : 'text-slate-300'}`} />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* STEP 4: DEPARTMENTS & PERKS BUDGET */}
        {step === 4 && (
          <div className="space-y-4 animate-fadeIn">
            <h3 className="text-sm font-black font-display text-slate-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-purple-600" />
              4. Departamentos & Presupuesto de Premios Corporativos
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 font-mono block mb-1">Departamentos a Monitorear:</label>
                <div className="grid grid-cols-2 gap-2">
                  {departmentOptions.map((dept, idx) => (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => toggleDepartment(dept)}
                      className={`p-2.5 rounded-xl border text-left font-sans text-xs transition-all cursor-pointer ${
                        departmentsTracked.includes(dept)
                          ? 'bg-purple-100 border-purple-300 text-purple-900 font-bold'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      {dept}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="corp-budget" className="font-bold text-slate-700 font-mono block mb-1">Presupuesto Mensual de ByeBut Coins para Premios:</label>
                <input
                  id="corp-budget"
                  name="perksMonthlyBudgetCoin"
                  type="number"
                  value={perksMonthlyBudgetCoin}
                  onChange={(e) => setPerksMonthlyBudgetCoin(Number(e.target.value))}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-purple-500 bg-slate-50"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: ESG & CO2 SUSTAINABILITY TARGETS */}
        {step === 5 && (
          <div className="space-y-4 animate-fadeIn">
            <h3 className="text-sm font-black font-display text-slate-900 flex items-center gap-2">
              <Leaf className="w-4 h-4 text-emerald-600" />
              5. Metas de Sostenibilidad ESG & Ahorro de Emisiones CO₂
            </h3>

            <p className="text-xs text-slate-600 font-sans">
              Defina sus compromisos institucionales de descarbonización digital para reportes de Responsabilidad Social Corporativa (CSR/RSC):
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="corp-co2" className="font-bold text-slate-700 font-mono block mb-1">
                  Meta Anual de Reducción de CO₂ (Toneladas Métricas):
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="corp-co2"
                    name="co2TargetTonsAnnual"
                    type="range"
                    min="5"
                    max="150"
                    step="5"
                    value={co2TargetTonsAnnual}
                    onChange={(e) => setCo2TargetTonsAnnual(Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                  <span className="font-mono font-black text-emerald-700 text-sm whitespace-nowrap bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                    {co2TargetTonsAnnual} Tn / año
                  </span>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 font-mono block mb-1">
                  Días Semanales Objetivo de Trabajo Remoto/Desconexión (Mitigación Commute Scope 3):
                </label>
                <div className="grid grid-cols-4 gap-2 font-mono">
                  {[1, 2, 3, 4].map((days) => (
                    <button
                      type="button"
                      key={days}
                      onClick={() => setCo2CommuteReductionDays(days)}
                      className={`py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                        co2CommuteReductionDays === days
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {days} {days === 1 ? 'Día' : 'Días'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 font-mono block mb-1">
                  Nivel de Eficiencia Energética Cloud & Data Centers (Scope 2):
                </label>
                <div className="grid grid-cols-3 gap-2 font-sans">
                  {[
                    { id: 'moderate', label: 'Moderado (-20% kWh)' },
                    { id: 'aggressive', label: 'Agresivo (-40% kWh)' },
                    { id: 'net_zero', label: 'Net-Zero (-60% kWh)' }
                  ].map((mode) => (
                    <button
                      type="button"
                      key={mode.id}
                      onClick={() => setCo2DataCenterEnergyGoal(mode.id as any)}
                      className={`p-2.5 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                        co2DataCenterEnergyGoal === mode.id
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Wizard Footer Controls */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          {step > 1 ? (
            <button
              onClick={() => setStep(step - 1)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1 font-mono"
            >
              <ArrowLeft className="w-4 h-4" />
              Anterior
            </button>
          ) : <div />}

          {step < 5 ? (
            <button
              onClick={() => setStep(step + 1)}
              className="px-6 py-2.5 bg-slate-900 hover:bg-slate-950 text-white text-xs font-black rounded-xl transition-all cursor-pointer flex items-center gap-1.5 font-mono shadow-md"
            >
              Siguiente Paso
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleFinishWizard}
              className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-black rounded-xl transition-all cursor-pointer flex items-center gap-2 uppercase tracking-wider font-mono shadow-lg shadow-emerald-500/20"
            >
              <Sparkles className="w-4 h-4" />
              Guardar & Desplegar Configuración ESG
            </button>
          )}
        </div>

      </div>
    </div>
  );
}

