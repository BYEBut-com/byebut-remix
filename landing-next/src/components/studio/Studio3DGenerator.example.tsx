/**
 * EJEMPLO DE USO: Studio3DGenerator
 * 
 * Este archivo muestra cómo usar el componente mejorado de generación 3D
 * en diferentes contextos y con diferentes configuraciones.
 */

// ============================================================
// EJEMPLO 1: Uso básico en página standalone
// ============================================================

import { Studio3DGenerator } from './Studio3DGenerator';

export function BasicGeneratorPage() {
  return (
    <main>
      <Studio3DGenerator />
    </main>
  );
}

// ============================================================
// EJEMPLO 2: Uso del hook useStudio3DGeneration standalone
// ============================================================

import { useStudio3DGeneration } from '@/hooks/useStudio3DGeneration';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function CustomGeneratorUI() {
  const { state, generateSpec, executeGeneration, reset } = useStudio3DGeneration();

  const handleQuickGenerate = async () => {
    // Generar spec para engranaje simple
    const result = await generateSpec('engranaje de acero de 24 dientes');

    if (result) {
      console.log('Spec generado:', result.spec);
      console.log('Estimación:', result.estimation);

      // Ejecutar generación
      const finalResult = await executeGeneration();
      if (finalResult) {
        console.log('Modelo generado:', finalResult);
      }
    }
  };

  return (
    <div className="p-4 space-y-4">
      <Button onClick={handleQuickGenerate}>Generar engranaje</Button>

      {state.stage !== 'idle' && (
        <Card className="p-4">
          <p>Estado: {state.stage}</p>
          <p>Eventos: {state.events.length}</p>
          {state.error && <p className="text-red-500">{state.error}</p>}
        </Card>
      )}

      {state.result && (
        <Card className="p-4 bg-green-50">
          <h3>Resultado:</h3>
          <pre>{JSON.stringify(state.result, null, 2)}</pre>
          <Button onClick={reset} className="mt-4">
            Crear otro
          </Button>
        </Card>
      )}
    </div>
  );
}

// ============================================================
// EJEMPLO 3: Integración con validador de spec
// ============================================================

import { validateSpec, estimateResources, parsePromptToSpec } from '@/lib/studio/spec-validator';

export function SpecValidationExample() {
  const handleValidatePrompt = async () => {
    const prompt = 'caja de madera de alta calidad, 100x50x30mm';

    // Parsear prompt
    const parsedSpec = parsePromptToSpec(prompt);
    console.log('Parsed spec:', parsedSpec);

    // Validar
    const validation = validateSpec(parsedSpec);
    console.log('Validation:', validation);

    if (validation.valid && validation.spec) {
      // Estimar recursos
      const estimation = estimateResources(validation.spec);
      console.log('Estimation:', estimation);
    }
  };

  return (
    <Button onClick={handleValidatePrompt}>Validar prompt</Button>
  );
}

// ============================================================
// EJEMPLO 4: Generador con preset de template
// ============================================================

import React, { useState } from 'react';

export function PresetGeneratorExample() {
  const [selectedTemplate, setSelectedTemplate] = useState('gear');
  const { state, generateSpec, executeGeneration } = useStudio3DGeneration();

  const templates = {
    gear: { label: 'Engranaje', prompt: 'engranaje de metal de 24 dientes' },
    box: { label: 'Caja', prompt: 'caja de madera rectangular' },
    chair: { label: 'Silla', prompt: 'silla de oficina moderna' },
  };

  const handleGeneratePreset = async () => {
    const template = templates[selectedTemplate as keyof typeof templates];
    if (!template) return;

    await generateSpec(template.prompt);
    // La spec está lista en state.spec
  };

  return (
    <div className="space-y-4">
      <select
        value={selectedTemplate}
        onChange={(e) => setSelectedTemplate(e.target.value)}
        className="w-full p-2 border rounded"
      >
        {Object.entries(templates).map(([key, { label }]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>

      <Button onClick={handleGeneratePreset}>Generar preset</Button>

      {state.spec && (
        <Card className="p-4">
          <p>Template resuelto: {state.spec.type}</p>
          <p>Formato: {state.spec.format}</p>
        </Card>
      )}
    </div>
  );
}

// ============================================================
// EJEMPLO 5: Pipeline completo con eventos
// ============================================================

export function FullPipelineExample() {
  const { state, generateSpec, executeGeneration, addEvent } = useStudio3DGeneration();

  const handleFullPipeline = async () => {
    addEvent('Iniciando pipeline completo', 'parsing', 'info');

    // Paso 1: Generar spec
    const specResult = await generateSpec('engranaje de acero');

    if (!specResult) {
      addEvent('Error generando spec', 'error', 'error');
      return;
    }

    addEvent(`Spec validado: ${specResult.spec.format}`, 'template', 'info');
    addEvent(`Estimación: ${specResult.estimation?.estimatedVertices} vértices`, 'template', 'info');

    // Paso 2: Ejecutar generación
    const result = await executeGeneration();

    if (result) {
      addEvent(`Generación completada en ${result.generationTime}ms`, 'complete', 'info');
    }
  };

  return (
    <div className="space-y-4">
      <Button onClick={handleFullPipeline}>Ejecutar pipeline</Button>

      {/* Event log */}
      <Card className="p-4 bg-slate-900 text-slate-100">
        <div className="space-y-2 font-mono text-xs max-h-48 overflow-y-auto">
          {state.events.map((event, idx) => (
            <div key={idx} className="text-slate-400">
              <span className="text-slate-500">[{event.stage}]</span>
              <span className={event.level === 'error' ? 'text-red-400' : 'text-cyan-300'}>
                {' ' + event.message}
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* Result */}
      {state.result && (
        <Card className="p-4 bg-green-50">
          <p className="font-bold">Generado exitosamente</p>
          <p>Tiempo: {state.result.generationTime}ms</p>
          <p>Vértices: {state.result.vertices}</p>
          <p>Caras: {state.result.faces}</p>
        </Card>
      )}
    </div>
  );
}

// ============================================================
// EJEMPLO 6: Integración con API real (pseudocódigo)
// ============================================================

async function generateWithRealAPI(prompt: string) {
  // Paso 1: Generar spec
  const specResponse = await fetch('/api/v1/studio/parse-prompt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  });

  const { spec } = await specResponse.json();

  // Paso 2: Validar spec
  const validation = validateSpec(spec);
  if (!validation.valid) {
    throw new Error(`Invalid spec: ${validation.errors.join('; ')}`);
  }

  // Paso 3: Generar modelo
  const generateResponse = await fetch('/api/v1/assets/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ spec, format: spec.format }),
  });

  const result = await generateResponse.json();
  return result;
}

// ============================================================
// EJEMPLO 7: Manejo de errores y retries
// ============================================================

export function ErrorHandlingExample() {
  const { state, generateSpec, cancel } = useStudio3DGeneration();

  const handleGenerateWithRetry = async (maxRetries = 3) => {
    let lastError;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const result = await generateSpec('engranaje complejo');
        if (result) return result;
      } catch (error) {
        lastError = error;
        console.log(`Intento ${attempt}/${maxRetries} falló`);

        if (attempt < maxRetries) {
          // Esperar antes de reintentar (exponential backoff)
          await new Promise((resolve) => setTimeout(resolve, 1000 * Math.pow(2, attempt - 1)));
        }
      }
    }

    throw lastError || new Error('Todas las generaciones fallaron');
  };

  return (
    <div className="space-y-4">
      <Button onClick={() => handleGenerateWithRetry()}>Generar con reintentos</Button>
      {state.error && (
        <Card className="p-4 bg-red-50 border border-red-200">
          <p className="text-red-800">Error: {state.error}</p>
          <Button onClick={cancel} className="mt-2" variant="outline">
            Cancelar
          </Button>
        </Card>
      )}
    </div>
  );
}

// ============================================================
// EJEMPLO 8: Configuración avanzada
// ============================================================

export function AdvancedConfigExample() {
  const { generateSpec, updateSpec } = useStudio3DGeneration();

  const handleCustomConfig = async () => {
    // Paso 1: Generar spec base
    const result = await generateSpec('engranaje');

    if (result?.spec) {
      // Paso 2: Actualizar con configuración custom
      updateSpec({
        parameters: {
          resolution: 'high',
          smoothness: 3,
          detailLevel: 'high',
          scale: 1.5,
        },
        texture: 'gold',
        instancing: true,
      });
    }
  };

  return <Button onClick={handleCustomConfig}>Generar con config avanzada</Button>;
}
