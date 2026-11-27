'use client';

import { useState } from 'react';
import { useRouter, redirect } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

export default function CreateOrgPage() {
  const MULTI_TENANT_ENABLED = process.env.NEXT_PUBLIC_ENABLE_MULTI_TENANT === 'true';

  // Feature flag guard
  if (!MULTI_TENANT_ENABLED) {
    redirect('/dashboard');
  }

  const router = useRouter();
  const [orgName, setOrgName] = useState('');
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

      const slug = orgName
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

      const response = await authenticatedFetch('/api/v1/organizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: orgName,
          slug: slug || undefined,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'No se pudo crear la organización');
      }

      const data = await response.json();

      // Redirect to org admin page
      router.push('/admin/internal/org-admin');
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

        {/* Plan note: el backend asigna plan_tier 'free' al crear; la
            elección de plan se hace después desde billing. */}
        <div className="rounded-lg border border-white/[0.08] dark:border-gray-700 bg-[#151B2E] dark:bg-gray-900 p-6">
          <p className="text-sm text-slate-400 dark:text-gray-400">
            La organización se crea con el plan <strong>Free</strong>. Podés mejorar el plan más
            adelante desde Facturación.
          </p>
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
