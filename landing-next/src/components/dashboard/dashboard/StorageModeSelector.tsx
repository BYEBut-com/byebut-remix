'use client';

import { useState, useEffect } from 'react';
import { Shield, Cloud, Database, Zap, Lock, AlertTriangle } from 'lucide-react';

interface StorageModeSelectorProps {
  userId?: string;
}

type StorageMode = 'local' | 'cloud' | 'hybrid';

interface StorageModeInfo {
  name: string;
  description: string;
  icon: React.ReactNode;
  benefits: string[];
  drawbacks: string[];
  useCase: string;
  color: string;
}

const MODE_INFO: Record<StorageMode, StorageModeInfo> = {
  local: {
    name: 'Local-First',
    description: 'Todos los datos viven en el dispositivo. Máxima privacidad.',
    icon: <Lock className="w-6 h-6" />,
    benefits: [
      'Privacidad total - datos nunca salen del dispositivo',
      'Funciona sin internet',
      'Sin costos de servidor',
      'Cumplimiento perfecto con GDPR/LGPD',
      'Velocidad instantánea',
    ],
    drawbacks: [
      'Datos no accesibles desde otros dispositivos',
      'Pérdida de datos si dispositivo falla',
      'No puede ser backup automatizado',
      'Limitado a un dispositivo por usuario',
    ],
    useCase: 'Máxima privacidad, entornos sensibles, Plan Ceibal',
    color: 'emerald',
  },
  cloud: {
    name: 'Cloud',
    description: 'Todos los datos almacenados en la nube. Acceso desde cualquier lugar.',
    icon: <Cloud className="w-6 h-6" />,
    benefits: [
      'Acceso desde cualquier dispositivo',
      'Backup automático',
      'Sincronización multi-dispositivo',
      'Colaboración familiar',
      'Análisis centralizado',
    ],
    drawbacks: [
      'Requiere conexión internet',
      'Costos de servidor',
      'Riesgos de privacidad',
      'Dependencia de terceros',
    ],
    useCase: 'Familias multi-dispositivo, colaboración, analytics avanzados',
    color: 'blue',
  },
  hybrid: {
    name: 'Híbrido',
    description: 'Datos críticos local, analytics en nube. Balance perfecto.',
    icon: <Database className="w-6 h-6" />,
    benefits: [
      'Privacidad de datos sensibles',
      'Conveniencia de analytics en nube',
      'Funciona offline para datos críticos',
      'Backup automático de analytics',
      'Mejor de ambos mundos',
    ],
    drawbacks: [
      'Complejidad de configuración',
      'Costos moderados de servidor',
      'Más complejo de mantener',
      'Requiere sincronización',
    ],
    useCase: 'Balance entre privacidad y conveniencia, analytics avanzados',
    color: 'purple',
  },
};

export default function StorageModeSelector({ userId }: StorageModeSelectorProps) {
  const [currentMode, setCurrentMode] = useState<StorageMode>('cloud'); // Default documented in .env.example
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadMode = async () => {
      try {
        const response = await fetch('/api/storage/mode');
        if (response.ok) {
          const data = await response.json();
          setCurrentMode(data.mode === 'cloud' || data.mode === 'hybrid' ? data.mode : 'local');
        }
      } catch (err) {
        setError('Error al cargar modo de almacenamiento');
      } finally {
        setLoading(false);
      }
    };
    
    loadMode();
  }, []);

  const handleModeChange = async (mode: StorageMode) => {
    setSaving(true);
    setError(null);
    
    try {
      const response = await fetch('/api/storage/mode', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, user_id: userId }),
      });
      
      if (response.ok) {
        setCurrentMode(mode);
      } else {
        const data = await response.json();
        setError(data.message || 'Error al cambiar modo de almacenamiento');
      }
    } catch (err) {
      setError('Error de conexión al servidor');
    } finally {
      setSaving(false);
    }
  };

  const getColorClasses = (color: string) => {
    const colors = {
      emerald: 'bg-emerald-50 border-emerald-200 hover:border-emerald-300',
      blue: 'bg-blue-50 border-blue-200 hover:border-blue-300',
      purple: 'bg-purple-50 border-purple-200 hover:border-purple-300',
    };
    return colors[color as keyof typeof colors] || colors.blue;
  };

  const getIconColor = (color: string) => {
    const colors = {
      emerald: 'text-emerald-600',
      blue: 'text-blue-600',
      purple: 'text-purple-600',
    };
    return colors[color as keyof typeof colors] || colors.blue;
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-slate-200">
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-600"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200">
      <div className="flex items-center gap-3 mb-6">
        <Shield className="w-6 h-6 text-slate-600" />
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Modo de Almacenamiento</h3>
          <p className="text-sm text-slate-600">Selecciona cómo se almacenan tus datos</p>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
          <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      <div className="space-y-4">
        {(Object.keys(MODE_INFO) as StorageMode[]).map((mode) => {
          const info = MODE_INFO[mode];
          const isSelected = currentMode === mode;
          
          return (
            <div
              key={mode}
              className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                isSelected
                  ? `border-orange-500 bg-orange-50`
                  : 'border-slate-200 hover:border-slate-300'
              }`}
              onClick={() => !saving && handleModeChange(mode)}
            >
              <div className="flex items-start gap-4">
                <div className={`p-2 rounded-lg ${getIconColor(info.color)} bg-white`}>
                  {info.icon}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold text-slate-900">{info.name}</h4>
                    {isSelected && (
                      <div className="px-2 py-0.5 bg-orange-500 text-white text-xs font-semibold rounded-full">
                        Activo
                      </div>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 mb-3">{info.description}</p>
                  
                  <div className="grid md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="font-medium text-slate-700 mb-1">Ventajas:</p>
                      <ul className="space-y-0.5 text-slate-600">
                        {info.benefits.slice(0, 3).map((benefit, idx) => (
                          <li key={idx} className="flex items-start gap-1">
                            <span className="text-green-600">✓</span>
                            <span>{benefit}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-medium text-slate-700 mb-1">Desventajas:</p>
                      <ul className="space-y-0.5 text-slate-600">
                        {info.drawbacks.slice(0, 2).map((drawback, idx) => (
                          <li key={idx} className="flex items-start gap-1">
                            <span className="text-red-600">✗</span>
                            <span>{drawback}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  
                  <p className="text-xs text-slate-500 mt-3 italic">
                    <Zap className="w-3 h-3 inline mr-1" />
                    {info.useCase}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 p-4 bg-slate-50 rounded-lg">
        <p className="text-xs text-slate-600">
          <strong>Nota importante:</strong> El modo <span className="font-semibold">local</span> no envía telemetría ni heartbeats al servidor. 
          El modo <span className="font-semibold">cloud</span> requiere consentimiento explícito de privacidad. 
          El modo <span className="font-semibold">híbrido</span> combina ambos.
        </p>
      </div>
    </div>
  );
}
