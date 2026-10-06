'use client';

import { useState, useEffect } from 'react';
import { Bot, Download, Trash2, Play, AlertCircle, CheckCircle, Clock } from 'lucide-react';

interface GeneratedApp {
  id: string;
  app_name: string;
  template: string;
  description?: string;
  status: 'draft' | 'generating' | 'generated' | 'error';
  created_at: string;
  generated_at: string;
  manifest: {
    file_count: number;
    features: string[];
  };
  error_message?: string;
}

export default function AppGeneratorPanel() {
  const [apps, setApps] = useState<GeneratedApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState('wellness');
  const [isGenerating, setIsGenerating] = useState(false);
  const [appName, setAppName] = useState('');
  const [description, setDescription] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
  const authorization = () => `Bearer ${localStorage.getItem('auth_token') || ''}`;

  useEffect(() => {
    fetchApps();
  }, []);

  const fetchApps = async () => {
    try {
      const response = await fetch(`${apiUrl}/api/v1/generator/apps`, {
        headers: {
          Authorization: authorization(),
        },
      });

      const data = await response.json().catch(() => ({}));
      if (response.status === 401)
        throw new Error('Iniciá sesión para consultar tus aplicaciones.');
      if (response.status === 403)
        throw new Error(
          'Tu cuenta no tiene permisos de administrador para consultar aplicaciones.'
        );
      if (!response.ok)
        throw new Error(
          data.message || data.error || `Failed to fetch apps (HTTP ${response.status})`
        );
      setApps(data.apps || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load apps');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsGenerating(true);
    setError(null);

    try {
      const response = await fetch(`${apiUrl}/api/v1/generator/create-app`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authorization(),
        },
        body: JSON.stringify({
          template: selectedTemplate,
          app_name: appName.trim(),
          description: description.trim(),
          features: [],
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) throw new Error('Iniciá sesión para generar una aplicación.');
      if (response.status === 403)
        throw new Error('Tu cuenta no tiene permisos de administrador para generar aplicaciones.');
      if (!response.ok)
        throw new Error(
          data.message || data.error || `Generation failed (HTTP ${response.status})`
        );

      setShowCreateForm(false);
      setAppName('');
      setDescription('');
      await fetchApps();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDelete = async (appId: string) => {
    if (!confirm('Are you sure you want to delete this app?')) return;

    try {
      const response = await fetch(`${apiUrl}/api/v1/generator/apps/${appId}`, {
        method: 'DELETE',
        headers: {
          Authorization: authorization(),
        },
      });

      if (!response.ok) throw new Error('Delete failed');
      setApps(apps.filter((app) => app.id !== appId));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleDownload = async (appId: string, appName: string) => {
    try {
      const response = await fetch(`${apiUrl}/api/v1/generator/apps/${appId}/download`, {
        headers: {
          Authorization: authorization(),
        },
      });

      if (!response.ok) throw new Error('Download failed');

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${appName.toLowerCase().replace(/\s+/g, '-')}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'generated':
        return 'bg-green-900 text-green-100 border-green-700';
      case 'generating':
        return 'bg-yellow-900 text-yellow-100 border-yellow-700';
      case 'error':
        return 'bg-red-900 text-red-100 border-red-700';
      default:
        return 'bg-gray-900 text-gray-100 border-gray-700';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'generated':
        return <CheckCircle size={16} />;
      case 'generating':
        return <Clock size={16} />;
      case 'error':
        return <AlertCircle size={16} />;
      default:
        return <Clock size={16} />;
    }
  };

  if (loading) {
    return (
      <div className="p-6 bg-gray-900 text-gray-100 min-h-screen">
        <div className="flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 bg-gray-900 text-gray-100 min-h-screen">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Bot className="text-blue-400" />
              App Generator
            </h1>
            <p className="text-gray-400 mt-2">
              Generate apps from available templates (Admin access required)
            </p>
          </div>
          <button
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-semibold transition flex items-center gap-2"
            onClick={() => setShowCreateForm((current) => !current)}
          >
            <Play size={18} />
            Create New App
          </button>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-900 border border-red-700 text-red-100 rounded">
            {error}
          </div>
        )}

        {showCreateForm && (
          <form
            onSubmit={handleCreate}
            className="mb-6 grid gap-3 rounded-lg border border-gray-700 bg-gray-800 p-4 sm:grid-cols-2"
          >
            <label className="grid gap-1 text-sm text-gray-300">
              App name
              <input
                required
                value={appName}
                onChange={(event) => setAppName(event.target.value)}
                className="rounded border border-gray-600 bg-gray-900 px-3 py-2 text-gray-100"
              />
            </label>
            <label className="grid gap-1 text-sm text-gray-300">
              Template
              <select
                value={selectedTemplate}
                onChange={(event) => setSelectedTemplate(event.target.value)}
                className="rounded border border-gray-600 bg-gray-900 px-3 py-2 text-gray-100"
              >
                <option value="wellness">Wellness Dashboard</option>
                <option value="parental">Parental Control Hub</option>
                <option value="co2">CO2 Impact Tracker</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm text-gray-300 sm:col-span-2">
              Description
              <textarea
                required
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="min-h-20 rounded border border-gray-600 bg-gray-900 px-3 py-2 text-gray-100"
              />
            </label>
            <button
              type="submit"
              disabled={isGenerating}
              className="inline-flex items-center justify-center gap-2 rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50 sm:col-span-2"
            >
              <Play size={16} />
              {isGenerating ? 'Generating...' : 'Generate app'}
            </button>
          </form>
        )}

        {/* Apps Grid */}
        {apps.length === 0 ? (
          <div className="bg-gray-800 rounded-lg border border-gray-700 p-12 text-center">
            <Bot size={48} className="mx-auto text-gray-600 mb-4" />
            <p className="text-gray-400 mb-4">No apps generated yet</p>
            <button
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-semibold transition"
              onClick={() => setShowCreateForm(true)}
            >
              Create Your First App
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {apps.map((app) => (
              <div
                key={app.id}
                className="bg-gray-800 rounded-lg border border-gray-700 hover:border-gray-600 transition overflow-hidden"
              >
                <div className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-xl font-bold text-gray-100">{app.app_name}</h3>
                        <span
                          className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-semibold border ${getStatusColor(
                            app.status
                          )}`}
                        >
                          {getStatusIcon(app.status)} {app.status}
                        </span>
                      </div>
                      <p className="text-gray-400">{app.description}</p>
                    </div>
                    <div className="ml-4 text-right">
                      <p className="text-sm text-gray-400">
                        Template:{' '}
                        <span className="font-semibold text-gray-200">{app.template}</span>
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        Created: {new Date(app.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {/* Manifest Info */}
                  {app.manifest && (
                    <div className="mb-4 p-3 bg-gray-900 rounded text-sm">
                      <p className="text-gray-300">
                        📦 {app.manifest.file_count} files generated
                        {app.manifest.features?.length > 0 &&
                          ` • ${app.manifest.features.length} features`}
                      </p>
                    </div>
                  )}

                  {/* Error Message */}
                  {app.error_message && (
                    <div className="mb-4 p-3 bg-red-900 border border-red-700 rounded text-sm text-red-100">
                      {app.error_message}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex gap-3 flex-wrap">
                    {app.status === 'generated' && (
                      <>
                        <button
                          onClick={() => handleDownload(app.id, app.app_name)}
                          className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded font-semibold transition"
                        >
                          <Download size={16} />
                          Download ZIP
                        </button>
                      </>
                    )}
                    {app.status === 'generating' && (
                      <span className="text-gray-400 text-sm py-2 flex items-center gap-2">
                        <Clock size={16} className="animate-spin" />
                        Generation in progress...
                      </span>
                    )}
                    <button
                      onClick={() => handleDelete(app.id)}
                      className="ml-auto inline-flex items-center gap-2 bg-red-900 hover:bg-red-800 text-red-100 px-4 py-2 rounded font-semibold transition"
                    >
                      <Trash2 size={16} />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
