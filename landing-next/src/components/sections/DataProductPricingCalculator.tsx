// LEGACY / UNUSED — no importar en pages; candidato a archive

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Calculator, TrendingUp, Check, Sparkles } from 'lucide-react';

interface DataProduct {
  id: string;
  name: string;
  description: string;
  basePrice: number;
  features: string[];
}

const DATA_PRODUCTS: DataProduct[] = [
  {
    id: 'benchmark_productivity',
    name: 'Benchmark de Productividad',
    description: 'Compara tu productividad con promedios de la industria',
    basePrice: 50000,
    features: [
      'Comparación con 500+ empresas similares',
      'Métricas de productividad por departamento',
      'Reportes trimestrales',
      'Dashboard interactivo',
      'Soporte prioritario',
    ],
  },
  {
    id: 'burnout_analysis',
    name: 'Análisis de Burnout',
    description: 'Analiza el riesgo de burnout por departamentos',
    basePrice: 75000,
    features: [
      'Predicción de riesgo de burnout',
      'Análisis por departamento y rol',
      'Recomendaciones personalizadas',
      'Alertas en tiempo real',
      'Integración con RRHH',
    ],
  },
  {
    id: 'education_wellness',
    name: 'Bienestar Educativo',
    description: 'Insights de bienestar digital para escuelas',
    basePrice: 30000,
    features: [
      'Métricas de atención en aula',
      'Análisis por materia y nivel',
      'Reportes para directivos',
      'Recomendaciones pedagógicas',
      'Benchmarking entre escuelas',
    ],
  },
  {
    id: 'government_efficiency',
    name: 'Eficiencia Gubernamental',
    description: 'Benchmark de eficiencia de servicios públicos',
    basePrice: 100000,
    features: [
      'Eficiencia de servicios públicos',
      'Comparación inter-municipal',
      'Análisis de satisfacción ciudadana',
      'Dashboard de métricas',
      'Soporte especializado',
    ],
  },
];

export default function DataProductPricingCalculator() {
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [organizationSize, setOrganizationSize] = useState<number>(50);
  const [licenseType, setLicenseType] = useState<'anual' | 'ilimitada'>('anual');

  const toggleProduct = (productId: string) => {
    setSelectedProducts((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const calculateTotal = () => {
    let total = 0;
    selectedProducts.forEach((productId) => {
      const product = DATA_PRODUCTS.find((p) => p.id === productId);
      if (product) {
        total += product.basePrice;
      }
    });

    // Multiplier based on organization size
    const sizeMultiplier = organizationSize > 100 ? 1.5 : organizationSize > 50 ? 1.2 : 1.0;
    total *= sizeMultiplier;

    // Multiplicador por tipo de licencia
    const licenseMultiplier = licenseType === 'ilimitada' ? 2.0 : 1.0;
    total *= licenseMultiplier;

    return Math.round(total);
  };

  const getSelectedProducts = () => {
    return DATA_PRODUCTS.filter((p) => selectedProducts.includes(p.id));
  };

  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-lg">
          <Calculator className="w-6 h-6 text-white" />
        </div>
        <div>
          <h3 className="text-xl font-bold text-slate-900">Calculadora de Productos de Datos</h3>
          <p className="text-sm text-slate-600">
            Cotiza insights personalizados para tu organización
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Tamaño de Organización (empleados/dispositivos)
          </label>
          <input
            type="number"
            value={organizationSize}
            onChange={(e) => setOrganizationSize(parseInt(e.target.value) || 1)}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            min="1"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">Tipo de Licencia</label>
          <select
            value={licenseType}
            onChange={(e) => setLicenseType(e.target.value as 'anual' | 'ilimitada')}
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="anual">Anual (Renovable)</option>
            <option value="ilimitada">Ilimitado (Acceso Vitalicio)</option>
          </select>
        </div>
      </div>

      <div className="mb-6">
        <h4 className="text-sm font-medium text-slate-700 mb-3">
          Selecciona los Productos de Datos:
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DATA_PRODUCTS.map((product) => (
            <div
              key={product.id}
              onClick={() => toggleProduct(product.id)}
              className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                selectedProducts.includes(product.id)
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <h5 className="font-semibold text-gray-900">{product.name}</h5>
                  <p className="text-sm text-gray-600">{product.description}</p>
                </div>
                <div className="ml-2">
                  <div
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                      selectedProducts.includes(product.id)
                        ? 'border-blue-500 bg-blue-500'
                        : 'border-slate-300'
                    }`}
                  >
                    {selectedProducts.includes(product.id) && (
                      <Check className="w-4 h-4 text-white" />
                    )}
                  </div>
                </div>
              </div>
              <div className="text-lg font-bold text-blue-600">
                {product.basePrice.toLocaleString('en-US')}
              </div>
            </div>
          ))}
        </div>
      </div>

      {selectedProducts.length > 0 && (
        <div className="bg-gradient-to-r from-blue-50 to-violet-50 rounded-xl p-6 border border-blue-200">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            <h4 className="font-semibold text-slate-900">Resumen de Cotización</h4>
          </div>

          <div className="space-y-2 mb-4">
            {getSelectedProducts().map((product) => (
              <div key={product.id} className="flex justify-between text-sm">
                <span className="text-slate-700">{product.name}</span>
                <span className="font-medium text-slate-900">
                  ${product.basePrice.toLocaleString('en-US')}
                </span>
              </div>
            ))}
            <div className="border-t border-slate-200 pt-2 mt-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-700">
                  Multiplicador por tamaño ({organizationSize})
                </span>
                <span className="font-medium text-slate-900">
                  {organizationSize > 100 ? 'x1.5' : organizationSize > 50 ? 'x1.2' : 'x1.0'}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-700">Multiplicador por licencia ({licenseType})</span>
                <span className="font-medium text-slate-900">
                  {licenseType === 'ilimitada' ? 'x2.0' : 'x1.0'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-blue-200">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-500" />
              <span className="text-sm font-medium text-slate-700">Total Anual Estimado:</span>
            </div>
            <div className="text-3xl font-bold text-blue-600">
              ${calculateTotal().toLocaleString('en-US')}
            </div>
          </div>

          <Link
            href="/contact"
            className="block w-full mt-4 px-6 py-3 bg-gradient-to-r from-blue-600 to-violet-600 text-white rounded-lg hover:from-blue-500 hover:to-violet-500 transition-all font-semibold text-center"
          >
            Solicitar Cotización Personalizada
          </Link>
        </div>
      )}
    </div>
  );
}
