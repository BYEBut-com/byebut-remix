/**
 * FamilyAgreementsSystem for Family Contracts and Agreements
 *
 * Family agreement system:
 * - Screen time contracts
 * - Behavior agreements
 * - Device usage policies
 * - Chore exchanges
 * - Compliance tracking
 */

import { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Clock,
  CheckCircle,
  AlertCircle,
  Plus,
  Edit,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface FamilyAgreement {
  id: string;
  title: string;
  description: string;
  agreement_type:
    'screen_time_contract' | 'behavior_agreement' | 'device_usage_policy' | 'chore_exchange';
  participant_child_ids: string[];
  terms: {
    rules: any[];
    rewards: any[];
    consequences: any[];
    duration_days: number;
  };
  status: 'draft' | 'proposed' | 'active' | 'paused' | 'completed' | 'cancelled';
  compliance_score?: number;
  effective_date: string;
  expiry_date?: string;
}

export default function FamilyAgreementsSystem({ familyId }: { familyId?: string }) {
  const [agreements, setAgreements] = useState<FamilyAgreement[]>([]);
  const [showNewAgreement, setShowNewAgreement] = useState(false);

  // Tailwind no compila clases dinámicas — mapa estático de acentos.
  const AGREEMENT_COLORS: Record<string, { icon: string; badge: string }> = {
    blue: { icon: 'bg-blue-500/15 text-blue-300', badge: 'text-blue-300' },
    green: { icon: 'bg-emerald-500/15 text-emerald-300', badge: 'text-emerald-300' },
    purple: { icon: 'bg-purple-500/15 text-purple-300', badge: 'text-purple-300' },
    orange: { icon: 'bg-amber-500/15 text-amber-300', badge: 'text-amber-300' },
    gray: { icon: 'bg-white/[0.08] text-slate-300', badge: 'text-slate-300' },
  };

  const AGREEMENT_TYPES = [
    {
      id: 'screen_time_contract',
      label: 'Contrato de Tiempo de Pantalla',
      icon: Clock,
      color: 'blue',
    },
    {
      id: 'behavior_agreement',
      label: 'Acuerdo de Comportamiento',
      icon: CheckCircle,
      color: 'green',
    },
    {
      id: 'device_usage_policy',
      label: 'Política de Uso de Dispositivos',
      icon: FileText,
      color: 'purple',
    },
    { id: 'chore_exchange', label: 'Intercambio de Tareas', icon: TrendingUp, color: 'orange' },
  ];

  const fetchAgreements = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/family-agreements');
      if (res.ok) {
        const data = await res.json();
        setAgreements(Array.isArray(data?.agreements) ? data.agreements : []);
      } else {
        setAgreements([]);
      }
    } catch {
      setAgreements([]);
    }
  }, []);

  useEffect(() => {
    fetchAgreements();
  }, [fetchAgreements]);

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden">
      <div className="bg-gradient-to-r from-teal-600 to-cyan-700 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Acuerdos Familiares
          </h3>
          <button
            disabled
            title="Próximamente"
            className="bg-white/20 rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2 opacity-60 cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            Nuevo Acuerdo
          </button>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {agreements.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <FileText className="w-12 h-12 mx-auto mb-3 text-slate-600" />
            <p>No hay acuerdos activos</p>
          </div>
        ) : (
          agreements.map((agreement) => (
            <AgreementCard
              key={agreement.id}
              agreement={agreement}
              agreementType={AGREEMENT_TYPES.find((t) => t.id === agreement.agreement_type)}
              colors={AGREEMENT_COLORS[agreement.agreement_type] ?? AGREEMENT_COLORS.gray}
            />
          ))
        )}
      </div>
    </div>
  );
}

function AgreementCard({ agreement, agreementType, colors }: any) {
  const Icon = agreementType?.icon || FileText;
  const c = colors ?? AGREEMENT_COLORS_FALLBACK;

  return (
    <div className="border border-white/[0.08] rounded-xl p-4 bg-white/[0.02] hover:bg-white/[0.04] transition-colors">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg ${c.icon} flex items-center justify-center`}>
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-semibold text-white">{agreement.title}</h4>
            <p className={`text-xs ${c.badge}`}>{agreementType?.label}</p>
          </div>
        </div>
        <span
          className={`text-xs px-2 py-0.5 rounded-full ${
            agreement.status === 'active'
              ? 'bg-emerald-500/15 text-emerald-300'
              : agreement.status === 'draft'
                ? 'bg-white/[0.08] text-slate-300'
                : 'bg-amber-500/15 text-amber-300'
          }`}
        >
          {agreement.status === 'active' ? 'Activo' : agreement.status}
        </span>
      </div>

      <p className="text-sm text-slate-400 mb-3">{agreement.description}</p>

      <div className="flex items-center justify-between">
        {typeof agreement.compliance_score === 'number' ? (
          <div className="flex items-center gap-2">
            <div className="text-sm">
              <span className="text-slate-500">Cumplimiento:</span>
              <span className="font-semibold text-white ml-1">
                {agreement.compliance_score}%
              </span>
            </div>
            <div className="w-24 h-2 bg-white/[0.08] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${agreement.compliance_score}%` }}
              />
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-500">Sin datos de cumplimiento</span>
        )}
        <div className="flex gap-1">
          <button
            disabled
            title="Próximamente"
            className="p-2 bg-blue-500/15 text-blue-300 rounded-lg opacity-50 cursor-not-allowed"
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            disabled
            title="Próximamente"
            className="p-2 bg-red-500/15 text-red-300 rounded-lg opacity-50 cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

const AGREEMENT_COLORS_FALLBACK = {
  icon: 'bg-white/[0.08] text-slate-300',
  badge: 'text-slate-300',
};
