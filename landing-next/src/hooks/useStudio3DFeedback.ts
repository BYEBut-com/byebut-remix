/**
 * Hook para feedback in-app de Studio 3D
 *
 * Maneja:
 * - Modal de feedback con tipos (bug, feature_request, general)
 * - Screenshot automático del viewport
 * - Rating opcional
 * - Email opcional para follow-up
 * - Submit al servidor
 */

import { useState } from 'react';

export interface FeedbackData {
  feedback_type: 'bug' | 'feature_request' | 'general';
  description: string;
  email?: string | null;
  rating?: number | null;
  screenshot_url?: string | null;
  user_id?: string | null;
  session_id?: string | null;
  metadata?: {
    browser?: string;
    viewport_width?: number;
    viewport_height?: number;
  };
}

export interface FeedbackState {
  isOpen: boolean;
  isLoading: boolean;
  error: string | null;
  success: boolean;
}

const FEEDBACK_ENDPOINT = '/api/v1/feedback/studio-3d';

/**
 * Hook principal de feedback
 */
export function useStudio3DFeedback() {
  const [state, setState] = useState<FeedbackState>({
    isOpen: false,
    isLoading: false,
    error: null,
    success: false,
  });

  /**
   * Abrir modal de feedback
   */
  const openFeedback = () => {
    setState((prev) => ({
      ...prev,
      isOpen: true,
      success: false,
      error: null,
    }));
  };

  /**
   * Cerrar modal
   */
  const closeFeedback = () => {
    setState((prev) => ({
      ...prev,
      isOpen: false,
    }));
  };

  /**
   * Capturar screenshot del viewport
   */
  const captureScreenshot = async (): Promise<string | null> => {
    try {
      // Buscar canvas de Three.js o viewport
      const canvas = document.querySelector('canvas');
      if (!canvas) return null;

      return canvas.toDataURL('image/png');
    } catch (error) {
      console.error('Screenshot capture failed:', error);
      return null;
    }
  };

  /**
   * Upload screenshot a R2/Storage
   */
  const uploadScreenshot = async (dataUrl: string): Promise<string | null> => {
    try {
      const blob = dataURLToBlob(dataUrl);
      const formData = new FormData();
      formData.append('file', blob, `studio3d-screenshot-${Date.now()}.png`);

      // TODO: Implementar endpoint de upload a R2 (POST /api/v1/upload/studio-3d-screenshot)
      // y consumir la URL devuelta en lugar del data URL.

      return dataUrl; // Por ahora, retornar data URL directamente
    } catch (error) {
      console.error('Screenshot upload failed:', error);
      return null;
    }
  };

  /**
   * Enviar feedback
   */
  const submitFeedback = async (feedback: FeedbackData): Promise<boolean> => {
    setState((prev) => ({
      ...prev,
      isLoading: true,
      error: null,
    }));

    try {
      // Si hay screenshot en base64 y es muy grande, comprimirlo
      let screenshotUrl = feedback.screenshot_url;
      if (screenshotUrl && screenshotUrl.length > 1024 * 1024) {
        // Intentar comprimir con canvas
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width / 2;
          canvas.height = img.height / 2;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            screenshotUrl = canvas.toDataURL('image/jpeg', 0.7);
          }
        };
        img.src = screenshotUrl;
      }

      const payload: FeedbackData = {
        ...feedback,
        screenshot_url: screenshotUrl,
        metadata: {
          ...feedback.metadata,
          browser: getBrowserName(),
          viewport_width: window.innerWidth,
          viewport_height: window.innerHeight,
        },
      };

      const response = await fetch(FEEDBACK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        setState((prev) => ({
          ...prev,
          isLoading: false,
          success: true,
        }));

        // Auto-cerrar modal después de 2 segundos
        setTimeout(() => {
          closeFeedback();
        }, 2000);

        return true;
      } else {
        const error = await response.json();
        setState((prev) => ({
          ...prev,
          isLoading: false,
          error: error.error || 'Failed to submit feedback',
        }));
        return false;
      }
    } catch (error: any) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: error.message || 'Failed to submit feedback',
      }));
      return false;
    }
  };

  return {
    state,
    openFeedback,
    closeFeedback,
    submitFeedback,
    captureScreenshot,
    uploadScreenshot,
  };
}

/**
 * Helpers
 */
function getBrowserName(): string {
  const ua = navigator.userAgent;
  if (ua.includes('Chrome')) return 'Chrome';
  if (ua.includes('Safari')) return 'Safari';
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Edge')) return 'Edge';
  return 'Other';
}

function dataURLToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
  const bstr = atob(parts[1]);
  const n = bstr.length;
  const u8arr = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    u8arr[i] = bstr.charCodeAt(i);
  }
  return new Blob([u8arr], { type: mime });
}
