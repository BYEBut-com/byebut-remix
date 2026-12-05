'use client';

import { useState, useEffect } from 'react';
import { authenticatedFetch } from '@/lib/api';

interface Framework {
  id: string;
  name: string;
  description: string;
}

interface FrameworkOutput {
  framework: string;
  disclosures: Record<string, any>;
  compliance_score: number | null;
  gaps: string[];
}

export default function ESGUnifiedPage() {
  const [frameworks, setFrameworks] = useState<Framework[]>([]);
  const [selectedFramework, setSelectedFramework] = useState<string>('GRI');
  const [inputData, setInputData] = useState({
    organization_id: '',
    reporting_period_start: '',
    reporting_period_end: '',
    scope1_emissions_tonnes: '',
    scope2_location_based_tonnes: '',
    scope2_market_based_tonnes: '',
    scope3_emissions_tonnes: '',
    energy_consumption_kwh: '',
    renewable_energy_kwh: '',
  });
  const [output, setOutput] = useState<FrameworkOutput | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Cargar frameworks disponibles
    fetchFrameworks();
  }, []);

  const fetchFrameworks = async () => {
    try {
      const response = await authenticatedFetch('/api/v1/esg/unified/frameworks');
      const data = await response.json();
      setFrameworks(data.frameworks);
    } catch (error) {
      console.error('Failed to fetch frameworks:', error);
    }
  };

  const handleIngest = async () => {
    setLoading(true);
    try {
      const payload = {
        ...inputData,
        scope1_emissions_tonnes: inputData.scope1_emissions_tonnes
          ? parseFloat(inputData.scope1_emissions_tonnes)
          : null,
        scope2_location_based_tonnes: inputData.scope2_location_based_tonnes
          ? parseFloat(inputData.scope2_location_based_tonnes)
          : null,
        scope2_market_based_tonnes: inputData.scope2_market_based_tonnes
          ? parseFloat(inputData.scope2_market_based_tonnes)
          : null,
        scope3_emissions_tonnes: inputData.scope3_emissions_tonnes
          ? parseFloat(inputData.scope3_emissions_tonnes)
          : null,
        energy_consumption_kwh: inputData.energy_consumption_kwh
          ? parseFloat(inputData.energy_consumption_kwh)
          : null,
        renewable_energy_kwh: inputData.renewable_energy_kwh
          ? parseFloat(inputData.renewable_energy_kwh)
          : null,
      };

      const response = await authenticatedFetch('/api/v1/esg/unified/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      // Mostrar output del framework seleccionado
      handleGetReport(selectedFramework);
    } catch (error) {
      console.error('Failed to ingest data:', error);
      alert('Error al ingerir datos ESG');
    } finally {
      setLoading(false);
    }
  };

  const handleGetReport = async (framework: string) => {
    setLoading(true);
    try {
      const response = await authenticatedFetch(
        `/api/v1/esg/unified/report/${framework}?organization_id=${inputData.organization_id}`
      );
      const data = await response.json();
      setOutput(data);
    } catch (error) {
      console.error('Failed to get report:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold mb-6">ESG Unified Platform</h1>
      <p className="text-gray-600 mb-8">
        Mapeo cross-framework automático: GRI ↔ SASB ↔ ISSB ↔ CDP ↔ EU Taxonomy ↔ CSRD ↔ SFDR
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
            <label className="block text-sm font-medium mb-1">Organization ID</label>
            <input
              type="text"
              value={inputData.organization_id}
              onChange={(e) => setInputData({ ...inputData, organization_id: e.target.value })}
              className="w-full p-2 border rounded"
            />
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
          disabled={loading}
          className="mt-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? 'Procesando...' : 'Ingestar y Generar Reportes'}
        </button>
      </div>

      {/* Output */}
      {output && (
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-bold mb-4">Reporte {selectedFramework}</h2>
          <div className="mb-4">
            <span className="font-medium">Compliance Score:</span>{' '}
            <span
              className={`font-bold ${output.compliance_score !== null && output.compliance_score >= 80 ? 'text-green-600' : 'text-red-600'}`}
            >
              {output.compliance_score !== null ? `${output.compliance_score.toFixed(1)}%` : 'N/A'}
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
