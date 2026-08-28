'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';

interface Device {
  id: string;
  device_id: string;
  name: string;
  device_type?: string;
  platform?: string;
  last_heartbeat_at?: string;
  status?: string;
  created_at: string;
}

export default function DevicesListClient({ userId }: { userId: string }) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { session } = useAuthStore();

  useEffect(() => {
    const fetchDevices = async () => {
      try {
        setLoading(true);
        setError(null);

        // No fetchear antes de hidratar el store
        if (!session?.access_token) {
          return;
        }

        // Llamar API Express
        const apiUrl =
          process.env.NODE_ENV === 'production'
            ? `${process.env.NEXT_PUBLIC_API_URL || ''}/api/v1/devices`
            : 'http://localhost:3002/api/v1/devices';

        const response = await fetch(apiUrl, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
        });

        if (!response.ok) {
          throw new Error(`Error ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        setDevices(Array.isArray(data) ? data : data.devices || data.data || []);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error al cargar dispositivos';
        setError(message);
        console.error('Error fetching devices:', err);
      } finally {
        setLoading(false);
      }
    };

    if (session?.access_token) {
      fetchDevices();
    }
  }, [session?.access_token]);

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Nunca';
    const date = new Date(dateString);
    return date.toLocaleString('es-ES');
  };

  const getOnlineStatus = (lastHeartbeat?: string) => {
    if (!lastHeartbeat) return 'Sin conexión';
    const lastTime = new Date(lastHeartbeat).getTime();
    const now = new Date().getTime();
    const diffMinutes = (now - lastTime) / (1000 * 60);
    return diffMinutes < 2 ? '🟢 En línea' : '🔴 Sin conexión';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-gray-500">Cargando dispositivos...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg bg-red-50 p-4 text-red-700">
        <p className="font-medium">Error</p>
        <p className="text-sm">{error}</p>
      </div>
    );
  }

  if (devices.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-8 text-center">
        <p className="text-gray-500">No hay dispositivos registrados</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 overflow-hidden">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Nombre
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Plataforma
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Último heartbeat
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Estado
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Registrado
            </th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {devices.map((device) => (
            <tr key={device.id} className="hover:bg-gray-50">
              <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                {device.name || device.device_id.substring(0, 8)}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                {device.device_type || device.platform || 'Desconocido'}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                {formatDate(device.last_heartbeat_at)}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                {getOnlineStatus(device.last_heartbeat_at)}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                {formatDate(device.created_at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
