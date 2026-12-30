/**
 * Hook para onboarding guiado de Studio 3D
 *
 * Tour interactivo con pasos:
 * 1. Bienvenido
 * 2. Creá tu primer modelo
 * 3. Explorá el viewport
 * 4. Ajustá tu modelo
 * 5. Exportá tu modelo
 * 6. Listo para crear
 *
 * Persistencia en localStorage
 */

import { useState, useEffect } from 'react';

export interface OnboardingStep {
  id: number;
  title: string;
  description: string;
  target?: string; // Selector CSS del elemento a destacar
  action?: string; // Acción esperada
  cta?: string; // Call-to-action
}

export interface OnboardingState {
  isActive: boolean;
  currentStep: number;
  dontShowAgain: boolean;
  completed: boolean;
}

const STORAGE_KEY = 'studio3d_tour_completed';

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 1,
    title: 'Bienvenido a Studio 3D',
    description: 'Creá modelos 3D profesionales con IA en segundos. Este tour te mostrará cómo empezar.',
    cta: 'Comenzar tour',
  },
  {
    id: 2,
    title: 'Creá tu primer modelo',
    description: 'Escribí un prompt describiendo qué querés crear. Por ejemplo: "una silla moderna de madera con respaldo ergonómico"',
    target: '[data-tour="prompt-input"]',
    action: 'submit_prompt',
    cta: 'Próximo',
  },
  {
    id: 3,
    title: 'Explorá el viewport',
    description: 'Usá el mouse para girar, zoom y panear. Los botones de la derecha te permiten controlar la cámara.',
    target: '[data-tour="viewport"]',
    action: 'interact_viewport',
    cta: 'Próximo',
  },
  {
    id: 4,
    title: 'Ajustá tu modelo',
    description: 'En el inspector lateral, podés modificar materiales, colores, texturas y propiedades del modelo.',
    target: '[data-tour="inspector"]',
    action: 'open_inspector',
    cta: 'Próximo',
  },
  {
    id: 5,
    title: 'Exportá tu modelo',
    description: 'Una vez satisfecho, exportá a STEP, STL, GLTF u otros formatos. Compatible con CAD, impresoras 3D y motores gráficos.',
    target: '[data-tour="export-button"]',
    action: 'export_model',
    cta: 'Próximo',
  },
  {
    id: 6,
    title: 'Listo para crear',
    description: '¡Ya sabés lo básico! Ahora podés crear modelos más complejos. Usá Cmd+P para el command palette y descubrí más features.',
    cta: 'Finalizar tour',
  },
];

/**
 * Hook principal de onboarding
 */
export function useStudio3DOnboarding() {
  const [state, setState] = useState<OnboardingState>({
    isActive: false,
    currentStep: 1,
    dontShowAgain: false,
    completed: false,
  });

  // Verificar si el tour ya fue completado
  useEffect(() => {
    const completed = localStorage.getItem(STORAGE_KEY);
    if (completed === 'true') {
      setState((prev) => ({ ...prev, completed: true }));
    } else {
      // Mostrar onboarding si es primera vez
      setState((prev) => ({ ...prev, isActive: true }));
    }
  }, []);

  /**
   * Ir al siguiente paso
   */
  const nextStep = () => {
    setState((prev) => {
      if (prev.currentStep >= ONBOARDING_STEPS.length) {
        return { ...prev, isActive: false, completed: true };
      }
      return { ...prev, currentStep: prev.currentStep + 1 };
    });
  };

  /**
   * Ir al paso anterior
   */
  const prevStep = () => {
    setState((prev) => {
      if (prev.currentStep <= 1) return prev;
      return { ...prev, currentStep: prev.currentStep - 1 };
    });
  };

  /**
   * Ir a un paso específico
   */
  const goToStep = (stepId: number) => {
    setState((prev) => ({
      ...prev,
      currentStep: Math.max(1, Math.min(stepId, ONBOARDING_STEPS.length)),
    }));
  };

  /**
   * Saltar tour
   */
  const skipTour = () => {
    setState((prev) => ({
      ...prev,
      isActive: false,
      completed: true,
    }));
    if (state.dontShowAgain) {
      localStorage.setItem(STORAGE_KEY, 'true');
    }
  };

  /**
   * Finalizar tour
   */
  const completeTour = () => {
    setState((prev) => ({
      ...prev,
      isActive: false,
      completed: true,
    }));
    localStorage.setItem(STORAGE_KEY, 'true');
  };

  /**
   * Toggle "Don't show again"
   */
  const toggleDontShowAgain = () => {
    setState((prev) => ({
      ...prev,
      dontShowAgain: !prev.dontShowAgain,
    }));
  };

  /**
   * Reset tour (para testing o user feedback)
   */
  const resetTour = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      isActive: true,
      currentStep: 1,
      dontShowAgain: false,
      completed: false,
    });
  };

  /**
   * Marcar paso como completado (cuando user realiza la acción)
   */
  const markStepCompleted = () => {
    nextStep();
  };

  const currentStepData = ONBOARDING_STEPS.find((s) => s.id === state.currentStep);
  const progress = state.currentStep / ONBOARDING_STEPS.length;

  return {
    state,
    currentStep: currentStepData,
    progress,
    nextStep,
    prevStep,
    goToStep,
    skipTour,
    completeTour,
    toggleDontShowAgain,
    resetTour,
    markStepCompleted,
  };
}
