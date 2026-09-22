'use client';

import { useState } from 'react';
import { useImperialIntelligence, OptimizationPrediction } from '@/hooks/useImperialIntelligence';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
// import { Button } from '@/components/ui/Button';
import { Activity, AlertTriangle, Zap, Code, TrendingUp } from 'lucide-react';

export default function PredictionsPage() {
  // Force reload
  const { scanCodebase, generatePredictions, isLoading, error } = useImperialIntelligence();
  const [predictions, setPredictions] = useState<OptimizationPrediction[]>([]);

  const handleScan = async () => {
    const result = await scanCodebase(true);
    if (result) {
      const predictions = await generatePredictions('code', 10);
      if (predictions) {
        setPredictions(predictions);
      }
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold mb-4">Prediction Engine</h1>
      <button
        onClick={handleScan}
        disabled={isLoading}
        className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
      >
        <Activity className="w-4 h-4 mr-2 inline" />
        Scan Codebase
      </button>
      {error && <p className="text-red-500 mt-4">{error}</p>}
      {predictions.length > 0 && (
        <div className="mt-6 space-y-4">
          {predictions.map(p => (
            <Card key={p.id}>
              <CardHeader>
                <CardTitle>{p.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p>{p.description}</p>
                <p className="mt-2">Priority: {p.priority_score.toFixed(0)}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}