/**
 * ByeBut Partner Portal
 * Dashboard for B2B partners to manage their white-label integration
 */

'use client';

import { useState, useEffect } from 'react';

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
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Mock data - in production, fetch from API
    setTimeout(() => {
      setOrganization({
        id: 'org-123',
        name: 'Example ISP',
        slug: 'example-isp',
        planTier: 'enterprise',
        isActive: true,
      });
      setApiKeys([
        {
          id: 'key-1',
          name: 'Production API Key',
          key: 'bb_1234567890abcdef1234567890abcdef',
          permissions: ['read', 'write'],
          isActive: true,
          createdAt: '2024-01-15T10:00:00Z',
          lastUsedAt: '2024-01-20T15:30:00Z',
        },
      ]);
      setLoading(false);
    }, 500);
  }, []);

  const handleCreateApiKey = () => {
    const newKey: ApiKey = {
      id: `key-${Date.now()}`,
      name: 'New API Key',
      key: `bb_${Math.random().toString(16).substr(2, 32)}`,
      permissions: ['read', 'write'],
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    setApiKeys([...apiKeys, newKey]);
  };

  const handleRevokeKey = (keyId: string) => {
    setApiKeys(apiKeys.filter((key) => key.id !== keyId));
  };

  if (loading) {
    return (
      <div className="public-page min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  return (
    <div className="public-page min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <h1 className="text-2xl font-bold text-gray-900">ByeBut Partner Portal</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">{organization?.name}</span>
              <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white font-semibold">
                {organization?.name?.charAt(0)}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex space-x-8">
            {[
              { id: 'overview', label: 'Overview' },
              { id: 'api-keys', label: 'API Keys' },
              { id: 'branding', label: 'Branding' },
              { id: 'analytics', label: 'Analytics' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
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
        {activeTab === 'api-keys' && (
          <ApiKeysTab
            apiKeys={apiKeys}
            onCreateKey={handleCreateApiKey}
            onRevokeKey={handleRevokeKey}
          />
        )}
        {activeTab === 'branding' && <BrandingTab />}
        {activeTab === 'analytics' && <AnalyticsTab />}
      </div>
    </div>
  );
}

function OverviewTab({ organization }: { organization: Organization | null }) {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-medium text-gray-900 mb-4">Organization Overview</h2>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2">
          <div>
            <dt className="text-sm font-medium text-gray-500">Name</dt>
            <dd className="mt-1 text-sm text-gray-900">{organization?.name}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">Plan Tier</dt>
            <dd className="mt-1 text-sm text-gray-900 capitalize">{organization?.planTier}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">Status</dt>
            <dd className="mt-1">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                Active
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-gray-500">API Calls (This Month)</dt>
            <dd className="mt-1 text-sm text-gray-900">12,345 / 10,000</dd>
          </div>
        </dl>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard title="Active Devices" value="247" change="+12%" />
        <StatCard title="API Calls Today" value="1,234" change="+5%" />
        <StatCard title="CO₂ Saved (kg)" value="156.7" change="+23%" />
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-medium text-gray-900 mb-4">Quick Start</h2>
        <div className="space-y-4">
          <Step
            number={1}
            title="Get Your API Key"
            description="Generate an API key in the API Keys tab to authenticate your requests."
          />
          <Step
            number={2}
            title="Install the SDK"
            description="Run npm install @byebut/sdk to install the SDK in your project."
          />
          <Step
            number={3}
            title="Integrate the Widget"
            description="Add the widget script to your website to embed ByeBut functionality."
          />
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, change }: { title: string; value: string; change: string }) {
  return (
    <div className="bg-white rounded-lg shadow p-6">
      <dt className="text-sm font-medium text-gray-500">{title}</dt>
      <dd className="mt-2 text-3xl font-semibold text-gray-900">{value}</dd>
      <dd className="mt-1 text-sm text-green-600">{change} from last month</dd>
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
      <div className="flex-shrink-0 w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white font-semibold">
        {number}
      </div>
      <div>
        <h3 className="text-sm font-medium text-gray-900">{title}</h3>
        <p className="text-sm text-gray-500">{description}</p>
      </div>
    </div>
  );
}

function ApiKeysTab({
  apiKeys,
  onCreateKey,
  onRevokeKey,
}: {
  apiKeys: ApiKey[];
  onCreateKey: () => void;
  onRevokeKey: (keyId: string) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-medium text-gray-900">API Keys</h2>
        <button
          onClick={onCreateKey}
          className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700"
        >
          Create API Key
        </button>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Name
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Key
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Permissions
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Last Used
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {apiKeys.map((key) => (
              <tr key={key.id}>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                  {key.name}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  <code className="bg-gray-100 px-2 py-1 rounded">{key.key}</code>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {key.permissions.join(', ')}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleDateString() : 'Never'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  <button
                    onClick={() => onRevokeKey(key.id)}
                    className="text-red-600 hover:text-red-900"
                  >
                    Revoke
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h3 className="text-sm font-medium text-blue-900 mb-2">Security Note</h3>
        <p className="text-sm text-blue-700">
          API keys are sensitive credentials. Never share them publicly or commit them to version
          control. Rotate your keys regularly for best security practices.
        </p>
      </div>
    </div>
  );
}

function BrandingTab() {
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-medium text-gray-900">White-Label Branding</h2>

      <div className="bg-white rounded-lg shadow p-6">
        <form className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700">Brand Name</label>
            <input
              type="text"
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
              defaultValue="Example ISP"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Logo URL</label>
            <input
              type="url"
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
              placeholder="https://example.com/logo.png"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Primary Color</label>
              <input
                type="color"
                className="mt-1 block w-full h-10 border border-gray-300 rounded-md"
                defaultValue="#3b82f6"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Accent Color</label>
              <input
                type="color"
                className="mt-1 block w-full h-10 border border-gray-300 rounded-md"
                defaultValue="#f59e0b"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Support Email</label>
            <input
              type="email"
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
              placeholder="support@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Custom CSS</label>
            <textarea
              rows={4}
              className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm font-mono"
              placeholder="/* Custom CSS for your branded widget */"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700"
            >
              Save Branding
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
      <h2 className="text-lg font-medium text-gray-900">Analytics</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-sm font-medium text-gray-500 mb-4">API Usage (Last 30 Days)</h3>
          <div className="h-64 bg-gray-50 rounded flex items-center justify-center text-gray-400">
            Chart placeholder
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-sm font-medium text-gray-500 mb-4">Device Activity</h3>
          <div className="h-64 bg-gray-50 rounded flex items-center justify-center text-gray-400">
            Chart placeholder
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-sm font-medium text-gray-500 mb-4">Top Endpoints</h3>
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Endpoint
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Calls
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Avg Latency
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            <tr>
              <td className="px-6 py-4 text-sm text-gray-900">GET /devices</td>
              <td className="px-6 py-4 text-sm text-gray-500">5,234</td>
              <td className="px-6 py-4 text-sm text-gray-500">45ms</td>
            </tr>
            <tr>
              <td className="px-6 py-4 text-sm text-gray-900">GET /branding</td>
              <td className="px-6 py-4 text-sm text-gray-500">3,456</td>
              <td className="px-6 py-4 text-sm text-gray-500">32ms</td>
            </tr>
            <tr>
              <td className="px-6 py-4 text-sm text-gray-900">POST /devices</td>
              <td className="px-6 py-4 text-sm text-gray-500">1,234</td>
              <td className="px-6 py-4 text-sm text-gray-500">89ms</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
