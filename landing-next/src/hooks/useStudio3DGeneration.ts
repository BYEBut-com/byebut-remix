import { useState, useCallback, useRef } from 'react';
import {
  validateSpec,
  estimateResources,
  parsePromptToSpec,
  generateSessionId,
  analyzePromptComplexity,
  type ByeButSculptSpec,
  type ValidationResult,
  type EstimationResult,
} from '@/lib/studio/spec-validator';

export interface GenerationState {
  sessionId: string;
  prompt: string;
  stage: 'idle' | 'parsing' | 'template' | 'geometry' | 'materials' | 'export' | 'render' | 'complete' | 'error';
  spec: Partial<ByeButSculptSpec> | null;
  specValidation: ValidationResult | null;
  estimation: EstimationResult | null;
  events: Array<{
    timestamp: number;
    stage: string;
    message: string;
    level: 'info' | 'warning' | 'error';
  }>;
  startTime: number | null;
  result: {
    vertices: number;
    faces: number;
    fileSize: string;
    generationTime: number;
    format: string;
    url: string;
  } | null;
  error: string | null;
}

const INITIAL_STATE: GenerationState = {
  sessionId: generateSessionId(),
  prompt: '',
  stage: 'idle',
  spec: null,
  specValidation: null,
  estimation: null,
  events: [],
  startTime: null,
  result: null,
  error: null,
};

export function useStudio3DGeneration() {
  const [state, setState] = useState<GenerationState>(INITIAL_STATE);
  const abortControllerRef = useRef<AbortController | null>(null);

  const addEvent = useCallback((message: string, stage: string, level: 'info' | 'warning' | 'error' = 'info') => {
    setState((prev) => ({
      ...prev,
      events: [...prev.events, { timestamp: Date.now(), stage, message, level }],
      stage: stage as any,
    }));
  }, []);

  const setPrompt = useCallback((prompt: string) => {
    setState((prev) => ({ ...prev, prompt }));
  }, []);

  const generateSpec = useCallback(
    async (prompt: string, overrides?: Partial<ByeButSculptSpec>) => {
      setState((prev) => ({ ...prev, prompt, stage: 'parsing' }));
      addEvent('Parsing prompt...', 'parsing', 'info');

      try {
        // Simular parsing delay
        await new Promise((resolve) => setTimeout(resolve, 300));

        // Parsear prompt a spec
        const parsedSpec = parsePromptToSpec(prompt);
        const fullSpec = { ...parsedSpec, ...overrides } as ByeButSculptSpec;

        addEvent('Resolviendo template...', 'template', 'info');
        await new Promise((resolve) => setTimeout(resolve, 300));

        // Validar spec
        const validation = validateSpec(fullSpec);

        if (!validation.valid) {
          setState((prev) => ({
            ...prev,
            error: validation.errors.join('; '),
            stage: 'error',
          }));
          addEvent(`Error en validación: ${validation.errors.join('; ')}`, 'error', 'error');
          return null;
        }

        // Estimar recursos
        const estimation = estimateResources(fullSpec);

        setState((prev) => ({
          ...prev,
          spec: fullSpec,
          specValidation: validation,
          estimation,
          stage: 'idle',
        }));

        return { spec: fullSpec, validation, estimation };
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Error desconocido';
        setState((prev) => ({
          ...prev,
          error: errorMessage,
          stage: 'error',
        }));
        addEvent(errorMessage, 'error', 'error');
        return null;
      }
    },
    [addEvent]
  );

  const executeGeneration = useCallback(async () => {
    if (!state.spec) {
      addEvent('No hay especificación para generar', 'error', 'error');
      return null;
    }

    abortControllerRef.current = new AbortController();
    const startTime = Date.now();

    setState((prev) => ({
      ...prev,
      startTime,
      stage: 'geometry',
      error: null,
      events: [],
    }));

    try {
      // Simular etapas de generación
      addEvent('Generando geometría...', 'geometry', 'info');
      await new Promise((resolve) => setTimeout(resolve, 500));

      if (abortControllerRef.current?.signal.aborted) throw new Error('Generación cancelada');

      addEvent('Aplicando materiales...', 'materials', 'info');
      await new Promise((resolve) => setTimeout(resolve, 400));

      if (abortControllerRef.current?.signal.aborted) throw new Error('Generación cancelada');

      addEvent('Exportando...', 'export', 'info');
      await new Promise((resolve) => setTimeout(resolve, 300));

      if (abortControllerRef.current?.signal.aborted) throw new Error('Generación cancelada');

      addEvent('Renderizando preview...', 'render', 'info');
      await new Promise((resolve) => setTimeout(resolve, 500));

      const generationTime = Date.now() - startTime;

      // Mock result
      const result = {
        vertices: state.estimation?.estimatedVertices || 10000,
        faces: state.estimation?.estimatedFaces || 20000,
        fileSize: state.estimation?.estimatedFileSize || '1.5 MB',
        generationTime,
        format: state.spec.format || 'GLB',
        url: `/api/v1/assets/mock-${Date.now()}.${state.spec.format || 'glb'}`,
      };

      addEvent('Completado exitosamente', 'complete', 'info');

      setState((prev) => ({
        ...prev,
        stage: 'complete',
        result,
        startTime: null,
      }));

      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Error desconocido en generación';
      addEvent(errorMessage, 'error', 'error');
      setState((prev) => ({
        ...prev,
        error: errorMessage,
        stage: 'error',
        startTime: null,
      }));
      return null;
    }
  }, [state.spec, state.estimation, addEvent]);

  const cancel = useCallback(() => {
    abortControllerRef.current?.abort();
    setState((prev) => ({
      ...prev,
      stage: 'idle',
      startTime: null,
    }));
  }, []);

  const reset = useCallback(() => {
    setState(INITIAL_STATE);
  }, []);

  const updateSpec = useCallback((updates: Partial<ByeButSculptSpec>) => {
    setState((prev) => ({
      ...prev,
      spec: prev.spec ? { ...prev.spec, ...updates } : updates,
    }));
  }, []);

  return {
    state,
    setPrompt,
    generateSpec,
    executeGeneration,
    cancel,
    reset,
    updateSpec,
    addEvent,
  };
}
