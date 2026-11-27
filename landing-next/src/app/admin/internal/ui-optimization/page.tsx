'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Sparkles, TrendingUp, CheckCircle, Clock } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface UIPrediction {
  prediction_id: string;
  timestamp: string;
  overall_score: number;
  color_analysis: {
    accessibility_score: number;
    suggested_improvements: Array<{
      element: string;
      suggested_foreground?: string;
      rationale: string;
    }>;
  };
  layout_analysis: {
    layout_score: number;
    suggested_improvements: Array<{
      area: string;
      change: string;
      expected_impact: string;
    }>;
  };
  conversion_predictions: {
    current_conversion_rate: number;
    predicted_conversion_rate: number;
    improvement_percentage: number;
  };
  priority_actions: Array<{
    category: string;
    description: string;
    effort: string;
    impact: string;
    estimated_conversion_lift: number;
  }>;
}

interface ABTest {
  test_id: string;
  name: string;
  status: string;
  metrics: {
    total_visitors: number;
    total_conversions: number;
  };
}

export default function UIOptimizationDashboard() {
  const [predictions, setPredictions] = useState<UIPrediction[]>([]);
  const [abTests, setABTests] = useState<ABTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [generatingPrediction, setGeneratingPrediction] = useState(false);

  useEffect(() => {
    fetchPredictions();
    fetchABTests();
  }, []);

  const fetchPredictions = async () => {
    try {
      const response = await authenticatedFetch('/api/v1/ui-optimization/status');
      const data = await response.json();
      setPredictions(data.active_predictions || []);
    } catch (error) {
      console.error('Error fetching predictions:', error);
    } finally {
      setLoading(false);
    }
  };

  // No existe backend de A/B tests todavía — la lista queda vacía
  // (estado honesto) en vez de mostrar un test inventado.
  const fetchABTests = async () => {
    setABTests([]);
  };

  const generateNewPrediction = async () => {
    setGeneratingPrediction(true);
    try {
      const response = await authenticatedFetch('/api/v1/ui-optimization/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          page_type: 'landing',
          user_segment: 'families',
        }),
      });
      const data = await response.json();
      if (data.success && data.prediction) {
        setPredictions([data.prediction, ...predictions]);
      }
    } catch (error) {
      console.error('Error generating prediction:', error);
    } finally {
      setGeneratingPrediction(false);
    }
  };

  const executeUIChanges = async (predictionId: string) => {
    // auto_apply modifica código del repo — confirmar antes de ejecutar.
    if (
      !window.confirm(
        'Esto aplica los cambios de UI directamente sobre el código (auto_apply). ¿Continuar?'
      )
    ) {
      return;
    }
    try {
      const response = await authenticatedFetch('/api/v1/ui-optimization/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prediction_id: predictionId,
          auto_apply: true,
          create_backup: true,
        }),
      });
      const data = await response.json();
      if (data.success) {
        alert('Cambios aplicados exitosamente');
      } else {
        alert(data.error || 'El sidecar rechazó la ejecución');
      }
    } catch (error) {
      console.error('Error executing UI changes:', error);
      alert('Error aplicando cambios');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#10B981] mx-auto mb-4"></div>
          <p className="text-slate-400">Cargando dashboard de optimización UI...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F19] p-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-100 mb-2">Dashboard de Optimización UI</h1>
          <p className="text-slate-400">
            Monitoreo y ejecución de predicciones de interfaz mediante Agente Rust
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-400">
                Predicciones Activas
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-[#10B981]">{predictions.length}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-400">
                Tests A/B Corriendo
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-[#C9A227]">{abTests.length}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-400">Score Promedio</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-[#3B82F6]">
                {predictions.length > 0
                  ? (
                      predictions.reduce((sum, p) => sum + p.overall_score, 0) / predictions.length
                    ).toFixed(2)
                  : '0.00'}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-400">
                Mejora Conversión
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-[#10B981]">
                {predictions.length > 0 && predictions[0]?.conversion_predictions
                  ? `+${predictions[0].conversion_predictions.improvement_percentage.toFixed(1)}%`
                  : '+0.0%'}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="mb-6 flex justify-between items-center">
          <h2 className="text-xl font-semibold text-slate-100">Predicciones de UI</h2>
          <Button
            onClick={generateNewPrediction}
            disabled={generatingPrediction}
            className="bg-[#10B981] hover:bg-[#0d9668] text-white"
          >
            {generatingPrediction ? (
              <>
                <Clock className="w-4 h-4 mr-2 animate-spin" />
                Generando...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 mr-2" />
                Generar Nueva Predicción
              </>
            )}
          </Button>
        </div>

        <Tabs defaultValue="predictions" className="mb-8">
          <TabsList>
            <TabsTrigger value="predictions">Predicciones</TabsTrigger>
            <TabsTrigger value="ab-tests">Tests A/B</TabsTrigger>
            <TabsTrigger value="history">Historial</TabsTrigger>
          </TabsList>

          <TabsContent value="predictions" className="space-y-6">
            {predictions.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center">
                  <Sparkles className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-slate-400 mb-4">
                    No hay predicciones activas. Genera una nueva predicción para comenzar.
                  </p>
                  <Button
                    onClick={generateNewPrediction}
                    disabled={generatingPrediction}
                    variant="outline"
                  >
                    Generar Primera Predicción
                  </Button>
                </CardContent>
              </Card>
            ) : (
              predictions.map((prediction) => (
                <Card key={prediction.prediction_id}>
                  <CardHeader>
                    <div className="flex justify-between items-start">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          <Sparkles className="w-5 h-5 text-[#10B981]" />
                          Predicción #{prediction.prediction_id.slice(0, 8)}
                        </CardTitle>
                        <CardDescription>
                          {new Date(prediction.timestamp).toLocaleString('es-ES')}
                        </CardDescription>
                      </div>
                      <Badge variant={prediction.overall_score >= 0.8 ? 'default' : 'secondary'}>
                        Score: {prediction.overall_score.toFixed(2)}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                      <div className="bg-[#0B0F19] p-4 rounded-lg">
                        <div className="text-sm text-slate-400 mb-1">Accesibilidad</div>
                        <div className="text-2xl font-bold text-[#10B981]">
                          {(prediction.color_analysis.accessibility_score * 100).toFixed(0)}%
                        </div>
                      </div>
                      <div className="bg-[#0B0F19] p-4 rounded-lg">
                        <div className="text-sm text-slate-400 mb-1">Layout</div>
                        <div className="text-2xl font-bold text-[#3B82F6]">
                          {(prediction.layout_analysis.layout_score * 100).toFixed(0)}%
                        </div>
                      </div>
                      <div className="bg-[#0B0F19] p-4 rounded-lg">
                        <div className="text-sm text-slate-400 mb-1">Conversión</div>
                        <div className="text-2xl font-bold text-[#C9A227]">
                          +{prediction.conversion_predictions.improvement_percentage.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    <div className="mb-6">
                      <h4 className="font-semibold mb-3 flex items-center gap-2">
                        <TrendingUp className="w-4 h-4" />
                        Acciones Prioritarias
                      </h4>
                      <div className="space-y-2">
                        {prediction.priority_actions.slice(0, 3).map((action, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-3 p-3 bg-[#0B0F19] rounded-lg"
                          >
                            <Badge variant="outline">{action.category}</Badge>
                            <div className="flex-1">
                              <p className="text-sm font-medium">{action.description}</p>
                              <div className="flex gap-4 mt-1 text-xs text-slate-400">
                                <span>Esfuerzo: {action.effort}</span>
                                <span>Impacto: {action.impact}</span>
                                <span>
                                  Lift: +{(action.estimated_conversion_lift * 100).toFixed(1)}%
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <Button
                        onClick={() => executeUIChanges(prediction.prediction_id)}
                        className="bg-[#10B981] hover:bg-[#0d9668] text-white"
                      >
                        <CheckCircle className="w-4 h-4 mr-2" />
                        Aplicar Cambios
                      </Button>
                      <Button
                        variant="outline"
                        disabled
                        title="No hay backend de A/B testing implementado todavía"
                      >
                        Crear Test A/B
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="ab-tests">
            <Card>
              <CardHeader>
                <CardTitle>Tests A/B Activos</CardTitle>
                <CardDescription>
                  Monitoreo de experimentos de optimización de conversión
                </CardDescription>
              </CardHeader>
              <CardContent>
                {abTests.length === 0 ? (
                  <p className="text-slate-400 text-center py-8">
                    No hay tests A/B activos actualmente.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {abTests.map((test) => (
                      <div key={test.test_id} className="border rounded-lg p-4">
                        <div className="flex justify-between items-start mb-3">
                          <div>
                            <h4 className="font-semibold">{test.name}</h4>
                            <p className="text-sm text-slate-400">ID: {test.test_id}</p>
                          </div>
                          <Badge variant={test.status === 'running' ? 'default' : 'secondary'}>
                            {test.status}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <span className="text-slate-400">Visitantes:</span>{' '}
                            <span className="font-semibold">{test.metrics.total_visitors}</span>
                          </div>
                          <div>
                            <span className="text-slate-400">Conversiones:</span>{' '}
                            <span className="font-semibold">{test.metrics.total_conversions}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history">
            <Card>
              <CardHeader>
                <CardTitle>Historial de Cambios</CardTitle>
                <CardDescription>Timeline de optimizaciones aplicadas</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-slate-400 text-center py-8">
                  El historial estará disponible después de aplicar los primeros cambios.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
