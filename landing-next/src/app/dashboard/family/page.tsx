'use client';

import { useState, useEffect } from 'react';
import { Monitor, TrendingUp, Shield, Zap, Heart, Clock, Award } from 'lucide-react';

export default function FamilyDashboard() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    devices: [
      { id: 1, name: 'TV Sala', status: 'online', screenTime: 120, limit: 180, curfew: '21:00' },
      { id: 2, name: 'Laptop Juan', status: 'online', screenTime: 90, limit: 120, curfew: '22:00' },
      {
        id: 3,
        name: 'Phone Sofia',
        status: 'offline',
        screenTime: 45,
        limit: 120,
        curfew: '21:00',
      },
    ],
    energySavings: {
      kwhSaved: 45.2,
      co2Avoided: 10.5,
      costSavings: 6.78,
    },
    familyWellbeing: {
      sleepQuality: 85,
      studyTime: 72,
      digitalWellbeingScore: 78,
    },
    carbonCertificate: {
      eligible: true,
      certificateId: 'BB-FAM-2024-001',
    },
  });

  useEffect(() => {
    // TODO: Fetch real data from Rust sidecar API
    // fetch('http://localhost:8080/api/dashboard/family/user-id')
    //   .then(res => res.json())
    //   .then(setData)
    //   .finally(() => setLoading(false));
    setLoading(false);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">Cargando dashboard...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-2xl font-bold text-gray-900">Dashboard Familiar</h1>
          <p className="text-gray-600">Control de dispositivos + wellbeing + energía</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Device Status Panel */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center">
              <Monitor className="w-5 h-5 mr-2" />
              Estado de Dispositivos
            </h2>
            <button className="text-indigo-600 hover:text-indigo-700 text-sm font-medium">
              + Agregar Dispositivo
            </button>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {data.devices.map((device) => (
              <div key={device.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium text-gray-900">{device.name}</span>
                  <span
                    className={`text-xs px-2 py-1 rounded-full ${
                      device.status === 'online'
                        ? 'bg-green-100 text-green-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    {device.status}
                  </span>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Screen time hoy:</span>
                    <span className="text-gray-900">
                      {device.screenTime} / {device.limit} min
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Curfew:</span>
                    <span className="text-gray-900">{device.curfew}</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-indigo-600 h-2 rounded-full"
                      style={{ width: `${(device.screenTime / device.limit) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Energy Savings */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Zap className="w-5 h-5 mr-2" />
            Ahorro Energético
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-green-50 rounded-lg p-4">
              <div className="text-sm text-green-700 mb-1">KWh Ahorrados (mes)</div>
              <div className="text-2xl font-bold text-green-900">
                {data.energySavings.kwhSaved} kWh
              </div>
            </div>
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="text-sm text-blue-700 mb-1">CO₂ Evitado (mes)</div>
              <div className="text-2xl font-bold text-blue-900">
                {data.energySavings.co2Avoided} kg
              </div>
            </div>
            <div className="bg-yellow-50 rounded-lg p-4">
              <div className="text-sm text-yellow-700 mb-1">Ahorro $ (mes)</div>
              <div className="text-2xl font-bold text-yellow-900">
                ${data.energySavings.costSavings}
              </div>
            </div>
          </div>
        </div>

        {/* Family Wellbeing */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Heart className="w-5 h-5 mr-2" />
            Bienestar Familiar
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-purple-50 rounded-lg p-4">
              <div className="text-sm text-purple-700 mb-1">Calidad de Sueño</div>
              <div className="text-2xl font-bold text-purple-900">
                {data.familyWellbeing.sleepQuality}%
              </div>
            </div>
            <div className="bg-pink-50 rounded-lg p-4">
              <div className="text-sm text-pink-700 mb-1">Tiempo de Estudio</div>
              <div className="text-2xl font-bold text-pink-900">
                {data.familyWellbeing.studyTime}%
              </div>
            </div>
            <div className="bg-indigo-50 rounded-lg p-4">
              <div className="text-sm text-indigo-700 mb-1">Score Digital Wellbeing</div>
              <div className="text-2xl font-bold text-indigo-900">
                {data.familyWellbeing.digitalWellbeingScore}/100
              </div>
            </div>
          </div>
        </div>

        {/* Carbon Certificate */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Award className="w-5 h-5 mr-2" />
            Certificado de Carbono
          </h2>
          {data.carbonCertificate.eligible ? (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-green-700 mb-1">Certificado ID</div>
                  <div className="text-lg font-semibold text-green-900">
                    {data.carbonCertificate.certificateId}
                  </div>
                </div>
                <button className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">
                  Descargar PDF
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <div className="text-sm text-gray-600">
                Aún no eres elegible para certificado. Necesitas 30 días de tracking continuo.
              </div>
            </div>
          )}
        </div>

        {/* Curfew Schedule */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Clock className="w-5 h-5 mr-2" />
            Horarios de Curfew
          </h2>
          <div className="space-y-2">
            {data.devices.map((device) => (
              <div
                key={device.id}
                className="flex items-center justify-between bg-gray-50 p-3 rounded-lg"
              >
                <span className="text-gray-900">{device.name}</span>
                <div className="flex items-center gap-2">
                  <span className="text-gray-600">{device.curfew}</span>
                  <button className="text-indigo-600 hover:text-indigo-700 text-sm">Editar</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Content Filtering */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
            <Shield className="w-5 h-5 mr-2" />
            Filtrado de Contenido
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-red-50 rounded-lg p-4">
              <div className="text-sm text-red-700 mb-1">Bloqueos Hoy</div>
              <div className="text-2xl font-bold text-red-900">12</div>
            </div>
            <div className="bg-orange-50 rounded-lg p-4">
              <div className="text-sm text-orange-700 mb-1">Categorías Bloqueadas</div>
              <div className="text-2xl font-bold text-orange-900">5</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
