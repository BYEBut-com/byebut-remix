'use client';

import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { AlertTriangle, Atom, Code2, FlaskConical, Play, RefreshCw, Sparkles } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import {
  apiErrorMessage,
  fmtNum,
  isRecord,
  type CodeToEnergyResult,
  type EnergyDiscovery,
  type ExperimentalAnalysisResult,
} from './types';

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400';
const labelCls = 'block text-xs font-medium text-slate-300 mb-1.5';

function formatJoules(joules: number): string {
  if (!Number.isFinite(joules)) return '—';
  if (Math.abs(joules) >= 1e9) return `${(joules / 1e9).toFixed(3)} GJ`;
  if (Math.abs(joules) >= 1e6) return `${(joules / 1e6).toFixed(3)} MJ`;
  if (Math.abs(joules) >= 1e3) return `${(joules / 1e3).toFixed(3)} kJ`;
  if (Math.abs(joules) > 0 && Math.abs(joules) < 1e-3) return `${joules.toExponential(3)} J`;
  return `${joules.toFixed(4)} J`;
}

function extractDiscoveries(payload: unknown): EnergyDiscovery[] {
  if (!isRecord(payload)) return [];
  const data = payload.data;
  if (Array.isArray(data)) return data as EnergyDiscovery[];
  if (isRecord(data) && Array.isArray(data.discoveries)) {
    return data.discoveries as EnergyDiscovery[];
  }
  if (Array.isArray(payload.discoveries)) return payload.discoveries as EnergyDiscovery[];
  return [];
}

export function EnergyExperimentalLabPanel() {
  const uid = useId();

  // Discoveries (GET /discoveries & POST /discover)
  const [discoveries, setDiscoveries] = useState<EnergyDiscovery[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(true);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [discoverSourceEndpoint, setDiscoverSourceEndpoint] = useState<string>('GET /discoveries');

  // Molecular analysis (POST /analyze-molecular)
  const [molName, setMolName] = useState('Perovskita Haluro');
  const [molFormula, setMolFormula] = useState('CH3NH3PbI3');
  const [molAtoms, setMolAtoms] = useState('12');
  const [molEnergyLevel, setMolEnergyLevel] = useState('180');
  const [molLoading, setMolLoading] = useState(false);
  const [molError, setMolError] = useState<string | null>(null);
  const [molResult, setMolResult] = useState<ExperimentalAnalysisResult | null>(null);

  // Physics simulation (POST /simulate)
  const [simTemp, setSimTemp] = useState('300');
  const [simPressure, setSimPressure] = useState('101325');
  const [simIterations, setSimIterations] = useState('1000');
  const [simMaterialCount, setSimMaterialCount] = useState('5');
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [simResult, setSimResult] = useState<ExperimentalAnalysisResult | null>(null);

  // Code to energy (POST /code-to-energy)
  const [codeInput, setCodeInput] = useState(
    'for i in 0..100 { async { thread::spawn(|| {}) }.await; }'
  );
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeResult, setCodeResult] = useState<CodeToEnergyResult | null>(null);

  const loadDiscoveries = useCallback(async (signal?: AbortSignal) => {
    setDiscoverLoading(true);
    setDiscoverError(null);
    try {
      const response = await authenticatedFetch('/api/v1/energy/discoveries?limit=20', {
        signal,
      });
      if (!response.ok) throw new Error(await apiErrorMessage(response));
      const payload: unknown = await response.json();
      if (isRecord(payload) && payload.success === false) {
        throw new Error(
          typeof payload.error === 'string'
            ? payload.error
            : 'El sidecar experimental (:8080) devolvió un error.'
        );
      }
      setDiscoveries(extractDiscoveries(payload));
      setDiscoverSourceEndpoint('GET /api/v1/energy/discoveries');
    } catch (err) {
      if (!signal?.aborted) {
        setDiscoveries([]);
        setDiscoverError(
          err instanceof Error
            ? err.message
            : 'No se pudo consultar rust-sidecar (:8080) para /discoveries.'
        );
      }
    } finally {
      if (!signal?.aborted) setDiscoverLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadDiscoveries(controller.signal);
    return () => controller.abort();
  }, [loadDiscoveries]);

  const handleDiscover = async () => {
    setDiscoverLoading(true);
    setDiscoverError(null);
    try {
      const response = await authenticatedFetch('/api/v1/energy/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!response.ok) throw new Error(await apiErrorMessage(response));
      const payload: unknown = await response.json();
      if (isRecord(payload) && payload.success === false) {
        throw new Error(
          typeof payload.error === 'string'
            ? payload.error
            : 'El sidecar experimental (:8080) devolvió un error.'
        );
      }
      setDiscoveries(extractDiscoveries(payload));
      setDiscoverSourceEndpoint('POST /api/v1/energy/discover');
    } catch (err) {
      setDiscoverError(
        err instanceof Error ? err.message : 'No se pudo ejecutar POST /api/v1/energy/discover.'
      );
    } finally {
      setDiscoverLoading(false);
    }
  };

  const handleAnalyzeMolecular = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const atoms = Number.parseInt(molAtoms, 10);
    const energyLevel = Number(molEnergyLevel);
    if (!molName.trim() || !molFormula.trim()) {
      setMolError('Nombre y fórmula son obligatorios.');
      return;
    }
    if (!Number.isInteger(atoms) || atoms <= 0) {
      setMolError('La cantidad de átomos debe ser un entero positivo.');
      return;
    }
    if (!Number.isFinite(energyLevel)) {
      setMolError('El nivel de energía debe ser numérico.');
      return;
    }

    setMolLoading(true);
    setMolError(null);
    try {
      const response = await authenticatedFetch('/api/v1/energy/analyze-molecular', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: molName.trim(),
          formula: molFormula.trim(),
          atoms,
          energy_level: energyLevel,
        }),
      });
      if (!response.ok) throw new Error(await apiErrorMessage(response));
      const payload: unknown = await response.json();
      if (!isRecord(payload) || payload.success !== true || !isRecord(payload.data)) {
        throw new Error(
          isRecord(payload) && typeof payload.error === 'string'
            ? payload.error
            : 'Respuesta inválida del sidecar (:8080).'
        );
      }
      setMolResult(payload.data as unknown as ExperimentalAnalysisResult);
    } catch (err) {
      setMolResult(null);
      setMolError(err instanceof Error ? err.message : 'No se pudo analizar la estructura.');
    } finally {
      setMolLoading(false);
    }
  };

  const handleSimulate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const temperature = Number(simTemp);
    const pressure = Number(simPressure);
    const iterations = Number.parseInt(simIterations, 10);
    const materialCount = Number.parseInt(simMaterialCount, 10);

    if (!Number.isFinite(temperature) || !Number.isFinite(pressure)) {
      setSimError('Temperatura y presión deben ser valores numéricos.');
      return;
    }
    if (!Number.isInteger(iterations) || iterations <= 0) {
      setSimError('Las iteraciones deben ser un entero positivo.');
      return;
    }
    if (!Number.isInteger(materialCount) || materialCount <= 0) {
      setSimError('La cantidad de materiales debe ser un entero positivo.');
      return;
    }

    setSimLoading(true);
    setSimError(null);
    try {
      const response = await authenticatedFetch('/api/v1/energy/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          temperature,
          pressure,
          iterations,
          material_count: materialCount,
        }),
      });
      if (!response.ok) throw new Error(await apiErrorMessage(response));
      const payload: unknown = await response.json();
      if (!isRecord(payload) || payload.success !== true || !isRecord(payload.data)) {
        throw new Error(
          isRecord(payload) && typeof payload.error === 'string'
            ? payload.error
            : 'Respuesta inválida del sidecar (:8080).'
        );
      }
      setSimResult(payload.data as unknown as ExperimentalAnalysisResult);
    } catch (err) {
      setSimResult(null);
      setSimError(err instanceof Error ? err.message : 'No se pudo ejecutar la simulación.');
    } finally {
      setSimLoading(false);
    }
  };

  const handleCodeToEnergy = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!codeInput.trim()) {
      setCodeError('Ingresá un fragmento de código para analizar.');
      return;
    }

    setCodeLoading(true);
    setCodeError(null);
    try {
      const response = await authenticatedFetch('/api/v1/energy/code-to-energy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeInput }),
      });
      if (!response.ok) throw new Error(await apiErrorMessage(response));
      const payload: unknown = await response.json();
      if (!isRecord(payload) || payload.success !== true || !isRecord(payload.data)) {
        throw new Error(
          isRecord(payload) && typeof payload.error === 'string'
            ? payload.error
            : 'Respuesta inválida del sidecar (:8080).'
        );
      }
      setCodeResult(payload.data as unknown as CodeToEnergyResult);
    } catch (err) {
      setCodeResult(null);
      setCodeError(err instanceof Error ? err.message : 'No se pudo analizar el código.');
    } finally {
      setCodeLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Banner crítico KeepHonest */}
      <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-200">
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            Modelo teórico / experimental (rust-sidecar :8080)
          </span>
          <span className="text-xs text-amber-300/90">
            Módulo <code className="font-mono">energy_discovery_v2.rs</code>
          </span>
        </div>
        <div className="mt-3 flex items-start gap-2.5 text-sm text-amber-100/90">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <p className="leading-relaxed">
            Las salidas de este laboratorio son <strong>modelos teóricos deterministas</strong>{' '}
            calculados en memoria por <code className="font-mono">rust-sidecar :8080</code>.{' '}
            <strong>No</strong> representan mediciones eléctricas reales de planta, telemetría de
            medidores ni generación energética físicamente verificada, y los descubrimientos
            listados se regeneran por solicitud sin persistencia en base de datos.
          </p>
        </div>
      </div>

      {/* 1. Descubrimiento sintético */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Sparkles className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Explorador de fuentes teóricas ({discoverSourceEndpoint})
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Consulta <code className="text-slate-300">GET /api/v1/energy/discoveries</code> y
              permite ejecutar <code className="text-slate-300">POST /api/v1/energy/discover</code>.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadDiscoveries()}
              disabled={discoverLoading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${discoverLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Listar (/discoveries)
            </button>
            <button
              type="button"
              onClick={() => void handleDiscover()}
              disabled={discoverLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Ejecutar discovery teórico
            </button>
          </div>
        </div>

        {discoverError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
          >
            Sidecar experimental no disponible o con error: {discoverError}
          </div>
        )}

        <div
          tabIndex={0}
          role="region"
          aria-label="Tabla de descubrimientos teóricos del laboratorio"
          className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              Resultados teóricos generados por energy_discovery_v2 en rust-sidecar :8080
            </caption>
            <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Tipo teórico
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Eficiencia modelo
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Densidad de potencia
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Costo teórico
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Confianza modelo
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {discoverLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    Consultando rust-sidecar (:8080)…
                  </td>
                </tr>
              ) : discoveries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    Sin resultados teóricos cargados.
                  </td>
                </tr>
              ) : (
                discoveries.map((d) => (
                  <tr key={d.id} className="text-slate-300">
                    <th scope="row" className="px-4 py-3 text-left font-medium text-amber-300">
                      {d.energy_type}
                    </th>
                    <td className="px-4 py-3">{fmtNum(d.efficiency * 100, 1)}%</td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {d.power_density.toExponential(2)} W/m²
                    </td>
                    <td className="px-4 py-3">USD {d.cost_per_kwh.toFixed(3)}/kWh</td>
                    <td className="px-4 py-3">{fmtNum(d.confidence * 100, 1)}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Análisis molecular + Simulación física */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Analyze molecular */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-white">
              <Atom className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              Análisis molecular teórico
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              <code className="text-slate-300">POST /api/v1/energy/analyze-molecular</code> ·
              Cálculo determinista sobre parámetros del material.
            </p>
          </div>

          <form onSubmit={handleAnalyzeMolecular} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${uid}-mol-name`} className={labelCls}>
                Material <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${uid}-mol-name`}
                name="name"
                type="text"
                required
                value={molName}
                onChange={(e) => setMolName(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-mol-formula`} className={labelCls}>
                Fórmula <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${uid}-mol-formula`}
                name="formula"
                type="text"
                required
                value={molFormula}
                onChange={(e) => setMolFormula(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-mol-atoms`} className={labelCls}>
                Átomos (entero &gt; 0)
              </label>
              <input
                id={`${uid}-mol-atoms`}
                name="atoms"
                type="number"
                min={1}
                step={1}
                required
                value={molAtoms}
                onChange={(e) => setMolAtoms(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-mol-energy`} className={labelCls}>
                Nivel de energía (eV)
              </label>
              <input
                id={`${uid}-mol-energy`}
                name="energy_level"
                type="number"
                step="any"
                required
                value={molEnergyLevel}
                onChange={(e) => setMolEnergyLevel(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={molLoading}
                className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
              >
                {molLoading ? 'Calculando…' : 'Calcular análisis teórico'}
              </button>
            </div>
          </form>

          {molError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
            >
              {molError}
            </div>
          )}

          {molResult && (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs">
              <div>
                <p className="text-slate-500">Energía potencial (teórica)</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white">
                  {formatJoules(molResult.total_energy)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Estabilidad modelo</p>
                <p className="mt-1 text-sm font-semibold text-emerald-300">
                  {fmtNum(molResult.stability * 100, 1)}%
                </p>
              </div>
              <div>
                <p className="text-slate-500">Efectos cuánticos modelo</p>
                <p className="mt-1 text-sm font-semibold text-cyan-300">
                  {fmtNum(molResult.quantum_effects * 100, 1)}%
                </p>
              </div>
              <div>
                <p className="text-slate-500">Factibilidad modelo</p>
                <p className="mt-1 text-sm font-semibold text-amber-300">
                  {fmtNum(molResult.feasibility * 100, 1)}%
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Simulate physics */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-white">
              <FlaskConical className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              Simulación física teórica
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              <code className="text-slate-300">POST /api/v1/energy/simulate</code> · Parámetros
              termodinámicos y cantidad de materiales.
            </p>
          </div>

          <form onSubmit={handleSimulate} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${uid}-sim-temp`} className={labelCls}>
                Temperatura (K)
              </label>
              <input
                id={`${uid}-sim-temp`}
                name="temperature"
                type="number"
                step="any"
                required
                value={simTemp}
                onChange={(e) => setSimTemp(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-sim-pressure`} className={labelCls}>
                Presión (Pa)
              </label>
              <input
                id={`${uid}-sim-pressure`}
                name="pressure"
                type="number"
                step="any"
                required
                value={simPressure}
                onChange={(e) => setSimPressure(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-sim-iterations`} className={labelCls}>
                Iteraciones (entero &gt; 0)
              </label>
              <input
                id={`${uid}-sim-iterations`}
                name="iterations"
                type="number"
                min={1}
                step={1}
                required
                value={simIterations}
                onChange={(e) => setSimIterations(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor={`${uid}-sim-materials`} className={labelCls}>
                Cantidad de materiales (entero &gt; 0)
              </label>
              <input
                id={`${uid}-sim-materials`}
                name="material_count"
                type="number"
                min={1}
                step={1}
                required
                value={simMaterialCount}
                onChange={(e) => setSimMaterialCount(e.target.value)}
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={simLoading}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {simLoading ? 'Simulando…' : 'Ejecutar simulación teórica'}
              </button>
            </div>
          </form>

          {simError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
            >
              {simError}
            </div>
          )}

          {simResult && (
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs">
              <div>
                <p className="text-slate-500">Energía total (teórica)</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white">
                  {formatJoules(simResult.total_energy)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Estabilidad modelo</p>
                <p className="mt-1 text-sm font-semibold text-emerald-300">
                  {fmtNum(simResult.stability * 100, 1)}%
                </p>
              </div>
              <div>
                <p className="text-slate-500">Efectos cuánticos modelo</p>
                <p className="mt-1 text-sm font-semibold text-cyan-300">
                  {fmtNum(simResult.quantum_effects * 100, 1)}%
                </p>
              </div>
              <div>
                <p className="text-slate-500">Factibilidad modelo</p>
                <p className="mt-1 text-sm font-semibold text-amber-300">
                  {fmtNum(simResult.feasibility * 100, 1)}%
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 3. Code-to-energy */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-white">
            <Code2 className="h-4 w-4 text-amber-400" aria-hidden="true" />
            Conversión heurística Código → Energía (teórico)
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            <code className="text-slate-300">POST /api/v1/energy/code-to-energy</code> · Detecta
            patrones sintácticos (<code className="text-slate-300">for/while</code>,{' '}
            <code className="text-slate-300">async/await</code>,{' '}
            <code className="text-slate-300">parallel/thread</code>) y devuelve una métrica teórica
            de laboratorio.
          </p>
        </div>

        <form onSubmit={handleCodeToEnergy} className="space-y-3">
          <div>
            <label htmlFor={`${uid}-code-input`} className={labelCls}>
              Código fuente a evaluar
            </label>
            <textarea
              id={`${uid}-code-input`}
              name="code"
              rows={4}
              required
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              className={`${inputCls} font-mono text-xs`}
            />
          </div>
          <button
            type="submit"
            disabled={codeLoading}
            className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-500 disabled:opacity-50"
          >
            {codeLoading ? 'Analizando…' : 'Evaluar código (experimental)'}
          </button>
        </form>

        {codeError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300"
          >
            {codeError}
          </div>
        )}

        {codeResult && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2 text-sm">
            <div className="flex flex-wrap gap-6">
              <div>
                <p className="text-xs text-slate-500">Energía total modelo</p>
                <p className="font-mono font-semibold text-white">
                  {formatJoules(codeResult.total_energy_joules)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Eficiencia de conversión modelo</p>
                <p className="font-semibold text-emerald-300">
                  {fmtNum(codeResult.conversion_efficiency * 100, 1)}%
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Patrones detectados</p>
                <p className="font-semibold text-amber-300">{codeResult.discoveries.length}</p>
              </div>
            </div>
            {codeResult.discoveries.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {codeResult.discoveries.map((d) => (
                  <li
                    key={d.id}
                    className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200"
                  >
                    {d.energy_type} · {fmtNum(d.efficiency * 100, 1)}%
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
