'use client';

import { useState } from 'react';

interface UploadResponse {
  success: boolean;
  blob?: {
    url: string;
    pathname: string;
    size: number;
    contentType: string;
    uploadedAt: string;
  };
  error?: string;
}

interface UseFileUploadOptions {
  folder?: string;
  onSuccess?: (response: UploadResponse) => void;
  onError?: (error: string) => void;
}

export function useFileUpload(options: UseFileUploadOptions = {}) {
  const { folder = 'uploads', onSuccess, onError } = options;
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const upload = async (file: File): Promise<UploadResponse | null> => {
    setIsLoading(true);
    setError(null);
    setProgress(0);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', folder);

      const xhr = new XMLHttpRequest();

      // Track upload progress
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          const percentComplete = (event.loaded / event.total) * 100;
          setProgress(percentComplete);
        }
      });

      return new Promise((resolve, reject) => {
        xhr.addEventListener('load', () => {
          if (xhr.status === 200) {
            const response = JSON.parse(xhr.responseText) as UploadResponse;
            setProgress(100);
            onSuccess?.(response);
            resolve(response);
          } else {
            const errorMessage = `Upload failed with status ${xhr.status}`;
            setError(errorMessage);
            onError?.(errorMessage);
            reject(new Error(errorMessage));
          }
        });

        xhr.addEventListener('error', () => {
          const errorMessage = 'Network error during upload';
          setError(errorMessage);
          onError?.(errorMessage);
          reject(new Error(errorMessage));
        });

        xhr.open('POST', '/api/v1/upload');
        xhr.send(formData);
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Upload failed';
      setError(errorMessage);
      onError?.(errorMessage);
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  return {
    upload,
    isLoading,
    error,
    progress,
  };
}
