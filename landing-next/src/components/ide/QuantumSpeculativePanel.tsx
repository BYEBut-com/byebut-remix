'use client';

import { useState } from 'react';
import { Sparkles, Atom, Brain, Zap, Play } from 'lucide-react';

/**
 * Quantum Speculative Panel - Motor de Realidad Especulativa Cuántica
 *
 * Capacidades:
 * - Cross-Vertical Simulation: Simular cambios simultáneamente
 * - Timeline Branching: Experimentar sin riesgo
 * - Multi-Dimensional Selection: Selección óptima cross-vertical
 * - Zero-Copy Transitions: Transiciones zero-copy entre dimensiones
 * - Phase Resonance: Routing hiper-dimensional casi instantáneo
 */

interface QuantumSpeculativeState {
  activeTab: 'simulation' | 'timeline' | 'selection' | 'transitions' | 'resonance';
  isLoading: boolean;
  error: string | null;
  simulationResult: SimulationResult | null;
  timelineBranches: TimelineBranch[] | null;
  selectedBranches: string[];
  collapseResult: CollapseResult | null;
  transitionResult: TransitionResult | null;
  resonanceResult: ResonanceResult | null;
}

interface SimulationResult {
  simulation_id: string;
  verticals_simulated: string[];
  duration_ms: number;
  performance_impact: PerformanceImpact;
  success: boolean;
}

interface TimelineBranch {
  branch_id: string;
  parent_timeline: string;
  change_description: string;
  stability_index: number;
  entropy_score: number;
}

interface CollapseResult {
  winner_branch: string;
  confidence: number;
  reasoning: string;
}

interface TransitionResult {
  from_dimension: string;
  to_dimension: string;
  duration_ms: number;
  zero_copy: boolean;
}

interface ResonanceResult {
  phase_resonance: number;
  coherence_score: number;
  optimal_path: string[];
}

interface PerformanceImpact {
  latency_change_ms: number;
  throughput_change_percent: number;
  stability_index: number;
}

export default function QuantumSpeculativePanel() {
  const [state, setState] = useState<QuantumSpeculativeState>({
    activeTab: 'simulation',
    isLoading: false,
    error: null,
    simulationResult: null,
    timelineBranches: null,
    selectedBranches: [],
    collapseResult: null,
    transitionResult: null,
    resonanceResult: null,
  });

  const [verticals, setVerticals] = useState<string[]>([
    'blockchain',
    'wellness',
    'carbon',
    'esg',
    'marketplace',
  ]);
  const [changeDescription, setChangeDescription] = useState('');

  const handleSimulation = async () => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch('/api/v1/quantum/speculative/simulation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verticals, changeDescription }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: SimulationResult = await res.json();
      setState((s) => ({ ...s, isLoading: false, simulationResult: data }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleTimelineBranch = async () => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch('/api/v1/quantum/speculative/timeline-branch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ changeDescription }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: TimelineBranch[] = await res.json();
      setState((s) => ({ ...s, isLoading: false, timelineBranches: data }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleCollapse = async () => {
    if (state.selectedBranches.length === 0) {
      setState((s) => ({ ...s, error: 'Select at least one branch' }));
      return;
    }
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const res = await fetch('/api/v1/quantum/speculative/collapse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidate_branch_ids: state.selectedBranches }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: CollapseResult = await res.json();
      setState((s) => ({ ...s, isLoading: false, collapseResult: data }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const toggleBranchSelection = (branchId: string) => {
    setState((s) => ({
      ...s,
      selectedBranches: s.selectedBranches.includes(branchId)
        ? s.selectedBranches.filter((id) => id !== branchId)
        : [...s.selectedBranches, branchId],
    }));
  };

  const tabs = [
    { id: 'simulation', label: 'Simulation', icon: Sparkles },
    { id: 'timeline', label: 'Timeline', icon: Play },
    { id: 'selection', label: 'Selection', icon: Atom },
    { id: 'transitions', label: 'Transitions', icon: Zap },
    { id: 'resonance', label: 'Resonance', icon: Brain },
  ];

  return (
    <div className="p-4">
      <div className="flex gap-2 mb-4 border-b border-slate-700 pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setState((s) => ({ ...s, activeTab: tab.id as any }))}
            className={`px-4 py-2 rounded-lg font-medium transition-all ${
              state.activeTab === tab.id
                ? 'bg-purple-500 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <tab.icon size={16} className="inline mr-2" />
            {tab.label}
          </button>
        ))}
      </div>

      {state.error && (
        <div className="mb-4 p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-200">
          {state.error}
        </div>
      )}

      {state.isLoading && (
        <div className="mb-4 p-3 bg-slate-800 rounded-lg text-slate-300">
          Simulating quantum mechanics...
        </div>
      )}

      {state.activeTab === 'simulation' && (
        <div>
          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Verticals to Simulate
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                'blockchain',
                'wellness',
                'carbon',
                'esg',
                'marketplace',
                'healthcare',
                'education',
              ].map((v) => (
                <label key={v} className="flex items-center gap-2 bg-slate-800 rounded px-3 py-2">
                  <input
                    type="checkbox"
                    checked={verticals.includes(v)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setVerticals([...verticals, v]);
                      } else {
                        setVerticals(verticals.filter((x) => x !== v));
                      }
                    }}
                    className="rounded"
                  />
                  <span className="text-sm">{v}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Change Description
            </label>
            <input
              type="text"
              value={changeDescription}
              onChange={(e) => setChangeDescription(e.target.value)}
              className="w-full px-3 py-2 bg-slate-800 rounded-lg border border-slate-700 text-white"
              placeholder="Describe the change..."
            />
          </div>
          <button
            onClick={handleSimulation}
            className="px-4 py-2 bg-purple-500 hover:bg-purple-600 rounded-lg font-medium text-white transition-colors"
          >
            Run Cross-Vertical Simulation
          </button>
          {state.simulationResult && (
            <div className="mt-4 p-4 bg-slate-800 rounded-lg">
              <h3 className="font-semibold mb-2">Simulation Result</h3>
              <p className="text-sm text-slate-300">
                Success: {state.simulationResult.success ? 'Yes' : 'No'}
              </p>
              <p className="text-sm text-slate-300">
                Duration: {state.simulationResult.duration_ms}ms
              </p>
            </div>
          )}
        </div>
      )}

      {state.activeTab === 'timeline' && (
        <div>
          <button
            onClick={handleTimelineBranch}
            className="px-4 py-2 bg-purple-500 hover:bg-purple-600 rounded-lg font-medium text-white transition-colors mb-4"
          >
            Create Timeline Branch
          </button>
          {state.timelineBranches && (
            <div className="space-y-2">
              {state.timelineBranches.map((branch) => (
                <div
                  key={branch.branch_id}
                  className="p-3 bg-slate-800 rounded-lg border border-slate-700 cursor-pointer hover:border-purple-500 transition-colors"
                  onClick={() => toggleBranchSelection(branch.branch_id)}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{branch.branch_id}</span>
                    <input
                      type="checkbox"
                      checked={state.selectedBranches.includes(branch.branch_id)}
                      onChange={() => toggleBranchSelection(branch.branch_id)}
                      className="rounded"
                    />
                  </div>
                  <p className="text-sm text-slate-400 mt-1">{branch.change_description}</p>
                  <div className="flex gap-4 mt-2 text-xs text-slate-500">
                    <span>Stability: {branch.stability_index}</span>
                    <span>Entropy: {branch.entropy_score}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
          {state.selectedBranches.length > 0 && (
            <button
              onClick={handleCollapse}
              className="px-4 py-2 bg-blue-500 hover:bg-blue-600 rounded-lg font-medium text-white transition-colors mt-4"
            >
              Collapse Wave Function
            </button>
          )}
          {state.collapseResult && (
            <div className="mt-4 p-4 bg-slate-800 rounded-lg">
              <h3 className="font-semibold mb-2">Collapse Result</h3>
              <p className="text-sm text-slate-300">Winner: {state.collapseResult.winner_branch}</p>
              <p className="text-sm text-slate-300">
                Confidence: {state.collapseResult.confidence}
              </p>
              <p className="text-sm text-slate-400 italic">{state.collapseResult.reasoning}</p>
            </div>
          )}
        </div>
      )}

      {state.activeTab === 'selection' && (
        <div className="p-4 bg-slate-800 rounded-lg text-slate-300">
          <p>Multi-Dimensional Selection - Select the optimal timeline cross-vertical</p>
        </div>
      )}

      {state.activeTab === 'transitions' && (
        <div className="p-4 bg-slate-800 rounded-lg text-slate-300">
          <p>Zero-Copy Transitions - Fast transitions between dimensions</p>
        </div>
      )}

      {state.activeTab === 'resonance' && (
        <div className="p-4 bg-slate-800 rounded-lg text-slate-300">
          <p>Phase Resonance - Hyper-dimensional routing</p>
        </div>
      )}
    </div>
  );
}
