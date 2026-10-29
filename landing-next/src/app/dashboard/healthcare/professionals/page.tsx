'use client';

import { useState, useEffect } from 'react';
import { Users, Activity, Heart, AlertTriangle } from 'lucide-react';

export default function HealthcareProfessionalsPage() {
  const [loading, setLoading] = useState(true);
  const [professionals, setProfessionals] = useState([
    {
      id: 1,
      name: 'Dr. María García',
      role: 'Cardiologist',
      department: 'Cardiology',
      wellbeingScore: 72,
      burnoutRisk: 'low',
      patientsThisWeek: 45,
    },
    {
      id: 2,
      name: 'Dr. Juan Martínez',
      role: 'Neurologist',
      department: 'Neurology',
      wellbeingScore: 58,
      burnoutRisk: 'high',
      patientsThisWeek: 62,
    },
    {
      id: 3,
      name: 'Dr. Ana López',
      role: 'Pediatrician',
      department: 'Pediatrics',
      wellbeingScore: 85,
      burnoutRisk: 'low',
      patientsThisWeek: 38,
    },
  ]);

  useEffect(() => {
    setLoading(false);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">Cargando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-2xl font-bold text-gray-900">Profesionales de Salud</h1>
          <p className="text-gray-600">Gestión de bienestar y burnout del personal médico</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid md:grid-cols-3 gap-6">
          {professionals.map((professional) => (
            <div key={professional.id} className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center">
                  <Users className="w-6 h-6 text-indigo-600" />
                </div>
                <div className="ml-3">
                  <h3 className="font-semibold text-gray-900">{professional.name}</h3>
                  <p className="text-sm text-gray-600">{professional.role}</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Departamento</span>
                  <span className="text-sm font-medium text-gray-900">{professional.department}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Bienestar</span>
                  <div className="flex items-center">
                    <Heart className="w-4 h-4 text-pink-500 mr-1" />
                    <span className="text-sm font-medium text-gray-900">
                      {professional.wellbeingScore}/100
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Riesgo Burnout</span>
                  <span
                    className={`text-sm font-medium ${
                      professional.burnoutRisk === 'high'
                        ? 'text-red-600'
                        : 'text-green-600'
                    }`}
                  >
                    {professional.burnoutRisk === 'high' ? (
                      <span className="flex items-center">
                        <AlertTriangle className="w-4 h-4 mr-1" />
                        Alto
                      </span>
                    ) : (
                      'Bajo'
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Pacientes/Semana</span>
                  <span className="text-sm font-medium text-gray-900">
                    {professional.patientsThisWeek}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
