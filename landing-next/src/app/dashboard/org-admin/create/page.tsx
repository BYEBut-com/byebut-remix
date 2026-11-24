'use client';

import { useState } from 'react';
import { useRouter, redirect } from 'next/navigation';
import { AlertCircle, Check, X } from 'lucide-react';

const PLANS = [
  {
    id: 'free',
    name: 'Free',
    description: 'Para personas y equipos chicos',
    features: [
      { name: 'Hasta 5 dispositivos', included: true },
      { name: 'Hasta 3 miembros', included: true },
      { name: '1 GB de almacenamiento', included: true },
      { name: '10K llamadas API/mes', included: true },
      { name: 'Soporte por email', included: false },
      { name: 'Integraciones personalizadas', included: false },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'Para organizaciones en crecimiento',
    featured: true,
    features: [
      { name: 'Hasta 50 dispositivos', included: true },
      { name: 'Hasta 25 miembros', included: true },
      { name: '100 GB de almacenamiento', included: true },
      { name: '1M llamadas API/mes', included: true },
      { name: 'Soporte por email', included: true },
      { name: 'Integraciones personalizadas', included: false },
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    description: 'Para despliegues de gran escala',
    features: [
      { name: 'Dispositivos ilimitados', included: true },
      { name: 'Miembros ilimitados', included: true },
      { name: 'Almacenamiento ilimitado', included: true },
      { name: 'Llamadas API ilimitadas', included: true },
      { name: 'Soporte prioritario', included: true },
      { name: 'Integraciones personalizadas', included: true },
    ],
  },
];

export default function CreateOrgPage() {
  const MULTI_TENANT_ENABLED = process.env.NEXT_PUBLIC_ENABLE_MULTI_TENANT === 'true';

  // Feature flag guard
  if (!MULTI_TENANT_ENABLED) {
    redirect('/dashboard');
  }

  const router = useRouter();
  const [orgName, setOrgName] = useState('');
  const [selectedPlan, setSelectedPlan] = useState('free');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!orgName.trim()) {
      setError('El nombre de la organización es obligatorio');
      return;
    }

    if (orgName.length < 3 || orgName.length > 50) {
      setError('El nombre debe tener entre 3 y 50 caracteres');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const response = await fetch('/api/v1/organizations/create', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: orgName,
          tier: selectedPlan,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'No se pudo crear la organización');
      }

      const data = await response.json();

      // Redirect to org admin page
      router.push('/dashboard/org-admin');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-100 dark:text-white">Crear organización</h1>
        <p className="text-slate-400 dark:text-gray-400 mt-2">
          Configurá una nueva organización para gestionar tu equipo y recursos
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800">
          <div className="flex gap-3">
            <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-red-900 dark:text-red-200">Error</h3>
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Organization Details Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-lg border border-white/[0.08] dark:border-gray-700 bg-[#151B2E] dark:bg-gray-900 p-6">
          <h2 className="text-lg font-semibold text-slate-100 dark:text-white mb-4">
            Datos de la organización
          </h2>

          <div>
            <label
              htmlFor="org-name"
              className="block text-sm font-medium text-slate-300 dark:text-gray-300 mb-2"
            >
              Nombre de la organización *
            </label>
            <input
              id="org-name"
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Ej: Acme Corporation"
              className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-[#151B2E] dark:bg-gray-800 text-slate-100 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              minLength={3}
              maxLength={50}
              required
            />
            <p className="text-xs text-slate-400 dark:text-gray-400 mt-1">
              {orgName.length}/50 caracteres
            </p>
          </div>
        </div>

        {/* Plan Selection */}
        <div>
          <h2 className="text-lg font-semibold text-slate-100 dark:text-white mb-4">
            Elegí un plan
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PLANS.map((plan) => (
              <label
                key={plan.id}
                className={`relative cursor-pointer rounded-lg border-2 p-6 transition-all ${
                  selectedPlan === plan.id
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                    : 'border-white/[0.08] dark:border-gray-700 bg-[#151B2E] dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-600'
                }`}
              >
                <input
                  type="radio"
                  name="plan"
                  value={plan.id}
                  checked={selectedPlan === plan.id}
                  onChange={(e) => setSelectedPlan(e.target.value)}
                  className="sr-only"
                />

                {plan.featured && (
                  <div className="absolute top-4 right-4 px-2 py-1 rounded-full bg-blue-600 text-white text-xs font-semibold">
                    Recomendado
                  </div>
                )}

                <h3 className="text-lg font-semibold text-slate-100 dark:text-white">
                  {plan.name}
                </h3>
                <p className="text-sm text-slate-400 dark:text-gray-400 mt-1">{plan.description}</p>

                <div className="mt-6 space-y-3">
                  {plan.features.map((feature, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      {feature.included ? (
                        <Check className="h-5 w-5 text-green-600 dark:text-green-500 flex-shrink-0 mt-0.5" />
                      ) : (
                        <X className="h-5 w-5 text-gray-400 dark:text-slate-400 flex-shrink-0 mt-0.5" />
                      )}
                      <span
                        className={`text-sm ${
                          feature.included
                            ? 'text-slate-100 dark:text-gray-100 font-medium'
                            : 'text-slate-400 dark:text-slate-400'
                        }`}
                      >
                        {feature.name}
                      </span>
                    </div>
                  ))}
                </div>

                {selectedPlan === plan.id && (
                  <div className="absolute inset-0 rounded-lg border-2 border-blue-500 pointer-events-none" />
                )}
              </label>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3 justify-end">
          <button
            type="button"
            onClick={() => router.back()}
            className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 text-slate-100 dark:text-white font-medium transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium transition-colors"
          >
            {loading ? 'Creando…' : 'Crear organización'}
          </button>
        </div>
      </form>
    </div>
  );
}
