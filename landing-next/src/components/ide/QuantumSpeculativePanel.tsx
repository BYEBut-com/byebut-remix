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
  selectionResult: SelectionEvent | null;
  selectionState: SelectionState | null;
  transitionState: TransitionState | null;
  resonanceState: ResonanceState | null;
  transitionForm: { from: string; to: string; zeroCopy: boolean };
  resonanceForm: { dimension: string; frequencyHz: number };
}

interface SimulationResult {
  success: boolean;
  simulated_verticals: string[];
  simulation_ids: string[];
  change_description: string;
  duration_ms: number;
  performance_impact: PerformanceImpact | null;
  performance_impacts: PerformanceImpact[];
  engine: string;
  stateful: boolean;
}

interface TimelineBranch {
  branch_id: string;
  from_timeline_id: string;
  to_timeline_id: string;
  branch_point: string;
  branch_reason: string;
  created_at: string;
}

interface RealityBranch {
  branch_id: string;
  parent_timeline: string;
  entropy_score: number;
  stability_index: number;
  collapsed: boolean;
  execution_log: string[];
}

interface CollapseResult {
  winner: RealityBranch;
  execution_time_ms: number;
}

interface TransitionResult {
  transition_id: string;
  from_dimension: string;
  to_dimension: string;
  transition_type: string;
  zero_copy: boolean;
  duration_ms: number;
  data_transferred_bytes: number;
}

interface SelectionEvent {
  event_id: string;
  selected_dimension_id: string;
  selection_score: number;
  rationale: string;
  selected_at: string;
}

interface ResonanceResult {
  frequency_id: string;
  resonance_achieved: boolean;
  resonance_time_ms: number;
  event_at: string;
}

interface DimensionInfo {
  dimension_id: string;
  name: string;
  metrics: Record<string, number>;
}

interface SelectionState {
  dimensions: DimensionInfo[];
  criteria: { criteria_id: string; metric_name: string; weight: number }[];
  history: SelectionEvent[];
}

interface TransitionState {
  transitions: TransitionResult[];
  history: unknown[];
  cached_transitions: number;
}

interface ResonanceState {
  frequencies: {
    frequency_id: string;
    dimension: string;
    frequency_hz: number;
  }[];
  history: ResonanceResult[];
}

interface PerformanceImpact {
  latency_change_ms: number;
  throughput_change_pct: number;
  memory_change_mb: number;
  cpu_change_pct: number;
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
    selectionResult: null,
    selectionState: null,
    transitionState: null,
    resonanceState: null,
    transitionForm: { from: 'blockchain', to: 'wellness', zeroCopy: true },
    resonanceForm: { dimension: 'blockchain', frequencyHz: 432 },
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
      const data: { success: boolean; branch: TimelineBranch } = await res.json();
      setState((s) => ({
        ...s,
        isLoading: false,
        timelineBranches: [...(s.timelineBranches ?? []), data.branch],
      }));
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

  // ─── Speculative engine: selection / transitions / resonance ───

  const specFetch = async (path: string, body?: unknown) => {
    const res = await fetch(`/api/v1/quantum/speculative${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  };

  const handleSyncDimensions = async () => {
    const sim = state.simulationResult;
    if (!sim?.performance_impacts?.length) {
      setState((s) => ({
        ...s,
        error: 'Run a simulation first — dimensions come from its metrics',
      }));
      return;
    }
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      for (let i = 0; i < sim.simulated_verticals.length; i++) {
        const impact = sim.performance_impacts[i];
        await specFetch('/selection/dimensions', {
          name: sim.simulated_verticals[i],
          description: sim.change_description,
          metrics: {
            latency_change_ms: impact.latency_change_ms,
            throughput_change_pct: impact.throughput_change_pct,
            memory_change_mb: impact.memory_change_mb,
            cpu_change_pct: impact.cpu_change_pct,
          },
        });
      }
      await specFetch('/selection/criteria', {
        metric_name: 'cpu_change_pct',
        weight: 1.0,
        preferred_value: -30.0,
      });
      const info = await specFetch('/selection');
      setState((s) => ({ ...s, isLoading: false, selectionState: info }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleRunSelection = async () => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const data = await specFetch('/selection/select', {});
      const info = await specFetch('/selection');
      setState((s) => ({
        ...s,
        isLoading: false,
        selectionResult: data.selection,
        selectionState: info,
      }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleRefreshSelection = async () => {
    try {
      const info = await specFetch('/selection');
      setState((s) => ({ ...s, selectionState: info }));
    } catch (err) {
      setState((s) => ({ ...s, error: String(err) }));
    }
  };

  const handleTransition = async () => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const data = await specFetch('/transitions', state.transitionForm);
      const info = await specFetch('/transitions');
      setState((s) => ({
        ...s,
        isLoading: false,
        transitionResult: data.transition,
        transitionState: info,
      }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleCacheTransition = async () => {
    const { from, to } = state.transitionForm;
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      await specFetch('/transitions/cache', {
        transition_id: `transition-${from}-${to}`,
        data: JSON.stringify({ from, to, cached_at: new Date().toISOString() }),
      });
      const info = await specFetch('/transitions');
      setState((s) => ({ ...s, isLoading: false, transitionState: info }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleRefreshTransitions = async () => {
    try {
      const info = await specFetch('/transitions');
      setState((s) => ({ ...s, transitionState: info }));
    } catch (err) {
      setState((s) => ({ ...s, error: String(err) }));
    }
  };

  const handleAddFrequency = async () => {
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      await specFetch('/resonance/frequencies', {
        dimension: state.resonanceForm.dimension,
        frequency_hz: state.resonanceForm.frequencyHz,
      });
      const info = await specFetch('/resonance');
      setState((s) => ({ ...s, isLoading: false, resonanceState: info }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleAchieveResonance = async () => {
    const freq = state.resonanceState?.frequencies?.[0]?.frequency_id;
    if (!freq) {
      setState((s) => ({ ...s, error: 'Add a frequency first' }));
      return;
    }
    setState((s) => ({ ...s, isLoading: true, error: null }));
    try {
      const data = await specFetch('/resonance/achieve', { frequency_id: freq });
      const info = await specFetch('/resonance');
      setState((s) => ({
        ...s,
        isLoading: false,
        resonanceResult: data.resonance,
        resonanceState: info,
      }));
    } catch (err) {
      setState((s) => ({ ...s, isLoading: false, error: String(err) }));
    }
  };

  const handleRefreshResonance = async () => {
    try {
      const info = await specFetch('/resonance');
      setState((s) => ({ ...s, resonanceState: info }));
    } catch (err) {
      setState((s) => ({ ...s, error: String(err) }));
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
            <span className="block text-sm font-medium text-slate-300 mb-2">
              Verticals to Simulate
            </span>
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
            <label
              className="block text-sm font-medium text-slate-300 mb-2"
              htmlFor="fld-change-description"
            >
              Change Description
            </label>
            <input
              id="fld-change-description"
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
                  <p className="text-sm text-slate-400 mt-1">{branch.branch_reason}</p>
                  <div className="flex gap-4 mt-2 text-xs text-slate-500">
                    <span>
                      {branch.from_timeline_id} → {branch.to_timeline_id}
                    </span>
                    <span>{new Date(branch.created_at).toLocaleTimeString()}</span>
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
              <p className="text-sm text-slate-300">
                Winner: {state.collapseResult.winner.branch_id}
              </p>
              <p className="text-sm text-slate-300">
                Stability: {state.collapseResult.winner.stability_index}
              </p>
              <p className="text-sm text-slate-400 italic">
                {state.collapseResult.winner.execution_log?.slice(-1)[0]}
              </p>
            </div>
          )}
        </div>
      )}

      {state.activeTab === 'selection' && (
        <div>
          <p className="text-sm text-slate-400 mb-4">
            Multi-Dimensional Selection — dimensions se registran desde las métricas de la última
            simulación y el engine elige la óptima según criterios con peso.
          </p>
          <div className="flex gap-2 mb-4">
            <button
              onClick={handleSyncDimensions}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg font-medium text-white transition-colors"
            >
              Sync Dimensions from Simulation
            </button>
            <button
              onClick={handleRunSelection}
              className="px-4 py-2 bg-purple-500 hover:bg-purple-600 rounded-lg font-medium text-white transition-colors"
            >
              Run Selection
            </button>
            <button
              onClick={handleRefreshSelection}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg font-medium text-slate-300 transition-colors"
            >
              Refresh
            </button>
          </div>
          {state.selectionState && (
            <p className="text-sm text-slate-400 mb-2">
              {state.selectionState.dimensions.length} dimensions ·{' '}
              {state.selectionState.criteria.length} criteria ·{' '}
              {state.selectionState.history.length} selections
            </p>
          )}
          {state.selectionState?.dimensions?.length ? (
            <div className="space-y-1 mb-4">
              {state.selectionState.dimensions.map((d) => (
                <div
                  key={d.dimension_id}
                  className="p-2 bg-slate-800 rounded text-sm text-slate-300"
                >
                  <span className="font-medium">{d.name}</span>
                  <span className="text-slate-500 ml-2">{d.dimension_id}</span>
                </div>
              ))}
            </div>
          ) : null}
          {state.selectionResult && (
            <div className="p-4 bg-slate-800 rounded-lg">
              <h3 className="font-semibold mb-2">Selection Result</h3>
              <p className="text-sm text-slate-300">
                Winner: {state.selectionResult.selected_dimension_id}
              </p>
              <p className="text-sm text-slate-300">
                Score: {state.selectionResult.selection_score.toFixed(4)}
              </p>
              <p className="text-sm text-slate-400 italic">{state.selectionResult.rationale}</p>
            </div>
          )}
        </div>
      )}

      {state.activeTab === 'transitions' && (
        <div>
          <p className="text-sm text-slate-400 mb-4">
            Zero-Copy Transitions — transición entre dimensiones; con cache habilitado el segundo
            viaje por el mismo par es instantáneo (duration_ms=1, 0 bytes).
          </p>
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <input
              type="text"
              value={state.transitionForm.from}
              onChange={(e) =>
                setState((s) => ({
                  ...s,
                  transitionForm: { ...s.transitionForm, from: e.target.value },
                }))
              }
              className="px-3 py-2 bg-slate-800 rounded-lg border border-slate-700 text-white"
              placeholder="from dimension"
            />
            <span className="text-slate-500">→</span>
            <input
              type="text"
              value={state.transitionForm.to}
              onChange={(e) =>
                setState((s) => ({
                  ...s,
                  transitionForm: { ...s.transitionForm, to: e.target.value },
                }))
              }
              className="px-3 py-2 bg-slate-800 rounded-lg border border-slate-700 text-white"
              placeholder="to dimension"
            />
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={state.transitionForm.zeroCopy}
                onChange={(e) =>
                  setState((s) => ({
                    ...s,
                    transitionForm: { ...s.transitionForm, zeroCopy: e.target.checked },
                  }))
                }
                className="rounded"
              />
              zero-copy
            </label>
            <button
              onClick={handleTransition}
              className="px-4 py-2 bg-purple-500 hover:bg-purple-600 rounded-lg font-medium text-white transition-colors"
            >
              Transition
            </button>
            <button
              onClick={handleCacheTransition}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg font-medium text-slate-300 transition-colors"
            >
              Cache Payload
            </button>
            <button
              onClick={handleRefreshTransitions}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg font-medium text-slate-300 transition-colors"
            >
              Refresh
            </button>
          </div>
          {state.transitionState && (
            <p className="text-sm text-slate-400 mb-2">
              {state.transitionState.transitions.length} transitions ·{' '}
              {state.transitionState.cached_transitions} cached
            </p>
          )}
          {state.transitionResult && (
            <div className="p-4 bg-slate-800 rounded-lg">
              <h3 className="font-semibold mb-2">Transition Result</h3>
              <p className="text-sm text-slate-300">
                {state.transitionResult.from_dimension} → {state.transitionResult.to_dimension}
              </p>
              <p className="text-sm text-slate-300">
                Type: {state.transitionResult.transition_type} ·{' '}
                {state.transitionResult.duration_ms}ms ·{' '}
                {state.transitionResult.data_transferred_bytes}B · zero_copy:{' '}
                {String(state.transitionResult.zero_copy)}
              </p>
            </div>
          )}
        </div>
      )}

      {state.activeTab === 'resonance' && (
        <div>
          <p className="text-sm text-slate-400 mb-4">
            Phase Resonance — frecuencias por dimensión; al lograr resonancia el engine registra el
            evento con tiempo de resonado.
          </p>
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <input
              type="text"
              value={state.resonanceForm.dimension}
              onChange={(e) =>
                setState((s) => ({
                  ...s,
                  resonanceForm: { ...s.resonanceForm, dimension: e.target.value },
                }))
              }
              className="px-3 py-2 bg-slate-800 rounded-lg border border-slate-700 text-white"
              placeholder="dimension"
            />
            <input
              type="number"
              value={state.resonanceForm.frequencyHz}
              onChange={(e) =>
                setState((s) => ({
                  ...s,
                  resonanceForm: { ...s.resonanceForm, frequencyHz: Number(e.target.value) },
                }))
              }
              className="px-3 py-2 bg-slate-800 rounded-lg border border-slate-700 text-white w-28"
              placeholder="Hz"
            />
            <button
              onClick={handleAddFrequency}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg font-medium text-white transition-colors"
            >
              Add Frequency
            </button>
            <button
              onClick={handleAchieveResonance}
              className="px-4 py-2 bg-purple-500 hover:bg-purple-600 rounded-lg font-medium text-white transition-colors"
            >
              Achieve Resonance
            </button>
            <button
              onClick={handleRefreshResonance}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg font-medium text-slate-300 transition-colors"
            >
              Refresh
            </button>
          </div>
          {state.resonanceState && (
            <p className="text-sm text-slate-400 mb-2">
              {state.resonanceState.frequencies.length} frequencies ·{' '}
              {state.resonanceState.history.length} resonance events
            </p>
          )}
          {state.resonanceResult && (
            <div className="p-4 bg-slate-800 rounded-lg">
              <h3 className="font-semibold mb-2">Resonance Result</h3>
              <p className="text-sm text-slate-300">
                {state.resonanceResult.frequency_id} —{' '}
                {state.resonanceResult.resonance_achieved ? 'resonance achieved' : 'failed'} in{' '}
                {state.resonanceResult.resonance_time_ms}ms
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
