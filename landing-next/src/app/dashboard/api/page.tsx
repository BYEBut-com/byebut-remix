'use client';

import { useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import {
  Key,
  Copy,
  Check,
  Shield,
  Code,
  Book,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui';
import Link from 'next/link';

export default function APIPage() {
  const { isAuthenticated, user, session } = useAuthStore();
  const [copied, setCopied] = useState(false);
  const [showKey, setShowKey] = useState(false);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-600 mb-4">Debes iniciar sesión para acceder a la API</p>
          <Link href="/auth" className="text-slate-700 hover:underline">
            Ir a autenticación
          </Link>
        </div>
      </div>
    );
  }

  const apiKey = session?.access_token?.slice(0, 20) + '...' || 'sk_live_51Mz...';
  const maskedKey = '•'.repeat(32);

  const handleCopyKey = () => {
    navigator.clipboard.writeText(apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRegenerateKey = () => {
    // Simulate API call
    alert('Función de regeneración de API key - Implementar backend');
  };

  const endpoints = [
    {
      method: 'GET',
      path: '/api/devices',
      description: 'Obtener lista de dispositivos',
      example: `curl -H "Authorization: Bearer ${apiKey}" https://api.byebut.com/api/devices`,
    },
    {
      method: 'POST',
      path: '/api/devices/{id}/pause',
      description: 'Pausar dispositivo',
      example: `curl -X POST -H "Authorization: Bearer ${apiKey}" https://api.byebut.com/api/devices/123/pause`,
    },
    {
      method: 'POST',
      path: '/api/devices/{id}/resume',
      description: 'Reanudar dispositivo',
      example: `curl -X POST -H "Authorization: Bearer ${apiKey}" https://api.byebut.com/api/devices/123/resume`,
    },
    {
      method: 'GET',
      path: '/api/child-devices',
      description: 'Obtener dispositivos de menores',
      example: `curl -H "Authorization: Bearer ${apiKey}" https://api.byebut.com/api/child-devices`,
    },
    {
      method: 'GET',
      path: '/api/screen-time/{device_id}',
      description: 'Obtener tiempo de pantalla',
      example: `curl -H "Authorization: Bearer ${apiKey}" https://api.byebut.com/api/screen-time/abc123`,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">API</h1>
          <p className="text-slate-600">Integra ByeBut con tus aplicaciones y servicios</p>
        </div>

        {/* API Key Section */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
          <div className="flex items-center gap-3 mb-4">
            <Key className="w-5 h-5 text-slate-600" />
            <h2 className="text-xl font-semibold text-slate-900">Tu API Key</h2>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-4">
            <div className="flex items-center justify-between">
              <code className="font-mono text-sm text-slate-700">
                {showKey ? apiKey : maskedKey}
              </code>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowKey(!showKey)}
                  className="p-2 hover:bg-slate-200 rounded-lg transition-colors border-none bg-transparent cursor-pointer"
                >
                  {showKey ? (
                    <span className="text-xs text-slate-600">Ocultar</span>
                  ) : (
                    <span className="text-xs text-slate-600">Mostrar</span>
                  )}
                </button>
                <Button size="sm" onClick={handleCopyKey}>
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 mr-2" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 mr-2" />
                      Copiar
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <Button variant="outline" onClick={handleRegenerateKey}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Regenerar key
            </Button>
          </div>

          <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-amber-900">Importante</p>
              <p className="text-sm text-amber-700">
                Mantén tu API key segura. No la compartas con nadie ni la expongas en código
                público.
              </p>
            </div>
          </div>
        </div>

        {/* Quick Start */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
          <div className="flex items-center gap-3 mb-4">
            <Code className="w-5 h-5 text-slate-600" />
            <h2 className="text-xl font-semibold text-slate-900">Inicio rápido</h2>
          </div>

          <div className="bg-slate-900 rounded-lg p-4 overflow-x-auto">
            <pre className="text-sm text-green-400 font-mono">
              {`// Ejemplo en JavaScript
const response = await fetch('https://api.byebut.com/api/devices', {
  headers: {
    'Authorization': 'Bearer ${apiKey}',
    'Content-Type': 'application/json'
  }
});

const data = await response.json();
console.log(data);`}
            </pre>
          </div>
        </div>

        {/* Endpoints */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
          <h2 className="text-xl font-semibold text-slate-900 mb-4">Endpoints disponibles</h2>

          <div className="space-y-4">
            {endpoints.map((endpoint) => (
              <div key={endpoint.path} className="border border-slate-200 rounded-lg p-4">
                <div className="flex items-center gap-3 mb-2">
                  <span
                    className={`px-2 py-1 rounded text-xs font-bold ${
                      endpoint.method === 'GET'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {endpoint.method}
                  </span>
                  <code className="font-mono text-sm text-slate-700">{endpoint.path}</code>
                </div>
                <p className="text-sm text-slate-600 mb-3">{endpoint.description}</p>
                <div className="bg-slate-50 rounded p-3">
                  <code className="text-xs text-slate-600">{endpoint.example}</code>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Authentication */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
          <div className="flex items-center gap-3 mb-4">
            <Shield className="w-5 h-5 text-slate-600" />
            <h2 className="text-xl font-semibold text-slate-900">Autenticación</h2>
          </div>

          <div className="space-y-4">
            <div>
              <p className="font-medium text-slate-900 mb-2">Bearer Token</p>
              <p className="text-sm text-slate-600 mb-2">
                Todas las solicitudes deben incluir tu API key en el header Authorization:
              </p>
              <div className="bg-slate-50 rounded p-3">
                <code className="text-sm text-slate-700">Authorization: Bearer {apiKey}</code>
              </div>
            </div>

            <div>
              <p className="font-medium text-slate-900 mb-2">Rate Limiting</p>
              <p className="text-sm text-slate-600">
                La API tiene un límite de 1000 solicitudes por hora por API key. Si excedes este
                límite, recibirás un error 429.
              </p>
            </div>
          </div>
        </div>

        {/* Documentation Link */}
        <div className="bg-gradient-to-r from-slate-700 to-slate-800 rounded-xl p-6 text-white">
          <div className="flex items-center gap-3 mb-2">
            <Book className="w-5 h-5" />
            <h2 className="text-xl font-semibold">Documentación completa</h2>
          </div>
          <p className="text-blue-100 mb-4">
            Explora la documentación completa de la API para aprender más sobre todas las
            funcionalidades disponibles.
          </p>
          <Button variant="secondary">
            Ver documentación
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </div>
      </div>
    </div>
  );
}
