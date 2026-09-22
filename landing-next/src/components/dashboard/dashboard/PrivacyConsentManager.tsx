'use client';

// Performance optimization applied: Optimize maintainability
// Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

import { useState } from 'react';
import { Shield, Check, X, Info, ChevronDown, ChevronUp } from 'lucide-react';

// Constants
const CONSENT_CATEGORIES = [
  {
    id: 'usage_analytics',
    name: 'Uso y Productividad',
    description: 'Análisis de mi tiempo de pantalla y productividad para generar insights personales',
    enabled: true,
    required: true,
  },
  {
    id: 'aggregated_benchmarking',
    name: 'Benchmarking Agregado',
    description: 'Compartir datos anonimizados para compararme con empresas similares (puedo revocar)',
    enabled: false,
    required: false,
  },
  {
    id: 'improvement_consent',
    name: 'Mejora del Servicio',
    description: 'Usar mis datos para mejorar algoritmos y modelos de IA',
    enabled: true,
    required: false,
  },
  {
    id: 'research_consent',
    name: 'Investigación y Reports',
    description: 'Incluir mis datos anonimizados en reports de bienestar digital (puedo revocar)',
    enabled: false,
    required: false,
  },
] as const;

interface ConsentCategory {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  required: boolean;
}

export default function PrivacyConsentManager() {
  const [consents, setConsents] = useState<ConsentCategory[]>(CONSENT_CATEGORIES);

  const toggleConsent = (id: string) => {
    setConsents(prev => prev.map(c => 
      c.id === id && !c.required ? { ...c, enabled: !c.enabled } : c
    ));
  };

  const handleSave = () => {
    // En producción, esto enviaría el consentimiento al backend
    console.log('Consents saved:', consents);
    alert('Preferencias de privacidad guardadas');
  };

  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-lg">
          <Shield className="w-6 h-6 text-white" />
        </div>
        <div>
          <h3 className="text-xl font-bold text-gray-900">Control de Privacidad</h3>
          <p className="text-sm text-gray-600">Gestiona cómo usamos tus datos</p>
        </div>
      </div>

      <div className="space-y-4">
        {consents.map((consent) => (
          <div
            key={consent.id}
            className={`p-4 rounded-lg border-2 transition-all ${
              consent.enabled 
                ? 'border-blue-200 bg-blue-50' 
                : 'border-gray-200 bg-gray-50'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h4 className="font-semibold text-gray-900">{consent.name}</h4>
                  {consent.required && (
                    <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">
                      Requerido
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-600">{consent.description}</p>
              </div>
              <button
                onClick={() => toggleConsent(consent.id)}
                disabled={consent.required}
                className={`ml-4 p-2 rounded-lg transition-colors ${
                  consent.enabled
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                } ${consent.required ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                {consent.enabled ? <Check className="w-5 h-5" /> : <X className="w-5 h-5" />}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 p-4 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-lg border border-emerald-200">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-emerald-600 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-emerald-800">
            <p className="font-semibold mb-1">Compromiso de Privacidad</p>
            <p>
              Los datos solo se comparten según la modalidad de almacenamiento y los consentimientos
              activos. La modalidad local mantiene la telemetría detallada en el dispositivo; cloud e
              hybrid pueden sincronizar datos seleccionados con proveedores remotos. Puedes revocar tu
              consentimiento desde este panel, sujeto a las obligaciones legales de conservación.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 flex gap-4">
        <button
          onClick={handleSave}
          className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold"
        >
          Guardar Preferencias
        </button>
        <a
          href="/privacy-updated"
          className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-center font-semibold"
        >
          Ver Política de Privacidad
        </a>
      </div>
    </div>
  );
}
