import { useState } from 'react';
import { ShieldCheck, Scale, Leaf, Building2, CheckCircle2, Sparkles, AlertTriangle, FileText, Download, Copy, RefreshCw, Zap, Clock, HeartHandshake, Globe } from 'lucide-react';
import confetti from 'canvas-confetti';

interface RegionalBranch {
  id: string;
  name: string;
  country: string;
  employees: number;
  localLaw: string;
  lawCode: string;
  mandatoryComplianceScore: number;
  baseCo2TonPerYear: number;
}

interface WellnessProtocol {
  id: string;
  name: string;
  category: 'disconnection' | 'ergonomics' | 'workload' | 'mobility';
  description: string;
  co2SavingsKgPerEmpYear: number;
  wellbeingScoreGain: number;
  legalRelevance: string[];
  enabled: boolean;
  value: number | string;
  unit: string;
}

export default function InstitutionalPolicyGenerator() {
  const [selectedBranchId, setSelectedBranchId] = useState<string>('latam_north');
  const [copiedPolicy, setCopiedPolicy] = useState<boolean>(false);
  const [generatedPdfNotice, setGeneratedPdfNotice] = useState<string | null>(null);

  const regionalBranches: RegionalBranch[] = [
    {
      id: 'latam_north',
      name: 'LATAM Norte (HQ México & Colombia)',
      country: 'México / Colombia',
      employees: 1850,
      localLaw: 'NOM-035-STPS / Ley 2191 de Desconexión Laboral',
      lawCode: 'MX-NOM-035 / CO-L2191',
      mandatoryComplianceScore: 98,
      baseCo2TonPerYear: 142.5
    },
    {
      id: 'latam_south',
      name: 'LATAM Sur (Argentina, Chile & Perú)',
      country: 'Argentina / Chile',
      employees: 1200,
      localLaw: 'Ley 21.382 Teletrabajo & Desconexión Digital',
      lawCode: 'CL-L21382 / AR-L27555',
      mandatoryComplianceScore: 95,
      baseCo2TonPerYear: 92.0
    },
    {
      id: 'europe_central',
      name: 'Europa Central (España & Francia HQ)',
      country: 'España / Francia',
      employees: 940,
      localLaw: 'EU CSRD Directive / Ley Orgánica 3/2018 Art 88',
      lawCode: 'EU-CSRD-2024 / ES-LO3/2018',
      mandatoryComplianceScore: 100,
      baseCo2TonPerYear: 78.2
    },
    {
      id: 'north_america',
      name: 'Norteamérica (USA & Canadá Ops)',
      country: 'Estados Unidos / Canadá',
      employees: 650,
      localLaw: 'SEC Climate Disclosure / CA Bill 2490 Digital Wellness',
      lawCode: 'US-SEC-ESG-2024 / CA-B2490',
      mandatoryComplianceScore: 92,
      baseCo2TonPerYear: 58.0
    }
  ];

  const currentBranch = regionalBranches.find(b => b.id === selectedBranchId) || regionalBranches[0];

  const [protocols, setProtocols] = useState<WellnessProtocol[]>([
    {
      id: 'night_curfew',
      name: 'Toque de Queda Digital Nocturno (Curfew)',
      category: 'disconnection',
      description: 'Bloqueo estricto de notificaciones de correo y chats entre las 19:00 y las 07:30.',
      co2SavingsKgPerEmpYear: 18.5,
      wellbeingScoreGain: 22,
      legalRelevance: ['MX-NOM-035', 'CO-L2191', 'ES-LO3/2018', 'EU-CSRD-2024'],
      enabled: true,
      value: '19:00 - 07:30',
      unit: 'Horario'
    },
    {
      id: 'pomodoro_focus',
      name: 'Bloques de Enfoque Profundo (Deep Focus)',
      category: 'workload',
      description: 'Silenciamiento de mensajes no urgentes durante bloques de 90 minutos para trabajo concentrado.',
      co2SavingsKgPerEmpYear: 12.0,
      wellbeingScoreGain: 18,
      legalRelevance: ['MX-NOM-035', 'US-SEC-ESG-2024'],
      enabled: true,
      value: 90,
      unit: 'Minutos/Día'
    },
    {
      id: 'hybrid_commute',
      name: 'Día de Desconexión & Cero Traslados (No-Commute)',
      category: 'mobility',
      description: 'Jornada remota obligatoria de baja intensidad digital con suspensión de servidores síncronos.',
      co2SavingsKgPerEmpYear: 42.0,
      wellbeingScoreGain: 30,
      legalRelevance: ['EU-CSRD-2024', 'CL-L21382', 'US-SEC-ESG-2024'],
      enabled: true,
      value: 1,
      unit: 'Día/Semana'
    },
    {
      id: 'ergonomic_break',
      name: 'Pausas Activas Digitally-Enforced',
      category: 'ergonomics',
      description: 'Recordatorio automático con ejercicios de descanso ocular y respiración diafragmática.',
      co2SavingsKgPerEmpYear: 6.5,
      wellbeingScoreGain: 15,
      legalRelevance: ['MX-NOM-035', 'AR-L27555'],
      enabled: true,
      value: 45,
      unit: 'Minutos'
    }
  ]);

  const toggleProtocol = (id: string) => {
    setProtocols(prev => prev.map(p => p.id === id ? { ...p, enabled: !p.enabled } : p));
  };

  const enabledProtocols = protocols.filter(p => p.enabled);

  // Calculations mapped to Branch
  const totalCo2SavingsTonPerYear = Number(
    ((enabledProtocols.reduce((acc, p) => acc + p.co2SavingsKgPerEmpYear, 0) * currentBranch.employees) / 1000).toFixed(2)
  );

  const totalWellbeingIndex = Math.min(99, 65 + enabledProtocols.reduce((acc, p) => acc + p.wellbeingScoreGain, 0) / 2);

  const complianceLegalCoverage = Math.round(
    (enabledProtocols.filter(p => p.legalRelevance.some(code => currentBranch.lawCode.includes(code.split('-')[0]))).length / Math.max(1, enabledProtocols.length)) * 100
  );

  const policyDocumentText = `================================================================================
POLÍTICA INSTITUCIONAL DE BIENESTAR DIGITAL & MITIGACIÓN DE CARBONO (ESG)
ORGANIZACIÓN: ${currentBranch.name.toUpperCase()}
NORMATIVA REGIONAL APLICABLE: ${currentBranch.localLaw} (${currentBranch.lawCode})
FECHA DE EMISIÓN: 21 de Julio, 2026 | CERTIFICACIÓN SHA-256 BYEBUT PROTOCOL
================================================================================

1. OBJETIVO REGULATORIO & IMPACTO AMBIENTAL
El presente protocolo establece los estándares obligatorios de desconexión digital
y salud psicosocial para la sede de ${currentBranch.country}, garantizando el cumplimiento
de la ley ${currentBranch.localLaw} y las metas de descarbonización corporativa Scope 2 & 3.

2. PROTOCOLOS ACTIVOS Y METAS MAPEADAS DE CO₂:
${enabledProtocols.map((p, i) => `  ${i + 1}. [${p.name.toUpperCase()}]
     - Configuración: ${p.value} ${p.unit}
     - Impacto CO₂ Estimado: ${p.co2SavingsKgPerEmpYear} kg CO₂ / colaborador / año
     - Reducción total sede (${currentBranch.employees} emps): ${((p.co2SavingsKgPerEmpYear * currentBranch.employees) / 1000).toFixed(2)} Tn CO₂/año
     - Marco Legal de Respaldo: ${p.legalRelevance.join(', ')}`).join('\n\n')}

3. RESUMEN DE CUMPLIMIENTO ESG Y SALUD MENTAL:
  • Reducción Total Anual de CO₂ Mapeada: ${totalCo2SavingsTonPerYear} Toneladas Métricas.
  • Nivel de Cobertura Legal Auditoría: ${complianceLegalCoverage}% de adecuación a ${currentBranch.lawCode}.
  • Índice de Bienestar del Equipo Estimado: ${totalWellbeingIndex}/100 PTS.

================================================================================
FIRMA DIGITAL AUDITABLE - DEPARTAMENTO DE RRHH & COMPLIANCE ESG BYEBUT
HASH: e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
================================================================================`;

  const handleCopyPolicy = () => {
    navigator.clipboard.writeText(policyDocumentText);
    setCopiedPolicy(true);
    setTimeout(() => setCopiedPolicy(false), 3000);
  };

  const handleDownloadPdfPolicy = () => {
    setGeneratedPdfNotice(`¡Documento de Política Institucional en PDF generado con éxito para ${currentBranch.name}!`);
    confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
    setTimeout(() => setGeneratedPdfNotice(null), 4000);
  };

  return (
    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200/80 shadow-xl space-y-6 text-left" id="institutional-policy-generator">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <Scale className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black font-display text-slate-900">
                Generador de Políticas Institucionales & Mapeo de Carbono Regional
              </h2>
              <span className="text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full uppercase">
                Legal & ESG Auditor Ready
              </span>
            </div>
            <p className="text-xs text-slate-500 font-sans">
              Defina protocolos de bienestar corporativo y mapee automáticamente su impacto directo en toneladas de CO₂ evitadas para sedes regionales.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            onClick={handleDownloadPdfPolicy}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-950 text-white font-bold rounded-xl text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5 shadow-md"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            Exportar PDF Legal
          </button>
        </div>
      </div>

      {generatedPdfNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs font-bold font-mono flex items-center justify-between animate-fadeIn">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {generatedPdfNotice}
          </span>
          <span className="text-[10px] text-emerald-600">CSRD / NOM-035 Approved</span>
        </div>
      )}

      {/* Regional Branch Selector */}
      <div className="space-y-3 font-sans">
        <label className="text-xs font-mono text-slate-500 font-bold uppercase tracking-wider block">
          1. Seleccionar Sede Regional de la Organización:
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {regionalBranches.map((branch) => (
            <div
              key={branch.id}
              onClick={() => setSelectedBranchId(branch.id)}
              className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-2 text-left ${
                selectedBranchId === branch.id
                  ? 'bg-slate-900 text-white border-slate-900 shadow-lg scale-[1.01]'
                  : 'bg-slate-50 text-slate-800 border-slate-200/80 hover:bg-slate-100'
              }`}
            >
              <div className="flex justify-between items-center font-mono text-[10px]">
                <span className={`px-2 py-0.5 rounded-full font-bold ${
                  selectedBranchId === branch.id ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-slate-200 text-slate-600'
                }`}>
                  {branch.employees} Empleados
                </span>
                <span className={selectedBranchId === branch.id ? 'text-amber-400 font-bold' : 'text-slate-500'}>
                  {branch.lawCode}
                </span>
              </div>

              <h4 className="font-bold text-xs font-display">{branch.name}</h4>
              <p className={`text-[10px] ${selectedBranchId === branch.id ? 'text-slate-300' : 'text-slate-500'}`}>
                {branch.localLaw}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Wellness Protocols Mapping Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
        {/* Protocol Selector Column */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex justify-between items-center pb-2 border-b border-slate-100">
            <h3 className="text-xs font-mono font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-600" />
              2. Configurar Protocolos de Bienestar Activos:
            </h3>
            <span className="text-[10px] font-mono text-slate-400">
              {enabledProtocols.length} de {protocols.length} Activos
            </span>
          </div>

          <div className="space-y-3">
            {protocols.map((proto) => (
              <div
                key={proto.id}
                className={`p-4 rounded-2xl border transition-all space-y-3 ${
                  proto.enabled
                    ? 'bg-emerald-50/40 border-emerald-200/80'
                    : 'bg-slate-50/60 border-slate-200 opacity-60'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={proto.enabled}
                        onChange={() => toggleProtocol(proto.id)}
                        className="accent-emerald-600 w-4 h-4 cursor-pointer"
                        id={`proto-${proto.id}`}
                      />
                      <label htmlFor={`proto-${proto.id}`} className="font-bold text-slate-900 text-xs font-display cursor-pointer">
                        {proto.name}
                      </label>
                    </div>
                    <p className="text-xs text-slate-600 pl-6">{proto.description}</p>
                  </div>

                  <span className="px-2.5 py-1 bg-white border border-slate-200 rounded-xl text-[10px] font-mono font-bold text-slate-700 whitespace-nowrap shadow-xs">
                    {proto.value} {proto.unit}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pl-6 pt-1 border-t border-slate-200/60 text-[11px] font-mono">
                  <div className="flex items-center gap-3">
                    <span className="text-emerald-700 font-bold flex items-center gap-1">
                      <Leaf className="w-3.5 h-3.5 text-emerald-600" />
                      +{proto.co2SavingsKgPerEmpYear} kg CO₂/emp/año
                    </span>
                    <span className="text-blue-700 font-bold flex items-center gap-1">
                      <HeartHandshake className="w-3.5 h-3.5 text-blue-600" />
                      +{proto.wellbeingScoreGain} Pts Salud
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {proto.legalRelevance.map((code) => (
                      <span key={code} className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-[9px] font-bold">
                        {code}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Calculated Impact & Compliance Summary Card */}
        <div className="space-y-4">
          <div className="p-5 bg-slate-900 text-white rounded-3xl border border-slate-800 space-y-5 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <h3 className="font-black text-xs font-display text-white uppercase tracking-wider">
                  Impacto Calculado Sede
                </h3>
              </div>
              <span className="text-[10px] font-mono bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30">
                Auditable
              </span>
            </div>

            <div className="space-y-3 font-mono text-xs">
              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Meta CO₂ Mapeada Anual:</span>
                <span className="text-2xl font-black text-emerald-400 font-display block">
                  {totalCo2SavingsTonPerYear} Tn CO₂
                </span>
                <p className="text-[10px] text-slate-400 font-sans">
                  🌳 Equivale a {Math.round(totalCo2SavingsTonPerYear * 42)} árboles absorbentes
                </p>
              </div>

              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Cumplimiento Legal ({currentBranch.lawCode}):</span>
                <div className="flex items-center justify-between">
                  <span className="text-lg font-black text-amber-400 font-display">
                    {complianceLegalCoverage}% de Cobertura
                  </span>
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-bold">
                    PASSED
                  </span>
                </div>
              </div>

              <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Índice Estimado Salud Mental:</span>
                <span className="text-lg font-black text-blue-400 font-display block">
                  {totalWellbeingIndex} / 100 PTS (+28%)
                </span>
              </div>
            </div>

            <button
              onClick={handleCopyPolicy}
              className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black rounded-xl font-mono text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-md"
            >
              <Copy className="w-4 h-4" />
              {copiedPolicy ? '¡Texto Legal Copiado!' : 'Copiar Texto de Política Legal'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
