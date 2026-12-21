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

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500';
const labelCls = 'block text-sm font-medium text-slate-300 mb-1';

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
    <div className="p-6 bg-slate-950 min-h-full text-white">
      <div className="flex items-center gap-3 mb-6">
        <h1 className="text-3xl font-bold text-white">ESG Unified Platform</h1>
        <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400 border border-emerald-800/40">
          Sector: ESG
        </span>
      </div>
      <p className="text-slate-400 mb-2">
        Mapeo cross-framework automático: GRI ↔ SASB ↔ ISSB ↔ CDP ↔ EU Taxonomy ↔ CSRD ↔ SFDR
      </p>
      <p className="text-sm text-slate-500 mb-6">
        Los reportes se generan con los datos enviados y no se conserva historial en esta vista.
      </p>

      {/* Frameworks selector */}
      <div className="mb-6">
        <label className={labelCls}>Seleccionar Framework</label>
        <select
          value={selectedFramework}
          onChange={(e) => setSelectedFramework(e.target.value)}
          className={inputCls}
        >
          {frameworks.map((fw) => (
            <option key={fw.id} value={fw.id}>
              {fw.name} - {fw.description}
            </option>
          ))}
        </select>
      </div>

      {/* Input form */}
      <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-6 mb-8">
        <h2 className="text-xl font-bold mb-4 text-white">Datos de Reporte</h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Organización</label>
            <select
              value={currentOrg?.id ?? ''}
              onChange={(event) => {
                const organization = orgs.find((org) => org.id === event.target.value);
                if (organization) setCurrentOrg(organization);
              }}
              disabled={orgLoading || orgs.length === 0}
              className={inputCls}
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
            <label className={labelCls}>Periodo Inicio</label>
            <input
              type="date"
              value={inputData.reporting_period_start}
              onChange={(e) =>
                setInputData({ ...inputData, reporting_period_start: e.target.value })
              }
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Periodo Fin</label>
            <input
              type="date"
              value={inputData.reporting_period_end}
              onChange={(e) => setInputData({ ...inputData, reporting_period_end: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Scope 1 Emisiones (tonnes)</label>
            <input
              type="number"
              value={inputData.scope1_emissions_tonnes}
              onChange={(e) =>
                setInputData({ ...inputData, scope1_emissions_tonnes: e.target.value })
              }
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Scope 2 Location-Based (tonnes)</label>
            <input
              type="number"
              value={inputData.scope2_location_based_tonnes}
              onChange={(e) =>
                setInputData({ ...inputData, scope2_location_based_tonnes: e.target.value })
              }
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Scope 2 Market-Based (tonnes)</label>
            <input
              type="number"
              value={inputData.scope2_market_based_tonnes}
              onChange={(e) =>
                setInputData({ ...inputData, scope2_market_based_tonnes: e.target.value })
              }
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Scope 3 Emisiones (tonnes)</label>
            <input
              type="number"
              value={inputData.scope3_emissions_tonnes}
              onChange={(e) =>
                setInputData({ ...inputData, scope3_emissions_tonnes: e.target.value })
              }
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Consumo Energía (kWh)</label>
            <input
              type="number"
              value={inputData.energy_consumption_kwh}
              onChange={(e) =>
                setInputData({ ...inputData, energy_consumption_kwh: e.target.value })
              }
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Energía Renovable (kWh)</label>
            <input
              type="number"
              value={inputData.renewable_energy_kwh}
              onChange={(e) => setInputData({ ...inputData, renewable_energy_kwh: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>
        <button
          onClick={handleIngest}
          disabled={loading || orgLoading || !currentOrg}
          className="mt-4 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 disabled:opacity-50"
        >
          {loading ? 'Procesando...' : 'Ingestar y Generar Reportes'}
        </button>
        {(orgError || error) && (
          <div className="mt-4 flex items-center gap-3">
            <p role="alert" className="text-red-400">
              {orgError ?? error}
            </p>
            {!orgError && error && (
              <button
                onClick={() => void fetchFrameworks()}
                className="text-xs px-3 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800"
              >
                Reintentar
              </button>
            )}
          </div>
        )}
        {!orgLoading && !orgError && orgs.length === 0 && (
          <p className="mt-4 text-slate-500">No hay organizaciones disponibles para reportar.</p>
        )}
      </div>

      {/* Output */}
      {output && (
        <div className="bg-[#151B2E] rounded-lg border border-white/[0.08] p-6">
          <h2 className="text-xl font-bold mb-4 text-white">Reporte {selectedFramework}</h2>
          <div className="mb-4">
            <span className="font-medium">Compliance Score:</span>{' '}
            <span
              className={`font-bold ${output.is_auditable !== false && output.compliance_score !== null && output.compliance_score >= 80 ? 'text-emerald-400' : 'text-red-400'}`}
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
                  <li key={i} className="text-red-400">
                    {gap}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <h3 className="font-bold mb-2 text-white">Disclosures</h3>
            <pre className="bg-slate-900 border border-slate-800 p-4 rounded-lg overflow-auto text-sm text-slate-300">
              {JSON.stringify(output.disclosures, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
