/**
 * Energy Discovery Dashboard
 * Visualiza y controla el descubrimiento autónomo de nuevas fuentes de energía
 */

'use client';

import React, { useState, useEffect } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, Play, Zap, Atom, Leaf } from 'lucide-react';
import { Header } from '@/components/sections/Header';
import { VerticalLegalNotice } from '@/components/legal/VerticalLegalNotice';

interface EnergyDiscovery {
  id: string;
  energy_type: string;
  efficiency: number;
  power_density: number;
  cost_per_kwh: number;
  environmental_impact: number;
  confidence: number;
  timestamp: string;
}

interface AnalysisResult {
  total_energy: number;
  stability: number;
  quantum_effects: number;
  feasibility: number;
  analysis_time_ms: number;
}

export default function EnergyDiscoveryDashboard() {
  const [loading, setLoading] = useState(false);
  const [discoveries, setDiscoveries] = useState<EnergyDiscovery[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [code, setCode] = useState('');
  const [codeResult, setCodeResult] = useState<any>(null);
  const [simulationParams, setSimulationParams] = useState({
    temperature: 300,
    pressure: 101325,
    iterations: 1000,
  });

  // Discover energy sources — POST /discover dispara el engine del sidecar
  // (GET /discover da 405; el listado es GET /discoveries). La respuesta del
  // sidecar es { success, data: EnergyDiscovery[] } — antes se leía
  // data.discoveries y nunca poblaba la grilla (wiring fix 2026-11-27).
  const handleDiscover = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/v1/energy/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      if (data.success) {
        const list = Array.isArray(data.data)
          ? data.data
          : (data.data?.discoveries ?? data.discoveries ?? []);
        setDiscoveries(list);
      }
    } catch (error) {
      console.error('Error discovering energy:', error);
    } finally {
      setLoading(false);
    }
  };

  // Analyze code
  const handleAnalyzeCode = async () => {
    if (!code.trim()) return;

    setLoading(true);
    try {
      const response = await fetch('/api/v1/energy/code-to-energy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await response.json();
      if (data.success) {
        setCodeResult(data.result);
      }
    } catch (error) {
      console.error('Error analyzing code:', error);
    } finally {
      setLoading(false);
    }
  };

  // Simulate energy system
  const handleSimulate = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/v1/energy/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(simulationParams),
      });
      const data = await response.json();
      if (data.success) {
        setAnalysis(data.simulation);
      }
    } catch (error) {
      console.error('Error simulating:', error);
    } finally {
      setLoading(false);
    }
  };

  // Format energy value
  const formatEnergy = (value: number) => {
    if (value >= 1e9) return `${(value / 1e9).toFixed(2)} GJ`;
    if (value >= 1e6) return `${(value / 1e6).toFixed(2)} MJ`;
    if (value >= 1e3) return `${(value / 1e3).toFixed(2)} kJ`;
    return `${value.toFixed(2)} J`;
  };

  // Energy type color
  const getEnergyColor = (type: string) => {
    const colors: Record<string, string> = {
      Quantum: 'bg-emerald-500',
      Vacuum: 'bg-emerald-500',
      Fusion: 'bg-orange-500',
      Kinetic: 'bg-yellow-500',
      Solar: 'bg-yellow-400',
      Wind: 'bg-emerald-500',
      Geothermal: 'bg-red-500',
      Hydrogen: 'bg-green-500',
    };
    return colors[type] || 'bg-gray-500';
  };

  return (
    <div className="public-page min-h-screen bg-zinc-900 from-zinc-900 via-zinc-800 to-zinc-900">
      <Header />
      <VerticalLegalNotice vertical="energy" />
      <div className="max-w-7xl mx-auto p-8">
        {/* Header */}
        <div className="mb-12">
          <h1 className="text-4xl font-bold text-white mb-2 flex items-center gap-3">
            <Zap className="w-10 h-10 text-yellow-400" />
            Energy Discovery Engine
          </h1>
          <p className="text-gray-300">
            Autonomous discovery of renewable and quantum energy sources
          </p>
        </div>

        {/* Main Content */}
        <Tabs defaultValue="discover" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3 bg-zinc-700">
            <TabsTrigger value="discover">Discover</TabsTrigger>
            <TabsTrigger value="analyze">Analyze</TabsTrigger>
            <TabsTrigger value="simulate">Simulate</TabsTrigger>
          </TabsList>

          {/* Discover Tab */}
          <TabsContent value="discover" className="space-y-6">
            <Card className="bg-zinc-800 border-zinc-700">
              <CardHeader>
                <CardTitle>Energy Source Discovery</CardTitle>
                <CardDescription>Discover new renewable and quantum energy sources</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Button
                  onClick={handleDiscover}
                  disabled={loading}
                  className="bg-yellow-500 hover:bg-yellow-600 text-black"
                >
                  <Play className="w-4 h-4 mr-2" />
                  {loading ? 'Discovering...' : 'Start Discovery'}
                </Button>

                {discoveries.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                    {discoveries.map((discovery) => (
                      <Card key={discovery.id} className="bg-zinc-700 border-zinc-600">
                        <CardContent className="pt-6">
                          <div className="flex items-start justify-between mb-2">
                            <h3 className="text-lg font-semibold text-white">
                              {discovery.energy_type}
                            </h3>
                            <Badge
                              className={`${getEnergyColor(discovery.energy_type)} text-white`}
                            >
                              {(discovery.efficiency * 100).toFixed(1)}% efficient
                            </Badge>
                          </div>
                          <div className="space-y-2 text-sm text-gray-300">
                            <p>Power Density: {discovery.power_density.toExponential(2)} W/m²</p>
                            <p>Cost: ${discovery.cost_per_kwh.toFixed(3)}/kWh</p>
                            <p>
                              Environmental Impact:{' '}
                              {(discovery.environmental_impact * 100).toFixed(1)}%
                            </p>
                            <p>Confidence: {(discovery.confidence * 100).toFixed(1)}%</p>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Analyze Tab */}
          <TabsContent value="analyze" className="space-y-6">
            <Card className="bg-zinc-800 border-zinc-700">
              <CardHeader>
                <CardTitle>Code-to-Energy Analyzer</CardTitle>
                <CardDescription>Convert code patterns to energy discoveries</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label
                    htmlFor="code-input"
                    className="text-sm font-medium text-gray-300 mb-2 block"
                  >
                    Paste your code here
                  </label>
                  <textarea
                    id="code-input"
                    name="code-input"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="for i in 0..100 { async { thread::spawn(...) }.await; }"
                    className="w-full h-40 p-3 bg-zinc-700 border border-zinc-600 rounded text-white font-mono text-sm"
                  />
                </div>
                <Button
                  onClick={handleAnalyzeCode}
                  disabled={loading || !code.trim()}
                  className="bg-emerald-500 hover:bg-emerald-500 text-white"
                >
                  <Atom className="w-4 h-4 mr-2" />
                  {loading ? 'Analyzing...' : 'Analyze Code'}
                </Button>

                {codeResult && (
                  <div className="mt-6 p-4 bg-zinc-700 rounded border border-zinc-600">
                    <h3 className="text-white font-semibold mb-3">Results</h3>
                    <div className="space-y-2 text-sm text-gray-300">
                      <p>Total Energy: {formatEnergy(codeResult.total_energy_joules)}</p>
                      <p>
                        Conversion Efficiency: {(codeResult.conversion_efficiency * 100).toFixed(1)}
                        %
                      </p>
                      <p>Discoveries Found: {codeResult.discoveries.length}</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Simulate Tab */}
          <TabsContent value="simulate" className="space-y-6">
            <Card className="bg-zinc-800 border-zinc-700">
              <CardHeader>
                <CardTitle>Physics Simulation</CardTitle>
                <CardDescription>Simulate energy systems with custom parameters</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="temperature-input"
                      className="text-sm font-medium text-gray-300 mb-2 block"
                    >
                      Temperature (K)
                    </label>
                    <Input
                      id="temperature-input"
                      name="temperature"
                      type="number"
                      value={simulationParams.temperature}
                      onChange={(e) =>
                        setSimulationParams({
                          ...simulationParams,
                          temperature: parseFloat(e.target.value),
                        })
                      }
                      className="bg-zinc-700 border-zinc-600 text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pressure-input"
                      className="text-sm font-medium text-gray-300 mb-2 block"
                    >
                      Pressure (Pa)
                    </label>
                    <Input
                      id="pressure-input"
                      name="pressure"
                      type="number"
                      value={simulationParams.pressure}
                      onChange={(e) =>
                        setSimulationParams({
                          ...simulationParams,
                          pressure: parseFloat(e.target.value),
                        })
                      }
                      className="bg-zinc-700 border-zinc-600 text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="iterations-input"
                      className="text-sm font-medium text-gray-300 mb-2 block"
                    >
                      Iterations
                    </label>
                    <Input
                      id="iterations-input"
                      name="iterations"
                      type="number"
                      value={simulationParams.iterations}
                      onChange={(e) =>
                        setSimulationParams({
                          ...simulationParams,
                          iterations: parseInt(e.target.value),
                        })
                      }
                      className="bg-zinc-700 border-zinc-600 text-white"
                    />
                  </div>
                </div>

                <Button
                  onClick={handleSimulate}
                  disabled={loading}
                  className="bg-green-500 hover:bg-green-600 text-white"
                >
                  <Leaf className="w-4 h-4 mr-2" />
                  {loading ? 'Simulating...' : 'Run Simulation'}
                </Button>

                {analysis && (
                  <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card className="bg-zinc-700 border-zinc-600">
                      <CardContent className="pt-4">
                        <p className="text-gray-400 text-sm">Total Energy</p>
                        <p className="text-2xl font-bold text-white">
                          {formatEnergy(analysis.total_energy)}
                        </p>
                      </CardContent>
                    </Card>
                    <Card className="bg-zinc-700 border-zinc-600">
                      <CardContent className="pt-4">
                        <p className="text-gray-400 text-sm">Stability</p>
                        <p className="text-2xl font-bold text-yellow-400">
                          {(analysis.stability * 100).toFixed(1)}%
                        </p>
                      </CardContent>
                    </Card>
                    <Card className="bg-zinc-700 border-zinc-600">
                      <CardContent className="pt-4">
                        <p className="text-gray-400 text-sm">Quantum Effects</p>
                        <p className="text-2xl font-bold text-emerald-400">
                          {(analysis.quantum_effects * 100).toFixed(1)}%
                        </p>
                      </CardContent>
                    </Card>
                    <Card className="bg-zinc-700 border-zinc-600">
                      <CardContent className="pt-4">
                        <p className="text-gray-400 text-sm">Feasibility</p>
                        <p className="text-2xl font-bold text-green-400">
                          {(analysis.feasibility * 100).toFixed(1)}%
                        </p>
                      </CardContent>
                    </Card>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Info Alert */}
        <div className="mt-8 p-4 bg-zinc-800 border border-zinc-700 rounded flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-yellow-400 flex-shrink-0 mt-0.5" />
          <div className="text-gray-300 text-sm">
            The Energy Discovery Engine is experimental. Results are for demonstration purposes.
            Live data requires an authenticated account.
          </div>
        </div>
      </div>
    </div>
  );
}
