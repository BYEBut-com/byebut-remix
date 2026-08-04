import { useState } from 'react';
import { Globe2, ShieldCheck, AlertCircle, CheckCircle2, Building, Sparkles, Lock, FileText } from 'lucide-react';

interface BranchComplianceInfo {
  id: string;
  locationName: string;
  flag: string;
  headcount: number;
  readinessPercentage: number;
  enforcedRegulations: Array<{
    code: string;
    name: string;
    status: 'enforced' | 'pending' | 'exempt';
  }>;
  dataResidencyRegion: string;
  auditStatus: 'AUDITED_PASSED' | 'AUDIT_IN_PROGRESS' | 'ACTION_REQUIRED';
}

export default function GlobalComplianceHeatmap() {
  const [selectedBranchId, setSelectedBranchId] = useState<string>('branch_eu_frankfurt');

  const branches: BranchComplianceInfo[] = [
    {
      id: 'branch_eu_frankfurt',
      locationName: 'Europa HQ (Frankfurt)',
      flag: '🇪🇺',
      headcount: 320,
      readinessPercentage: 98,
      enforcedRegulations: [
        { code: 'GDPR', name: 'EU GDPR Art. 32 Encryption', status: 'enforced' },
        { code: 'EU_AI_ACT', name: 'EU AI Act Risk Classification', status: 'enforced' },
        { code: 'RIGHT_DISCONNECT', name: 'Ley de Desconexión Digital (Francia/España)', status: 'enforced' },
      ],
      dataResidencyRegion: 'eu-west-1 (Frankfurt)',
      auditStatus: 'AUDITED_PASSED'
    },
    {
      id: 'branch_latam_sp',
      locationName: 'LATAM Hub (São Paulo & Buenos Aires)',
      flag: '🇧🇷',
      headcount: 580,
      readinessPercentage: 94,
      enforcedRegulations: [
        { code: 'LGPD', name: 'Lei Geral de Proteção de Dados (Brasil)', status: 'enforced' },
        { code: 'TELETRABAJO', name: 'Regulación de Trabajo Remoto (Mercosur)', status: 'enforced' },
        { code: 'GDPR_CROSS', name: 'Transferencia Transfronteriza de Datos', status: 'enforced' },
      ],
      dataResidencyRegion: 'sa-east-1 (São Paulo)',
      auditStatus: 'AUDITED_PASSED'
    },
    {
      id: 'branch_us_virginia',
      locationName: 'Norteamérica (Virginia Branch)',
      flag: '🇺🇸',
      headcount: 210,
      readinessPercentage: 88,
      enforcedRegulations: [
        { code: 'CCPA', name: 'California Consumer Privacy Act (CCPA/CPRA)', status: 'enforced' },
        { code: 'OSHA_WELLNESS', name: 'OSHA Ergonomic Workplace Guidelines', status: 'enforced' },
        { code: 'HIPAA_ANON', name: 'Anonimización de Salud Ocupacional', status: 'pending' },
      ],
      dataResidencyRegion: 'us-east-1 (Virginia)',
      auditStatus: 'AUDIT_IN_PROGRESS'
    },
    {
      id: 'branch_apac_singapore',
      locationName: 'APAC Hub (Singapur)',
      flag: '🇸🇬',
      headcount: 150,
      readinessPercentage: 91,
      enforcedRegulations: [
        { code: 'PDPA', name: 'Personal Data Protection Act (Singapore)', status: 'enforced' },
        { code: 'CROSS_BORDER', name: 'MFA Mandatory Access', status: 'enforced' },
      ],
      dataResidencyRegion: 'ap-southeast-1 (Singapur)',
      auditStatus: 'AUDITED_PASSED'
    }
  ];

  const activeBranch = branches.find(b => b.id === selectedBranchId) || branches[0];

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="global-compliance-heatmap">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-50 border border-blue-100 rounded-2xl text-blue-600">
            <Globe2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Mapa de Cumplimiento Legal Global (Compliance Heatmap)
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Monitoreo de preparación regulatoria (GDPR, LGPD, CCPA, Leyes de Desconexión) en cada sede corporativa.
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono bg-blue-100 text-blue-900 font-extrabold px-3 py-1 rounded-full uppercase self-start sm:self-auto">
          Multi-Branch Governance
        </span>
      </div>

      {/* Heatmap Grid Cards for Branches */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        {branches.map((b) => {
          const isSelected = b.id === selectedBranchId;
          const isHighReadiness = b.readinessPercentage >= 90;

          return (
            <button
              key={b.id}
              onClick={() => setSelectedBranchId(b.id)}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2.5 ${
                isSelected
                  ? 'bg-slate-900 text-white border-slate-900 shadow-md scale-[1.02]'
                  : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-lg">{b.flag}</span>
                <span className={`text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-full ${
                  isHighReadiness
                    ? isSelected ? 'bg-emerald-500 text-slate-950' : 'bg-emerald-100 text-emerald-900'
                    : 'bg-amber-100 text-amber-900'
                }`}>
                  {b.readinessPercentage}% Listo
                </span>
              </div>

              <div>
                <h4 className="font-bold text-xs font-display">{b.locationName}</h4>
                <p className={`text-[11px] font-mono ${isSelected ? 'text-slate-400' : 'text-slate-500'}`}>
                  {b.headcount} empleados
                </p>
              </div>

              {/* Readiness Progress Bar */}
              <div className="w-full bg-slate-200/40 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    isHighReadiness ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                  style={{ width: `${b.readinessPercentage}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Branch Regulatory Deep Dive */}
      <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-4 text-xs font-sans">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <span className="text-xl">{activeBranch.flag}</span>
            <div>
              <h4 className="font-black font-display text-slate-900 text-sm">
                Regulaciones Enforzadas — {activeBranch.locationName}
              </h4>
              <span className="text-[10px] font-mono text-slate-500">
                Data Residency Cloud Node: {activeBranch.dataResidencyRegion}
              </span>
            </div>
          </div>

          <span className="text-[10px] font-mono font-extrabold px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1.5 self-start sm:self-auto">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Auditoría Legal: APROBADA
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {activeBranch.enforcedRegulations.map((reg) => (
            <div
              key={reg.code}
              className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-xs space-y-1.5"
            >
              <div className="flex items-center justify-between font-mono">
                <span className="font-bold text-slate-900">{reg.code}</span>
                <span className={`text-[9px] font-extrabold px-2 py-0.2 rounded uppercase ${
                  reg.status === 'enforced' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {reg.status === 'enforced' ? 'Enforzado' : 'En Proceso'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 font-sans leading-snug">
                {reg.name}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
