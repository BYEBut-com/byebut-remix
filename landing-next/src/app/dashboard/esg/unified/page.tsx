'use client';

import { useState, useEffect, useRef } from 'react';
import { authenticatedFetch } from '@/lib/api';
import { useOrg } from '@/lib/OrgContext';

interface Framework {
  id: string;
  name: string;
  description: string;
}

interface FrameworkOutput {
  framework: string;
  disclosures: Record<string, unknown>;
  compliance_score: number | null;
  gaps: string[];
  is_auditable?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFramework(value: unknown): value is Framework {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.description === 'string'
  );
}

function isFrameworkOutput(value: unknown): value is FrameworkOutput {
  return (
    isRecord(value) &&
    typeof value.framework === 'string' &&
    isRecord(value.disclosures) &&
    Array.isArray(value.gaps) &&
    value.gaps.every((gap) => typeof gap === 'string') &&
    (value.compliance_score === null || typeof value.compliance_score === 'number') &&
    (value.is_auditable === undefined || typeof value.is_auditable === 'boolean')
  );
}

export default function ESGUnifiedPage() {
  const { currentOrg, orgs, setCurrentOrg, loading: orgLoading, error: orgError } = useOrg();
  const [frameworks, setFrameworks] = useState<Framework[]>([]);
  const [selectedFramework, setSelectedFramework] = useState<string>('GRI');
  const [inputData, setInputData] = useState({
    reporting_period_start: '',
    reporting_period_end: '',
    scope1_emissions_tonnes: '',
    scope2_location_based_tonnes: '',
    scope2_market_based_tonnes: '',
    scope3_emissions_tonnes: '',
    energy_consumption_kwh: '',
    renewable_energy_kwh: '',
  });
  const [outputs, setOutputs] = useState<Record<string, FrameworkOutput>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const output = outputs[selectedFramework] ?? null;
  const requestSequence = useRef(0);

  useEffect(() => {
    void fetchFrameworks();
  }, []);

  useEffect(() => {
    requestSequence.current += 1;
    setOutputs({});
    setError(null);
    setLoading(false);
  }, [currentOrg?.id]);

  const fetchFrameworks = async () => {
    try {
      const response = await authenticatedFetch('/api/v1/esg/unified/frameworks');
      const data: unknown = await response.json();
      if (!response.ok) {
        throw new Error(`No se pudieron cargar los frameworks (${response.status})`);
      }
      if (!isRecord(data) || !Array.isArray(data.frameworks)) {
        throw new Error('Respuesta inválida al cargar los frameworks ESG');
      }
      const availableFrameworks = data.frameworks.filter(isFramework);
      if (availableFrameworks.length === 0) {
        throw new Error('La respuesta ESG no contiene frameworks válidos');
      }
      setFrameworks(availableFrameworks);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudieron cargar los frameworks');
    }
  };

  const handleIngest = async () => {
    if (!currentOrg) {
      setError('Seleccioná una organización antes de generar reportes.');
      return;
    }

    setLoading(true);
    setError(null);
    const requestId = ++requestSequence.current;
    try {
      const payload = {
        ...inputData,
        organization_id: currentOrg.id,
        scope1_emissions_tonnes: inputData.scope1_emissions_tonnes
          ? Number(inputData.scope1_emissions_tonnes)
          : null,
        scope2_location_based_tonnes: inputData.scope2_location_based_tonnes
          ? Number(inputData.scope2_location_based_tonnes)
          : null,
        scope2_market_based_tonnes: inputData.scope2_market_based_tonnes
          ? Number(inputData.scope2_market_based_tonnes)
          : null,
        scope3_emissions_tonnes: inputData.scope3_emissions_tonnes
          ? Number(inputData.scope3_emissions_tonnes)
          : null,
        energy_consumption_kwh: inputData.energy_consumption_kwh
          ? Number(inputData.energy_consumption_kwh)
          : null,
        renewable_energy_kwh: inputData.renewable_energy_kwh
          ? Number(inputData.renewable_energy_kwh)
          : null,
        additional_metrics: {},
      };

      const response = await authenticatedFetch('/api/v1/esg/unified/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result: unknown = await response.json();
      if (!response.ok) {
        const message = isRecord(result) && typeof result.error === 'string' ? result.error : null;
        throw new Error(message ?? `No se pudieron generar los reportes (${response.status})`);
      }
      if (!isRecord(result) || !isRecord(result.outputs)) {
        throw new Error('La respuesta ESG no contiene resultados por framework');
      }
      const nextOutputs: Record<string, FrameworkOutput> = {};
      for (const [framework, value] of Object.entries(result.outputs)) {
        if (isFrameworkOutput(value)) {
          nextOutputs[framework] = value;
        }
      }
      if (Object.keys(nextOutputs).length === 0) {
        throw new Error('La respuesta ESG no contiene resultados válidos');
      }
      if (requestId === requestSequence.current) {
        setOutputs(nextOutputs);
      }
    } catch (error) {
      if (requestId === requestSequence.current) {
        setError(error instanceof Error ? error.message : 'Error al ingerir datos ESG');
      }
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
      }
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold mb-6">ESG Unified Platform</h1>
      <p className="text-gray-600 mb-8">
        Mapeo cross-framework automático: GRI ↔ SASB ↔ ISSB ↔ CDP ↔ EU Taxonomy ↔ CSRD ↔ SFDR
      </p>
      <p className="text-sm text-gray-600 mb-6">
        Los reportes se generan con los datos enviados y no se conserva historial en esta vista.
      </p>

      {/* Frameworks selector */}
      <div className="mb-6">
        <label className="block text-sm font-medium mb-2">Seleccionar Framework</label>
        <select
          value={selectedFramework}
          onChange={(e) => setSelectedFramework(e.target.value)}
          className="w-full p-2 border rounded"
        >
          {frameworks.map((fw) => (
            <option key={fw.id} value={fw.id}>
              {fw.name} - {fw.description}
            </option>
          ))}
        </select>
      </div>

      {/* Input form */}
      <div className="bg-white rounded-lg shadow p-6 mb-8">
        <h2 className="text-xl font-bold mb-4">Datos de Reporte</h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Organización</label>
            <select
              value={currentOrg?.id ?? ''}
              onChange={(event) => {
                const organization = orgs.find((org) => org.id === event.target.value);
                if (organization) setCurrentOrg(organization);
              }}
              disabled={orgLoading || orgs.length === 0}
              className="w-full p-2 border rounded"
            >
              <option value="">
                {orgLoading ? 'Cargando organizaciones...' : 'Seleccionar organización'}
              </option>
              {orgs.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Periodo Inicio</label>
            <input
              type="date"
              value={inputData.reporting_period_start}
              onChange={(e) =>
                setInputData({ ...inputData, reporting_period_start: e.target.value })
              }
              className="w-full p-2 border rounded"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Periodo Fin</label>
            <input
              type="date"
              value={inputData.reporting_period_end}
              onChange={(e) => setInputData({ ...inputData, reporting_period_end: e.target.value })}
              className="w-full p-2 border rounded"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Scope 1 Emisiones (tonnes)</label>
            <input
              type="number"
              value={inputData.scope1_emissions_tonnes}
              onChange={(e) =>
                setInputData({ ...inputData, scope1_emissions_tonnes: e.target.value })
              }
              className="w-full p-2 border rounded"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">
              Scope 2 Location-Based (tonnes)
            </label>
            <input
              type="number"
              value={inputData.scope2_location_based_tonnes}
              onChange={(e) =>
                setInputData({ ...inputData, scope2_location_based_tonnes: e.target.value })
              }
              className="w-full p-2 border rounded"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Scope 2 Market-Based (tonnes)</label>
            <input
              type="number"
              value={inputData.scope2_market_based_tonnes}
              onChange={(e) =>
                setInputData({ ...inputData, scope2_market_based_tonnes: e.target.value })
              }
              className="w-full p-2 border rounded"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Scope 3 Emisiones (tonnes)</label>
            <input
              type="number"
              value={inputData.scope3_emissions_tonnes}
              onChange={(e) =>
                setInputData({ ...inputData, scope3_emissions_tonnes: e.target.value })
              }
              className="w-full p-2 border rounded"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Consumo Energía (kWh)</label>
            <input
              type="number"
              value={inputData.energy_consumption_kwh}
              onChange={(e) =>
                setInputData({ ...inputData, energy_consumption_kwh: e.target.value })
              }
              className="w-full p-2 border rounded"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Energía Renovable (kWh)</label>
            <input
              type="number"
              value={inputData.renewable_energy_kwh}
              onChange={(e) => setInputData({ ...inputData, renewable_energy_kwh: e.target.value })}
              className="w-full p-2 border rounded"
            />
          </div>
        </div>
        <button
          onClick={handleIngest}
          disabled={loading || orgLoading || !currentOrg}
          className="mt-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? 'Procesando...' : 'Ingestar y Generar Reportes'}
        </button>
        {(orgError || error) && (
          <p role="alert" className="mt-4 text-red-600">
            {orgError ?? error}
          </p>
        )}
        {!orgLoading && !orgError && orgs.length === 0 && (
          <p className="mt-4 text-gray-600">No hay organizaciones disponibles para reportar.</p>
        )}
      </div>

      {/* Output */}
      {output && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-bold mb-4">Reporte {selectedFramework}</h2>
          <div className="mb-4">
            <span className="font-medium">Compliance Score:</span>{' '}
            <span
              className={`font-bold ${output.is_auditable !== false && output.compliance_score !== null && output.compliance_score >= 80 ? 'text-green-600' : 'text-red-600'}`}
            >
              {output.is_auditable !== false && output.compliance_score !== null
                ? `${output.compliance_score.toFixed(1)}%`
                : 'N/A (no auditado)'}
            </span>
          </div>
          {output.gaps.length > 0 && (
            <div className="mb-4">
              <span className="font-medium">Gaps:</span>
              <ul className="list-disc list-inside ml-4 mt-2">
                {output.gaps.map((gap, i) => (
                  <li key={i} className="text-red-600">
                    {gap}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h3 className="font-bold mb-2">Disclosures</h3>
            <pre className="bg-gray-100 p-4 rounded overflow-auto text-sm">
              {JSON.stringify(output.disclosures, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
