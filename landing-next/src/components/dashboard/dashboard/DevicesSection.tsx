/**
 * DevicesSection - Gestión de dispositivos regulares
 * Extraído de AllDashboard.tsx para simplificar la arquitectura
 */

import { useState } from 'react';
import { Plus, RefreshCw, Smartphone, QrCode, Settings } from 'lucide-react';
import { devicesApi, type Device } from '@/lib/api';
import ChildDeviceCard from './ChildDeviceCard';
import { EmptyDevicesState } from '@/components/ui/EmptyState';

interface DevicesSectionProps {
  devices: Device[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onToggleDevice: (deviceId: string) => Promise<void>;
  onLinkDevice: () => void;
}

export default function DevicesSection({
  devices,
  loading,
  error,
  onRefresh,
  onToggleDevice,
  onLinkDevice,
}: DevicesSectionProps) {
  const [showSettings, setShowSettings] = useState(false);

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <div className="flex items-center justify-center py-12">
          <RefreshCw className="w-8 h-8 animate-spin text-slate-400" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <div className="text-center py-8 text-red-500">
          <p>Error: {error}</p>
          <button
            onClick={onRefresh}
            className="mt-3 text-sm text-blue-600 hover:text-blue-800"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (devices.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <EmptyDevicesState onAddDevice={onLinkDevice} />
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Dispositivos
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Gestiona tus dispositivos conectados
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
            title="Actualizar"
          >
            <RefreshCw className="w-4 h-4 text-slate-600 dark:text-slate-400" />
          </button>
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
            title="Configuración"
          >
            <Settings className="w-4 h-4 text-slate-600 dark:text-slate-400" />
          </button>
          <button
            onClick={onLinkDevice}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Añadir</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {devices.map((device) => (
          <ChildDeviceCard
            key={device.id}
            device={device}
            onToggle={() => onToggleDevice(String(device.id))}
          />
        ))}
      </div>

      {showSettings && (
        <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
          <h3 className="font-medium text-slate-900 dark:text-white mb-4">
            Configuración de dispositivos
          </h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
              <div className="flex items-center gap-3">
                <QrCode className="w-5 h-5 text-slate-600 dark:text-slate-400" />
                <span className="text-sm text-slate-700 dark:text-slate-300">
                  Escanear código QR
                </span>
              </div>
              <button className="text-sm text-emerald-600 hover:text-emerald-700">
                Escanear
              </button>
            </div>
            <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
              <div className="flex items-center gap-3">
                <Smartphone className="w-5 h-5 text-slate-600 dark:text-slate-400" />
                <span className="text-sm text-slate-700 dark:text-slate-300">
                  Gestión nativa
                </span>
              </div>
              <button className="text-sm text-emerald-600 hover:text-emerald-700">
                Configurar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}