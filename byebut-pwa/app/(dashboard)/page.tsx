'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/authStore';
import apiClient from '@/lib/api/client';

interface DashboardSummary {
  children_count: number;
  devices_online: number;
  alerts_pending: number;
  last_update: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const { isAuthenticated, email, logout } = useAuthStore();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push('/login');
      return;
    }

    const fetchSummary = async () => {
      try {
        const response = await apiClient.get('/api/v1/dashboard/summary');
        setSummary(response.data);
      } catch (err: any) {
        setError('Error al cargar el dashboard');
        console.error('Dashboard error:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchSummary();
  }, [isAuthenticated, router]);

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Cargando...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center">
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">{email}</span>
              <button
                onClick={handleLogout}
                className="px-4 py-2 rounded-md bg-red-600 text-white hover:bg-red-700 transition"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-12 sm:px-6 lg:px-8">
        {error && (
          <div className="rounded-md bg-red-50 p-4 mb-6 text-red-700">
            {error}
          </div>
        )}

        {summary && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card: Children Count */}
            <div className="bg-white rounded-lg shadow p-6">
              <p className="text-gray-600 text-sm font-medium">Hijos</p>
              <p className="text-4xl font-bold text-gray-900 mt-2">
                {summary.children_count}
              </p>
            </div>

            {/* Card: Devices Online */}
            <div className="bg-white rounded-lg shadow p-6">
              <p className="text-gray-600 text-sm font-medium">Dispositivos en línea</p>
              <p className="text-4xl font-bold text-green-600 mt-2">
                {summary.devices_online}
              </p>
            </div>

            {/* Card: Alerts */}
            <div className="bg-white rounded-lg shadow p-6">
              <p className="text-gray-600 text-sm font-medium">Alertas pendientes</p>
              <p className="text-4xl font-bold text-red-600 mt-2">
                {summary.alerts_pending}
              </p>
            </div>
          </div>
        )}

        <div className="mt-12">
          <p className="text-center text-gray-600">
            Última actualización: {summary?.last_update ? new Date(summary.last_update).toLocaleString() : 'N/A'}
          </p>
        </div>
      </main>
    </div>
  );
}
