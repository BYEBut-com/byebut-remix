/**
 * Página de Studio 3D con integración completa de:
 * - Telemetría
 * - Feedback
 * - Onboarding
 * - Tips contextuales
 * - Changelog
 *
 * Ejemplo de integración
 */

'use client';

import React, { useEffect, useCallback } from 'react';
import { useStudio3DTelemetry } from '@/hooks/useStudio3DTelemetry';
import { useStudio3DFeedback } from '@/hooks/useStudio3DFeedback';
import { useStudio3DOnboarding } from '@/hooks/useStudio3DOnboarding';

import FeedbackButton from './feedback/FeedbackButton';
import OnboardingTour from './onboarding/OnboardingTour';
import ContextualTips from './tips/ContextualTips';
import ChangelogModal from './changelog/ChangelogModal';

// Importar el editor 3D real
import Studio3DEditor from './Studio3DEditor';

const CURRENT_VERSION = '1.2';
const USER_ID = 'user-uuid'; // Obtener del contexto de auth en producción

interface Studio3DPageProps {
  userId?: string | null;
}

export default function Studio3DPage({ userId = null }: Studio3DPageProps) {
  // Telemetría
  const telemetry = useStudio3DTelemetry(userId);

  // Feedback
  const feedback = useStudio3DFeedback();

  // Onboarding
  const onboarding = useStudio3DOnboarding();

  // Estado local para tips contextuales
  const [lastAction, setLastAction] = React.useState<string>();

  /**
   * Iniciar sesión de telemetría
   */
  useEffect(() => {
    // Verificar si hay consentimiento previo
    const consent = localStorage.getItem('studio3d_telemetry_consent');
    if (consent === null) {
      // Mostrar banner de consentimiento (opcional)
      // Por ahora, asumir que el usuario acepta implícitamente
      telemetry.requestConsent(true);
    }

    // Registrar inicio de sesión
    telemetry.recordEvent({
      event_type: 'studio_3d_session_start',
      metadata: {
        browser: getBrowserName(),
      },
    });
  }, [telemetry]);

  /**
   * Callback cuando el user envía un prompt
   */
  const handlePromptSubmitted = useCallback((prompt: string) => {
    telemetry.recordEvent({
      event_type: 'studio_3d_prompt_submitted',
      metadata: {
        // Podrías hashear el prompt si es sensible
      },
    });

    setLastAction('prompt_submitted');
  }, [telemetry]);

  /**
   * Callback cuando el modelo se genera exitosamente
   */
  const handleModelGenerated = useCallback((success: boolean, duration: number) => {
    telemetry.recordEvent({
      event_type: 'studio_3d_model_generated',
      metadata: {
        success,
        duration_ms: duration,
      },
    });

    setLastAction('model_generated');
  }, [telemetry]);

  /**
   * Callback cuando se usa una herramienta
   */
  const handleToolUsed = useCallback((toolName: string) => {
    telemetry.recordEvent({
      event_type: 'studio_3d_tool_used',
      metadata: {
        tool_name: toolName,
      },
    });

    setLastAction(`tool_used_${toolName}`);
  }, [telemetry]);

  /**
   * Callback cuando se ejecuta un comando
   */
  const handleCommandExecuted = useCallback((command: string) => {
    telemetry.recordEvent({
      event_type: 'studio_3d_command_executed',
      metadata: {
        command,
      },
    });

    setLastAction(`command_${command}`);
  }, [telemetry]);

  /**
   * Callback cuando hay un error
   */
  const handleError = useCallback(
    (errorType: string, errorMessage: string) => {
      telemetry.recordEvent({
        event_type: 'studio_3d_error',
        metadata: {
          error_type: errorType,
          error_message: errorMessage,
        },
      });
    },
    [telemetry]
  );

  /**
   * Callback cuando se exporta un modelo
   */
  const handleExport = useCallback(
    (format: string, fileSizeKb: number) => {
      telemetry.recordEvent({
        event_type: 'studio_3d_export',
        metadata: {
          format,
          file_size_kb: fileSizeKb,
        },
      });

      setLastAction('export');
    },
    [telemetry]
  );

  /**
   * Pedir consentimiento de telemetría (si es necesario)
   */
  const handleTelemetryConsent = useCallback(
    (accepted: boolean) => {
      telemetry.requestConsent(accepted);
    },
    [telemetry]
  );

  return (
    <div className="min-h-screen bg-gray-900">
      {/* Header */}
      <header className="bg-black border-b border-gray-800 p-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">Studio 3D</h1>
          <div className="flex items-center gap-4 text-sm text-gray-400">
            <span>v{CURRENT_VERSION}</span>
            {telemetry.hasConsent && (
              <span className="text-xs text-green-500">📊 Telemetría activa</span>
            )}
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="relative">
        {/* Editor 3D */}
        <Studio3DEditor
          onPromptSubmitted={handlePromptSubmitted}
          onModelGenerated={handleModelGenerated}
          onToolUsed={handleToolUsed}
          onCommandExecuted={handleCommandExecuted}
          onError={handleError}
          onExport={handleExport}
        />

        {/* Componentes de UX */}

        {/* Feedback button (bottom-right) */}
        <FeedbackButton />

        {/* Onboarding tour (si es primera vez) */}
        <OnboardingTour userId={userId} />

        {/* Contextual tips (toast bottom-right, arriba del feedback button) */}
        <ContextualTips currentAction={lastAction} />

        {/* Changelog modal (si hay versión nueva) */}
        <ChangelogModal currentVersion={CURRENT_VERSION} />
      </main>

      {/* Telemetry consent banner (opcional) */}
      {!telemetry.hasConsent && (
        <TelemetryConsentBanner
          onAccept={() => handleTelemetryConsent(true)}
          onDecline={() => handleTelemetryConsent(false)}
        />
      )}
    </div>
  );
}

/**
 * Banner de consentimiento de telemetría
 */
function TelemetryConsentBanner({
  onAccept,
  onDecline,
}: {
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <div className="fixed bottom-0 left-0 right-0 bg-gray-800 border-t border-gray-700 p-4 z-20">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <p className="text-sm text-gray-300">
          Usamos telemetría anónima para mejorar Studio 3D. Tu privacidad es importante.{' '}
          <a href="/privacy" className="text-blue-400 hover:text-blue-300">
            Ver política
          </a>
        </p>
        <div className="flex gap-2">
          <button
            onClick={onDecline}
            className="px-4 py-2 text-sm text-gray-300 hover:text-white"
          >
            Rechazar
          </button>
          <button
            onClick={onAccept}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            Aceptar
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Helper para obtener navegador
 */
function getBrowserName(): string {
  const ua = navigator.userAgent;
  if (ua.includes('Chrome')) return 'Chrome';
  if (ua.includes('Safari')) return 'Safari';
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Edge')) return 'Edge';
  return 'Other';
}
