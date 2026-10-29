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
  const [integrations, setIntegrations] = useState<SISIntegration[]>([]);
  const [showNewIntegration, setShowNewIntegration] = useState(false);

  const SIS_TYPES = [
    { id: 'powerschool', label: 'PowerSchool', icon: Database, color: 'blue' },
    { id: 'infinite_campus', label: 'Infinite Campus', icon: Database, color: 'green' },
    { id: 'skyward', label: 'Skyward', icon: Database, color: 'purple' },
    { id: 'aeries', label: 'Aeries', icon: Database, color: 'orange' },
  ];

  // Mock data
  useState(() => {
    setIntegrations([
      {
        id: 'sis-1',
        sis_type: 'powerschool',
        sis_version: '22.4',
        api_url: 'https://powerschool.san-jose.edu',
        sync_status: 'active',
        last_sync_at: new Date(Date.now() - 3600000).toISOString(),
        total_records_synced: 1523,
        sync_config: { auto_sync: true, sync_frequency_hours: 24 },
      },
    ]);
  });

  const handleSync = (integrationId: string) => {
    setIntegrations((ints) =>
      ints.map((i) => (i.id === integrationId ? { ...i, sync_status: 'pending' as const } : i))
    );
    setTimeout(() => {
      setIntegrations((ints) =>
        ints.map((i) =>
          i.id === integrationId
            ? { ...i, sync_status: 'active' as const, last_sync_at: new Date().toISOString() }
            : i
        )
      );
    }, 2000);
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-cyan-500 to-blue-600 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Database className="w-5 h-5" />
            Integración SIS
          </h3>
          <button
            onClick={() => setShowNewIntegration(true)}
            className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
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
              onSync={() => handleSync(integration.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}

function IntegrationCard({ integration, sisType, onSync }: any) {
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
      <button
        onClick={onSync}
        disabled={integration.sync_status === 'pending'}
        className="w-full py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
      >
        <RefreshCw
          className={`w-4 h-4 ${integration.sync_status === 'pending' ? 'animate-spin' : ''}`}
        />
        {integration.sync_status === 'pending' ? 'Sincronizando...' : 'Sincronizar Ahora'}
      </button>
    </div>
  );
}
