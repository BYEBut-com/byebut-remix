'use client';

import { useEffect, useState } from 'react';

interface GenerationProgressProps {
  appId: string | null;
}

export function GenerationProgress({ appId }: GenerationProgressProps) {
  const [status, setStatus] = useState('generating');
  const [fileCount, setFileCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!appId) return;

    const pollStatus = async () => {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
        const response = await fetch(`${apiUrl}/api/v1/generator/apps/${appId}`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('auth_token') || ''}`,
          },
        });

        if (!response.ok) throw new Error('Failed to fetch status');

        const app = await response.json();
        setStatus(app.status);

        if (app.manifest?.file_count) {
          setFileCount(app.manifest.file_count);
        }

        if (app.error_message) {
          setError(app.error_message);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch status');
      }
    };

    // Poll every 2 seconds
    const interval = setInterval(pollStatus, 2000);
    pollStatus(); // Initial check

    return () => clearInterval(interval);
  }, [appId]);

  const isComplete = status === 'generated';
  const isFailed = status === 'error';

  return (
    <div className="max-w-md mx-auto bg-white rounded-lg shadow-lg p-8 text-center">
      {!isFailed ? (
        <>
          <div className="mb-6">
            {isComplete ? (
              <div className="text-6xl text-green-500">✓</div>
            ) : (
              <div className="inline-block animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600"></div>
            )}
          </div>

          <h2 className="text-2xl font-bold mb-2">
            {isComplete ? 'Generation Complete!' : 'Generating Your App...'}
          </h2>

          {fileCount > 0 && (
            <p className="text-gray-600 mb-4">
              {fileCount} files generated
            </p>
          )}

          <div className="w-full bg-gray-200 rounded-full h-2 mb-4">
            <div
              className={`h-2 rounded-full transition-all ${
                isComplete ? 'w-full bg-green-500' : 'w-2/3 bg-blue-600'
              }`}
            />
          </div>

          <p className="text-sm text-gray-500">
            {isComplete ? 'Ready to download' : 'This may take a minute...'}
          </p>
        </>
      ) : (
        <>
          <div className="text-6xl text-red-500 mb-6">✕</div>
          <h2 className="text-2xl font-bold text-red-600 mb-2">Generation Failed</h2>
          <p className="text-gray-600 mb-4">{error}</p>
        </>
      )}
    </div>
  );
}
