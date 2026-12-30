/**
 * Botón flotante de feedback en la esquina inferior derecha
 *
 * Componente que renderiza:
 * - Botón flotante "💬 Feedback"
 * - Modal con formulario de feedback
 */

'use client';

import React, { useState } from 'react';
import { useStudio3DFeedback } from '@/hooks/useStudio3DFeedback';
import FeedbackModal from './FeedbackModal';

export default function FeedbackButton() {
  const { state, openFeedback, closeFeedback, submitFeedback, captureScreenshot } =
    useStudio3DFeedback();

  const handleOpenFeedback = async () => {
    openFeedback();
  };

  return (
    <>
      {/* Botón flotante */}
      <button
        onClick={handleOpenFeedback}
        className="fixed bottom-6 right-6 w-14 h-14 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg flex items-center justify-center transition-all duration-200 hover:scale-110 z-40"
        title="Enviar feedback"
        aria-label="Feedback button"
      >
        <span className="text-xl">💬</span>
      </button>

      {/* Modal de feedback */}
      {state.isOpen && (
        <FeedbackModal
          isOpen={state.isOpen}
          isLoading={state.isLoading}
          error={state.error}
          success={state.success}
          onClose={closeFeedback}
          onSubmit={submitFeedback}
          onCaptureScreenshot={captureScreenshot}
        />
      )}
    </>
  );
}
