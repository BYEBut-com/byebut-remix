/**
 * Public information page for the partner program.
 */

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Header } from '@/components/sections/Header';

interface ApiKey {
  id: string;
  name: string;
  key: string;
  permissions: string[];
  isActive: boolean;
  createdAt: string;
  lastUsedAt?: string;
}

interface Organization {
  id: string;
  name: string;
  slug: string;
  planTier: string;
  isActive: boolean;
}

export default function PartnersPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'api-keys' | 'branding' | 'analytics'>(
    'overview'
  );
  const [organization] = useState<Organization | null>(null);
  const [apiKeys] = useState<ApiKey[]>([]);

  return (
    <div className="public-page min-h-screen bg-zinc-950">
      <Header />
      {/* Header */}
      <header className="bg-zinc-900 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <h1 className="text-2xl font-bold text-zinc-100">Programa de partners</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-zinc-400">
                {organization?.name ?? 'Sin organización'}
              </span>
              <div className="w-8 h-8 bg-emerald-500 rounded-full flex items-center justify-center text-white font-semibold">
                {organization?.name?.charAt(0) ?? 'P'}
              </div>
            </div>
          </div>
        </div>
      </header>

      <section
        aria-label="Estado del portal"
        className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8"
      >
        <div className="rounded-lg border border-amber-700/50 bg-amber-950/30 p-4 text-sm text-amber-100">
          Este portal es una vista preliminar y no está conectado a un servicio de partners. No se
          pueden crear claves, guardar branding ni consultar analíticas desde acá.{' '}
          <Link className="underline underline-offset-2" href="/contact?type=partner">
            Consultá el programa
          </Link>
          .
        </div>
      </section>

      {/* Tabs */}
      <div className="bg-zinc-900 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex space-x-8">
            {[
              { id: 'overview', label: 'Resumen' },
              { id: 'api-keys', label: 'API (no disponible)' },
              { id: 'branding', label: 'Branding (no disponible)' },
              { id: 'analytics', label: 'Analíticas (no disponible)' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`${
                  activeTab === tab.id
                    ? 'border-emerald-500 text-emerald-400'
                    : 'border-transparent text-zinc-400 hover:text-gray-700'
                } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'overview' && <OverviewTab organization={organization} />}
        {activeTab === 'api-keys' && <ApiKeysTab apiKeys={apiKeys} />}
        {activeTab === 'branding' && <BrandingTab />}
        {activeTab === 'analytics' && <AnalyticsTab />}
      </div>
    </div>
  );
}

function OverviewTab({ organization }: { organization: Organization | null }) {
  return (
    <div className="space-y-6">
      <div className="bg-zinc-900 rounded-lg shadow p-6">
        <h2 className="text-lg font-medium text-zinc-100 mb-4">Resumen de la organización</h2>
        {organization ? (
          <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-medium text-zinc-400">Nombre</dt>
              <dd className="mt-1 text-sm text-zinc-100">{organization.name}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-zinc-400">Plan</dt>
              <dd className="mt-1 text-sm text-zinc-100 capitalize">{organization.planTier}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-zinc-400">Estado</dt>
              <dd className="mt-1">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                  Activa
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-zinc-400">Llamadas API (este mes)</dt>
              <dd className="mt-1 text-sm text-zinc-100">—</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-zinc-400">
            No hay una organización conectada a esta vista preliminar. Contactanos para consultar si
            el programa se ajusta a tu caso.
          </p>
        )}
      </div>

      <div className="bg-zinc-900 rounded-lg shadow p-6">
        <h2 className="text-lg font-medium text-zinc-100 mb-4">Primeros pasos</h2>
        <div className="space-y-4">
          <Step
            number={1}
            title="Contactanos"
            description="Escribinos para habilitar tu organización y obtener tus credenciales de acceso."
          />
          <Step
            number={2}
            title="Configurá tu branding"
            description="Personalizá la identidad visual del widget cuando la función esté disponible."
          />
          <Step
            number={3}
            title="Integrá ByeBut"
            description="Empezá a usar la plataforma desde el dashboard de tu organización."
          />
        </div>
      </div>
    </div>
  );
}

function Step({
  number,
  title,
  description,
}: {
  number: number;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start space-x-4">
      <div className="flex-shrink-0 w-8 h-8 bg-emerald-500 rounded-full flex items-center justify-center text-white font-semibold">
        {number}
      </div>
      <div>
        <h3 className="text-sm font-medium text-zinc-100">{title}</h3>
        <p className="text-sm text-zinc-400">{description}</p>
      </div>
    </div>
  );
}

function ApiKeysTab({ apiKeys }: { apiKeys: ApiKey[] }) {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-medium text-zinc-100">Claves API</h2>
        <button
          disabled
          title="La creación de claves API estará disponible próximamente"
          className="bg-gray-300 text-zinc-400 px-4 py-2 rounded-md text-sm font-medium cursor-not-allowed"
        >
          Crear clave API (próximamente)
        </button>
      </div>

      {apiKeys.length === 0 ? (
        <div className="bg-zinc-900 rounded-lg shadow p-10 text-center">
          <p className="text-sm text-zinc-400">
            La administración de claves no está disponible acá
          </p>
          <p className="text-xs text-gray-400 mt-1">
            Esta página no está conectada al servicio de partners y no puede mostrar ni crear
            claves.
          </p>
        </div>
      ) : (
        <div className="bg-zinc-900 rounded-lg shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-zinc-950">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Nombre
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Clave
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Permisos
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Último uso
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-zinc-400 uppercase tracking-wider">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="bg-zinc-900 divide-y divide-gray-200">
              {apiKeys.map((key) => (
                <tr key={key.id}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-zinc-100">
                    {key.name}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-400">
                    <code className="bg-zinc-900 px-2 py-1 rounded">{key.key}</code>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-400">
                    {key.permissions.join(', ')}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-400">
                    {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleDateString() : 'Nunca'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-zinc-400">
                    <button
                      disabled
                      title="La revocación de claves estará disponible próximamente"
                      className="text-red-600 hover:text-red-900 cursor-not-allowed opacity-50"
                    >
                      Revocar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h3 className="text-sm font-medium text-blue-900 mb-2">Nota de seguridad</h3>
        <p className="text-sm text-blue-700">
          Las claves API son credenciales sensibles. Nunca las compartas públicamente ni las subas a
          un repositorio de código. Rotá tus claves regularmente por buenas prácticas de seguridad.
        </p>
      </div>
    </div>
  );
}

function BrandingTab() {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-medium text-zinc-100">Branding white-label</h2>
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
        <p className="text-sm text-amber-800">
          La personalización de marca no está disponible en esta vista. El formulario es una
          referencia visual y no guarda cambios.
        </p>
      </div>

      <div className="bg-zinc-900 rounded-lg shadow p-6">
        <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
          <div>
            <label htmlFor="partner-brand-name" className="block text-sm font-medium text-gray-700">
              Nombre de la marca
            </label>
            <input
              id="partner-brand-name"
              type="text"
              disabled
              className="mt-1 block w-full border border-zinc-700 rounded-md shadow-sm py-2 px-3 bg-zinc-900 text-zinc-400 sm:text-sm"
            />
          </div>

          <div>
            <label htmlFor="partner-logo-url" className="block text-sm font-medium text-gray-700">
              URL del logo
            </label>
            <input
              id="partner-logo-url"
              type="url"
              disabled
              className="mt-1 block w-full border border-zinc-700 rounded-md shadow-sm py-2 px-3 bg-zinc-900 text-zinc-400 sm:text-sm"
              placeholder="https://ejemplo.com/logo.png"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="partner-color-primary"
                className="block text-sm font-medium text-gray-700"
              >
                Color primario
              </label>
              <input
                id="partner-color-primary"
                type="color"
                disabled
                className="mt-1 block w-full h-10 border border-zinc-700 rounded-md bg-zinc-900"
              />
            </div>
            <div>
              <label
                htmlFor="partner-color-accent"
                className="block text-sm font-medium text-gray-700"
              >
                Color de acento
              </label>
              <input
                id="partner-color-accent"
                type="color"
                disabled
                className="mt-1 block w-full h-10 border border-zinc-700 rounded-md bg-zinc-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="partner-support-email"
              className="block text-sm font-medium text-gray-700"
            >
              Email de soporte
            </label>
            <input
              id="partner-support-email"
              type="email"
              disabled
              className="mt-1 block w-full border border-zinc-700 rounded-md shadow-sm py-2 px-3 bg-zinc-900 text-zinc-400 sm:text-sm"
              placeholder="soporte@ejemplo.com"
            />
          </div>

          <div>
            <label htmlFor="partner-custom-css" className="block text-sm font-medium text-gray-700">
              CSS personalizado
            </label>
            <textarea
              id="partner-custom-css"
              rows={4}
              disabled
              className="mt-1 block w-full border border-zinc-700 rounded-md shadow-sm py-2 px-3 bg-zinc-900 text-zinc-400 sm:text-sm font-mono"
              placeholder="/* CSS personalizado para tu widget */"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled
              title="Guardar branding estará disponible próximamente"
              className="bg-gray-300 text-zinc-400 px-4 py-2 rounded-md text-sm font-medium cursor-not-allowed"
            >
              Guardar branding (próximamente)
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AnalyticsTab() {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-medium text-zinc-100">Analíticas</h2>

      <div className="bg-zinc-900 rounded-lg shadow p-10 text-center">
        <p className="text-sm text-zinc-400">Las analíticas de partners no están disponibles acá</p>
        <p className="text-xs text-gray-400 mt-1">
          Esta página no consulta datos de uso, actividad de dispositivos ni llamadas a endpoints.
        </p>
      </div>
    </div>
  );
}
