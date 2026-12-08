'use client';

import React, { useState, useCallback } from 'react';
import type {
  AnalyzeMolecularRequest,
  SimulatePhysicsRequest,
  CodeToEnergyRequest,
  BatchSimulateRequest,
  ExportEsgRequest,
  EnergyDiscovery,
  ApiResponse,
  AnalysisResult,
  CodeEnergyResult,
  BatchSimulateResponse,
  ListDiscoveriesResponse,
  ExportEsgResponse,
} from './types';

type TabType = 'molecular' | 'simulation' | 'code' | 'discover' | 'esg';

interface MetricCard {
  label: string;
  value: number;
  max?: number;
  unit?: string;
  color: string;
}

function MetricBar({ label, value, max = 100, unit = '', color }: MetricCard) {
  const percentage = Math.min((value / max) * 100, 100);
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="text-slate-300 font-mono">
          {value.toFixed(2)} {unit}
        </span>
      </div>
      <div className="h-2 bg-slate-800 rounded overflow-hidden">
        <div
          className={`h-full ${color} transition-all duration-300`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

export default function EnergyDiscoveryLabPanel() {
  const [activeTab, setActiveTab] = useState<TabType>('molecular');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Molecular state
  const [molecularData, setMolecularData] = useState({
    name: '',
    formula: '',
    atoms: 10,
    energy_level: 5.5,
  });
  const [molecularResult, setMolecularResult] = useState<AnalysisResult | null>(null);

  // Simulation state
  const [simulationData, setSimulationData] = useState({
    temperature: 300,
    pressure: 1,
    iterations: 100,
    material_count: 3,
  });
  const [simulationResult, setSimulationResult] = useState<AnalysisResult | null>(null);

  // Code state
  const [codeInput, setCodeInput] = useState('');
  const [codeResult, setCodeResult] = useState<CodeEnergyResult | null>(null);

  // Discovery state
  const [discoveries, setDiscoveries] = useState<EnergyDiscovery[]>([]);
  const [selectedDiscoveryIds, setSelectedDiscoveryIds] = useState<Set<string>>(new Set());

  // ESG state
  const [esgFormat, setEsgFormat] = useState<'json' | 'certificate' | 'merkle'>('certificate');
  const [esgResult, setEsgResult] = useState<ExportEsgResponse | null>(null);

  // Llamadas relativas: pasan por el proxy de Next (/api/v1/* → Express) y
  // así la cookie de sesión llega al backend. Un fetch directo a :3102 no
  // enviaría la cookie (otro origen/puerto) y los endpoints darían 401.
  const apiBase = '';

  const handleAnalyzeMolecular = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/api/v1/energy/analyze-molecular`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(molecularData),
        credentials: 'include',
      });
      const data: ApiResponse<AnalysisResult> = await res.json();
      if (!data.success) throw new Error(data.error || 'Analysis failed');
      setMolecularResult(data.data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [molecularData, apiBase]);

  const handleSimulatePhysics = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/api/v1/energy/simulate-physics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(simulationData),
        credentials: 'include',
      });
      const data: ApiResponse<AnalysisResult> = await res.json();
      if (!data.success) throw new Error(data.error || 'Simulation failed');
      setSimulationResult(data.data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [simulationData, apiBase]);

  const handleCodeToEnergy = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/api/v1/energy/code-to-energy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeInput }),
        credentials: 'include',
      });
      const data: ApiResponse<CodeEnergyResult> = await res.json();
      if (!data.success) throw new Error(data.error || 'Code analysis failed');
      setCodeResult(data.data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [codeInput, apiBase]);

  const handleDiscover = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/api/v1/energy/discoveries`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data: ApiResponse<ListDiscoveriesResponse> = await res.json();
      if (!data.success) throw new Error(data.error || 'Discovery failed');
      setDiscoveries(data.data?.discoveries || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [apiBase]);

  const handleExportEsg = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/api/v1/energy/export-esg`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discovery_ids: Array.from(selectedDiscoveryIds),
          format: esgFormat,
        }),
        credentials: 'include',
      });
      const data: ApiResponse<ExportEsgResponse> = await res.json();
      if (!data.success) throw new Error(data.error || 'ESG export failed');
      setEsgResult(data.data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [selectedDiscoveryIds, esgFormat, apiBase]);

  const toggleDiscoverySelection = (id: string) => {
    const newSet = new Set(selectedDiscoveryIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedDiscoveryIds(newSet);
  };

  return (
    <div className="flex flex-col h-full bg-[#0B0F19] text-white overflow-hidden">
      {/* Tab Bar */}
      <div className="flex border-b border-slate-700/50 px-2 gap-1 shrink-0 bg-slate-900/20">
        {[
          { id: 'molecular', label: '⚛️ Molecular' },
          { id: 'simulation', label: '🔬 Simulation' },
          { id: 'code', label: '💻 Code' },
          { id: 'discover', label: '🔍 Discover' },
          { id: 'esg', label: '🌿 ESG' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id as TabType);
              setError(null);
            }}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Error Display */}
      {error && (
        <div className="px-4 py-2 bg-red-900/20 border border-red-700/50 text-red-300 text-xs">
          Error: {error}
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {/* Molecular Tab */}
        {activeTab === 'molecular' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300" htmlFor="fld-material-name">
                Material Name
              </label>
              <input
                id="fld-material-name"
                type="text"
                value={molecularData.name}
                onChange={(e) => setMolecularData({ ...molecularData, name: e.target.value })}
                placeholder="e.g., Silicon Carbide"
                className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-white placeholder-slate-500"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300" htmlFor="fld-chemical-formula">
                Chemical Formula
              </label>
              <input
                id="fld-chemical-formula"
                type="text"
                value={molecularData.formula}
                onChange={(e) => setMolecularData({ ...molecularData, formula: e.target.value })}
                placeholder="e.g., SiC"
                className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-white placeholder-slate-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300" htmlFor="fld-atoms-count">
                  Atoms Count
                </label>
                <input
                  id="fld-atoms-count"
                  type="number"
                  value={molecularData.atoms}
                  onChange={(e) =>
                    setMolecularData({ ...molecularData, atoms: parseInt(e.target.value) || 0 })
                  }
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-white"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300" htmlFor="fld-energy-level-ev">
                  Energy Level (eV)
                </label>
                <input
                  id="fld-energy-level-ev"
                  type="number"
                  step="0.1"
                  value={molecularData.energy_level}
                  onChange={(e) =>
                    setMolecularData({
                      ...molecularData,
                      energy_level: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-white"
                />
              </div>
            </div>
            <button
              onClick={handleAnalyzeMolecular}
              disabled={isLoading}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-700 text-white text-xs font-medium py-2 rounded transition-colors"
            >
              {isLoading ? 'Analyzing...' : 'Analyze Molecular Structure'}
            </button>
            {molecularResult && (
              <div className="bg-slate-800/30 border border-emerald-600/30 rounded p-3 space-y-2">
                <div className="text-xs font-medium text-emerald-400">Analysis Results</div>
                <MetricBar
                  label="Total Energy"
                  value={molecularResult.total_energy}
                  max={1e-17}
                  unit="J"
                  color="bg-emerald-500"
                />
                <MetricBar
                  label="Stability"
                  value={molecularResult.stability * 100}
                  max={100}
                  unit="%"
                  color="bg-cyan-500"
                />
                <MetricBar
                  label="Quantum Effects"
                  value={molecularResult.quantum_effects * 100}
                  max={100}
                  unit="%"
                  color="bg-purple-500"
                />
                <MetricBar
                  label="Feasibility"
                  value={molecularResult.feasibility * 100}
                  max={100}
                  unit="%"
                  color="bg-blue-500"
                />
                <div className="text-[10px] text-slate-400 pt-2">
                  Analysis completed in {molecularResult.analysis_time_ms}ms
                </div>
              </div>
            )}
          </div>
        )}

        {/* Simulation Tab */}
        {activeTab === 'simulation' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300" htmlFor="fld-temperature-k">
                  Temperature (K)
                </label>
                <input
                  id="fld-temperature-k"
                  type="number"
                  value={simulationData.temperature}
                  onChange={(e) =>
                    setSimulationData({
                      ...simulationData,
                      temperature: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-white"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300" htmlFor="fld-pressure-atm">
                  Pressure (atm)
                </label>
                <input
                  id="fld-pressure-atm"
                  type="number"
                  step="0.1"
                  value={simulationData.pressure}
                  onChange={(e) =>
                    setSimulationData({
                      ...simulationData,
                      pressure: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300" htmlFor="fld-iterations">
                  Iterations
                </label>
                <input
                  id="fld-iterations"
                  type="number"
                  value={simulationData.iterations}
                  onChange={(e) =>
                    setSimulationData({
                      ...simulationData,
                      iterations: parseInt(e.target.value) || 1,
                    })
                  }
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-white"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300" htmlFor="fld-materials">
                  Materials
                </label>
                <input
                  id="fld-materials"
                  type="number"
                  value={simulationData.material_count}
                  onChange={(e) =>
                    setSimulationData({
                      ...simulationData,
                      material_count: parseInt(e.target.value) || 1,
                    })
                  }
                  className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-white"
                />
              </div>
            </div>
            <button
              onClick={handleSimulatePhysics}
              disabled={isLoading}
              className="w-full bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-700 text-white text-xs font-medium py-2 rounded transition-colors"
            >
              {isLoading ? 'Simulating...' : 'Run Physics Simulation'}
            </button>
            {simulationResult && (
              <div className="bg-slate-800/30 border border-cyan-600/30 rounded p-3 space-y-2">
                <div className="text-xs font-medium text-cyan-400">Simulation Results</div>
                <MetricBar
                  label="Total Energy"
                  value={simulationResult.total_energy}
                  max={1e-17}
                  unit="J"
                  color="bg-cyan-500"
                />
                <MetricBar
                  label="Stability"
                  value={simulationResult.stability * 100}
                  max={100}
                  unit="%"
                  color="bg-emerald-500"
                />
                <MetricBar
                  label="Quantum Effects"
                  value={simulationResult.quantum_effects * 100}
                  max={100}
                  unit="%"
                  color="bg-purple-500"
                />
                <MetricBar
                  label="Feasibility"
                  value={simulationResult.feasibility * 100}
                  max={100}
                  unit="%"
                  color="bg-blue-500"
                />
                <div className="text-[10px] text-slate-400 pt-2">
                  Simulation completed in {simulationResult.analysis_time_ms}ms
                </div>
              </div>
            )}
          </div>
        )}

        {/* Code Tab */}
        {activeTab === 'code' && (
          <div className="space-y-3 h-full flex flex-col">
            <div className="space-y-2 flex-1">
              <label className="text-xs font-medium text-slate-300" htmlFor="fld-enter-code">
                Enter Code
              </label>
              <textarea
                id="fld-enter-code"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Paste your code here to analyze energy patterns..."
                className="w-full flex-1 bg-slate-800/50 border border-slate-700/50 rounded px-2 py-2 text-xs text-white placeholder-slate-500 font-mono"
              />
            </div>
            <button
              onClick={handleCodeToEnergy}
              disabled={isLoading || !codeInput}
              className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-slate-700 text-white text-xs font-medium py-2 rounded transition-colors"
            >
              {isLoading ? 'Analyzing...' : 'Convert to Energy'}
            </button>
            {codeResult && (
              <div className="bg-slate-800/30 border border-purple-600/30 rounded p-3 space-y-2">
                <div className="text-xs font-medium text-purple-400">Code Analysis Results</div>
                <div className="text-xs text-slate-300">
                  <div>Total Energy: {codeResult.total_energy_joules.toFixed(2)} J</div>
                  <div>Efficiency: {(codeResult.conversion_efficiency * 100).toFixed(2)}%</div>
                  <div>Discoveries: {codeResult.discoveries.length}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Discover Tab */}
        {activeTab === 'discover' && (
          <div className="space-y-3">
            <button
              onClick={handleDiscover}
              disabled={isLoading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 text-white text-xs font-medium py-2 rounded transition-colors"
            >
              {isLoading ? 'Discovering...' : 'Auto Discover Energy Sources'}
            </button>
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {discoveries.map((discovery) => (
                <div
                  key={discovery.id}
                  className="bg-slate-800/30 border border-blue-600/30 rounded p-2 space-y-1"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedDiscoveryIds.has(discovery.id)}
                      onChange={() => toggleDiscoverySelection(discovery.id)}
                      className="w-3 h-3"
                    />
                    <div className="text-xs font-medium text-blue-400">{discovery.energy_type}</div>
                    <div className="text-[10px] text-slate-500 ml-auto">{discovery.id}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-400">
                    <div>Efficiency: {(discovery.efficiency * 100).toFixed(1)}%</div>
                    <div>Cost: ${discovery.cost_per_kwh.toFixed(2)}/kWh</div>
                    <div>Power Density: {discovery.power_density.toFixed(2)}</div>
                    <div>Confidence: {(discovery.confidence * 100).toFixed(1)}%</div>
                  </div>
                </div>
              ))}
            </div>
            {discoveries.length > 0 && selectedDiscoveryIds.size > 0 && (
              <button
                onClick={() => setActiveTab('esg')}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium py-2 rounded transition-colors"
              >
                Send {selectedDiscoveryIds.size} to ESG Export →
              </button>
            )}
          </div>
        )}

        {/* ESG Tab */}
        {activeTab === 'esg' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300" htmlFor="fld-export-format">
                Export Format
              </label>
              <select
                id="fld-export-format"
                value={esgFormat}
                onChange={(e) => setEsgFormat(e.target.value as any)}
                className="w-full bg-slate-800/50 border border-slate-700/50 rounded px-2 py-1 text-xs text-white"
              >
                <option value="json">JSON</option>
                <option value="certificate">Certificate</option>
                <option value="merkle">Merkle Root</option>
              </select>
            </div>
            <div className="text-[10px] text-slate-400 bg-slate-800/20 p-2 rounded">
              Selected: {selectedDiscoveryIds.size} discoveries
            </div>
            <button
              onClick={handleExportEsg}
              disabled={isLoading || selectedDiscoveryIds.size === 0}
              className="w-full bg-green-600 hover:bg-green-700 disabled:bg-slate-700 text-white text-xs font-medium py-2 rounded transition-colors"
            >
              {isLoading ? 'Exporting...' : 'Export to ESG Certificate'}
            </button>
            {esgResult && (
              <div className="bg-slate-800/30 border-2 border-green-600/50 rounded p-3 space-y-2">
                <div className="text-xs font-medium text-green-400">
                  ✓ ESG Certificate Generated
                </div>
                <div className="space-y-1 text-[10px] text-slate-300">
                  <div>
                    <span className="text-slate-400">Certificate ID:</span>{' '}
                    <span className="font-mono">{esgResult.certificate.certificate_id}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Carbon Offset:</span>{' '}
                    <span className="font-mono">
                      {esgResult.certificate.total_carbon_offset_kg.toFixed(2)} kg
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Merkle Root:</span>{' '}
                    <span className="font-mono text-[9px] break-all">
                      {esgResult.merkle_root.substring(0, 32)}...
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Issued:</span>{' '}
                    <span className="font-mono">
                      {new Date(esgResult.certificate.issued_at).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
