'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface GeneratedApp {
  id: string;
  app_name: string;
  template: string;
  description: string;
  status: 'draft' | 'generating' | 'generated' | 'error';
  created_at: string;
  generated_at: string;
  manifest: {
    file_count: number;
    features: string[];
  };
  error_message?: string;
}

export default function MyAppsPage() {
  const [apps, setApps] = useState<GeneratedApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchApps() {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
        const response = await fetch(`${apiUrl}/api/v1/generator/apps`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('auth_token') || ''}`,
          },
        });

        if (!response.ok) throw new Error('Failed to fetch apps');
        const data = await response.json();
        setApps(data.apps || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load apps');
      } finally {
        setLoading(false);
      }
    }

    fetchApps();
  }, []);

  const handleDelete = async (appId: string) => {
    if (!confirm('Are you sure you want to delete this app?')) return;

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const response = await fetch(
        `${apiUrl}/api/v1/generator/apps/${appId}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${localStorage.getItem('auth_token') || ''}`,
          },
        }
      );

      if (!response.ok) throw new Error('Delete failed');
      setApps(apps.filter((app) => app.id !== appId));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleDownload = async (appId: string, appName: string) => {
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const response = await fetch(
        `${apiUrl}/api/v1/generator/apps/${appId}/download`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('auth_token') || ''}`,
          },
        }
      );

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
        return 'bg-green-100 text-green-800';
      case 'generating':
        return 'bg-yellow-100 text-yellow-800';
      case 'error':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'generated':
        return '✓';
      case 'generating':
        return '⏳';
      case 'error':
        return '✕';
      default:
        return '○';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 py-12 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">My Generated Apps</h1>
            <p className="text-gray-600 mt-1">Manage your generated applications</p>
          </div>
          <Link
            href="/generator"
            className="bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
          >
            + Create New App
          </Link>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
            {error}
          </div>
        )}

        {/* Apps Grid */}
        {apps.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-12 text-center">
            <p className="text-gray-600 mb-4">No apps generated yet</p>
            <Link
              href="/generator"
              className="inline-block bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
            >
              Create Your First App
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {apps.map((app) => (
              <div
                key={app.id}
                className="bg-white rounded-lg shadow hover:shadow-lg transition overflow-hidden"
              >
                <div className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-xl font-bold text-gray-900">
                          {app.app_name}
                        </h3>
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold ${getStatusColor(
                            app.status
                          )}`}
                        >
                          {getStatusIcon(app.status)} {app.status}
                        </span>
                      </div>
                      <p className="text-gray-600">{app.description}</p>
                    </div>
                    <div className="ml-4 text-right">
                      <p className="text-sm text-gray-500">
                        Template: <span className="font-semibold">{app.template}</span>
                      </p>
                      <p className="text-xs text-gray-400 mt-1">
                        Created: {new Date(app.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {/* Manifest Info */}
                  {app.manifest && (
                    <div className="mb-4 p-3 bg-gray-50 rounded text-sm">
                      <p className="text-gray-700">
                        📦 {app.manifest.file_count} files generated
                        {app.manifest.features?.length > 0 && ` • ${app.manifest.features.length} features`}
                      </p>
                    </div>
                  )}

                  {/* Error Message */}
                  {app.error_message && (
                    <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">
                      {app.error_message}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex gap-3 flex-wrap">
                    {app.status === 'generated' && (
                      <>
                        <button
                          onClick={() => handleDownload(app.id, app.app_name)}
                          className="inline-flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded font-semibold hover:bg-green-700 transition"
                        >
                          ⬇️ Download ZIP
                        </button>
                        <a
                          href={`/dashboard/apps/${app.id}/preview`}
                          className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded font-semibold hover:bg-blue-700 transition"
                        >
                          👁️ Preview
                        </a>
                      </>
                    )}
                    {app.status === 'generating' && (
                      <span className="text-gray-500 text-sm py-2">
                        Generation in progress...
                      </span>
                    )}
                    <button
                      onClick={() => handleDelete(app.id)}
                      className="ml-auto inline-flex items-center gap-2 bg-red-100 text-red-600 px-4 py-2 rounded font-semibold hover:bg-red-200 transition"
                    >
                      🗑️ Delete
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
