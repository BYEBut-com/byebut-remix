import { useState } from 'react';
import { Globe, Shield, CheckCircle2, Lock, Sparkles, Building, AlertCircle } from 'lucide-react';
import confetti from 'canvas-confetti';

export default function LocaleComplianceConfig() {
  const [selectedLanguage, setSelectedLanguage] = useState<'es' | 'en' | 'pt'>('es');
  const [complianceFramework, setComplianceFramework] = useState<'gdpr' | 'lgpd' | 'ccpa' | 'ley_desconexion'>('gdpr');
  const [dataResidencyRegion, setDataResidencyRegion] = useState<'sa-east-1' | 'eu-west-1' | 'us-east-1'>('sa-east-1');
  const [anonymizeEmployeeBiometrics, setAnonymizeEmployeeBiometrics] = useState<boolean>(true);
  const [autoPurgeDays, setAutoPurgeDays] = useState<number>(365);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  const frameworks = [
    {
      id: 'gdpr',
      badge: '🇪🇺 GDPR / EU AI Act',
      title: 'General Data Protection Regulation (Europa)',
      description: 'Cifrado de extremo a extremo de datos de salud, derecho al olvido y anonimización de métricas de postura corporal.'
    },
    {
      id: 'lgpd',
      badge: '🇧🇷 LGPD (Brasil)',
      title: 'Lei Geral de Proteção de Dados Pessoais',
      description: 'Tratamiento explícito de datos sensibles de salud ocupacional con consentimiento revocable y soberanía regional.'
    },
    {
      id: 'ley_desconexion',
      badge: '🇪🇸 / 🇫🇷 Leyes de Desconexión',
      title: 'Regulación de Trabajo Remoto & Salud Digital',
      description: 'Respeto de franjas horarias libres de emails/mensajes de WhatsApp y prohibición de monitoreo intrusivo.'
    },
    {
      id: 'ccpa',
      badge: '🇺🇸 CCPA / CPRA',
      title: 'California Consumer Privacy Act',
      description: 'Garantías de no venta de datos agregados de bienestar y control total de exportación de telemetría.'
    }
  ];

  const handleSaveConfig = () => {
    setSavedSuccess(true);
    confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    setTimeout(() => setSavedSuccess(false), 3500);
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="locale-compliance-config">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sky-50 border border-sky-100 rounded-2xl text-sky-600">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Configuración de Idioma Regional & Gobernanza Legal (GDPR / LGPD)
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Defina el idioma predeterminado de la organización y fuerce estándares de soberanía de datos y privacidad de empleados.
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono bg-sky-100 text-sky-900 font-extrabold px-3 py-1 rounded-full uppercase self-start sm:self-auto">
          Multi-Region Governance
        </span>
      </div>

      {savedSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-sans text-emerald-900 flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-bold">
            ¡Ajustes de localización y privacidad aplicados correctamente para la organización!
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Language & Data Residency */}
        <div className="space-y-4">
          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <label className="text-xs font-mono font-bold text-slate-800 uppercase block">
              1. Idioma Predeterminado de la Organización:
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'es', flag: '🇪🇸', label: 'Español' },
                { id: 'en', flag: '🇺🇸', label: 'English' },
                { id: 'pt', flag: '🇧🇷', label: 'Português' },
              ].map(lang => (
                <button
                  key={lang.id}
                  onClick={() => setSelectedLanguage(lang.id as any)}
                  className={`p-3 rounded-xl border text-center transition-all cursor-pointer font-sans text-xs ${
                    selectedLanguage === lang.id
                      ? 'bg-slate-900 text-white font-bold border-slate-900 shadow-sm'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="text-base block mb-0.5">{lang.flag}</span>
                  <span>{lang.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <label className="text-xs font-mono font-bold text-slate-800 uppercase block">
              2. Región de Almacenamiento & Soberanía de Datos (Cloud):
            </label>
            <select
              value={dataResidencyRegion}
              onChange={(e) => setDataResidencyRegion(e.target.value as any)}
              className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-mono text-xs text-slate-800 cursor-pointer focus:ring-2 focus:ring-sky-500"
            >
              <option value="sa-east-1">🇧🇷 América del Sur (São Paulo sa-east-1) — Ideal LATAM / Mercosur</option>
              <option value="eu-west-1">🇪🇺 Europa (Frankfurt eu-west-1) — Soberanía GDPR Estricta</option>
              <option value="us-east-1">🇺🇸 Estados Unidos (Virginia us-east-1) — Multi-Tenant Global</option>
            </select>
          </div>

          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono font-bold text-slate-800 block">Anonimizar Datos Biométricos de Empleados:</span>
                <span className="text-[11px] text-slate-500 font-sans">
                  Las métricas de pausas posturales y fatiga no revelarán identificadores individuales a los managers.
                </span>
              </div>
              <input
                type="checkbox"
                checked={anonymizeEmployeeBiometrics}
                onChange={(e) => setAnonymizeEmployeeBiometrics(e.target.checked)}
                className="w-4 h-4 accent-sky-600 cursor-pointer"
              />
            </div>

            <div className="pt-2 border-t border-slate-200">
              <label className="font-mono font-bold text-slate-800 block mb-1">
                Retención de Logs de Actividad (Días antes de purga automática):
              </label>
              <input
                type="number"
                value={autoPurgeDays}
                onChange={(e) => setAutoPurgeDays(Number(e.target.value))}
                className="w-full p-2 rounded-xl border border-slate-300 bg-white font-mono text-xs"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Regulatory Framework Selection */}
        <div className="space-y-3">
          <label className="text-xs font-mono font-bold text-slate-800 uppercase block">
            3. Marco de Cumplimiento Regulatorio Aplicable:
          </label>
          <div className="space-y-2.5">
            {frameworks.map((f) => (
              <button
                key={f.id}
                onClick={() => setComplianceFramework(f.id as any)}
                className={`w-full p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1 ${
                  complianceFramework === f.id
                    ? 'bg-slate-900 text-white border-slate-900 shadow-md'
                    : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs font-display">{f.title}</span>
                  <span className={`text-[10px] font-mono font-extrabold px-2 py-0.5 rounded ${
                    complianceFramework === f.id ? 'bg-sky-500 text-white' : 'bg-slate-200 text-slate-700'
                  }`}>
                    {f.badge}
                  </span>
                </div>
                <p className={`text-[11px] font-sans ${complianceFramework === f.id ? 'text-slate-300' : 'text-slate-600'}`}>
                  {f.description}
                </p>
              </button>
            ))}
          </div>

          <button
            onClick={handleSaveConfig}
            className="w-full py-3 bg-sky-600 hover:bg-sky-700 text-white font-mono font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 uppercase tracking-wider mt-4"
          >
            <Shield className="w-4 h-4" />
            Guardar & Forzar Estándar Gubernamental
          </button>
        </div>
      </div>
    </div>
  );
}
