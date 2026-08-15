'use client';

import { useState } from 'react';
import { contextApi } from '@/lib/api';

export default function EnterpriseOnboardingPage() {
  const [step, setStep] = useState(1);
  const [contextType, setContextType] = useState('');
  const [deviceCount, setDeviceCount] = useState(0);
  const [organizationName, setOrganizationName] = useState('');
  const [pricing, setPricing] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const enterpriseContexts = [
    {
      id: 'EnterpriseSoftware',
      name: 'Productividad',
      description: 'Optimizar productividad en ambientes de desarrollo y tecnología',
      icon: '💻',
    },
    {
      id: 'EnterpriseRemote',
      name: 'Trabajo Remoto',
      description: 'Gestión de laptops corporativas en ambientes de trabajo remoto',
      icon: '🏠',
    },
    {
      id: 'EnterpriseOffice',
      name: 'Oficinas Corporativas',
      description: 'Políticas de uso de dispositivos en oficinas corporativas',
      icon: '🏢',
    },
    {
      id: 'EnterpriseCallCenter',
      name: 'Call Center',
      description: 'Monitoreo de productividad en atención al cliente',
      icon: '📞',
    },
    {
      id: 'EnterpriseFinancial',
      name: 'Financiera/Aseguradora',
      description: 'Gestión de dispositivos con datos sensibles',
      icon: '🔒',
    },
  ];

  const handleContextSelect = async (contextId: string) => {
    setContextType(contextId);
    setStep(2);
  };

  const handleGetPricing = async () => {
    setLoading(true);
    try {
      const response = await contextApi.getPricing({
        context_type: contextType,
        device_count: deviceCount,
      });
      if (response.data) {
        setPricing(response.data);
        setStep(3);
      }
    } catch (error) {
      console.error('Error getting pricing:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleContactSales = () => {
    // En producción, esto enviaría un email o abriría un CRM
    window.location.href = 'mailto:contacto@byebut.com?subject=Enterprise Inquiry';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full bg-white rounded-2xl shadow-2xl p-8">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">
            Onboarding Empresarial
          </h1>
          <p className="text-gray-600">
            Configura ByeBut para optimizar la productividad de tu organización
          </p>
        </div>

        {step === 1 && (
          <div>
            <h2 className="text-2xl font-semibold mb-6 text-gray-800">
              ¿Cuál es tu contexto principal?
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {enterpriseContexts.map((context) => (
                <button
                  key={context.id}
                  onClick={() => handleContextSelect(context.id)}
                  className="p-6 border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all text-left"
                >
                  <div className="text-3xl mb-2">{context.icon}</div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-1">
                    {context.name}
                  </h3>
                  <p className="text-sm text-gray-600">{context.description}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 className="text-2xl font-semibold mb-6 text-gray-800">
              Información de la Organización
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Nombre de la Organización
                </label>
                <input
                  type="text"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Ej: Tech Solutions Inc."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Cantidad de Dispositivos
                </label>
                <input
                  type="number"
                  value={deviceCount}
                  onChange={(e) => setDeviceCount(parseInt(e.target.value) || 0)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Ej: 50"
                  min="1"
                />
              </div>
              <div className="flex gap-4">
                <button
                  onClick={() => setStep(1)}
                  className="flex-1 px-6 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Atrás
                </button>
                <button
                  onClick={handleGetPricing}
                  disabled={!organizationName || deviceCount === 0 || loading}
                  className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'Calculando...' : 'Ver Pricing'}
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 3 && pricing && (
          <div>
            <h2 className="text-2xl font-semibold mb-6 text-gray-800">
              Tu Plan Personalizado
            </h2>
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-6 mb-6">
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <p className="text-sm text-gray-600">Setup Fee</p>
                  <p className="text-2xl font-bold text-gray-900">
                    ${pricing.setup_fee.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Costo Mensual por Dispositivo</p>
                  <p className="text-2xl font-bold text-gray-900">
                    ${(pricing.monthly_device_cost / deviceCount).toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Costo Mensual Total</p>
                  <p className="text-2xl font-bold text-gray-900">
                    ${pricing.monthly_total_cost.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Costo Anual Total</p>
                  <p className="text-2xl font-bold text-gray-900">
                    ${pricing.annual_total_cost.toFixed(2)}
                  </p>
                </div>
              </div>
              <p className="text-sm text-gray-600">{pricing.summary}</p>
            </div>
            <div className="space-y-4">
              <button
                onClick={handleContactSales}
                className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold"
              >
                Contactar Ventas
              </button>
              <button
                onClick={() => setStep(2)}
                className="w-full px-6 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Modificar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
