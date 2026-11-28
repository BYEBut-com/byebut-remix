'use client';

import { useState } from 'react';

interface ROIInput {
  label: string;
  type: 'number' | 'select';
  defaultValue?: number;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
}

interface VerticalROIProps {
  inputs: Record<string, ROIInput>;
  calculate: (values: Record<string, number>) => {
    savings: number;
    unit: string;
    timeframe: string;
    co2Savings?: number;
  };
  gradient?: string;
}

export default function VerticalROICalculator({
  inputs,
  calculate,
  gradient = 'from-indigo-600 to-purple-600',
}: VerticalROIProps) {
  const [values, setValues] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    Object.entries(inputs).forEach(([key, config]) => {
      initial[key] = config.defaultValue || 0;
    });
    return initial;
  });

  const [result, setResult] = useState<{
    savings: number;
    unit: string;
    timeframe: string;
    co2Savings?: number;
  } | null>(null);

  const handleCalculate = () => {
    setResult(calculate(values));
  };

  const handleInputChange = (key: string, value: string) => {
    setValues((prev) => ({
      ...prev,
      [key]: parseFloat(value) || 0,
    }));
  };

  return (
    <section className="bg-gray-50 py-16">
      <div className="w-full max-w-4xl mx-auto px-6 sm:px-8 lg:px-12">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Calculadora de ROI</h2>
          <p className="text-xl text-gray-600">Calcula el ahorro potencial con ByeBut</p>
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-8">
          <div className="grid md:grid-cols-2 gap-6 mb-8">
            {Object.entries(inputs).map(([key, config]) => (
              <div key={key}>
                <label
                  htmlFor={`roi-${key}`}
                  className="block text-sm font-medium text-gray-700 mb-2"
                >
                  {config.label}
                </label>
                {config.type === 'select' ? (
                  <select
                    id={`roi-${key}`}
                    name={key}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    onChange={(e) => handleInputChange(key, e.target.value)}
                    defaultValue={config.defaultValue?.toString()}
                  >
                    {config.options?.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`roi-${key}`}
                    name={key}
                    type="number"
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    min={config.min}
                    max={config.max}
                    value={values[key]}
                    onChange={(e) => handleInputChange(key, e.target.value)}
                  />
                )}
              </div>
            ))}
          </div>

          <button
            onClick={handleCalculate}
            className={`w-full bg-gradient-to-r ${gradient} text-white py-4 rounded-lg font-semibold hover:opacity-90 transition-opacity`}
          >
            Calcular Ahorro
          </button>

          {result && (
            <div className={`mt-8 bg-gradient-to-r ${gradient} rounded-xl p-6 text-white`}>
              <div className="text-center">
                <div className="text-4xl font-bold mb-2">
                  ${result.savings.toLocaleString()} {result.unit}
                </div>
                <div className="text-lg opacity-90">Ahorro estimado {result.timeframe}</div>
                {result.co2Savings && (
                  <div className="mt-4 text-sm opacity-80">
                    + {result.co2Savings.toLocaleString()} kg CO₂ ahorrados
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
