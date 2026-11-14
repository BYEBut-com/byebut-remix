'use client';

import { useState } from 'react';
import type {
  QuantumSwarmPanelState,
  QuantumSwarmTab,
  SwarmDiscoverResponse,
  SharkScanResponse,
  MultiverseForkResponse,
  MultiverseCollapseResponse,
  MitochondrialHealthResponse,
  RealityBranch,
  ImmuneResponse,
  DebtSeverity,
} from './types';

// Llamadas relativas: /api/v1/* pasa por el proxy de Next hacia Express y
// así la cookie byebut_session llega al backend (requireAuth). Un fetch
// directo a NEXT_PUBLIC_API_URL (:3002) sería otro origen y daría 401.
const API_BASE = '';

export default function QuantumSwarmPanel() {
  const [state, setState] = useState<QuantumSwarmPanelState>({
    activeTab: 'discovery',
    isLoading: false,
    error: null,
    discoverResult: null,
    scanResult: null,
    forkedBranches: [],
    selectedBranchIds: [],
    collapseResult: null,
    healthResult: null,
  });

  const [codebaseRoot, setCodebaseRoot] = useState('.');
  const [targetPath, setTargetPath] = useState('.');
  const [branchName, setBranchName] = useState('');

  const handleDiscover = async () => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch(`${API_BASE}/api/v1/quantum/swarm/discover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codebase_root: codebaseRoot }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: SwarmDiscoverResponse = await res.json();
      setState((s) => ({ ...s, isLoading: false, discoverResult: data }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleScan = async () => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch(`${API_BASE}/api/v1/quantum/shark/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_path: targetPath, file_extensions: [] }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: SharkScanResponse = await res.json();
      setState((s) => ({ ...s, isLoading: false, scanResult: data }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleFork = async () => {
    if (!branchName.trim()) {
      setState((s) => ({ ...s, error: 'Branch name required' }));
      return;
    }
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch(`${API_BASE}/api/v1/quantum/multiverse/fork`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parent_id: 'prime-c137',
          branch_name: branchName,
          resonance_features: [0.5, 0.5, 0.5],
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: MultiverseForkResponse = await res.json();
      setState((s) => ({
        ...s,
        isLoading: false,
        forkedBranches: [...s.forkedBranches, data.branch],
      }));
      setBranchName('');
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleCollapse = async () => {
    if (state.selectedBranchIds.length === 0) {
      setState((s) => ({ ...s, error: 'Select at least one branch' }));
      return;
    }
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch(`${API_BASE}/api/v1/quantum/multiverse/collapse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidate_branch_ids: state.selectedBranchIds }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: MultiverseCollapseResponse = await res.json();
      setState((s) => ({ ...s, isLoading: false, collapseResult: data }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleHealthCheck = async () => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch(`${API_BASE}/api/v1/quantum/mitochondrial/health`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: MitochondrialHealthResponse = await res.json();
      setState((s) => ({ ...s, isLoading: false, healthResult: data }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const toggleBranchSelection = (branchId: string) => {
    setState((s) => ({
      ...s,
      selectedBranchIds: s.selectedBranchIds.includes(branchId)
        ? s.selectedBranchIds.filter((id) => id !== branchId)
        : [...s.selectedBranchIds, branchId],
    }));
  };

  const tabs: Array<{ id: QuantumSwarmTab; label: string; icon: string }> = [
    { id: 'discovery', label: 'Discovery', icon: '🐝' },
    { id: 'immunization', label: 'Immunization', icon: '🦈' },
    { id: 'multiverse', label: 'Multiverse', icon: '🌌' },
    { id: 'collapse', label: 'Collapse', icon: '⚡' },
    { id: 'health', label: 'Health', icon: '🔋' },
  ];

  const getSeverityColor = (severity: DebtSeverity): string => {
    switch (severity) {
      case 'critical':
        return 'bg-red-500/20 text-red-400 border-red-500/50';
      case 'error':
        return 'bg-orange-500/20 text-orange-400 border-orange-500/50';
      case 'warning':
        return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50';
      case 'info':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/50';
    }
  };

  const getHealthColor = (status: string): string => {
    switch (status) {
      case 'optimal':
        return 'text-green-400';
      case 'healthy':
        return 'text-blue-400';
      case 'degraded':
        return 'text-yellow-400';
      case 'critical':
        return 'text-red-400';
      default:
        return 'text-gray-400';
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0B0F19] text-slate-300 font-mono text-xs">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-700/50">
        <h2 className="text-sm font-semibold text-slate-200">🌀 Quantum Swarm Copilot</h2>
        <div className="text-[10px] text-slate-500">Bio-Inspired Multi-Agent System</div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-700/50">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setState((s) => ({ ...s, activeTab: tab.id }))}
            className={`px-4 py-2 transition-colors ${
              state.activeTab === tab.id
                ? 'bg-slate-800/50 text-slate-200 border-b-2 border-blue-500'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
            }`}
            aria-label={`Switch to ${tab.label} tab`}
          >
            <span className="mr-1">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Error Banner */}
      {state.error && (
        <div className="mx-4 mt-2 p-2 bg-red-500/10 border border-red-500/30 rounded text-red-400 text-[11px]">
          ❌ {state.error}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {state.activeTab === 'discovery' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={codebaseRoot}
                onChange={(e) => setCodebaseRoot(e.target.value)}
                placeholder="Codebase root path"
                className="flex-1 px-3 py-1.5 bg-slate-800/50 border border-slate-700/50 rounded focus:outline-none focus:border-blue-500"
                aria-label="Codebase root path"
              />
              <button
                onClick={handleDiscover}
                disabled={state.isLoading}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 disabled:cursor-not-allowed rounded transition-colors"
                aria-label="Launch swarm discovery"
              >
                {state.isLoading ? 'Swarming...' : '🐝 Launch Swarm'}
              </button>
            </div>

            {state.discoverResult && (
              <div className="space-y-2">
                <div className="p-3 bg-slate-800/50 border border-slate-700/50 rounded">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm text-slate-200 font-semibold">
                      Winner: {state.discoverResult.consensus_result.winner.label}
                    </div>
                    <div className="text-[10px] text-green-400">
                      {(state.discoverResult.consensus_result.confidence * 100).toFixed(1)}%
                      confidence
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Domain: {state.discoverResult.consensus_result.winner.domain} • Votes:{' '}
                    {state.discoverResult.consensus_result.winner_votes}/
                    {state.discoverResult.consensus_result.total_votes} •{' '}
                    {state.discoverResult.execution_time_ms}ms
                  </div>
                  {state.discoverResult.consensus_result.winner.evidence.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="text-[10px] text-slate-500">Evidence:</div>
                      {state.discoverResult.consensus_result.winner.evidence.map((ev, i) => (
                        <div key={i} className="text-[10px] text-slate-400 pl-2">
                          • {ev.description} ({ev.confidence}%)
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {state.discoverResult.consensus_result.candidates.length > 0 && (
                  <div>
                    <div className="text-[11px] text-slate-500 mb-1">Other Candidates:</div>
                    <div className="space-y-1">
                      {state.discoverResult.consensus_result.candidates
                        .slice(1, 5)
                        .map((cand, i) => (
                          <div
                            key={i}
                            className="p-2 bg-slate-800/30 border border-slate-700/30 rounded text-[10px]"
                          >
                            <span className="text-slate-300">{cand.label}</span>
                            <span className="text-slate-500 ml-2">
                              ({cand.vote_count} votes, {(cand.avg_quality * 100).toFixed(0)}%
                              quality)
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {state.activeTab === 'immunization' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={targetPath}
                onChange={(e) => setTargetPath(e.target.value)}
                placeholder="Target directory path"
                className="flex-1 px-3 py-1.5 bg-slate-800/50 border border-slate-700/50 rounded focus:outline-none focus:border-blue-500"
                aria-label="Target directory path"
              />
              <button
                onClick={handleScan}
                disabled={state.isLoading}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 disabled:cursor-not-allowed rounded transition-colors"
                aria-label="Activate shark antibodies"
              >
                {state.isLoading ? 'Scanning...' : '🦈 Activate Antibodies'}
              </button>
            </div>

            {state.scanResult && (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-2">
                  {(['critical', 'error', 'warning', 'info'] as const).map((sev) => (
                    <div key={sev} className={`p-2 rounded border ${getSeverityColor(sev)}`}>
                      <div className="text-[10px] uppercase">{sev}</div>
                      <div className="text-lg font-bold">
                        {state.scanResult!.scan_report.by_severity[sev]}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-2 bg-slate-800/30 border border-slate-700/30 rounded text-[10px]">
                  <div>Files: {state.scanResult.scan_report.files_scanned}</div>
                  <div>Lines: {state.scanResult.scan_report.lines_scanned}</div>
                  <div>Energy Cost: {state.scanResult.scan_report.total_energy_cost}</div>
                  <div>Duration: {state.scanResult.scan_report.duration_ms}ms</div>
                </div>

                <div className="space-y-1 max-h-96 overflow-y-auto">
                  {state.scanResult.scan_report.responses.slice(0, 50).map((resp, i) => (
                    <div
                      key={i}
                      className={`p-2 rounded border ${getSeverityColor(resp.severity)}`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold">{resp.antibody_name}</span>
                        <span className="text-[9px]">Line {resp.line_number}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{resp.file_path}</div>
                      <div className="text-[10px] mt-1 font-mono bg-black/20 p-1 rounded">
                        {resp.matched_content}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {state.activeTab === 'multiverse' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Branch name"
                className="flex-1 px-3 py-1.5 bg-slate-800/50 border border-slate-700/50 rounded focus:outline-none focus:border-blue-500"
                aria-label="Branch name"
              />
              <button
                onClick={handleFork}
                disabled={state.isLoading}
                className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-700 disabled:cursor-not-allowed rounded transition-colors"
                aria-label="Fork reality"
              >
                {state.isLoading ? 'Forking...' : '🌌 Fork Reality'}
              </button>
            </div>

            {state.forkedBranches.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] text-slate-500">Forked Branches:</div>
                {state.forkedBranches.map((branch) => (
                  <div
                    key={branch.branch_id}
                    className="p-3 bg-slate-800/50 border border-slate-700/50 rounded"
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <input
                        type="checkbox"
                        checked={state.selectedBranchIds.includes(branch.branch_id)}
                        onChange={() => toggleBranchSelection(branch.branch_id)}
                        className="w-4 h-4"
                        aria-label={`Select branch ${branch.branch_id}`}
                      />
                      <div className="text-[11px] text-slate-300 font-semibold truncate flex-1">
                        {branch.branch_id}
                      </div>
                    </div>
                    <div className="space-y-1 text-[10px]">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Stability:</span>
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-green-500"
                              style={{ width: `${branch.stability_index * 100}%` }}
                            />
                          </div>
                          <span className="text-green-400">
                            {(branch.stability_index * 100).toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-400">Entropy:</span>{' '}
                        <span className="text-orange-400">{branch.entropy_score.toFixed(4)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Coherence:</span>{' '}
                        <span className="text-blue-400">{branch.phase.coherence.toFixed(4)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {state.activeTab === 'collapse' && (
          <div className="space-y-3">
            <div className="p-3 bg-slate-800/30 border border-slate-700/30 rounded">
              <div className="text-[11px] text-slate-400 mb-2">
                Selected branches: {state.selectedBranchIds.length}
              </div>
              <button
                onClick={handleCollapse}
                disabled={state.isLoading || state.selectedBranchIds.length === 0}
                className="w-full px-4 py-2 bg-yellow-600 hover:bg-yellow-700 disabled:bg-slate-700 disabled:cursor-not-allowed rounded transition-colors"
                aria-label="Collapse wave function"
              >
                {state.isLoading ? 'Collapsing...' : '⚡ Collapse Wave Function'}
              </button>
            </div>

            {state.collapseResult && (
              <div className="p-4 bg-gradient-to-br from-yellow-500/10 to-purple-500/10 border border-yellow-500/30 rounded">
                <div className="text-sm text-yellow-400 font-semibold mb-2">🏆 Winner Selected</div>
                <div className="space-y-2 text-[11px]">
                  <div>
                    <span className="text-slate-400">Branch ID:</span>{' '}
                    <span className="text-slate-200">{state.collapseResult.winner.branch_id}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Stability Index:</span>
                    <span className="text-green-400">
                      {(state.collapseResult.winner.stability_index * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Execution Time:</span>{' '}
                    <span className="text-blue-400">
                      {state.collapseResult.execution_time_ms}ms
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {state.activeTab === 'health' && (
          <div className="space-y-3">
            <button
              onClick={handleHealthCheck}
              disabled={state.isLoading}
              className="w-full px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-slate-700 disabled:cursor-not-allowed rounded transition-colors"
              aria-label="Scan mitochondria"
            >
              {state.isLoading ? 'Scanning...' : '🔋 Scan Mitochondria'}
            </button>

            {state.healthResult && (
              <div className="space-y-3">
                <div
                  className={`p-3 border rounded ${
                    state.healthResult.health_metrics.status === 'optimal'
                      ? 'bg-green-500/10 border-green-500/30'
                      : state.healthResult.health_metrics.status === 'healthy'
                        ? 'bg-blue-500/10 border-blue-500/30'
                        : state.healthResult.health_metrics.status === 'degraded'
                          ? 'bg-yellow-500/10 border-yellow-500/30'
                          : 'bg-red-500/10 border-red-500/30'
                  }`}
                >
                  <div className="text-sm mb-2">
                    Status:{' '}
                    <span
                      className={`font-bold uppercase ${getHealthColor(state.healthResult.health_metrics.status)}`}
                    >
                      {state.healthResult.health_metrics.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      label: 'Energy Efficiency',
                      value: state.healthResult.health_metrics.energy_efficiency,
                    },
                    {
                      label: 'Error Neutralization',
                      value: state.healthResult.health_metrics.error_neutralization_rate,
                    },
                    {
                      label: 'Homeostasis',
                      value: state.healthResult.health_metrics.homeostasis_score,
                    },
                    {
                      label: 'Debt Apoptosis',
                      value: state.healthResult.health_metrics.debt_apoptosis_rate,
                    },
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className="p-3 bg-slate-800/50 border border-slate-700/50 rounded"
                    >
                      <div className="text-[10px] text-slate-400 mb-1">{metric.label}</div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${
                              metric.value > 0.9
                                ? 'bg-green-500'
                                : metric.value > 0.7
                                  ? 'bg-yellow-500'
                                  : 'bg-red-500'
                            }`}
                            style={{ width: `${metric.value * 100}%` }}
                          />
                        </div>
                        <div className="text-sm font-bold text-slate-200">
                          {(metric.value * 100).toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {state.healthResult.bottleneck && (
                  <div className="p-2 bg-orange-500/10 border border-orange-500/30 rounded text-[11px]">
                    <span className="text-orange-400">⚠️ Bottleneck detected:</span>{' '}
                    <span className="text-slate-300">{state.healthResult.bottleneck}</span>
                  </div>
                )}

                <div className="p-2 bg-slate-800/30 border border-slate-700/30 rounded text-[10px]">
                  <div>
                    Energy Potential: {state.healthResult.energy_gradient.potential.toFixed(2)}
                  </div>
                  <div>Energy Leakage: {state.healthResult.energy_gradient.leakage.toFixed(2)}</div>
                  <div>
                    Pipeline Efficiency:{' '}
                    {(state.healthResult.energy_gradient.efficiency * 100).toFixed(1)}%
                  </div>
                  <div>Stages: {state.healthResult.energy_gradient.stages}</div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
