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

import { useState } from 'react';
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
  compliance_score: number;
  effective_date: string;
  expiry_date?: string;
}

export default function FamilyAgreementsSystem({ familyId }: { familyId?: string }) {
  const [agreements, setAgreements] = useState<FamilyAgreement[]>([]);
  const [showNewAgreement, setShowNewAgreement] = useState(false);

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

  // Mock data
  useState(() => {
    setAgreements([
      {
        id: 'agreement-1',
        title: 'Contrato de Tiempo de Pantalla - Mateo',
        description: 'Acuerdo semanal sobre límites de tiempo de pantalla',
        agreement_type: 'screen_time_contract',
        participant_child_ids: ['child-1'],
        terms: {
          rules: [
            { text: 'Máximo 2 horas diarios entre semana' },
            { text: 'Sin pantallas durante comidas' },
          ],
          rewards: [{ text: '30 min extra el fin de semana' }],
          consequences: [{ text: 'Reducir tiempo al día siguiente' }],
          duration_days: 7,
        },
        status: 'active',
        compliance_score: 85,
        effective_date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        expiry_date: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      },
    ]);
  });

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-teal-500 to-cyan-600 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Acuerdos Familiares
          </h3>
          <button
            onClick={() => setShowNewAgreement(true)}
            className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Nuevo Acuerdo
          </button>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {agreements.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <FileText className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <p>No hay acuerdos activos</p>
          </div>
        ) : (
          agreements.map((agreement) => (
            <AgreementCard
              key={agreement.id}
              agreement={agreement}
              agreementType={AGREEMENT_TYPES.find((t) => t.id === agreement.agreement_type)}
            />
          ))
        )}
      </div>
    </div>
  );
}

function AgreementCard({ agreement, agreementType }: any) {
  const Icon = agreementType?.icon || FileText;
  const color = agreementType?.color || 'gray';

  return (
    <div className="border rounded-xl p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg bg-${color}-100 flex items-center justify-center`}>
            <Icon className={`w-5 h-5 text-${color}-600`} />
          </div>
          <div>
            <h4 className="font-semibold text-gray-900">{agreement.title}</h4>
            <p className="text-xs text-gray-500">{agreementType?.label}</p>
          </div>
        </div>
        <span
          className={`text-xs px-2 py-0.5 rounded-full ${
            agreement.status === 'active'
              ? 'bg-green-100 text-green-700'
              : agreement.status === 'draft'
                ? 'bg-gray-100 text-gray-700'
                : 'bg-yellow-100 text-yellow-700'
          }`}
        >
          {agreement.status === 'active' ? 'Activo' : agreement.status}
        </span>
      </div>

      <p className="text-sm text-gray-600 mb-3">{agreement.description}</p>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="text-sm">
            <span className="text-gray-500">Cumplimiento:</span>
            <span className="font-semibold text-gray-900 ml-1">{agreement.compliance_score}%</span>
          </div>
          <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 transition-all"
              style={{ width: `${agreement.compliance_score}%` }}
            />
          </div>
        </div>
        <div className="flex gap-1">
          <button className="p-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200">
            <Edit className="w-4 h-4" />
          </button>
          <button className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
