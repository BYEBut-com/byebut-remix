// ORPHAN: este componente no está montado en ninguna ruta viva (solo se exporta
// desde components/dashboard/index.ts y stories). Se deja con estado vacío
// honesto hasta que exista una ruta que lo consuma y un backend SIS real.

/**
 * SISIntegration for Student Information Systems
 *
 * SIS integration features:
 * - Connect to PowerSchool, Infinite Campus, Skyward, etc.
 - Sync students, classes, grades, attendance
 - Field mapping and configuration
 - Automated sync scheduling
 */

import { useState } from 'react';
import { Database, RefreshCw, Settings, CheckCircle, AlertCircle, Plus } from 'lucide-react';

interface SISIntegration {
  id: string;
  sis_type: 'powerschool' | 'infinite_campus' | 'skyward' | 'aeries';
  sis_version: string;
  api_url: string;
  sync_status: 'pending' | 'active' | 'error' | 'disabled';
  last_sync_at: string;
  total_records_synced: number;
  sync_config: any;
}

export default function SISIntegration({ organizationId }: { organizationId?: string }) {
  // Sin backend SIS real: la lista queda vacía (estado honesto, sin datos inventados).
  const [integrations, setIntegrations] = useState<SISIntegration[]>([]);
  const [showNewIntegration, setShowNewIntegration] = useState(false);

  const SIS_TYPES = [
    { id: 'powerschool', label: 'PowerSchool', icon: Database, color: 'blue' },
    { id: 'infinite_campus', label: 'Infinite Campus', icon: Database, color: 'green' },
    { id: 'skyward', label: 'Skyward', icon: Database, color: 'purple' },
    { id: 'aeries', label: 'Aeries', icon: Database, color: 'orange' },
  ];

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-cyan-500 to-blue-600 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Database className="w-5 h-5" />
            Integración SIS
          </h3>
          <button
            disabled
            title="Próximamente"
            className="bg-white/20 rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2 opacity-60 cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            Nueva Integración
          </button>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {integrations.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <Database className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <p>No hay integraciones SIS configuradas</p>
          </div>
        ) : (
          integrations.map((integration) => (
            <IntegrationCard
              key={integration.id}
              integration={integration}
              sisType={SIS_TYPES.find((t) => t.id === integration.sis_type)}
            />
          ))
        )}
      </div>
    </div>
  );
}

function IntegrationCard({ integration, sisType }: any) {
  const Icon = sisType?.icon || Database;
  const color = sisType?.color || 'gray';

  return (
    <div className="border rounded-xl p-4">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg bg-${color}-100 flex items-center justify-center`}>
            <Icon className={`w-5 h-5 text-${color}-600`} />
          </div>
          <div>
            <h4 className="font-semibold text-gray-900">{sisType?.label}</h4>
            <p className="text-xs text-gray-500">{integration.api_url}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs px-2 py-0.5 rounded-full ${
              integration.sync_status === 'active'
                ? 'bg-green-100 text-green-700'
                : integration.sync_status === 'error'
                  ? 'bg-red-100 text-red-700'
                  : 'bg-yellow-100 text-yellow-700'
            }`}
          >
            {integration.sync_status === 'active'
              ? 'Activo'
              : integration.sync_status === 'error'
                ? 'Error'
                : 'Pendiente'}
          </span>
          <button className="p-2 hover:bg-gray-100 rounded-lg">
            <Settings className="w-4 h-4 text-gray-600" />
          </button>
        </div>
      </div>
      <div className="flex items-center justify-between text-sm text-gray-600 mb-3">
        <span>Registros sincronizados: {integration.total_records_synced}</span>
        <span>Última sync: {new Date(integration.last_sync_at).toLocaleDateString('es-ES')}</span>
      </div>
      <div className="py-2 bg-gray-100 rounded-lg text-sm font-medium text-gray-400 text-center">
        Sincronización no disponible
      </div>
    </div>
  );
}
