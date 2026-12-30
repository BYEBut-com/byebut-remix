/**
 * Modal de feedback de Studio 3D
 *
 * Formulario con:
 * - Tipo de feedback (bug, feature_request, general)
 * - Descripción
 * - Email opcional
 * - Rating (1-5 estrellas)
 * - Screenshot automático
 * - Toast de confirmación
 */

'use client';

import React, { useState } from 'react';
import { FeedbackData } from '@/hooks/useStudio3DFeedback';

interface FeedbackModalProps {
  isOpen: boolean;
  isLoading: boolean;
  error: string | null;
  success: boolean;
  onClose: () => void;
  onSubmit: (feedback: FeedbackData) => Promise<boolean>;
  onCaptureScreenshot: () => Promise<string | null>;
}

type FeedbackType = 'bug' | 'feature_request' | 'general';

export default function FeedbackModal({
  isOpen,
  isLoading,
  error,
  success,
  onClose,
  onSubmit,
  onCaptureScreenshot,
}: FeedbackModalProps) {
  const [feedbackType, setFeedbackType] = useState<FeedbackType>('general');
  const [description, setDescription] = useState('');
  const [email, setEmail] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [includeScreenshot, setIncludeScreenshot] = useState(false);

  const handleCapture = async () => {
    const screenshot = await onCaptureScreenshot();
    if (screenshot) {
      setScreenshotUrl(screenshot);
      setIncludeScreenshot(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!description.trim() || description.length < 10) {
      alert('Por favor escribe una descripción de al menos 10 caracteres');
      return;
    }

    const feedback: FeedbackData = {
      feedback_type: feedbackType,
      description: description.trim(),
      email: email.trim() || null,
      rating: rating,
      screenshot_url: includeScreenshot ? screenshotUrl : null,
    };

    const result = await onSubmit(feedback);
    if (result) {
      // Reset form
      setDescription('');
      setEmail('');
      setRating(null);
      setScreenshotUrl(null);
      setIncludeScreenshot(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 bg-black bg-opacity-50 z-40"
        onClick={onClose}
        role="presentation"
      />

      {/* Modal */}
      <div className="fixed inset-0 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b">
            <h2 className="text-xl font-semibold">Enviar Feedback</h2>
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 text-2xl leading-none"
              aria-label="Close"
            >
              ×
            </button>
          </div>

          {/* Body */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {success && (
              <div className="bg-green-50 border border-green-200 text-green-800 p-3 rounded">
                ✓ Gracias por tu feedback. Nos ayuda a mejorar.
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-800 p-3 rounded">
                {error}
              </div>
            )}

            {/* Tipo de feedback */}
            <div>
              <label className="block text-sm font-medium mb-2">Tipo de feedback</label>
              <select
                value={feedbackType}
                onChange={(e) => setFeedbackType(e.target.value as FeedbackType)}
                className="w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="general">General</option>
                <option value="bug">Reporte de Error</option>
                <option value="feature_request">Solicitud de Feature</option>
              </select>
            </div>

            {/* Descripción */}
            <div>
              <label className="block text-sm font-medium mb-2">
                Descripción <span className="text-red-500">*</span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Cuéntanos con detalle..."
                className="w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                rows={4}
                maxLength={2000}
              />
              <p className="text-xs text-gray-500 mt-1">
                {description.length}/2000
              </p>
            </div>

            {/* Email (opcional) */}
            <div>
              <label className="block text-sm font-medium mb-2">
                Email <span className="text-gray-400">(opcional, para follow-up)</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                className="w-full border rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Rating */}
            <div>
              <label className="block text-sm font-medium mb-2">
                Rating <span className="text-gray-400">(opcional)</span>
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(rating === star ? null : star)}
                    className={`text-2xl transition ${
                      rating && star <= rating ? 'text-yellow-400' : 'text-gray-300'
                    }`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>

            {/* Screenshot */}
            <div className="border rounded p-3 bg-gray-50">
              <div className="flex items-center justify-between mb-2">
                <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeScreenshot}
                    onChange={(e) => {
                      setIncludeScreenshot(e.target.checked);
                      if (e.target.checked && !screenshotUrl) {
                        handleCapture();
                      }
                    }}
                  />
                  Incluir screenshot
                </label>
              </div>
              {screenshotUrl && (
                <div className="text-xs text-gray-600">
                  Screenshot capturado
                </div>
              )}
              {!screenshotUrl && includeScreenshot && (
                <button
                  type="button"
                  onClick={handleCapture}
                  className="text-xs text-blue-600 hover:text-blue-800"
                >
                  Capturar pantalla
                </button>
              )}
            </div>

            {/* Acciones */}
            <div className="flex gap-2 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2 border rounded text-sm font-medium hover:bg-gray-50"
                disabled={isLoading}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded text-sm font-medium hover:bg-blue-700 disabled:bg-gray-400"
                disabled={isLoading || !description.trim()}
              >
                {isLoading ? 'Enviando...' : 'Enviar Feedback'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
