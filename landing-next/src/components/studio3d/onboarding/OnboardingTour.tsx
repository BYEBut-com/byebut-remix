/**
 * Tour interactivo de onboarding para Studio 3D
 *
 * Muestra pasos secuenciales con:
 * - Progress indicator
 * - Skip button
 * - Don't show again checkbox
 * - Destaque del elemento target
 */

'use client';

import React, { useEffect, useState } from 'react';
import { useStudio3DOnboarding } from '@/hooks/useStudio3DOnboarding';

interface OnboardingTourProps {
  userId?: string | null;
}

export default function OnboardingTour({ userId }: OnboardingTourProps) {
  const {
    state,
    currentStep,
    progress,
    nextStep,
    prevStep,
    skipTour,
    completeTour,
    toggleDontShowAgain,
  } = useStudio3DOnboarding();

  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);

  // Actualizar posición del elemento target
  useEffect(() => {
    if (!currentStep?.target || !state.isActive) {
      setTargetRect(null);
      return;
    }

    const updateTargetPosition = () => {
      const element = document.querySelector(currentStep.target);
      if (element) {
        setTargetRect(element.getBoundingClientRect());
      }
    };

    updateTargetPosition();
    window.addEventListener('resize', updateTargetPosition);
    return () => window.removeEventListener('resize', updateTargetPosition);
  }, [currentStep, state.isActive]);

  if (!state.isActive || !currentStep) return null;

  const isLastStep = state.currentStep === 6; // Total pasos: 6

  return (
    <>
      {/* Overlay con spotlight */}
      <div className="fixed inset-0 z-50 pointer-events-none">
        {/* Semi-transparent background */}
        <div className="absolute inset-0 bg-black bg-opacity-40" />

        {/* Spotlight del target */}
        {targetRect && (
          <div
            className="absolute border-4 border-blue-400 shadow-lg pointer-events-auto"
            style={{
              top: `${targetRect.top - 8}px`,
              left: `${targetRect.left - 8}px`,
              width: `${targetRect.width + 16}px`,
              height: `${targetRect.height + 16}px`,
              borderRadius: '8px',
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.5)',
            }}
          />
        )}
      </div>

      {/* Modal del tour */}
      <div
        className="fixed z-50 bg-white rounded-lg shadow-2xl max-w-sm"
        style={{
          top: targetRect
            ? Math.min(
                targetRect.bottom + 20,
                window.innerHeight - 300
              )
            : '50%',
          left: '50%',
          transform:
            targetRect && targetRect.left + 500 < window.innerWidth
              ? 'translate(-50%, 0)'
              : targetRect
                ? `translate(calc(${targetRect.right + 20}px - 50%), -50%)`
                : 'translate(-50%, -50%)',
        }}
      >
        {/* Header */}
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-start justify-between mb-2">
            <h3 className="text-lg font-semibold text-gray-900">
              {currentStep.title}
            </h3>
            <button
              onClick={skipTour}
              className="text-gray-400 hover:text-gray-600 text-xl leading-none"
              aria-label="Close tour"
            >
              ×
            </button>
          </div>
          
          {/* Progress bar */}
          <div className="w-full bg-gray-200 rounded-full h-1 mt-3">
            <div
              className="bg-blue-600 h-1 rounded-full transition-all duration-300"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {state.currentStep} de 6
          </p>
        </div>

        {/* Body */}
        <div className="p-6">
          <p className="text-gray-700 text-sm leading-relaxed mb-4">
            {currentStep.description}
          </p>

          {/* Skip/Don't show again checkbox */}
          {!isLastStep && (
            <label className="flex items-center gap-2 text-sm text-gray-600 mb-4 cursor-pointer">
              <input
                type="checkbox"
                checked={state.dontShowAgain}
                onChange={toggleDontShowAgain}
                className="rounded"
              />
              No mostrar nuevamente
            </label>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-2 p-6 border-t border-gray-200">
          {state.currentStep > 1 && (
            <button
              onClick={prevStep}
              className="flex-1 px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded hover:bg-gray-200 transition"
            >
              Anterior
            </button>
          )}
          
          <button
            onClick={skipTour}
            className="flex-1 px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded hover:bg-gray-200 transition"
          >
            Saltar
          </button>

          <button
            onClick={isLastStep ? completeTour : nextStep}
            className="flex-1 px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition"
          >
            {currentStep.cta}
          </button>
        </div>
      </div>
    </>
  );
}
