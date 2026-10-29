'use client';

import { useState, useEffect } from 'react';
import { Building2, Users, Activity, Heart } from 'lucide-react';

export default function HealthcareDepartmentsPage() {
  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState([
    {
      id: 1,
      name: 'Cardiology',
      head: 'Dr. María García',
      staffCount: 12,
      avgWellbeingScore: 75,
      burnoutAlerts: 2,
      patientSatisfaction: 82,
    },
    {
      id: 2,
      name: 'Neurology',
      head: 'Dr. Juan Martínez',
      staffCount: 8,
      avgWellbeingScore: 62,
      burnoutAlerts: 5,
      patientSatisfaction: 78,
    },
    {
      id: 3,
      name: 'Pediatrics',
      head: 'Dr. Ana López',
      staffCount: 15,
      avgWellbeingScore: 84,
      burnoutAlerts: 1,
      patientSatisfaction: 91,
    },
    {
      id: 4,
      name: 'Emergency',
      head: 'Dr. Carlos Ruiz',
      staffCount: 20,
      avgWellbeingScore: 58,
      burnoutAlerts: 8,
      patientSatisfaction: 74,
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
          <h1 className="text-2xl font-bold text-gray-900">Departamentos</h1>
          <p className="text-gray-600">Gestión de departamentos y métricas de bienestar</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid md:grid-cols-2 gap-6">
          {departments.map((department) => (
            <div key={department.id} className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center mb-4">
                <div className="w-12 h-12 bg-indigo-100 rounded-full flex items-center justify-center">
                  <Building2 className="w-6 h-6 text-indigo-600" />
                </div>
                <div className="ml-3">
                  <h3 className="font-semibold text-gray-900">{department.name}</h3>
                  <p className="text-sm text-gray-600">Jefe: {department.head}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-blue-50 rounded-lg p-3">
                  <div className="flex items-center">
                    <Users className="w-4 h-4 text-blue-600 mr-2" />
                    <span className="text-sm text-blue-700">Personal</span>
                  </div>
                  <div className="text-xl font-bold text-blue-900 mt-1">
                    {department.staffCount}
                  </div>
                </div>

                <div className="bg-pink-50 rounded-lg p-3">
                  <div className="flex items-center">
                    <Heart className="w-4 h-4 text-pink-600 mr-2" />
                    <span className="text-sm text-pink-700">Bienestar</span>
                  </div>
                  <div className="text-xl font-bold text-pink-900 mt-1">
                    {department.avgWellbeingScore}/100
                  </div>
                </div>

                <div className="bg-orange-50 rounded-lg p-3">
                  <div className="flex items-center">
                    <Activity className="w-4 h-4 text-orange-600 mr-2" />
                    <span className="text-sm text-orange-700">Alertas</span>
                  </div>
                  <div className="text-xl font-bold text-orange-900 mt-1">
                    {department.burnoutAlerts}
                  </div>
                </div>

                <div className="bg-green-50 rounded-lg p-3">
                  <div className="flex items-center">
                    <span className="text-sm text-green-700">Satisfacción</span>
                  </div>
                  <div className="text-xl font-bold text-green-900 mt-1">
                    {department.patientSatisfaction}%
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
