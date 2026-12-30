/**
 * Validador y parseador para especificaciones byebut-sculpt
 */

export interface ByeButSculptSpec {
  type: string;
  prompt?: string;
  format: 'glb' | 'obj' | 'stl' | 'step';
  texture?: string;
  instancing?: boolean;
  parameters: {
    resolution: 'low' | 'medium' | 'high';
    smoothness: number;
    detailLevel: 'low' | 'medium' | 'high';
    scale?: number;
  };
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  spec?: ByeButSculptSpec;
}

export interface EstimationResult {
  estimatedVertices: number;
  estimatedFaces: number;
  estimatedTime: number; // en ms
  estimatedFileSize: string; // en MB
  complexity: 'simple' | 'medium' | 'complex';
}

/**
 * Valida una especificación byebut-sculpt
 */
export function validateSpec(spec: any): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Validaciones críticas
  if (!spec.format || !['glb', 'obj', 'stl', 'step'].includes(spec.format)) {
    errors.push('Formato inválido. Debe ser: glb, obj, stl o step');
  }

  if (!spec.parameters) {
    errors.push('Parámetros no definidos');
  } else {
    if (!spec.parameters.resolution || !['low', 'medium', 'high'].includes(spec.parameters.resolution)) {
      errors.push('Resolución inválida');
    }

    if (typeof spec.parameters.smoothness !== 'number' || spec.parameters.smoothness < 0 || spec.parameters.smoothness > 4) {
      errors.push('Suavidad debe estar entre 0 y 4');
    }

    if (!['low', 'medium', 'high'].includes(spec.parameters.detailLevel)) {
      errors.push('Nivel de detalle inválido');
    }

    if (spec.parameters.scale && (spec.parameters.scale < 0.1 || spec.parameters.scale > 10)) {
      warnings.push('Escala fuera del rango recomendado (0.1 - 10)');
    }
  }

  // Validaciones de contenido
  if (spec.type && !isValidTemplateType(spec.type)) {
    warnings.push(`Tipo de template desconocido: ${spec.type}`);
  }

  if (spec.texture && !isValidTexturePreset(spec.texture)) {
    warnings.push(`Preset de textura desconocido: ${spec.texture}`);
  }

  // Warning si hay falta de información
  if (!spec.prompt && !spec.type) {
    warnings.push('Ni prompt ni template especificados - usando generación automática');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    spec: errors.length === 0 ? (spec as ByeButSculptSpec) : undefined,
  };
}

/**
 * Estima recursos necesarios basado en la spec
 */
export function estimateResources(spec: ByeButSculptSpec): EstimationResult {
  const baseVertices = {
    low: 2000,
    medium: 10000,
    high: 50000,
  };

  const baseFaces = {
    low: 4000,
    medium: 20000,
    high: 100000,
  };

  const baseTime = {
    low: 150,
    medium: 300,
    high: 600,
  };

  const resolutionMultiplier = {
    low: 1,
    medium: 2.5,
    high: 5,
  }[spec.parameters.resolution];

  const detailMultiplier = {
    low: 0.5,
    medium: 1,
    high: 1.5,
  }[spec.parameters.detailLevel];

  const scale = spec.parameters.scale || 1;
  const smoothnessOverhead = spec.parameters.smoothness * 50; // 50ms por nivel

  const estimatedVertices = Math.round(baseVertices.medium * resolutionMultiplier * detailMultiplier * scale);
  const estimatedFaces = Math.round(baseFaces.medium * resolutionMultiplier * detailMultiplier * scale);
  const estimatedTime = Math.round(baseTime.medium * resolutionMultiplier * detailMultiplier + smoothnessOverhead);

  // Estimación de tamaño (aproximadamente 1 vértice = 24 bytes en GLB)
  const estimatedFileSizeBytes = estimatedVertices * 24 + estimatedFaces * 12;
  const estimatedFileSizeMB = (estimatedFileSizeBytes / 1024 / 1024).toFixed(2);

  // Categorización de complejidad
  let complexity: 'simple' | 'medium' | 'complex' = 'medium';
  if (estimatedVertices < 5000 && estimatedTime < 300) {
    complexity = 'simple';
  } else if (estimatedVertices > 50000 || estimatedTime > 800) {
    complexity = 'complex';
  }

  return {
    estimatedVertices,
    estimatedFaces,
    estimatedTime,
    estimatedFileSize: `${estimatedFileSizeMB} MB`,
    complexity,
  };
}

/**
 * Genera una especificación desde un prompt natural
 */
export function parsePromptToSpec(prompt: string): Partial<ByeButSculptSpec> {
  const spec: Partial<ByeButSculptSpec> = {
    parameters: {
      resolution: 'medium',
      smoothness: 2,
      detailLevel: 'medium',
    },
  };

  const lowerPrompt = prompt.toLowerCase();

  // Detectar formato
  if (lowerPrompt.includes('impresión 3d') || lowerPrompt.includes('stl')) {
    spec.format = 'stl';
  } else if (lowerPrompt.includes('cad') || lowerPrompt.includes('step')) {
    spec.format = 'step';
  } else if (lowerPrompt.includes('web') || lowerPrompt.includes('glb')) {
    spec.format = 'glb';
  } else if (lowerPrompt.includes('obj')) {
    spec.format = 'obj';
  } else {
    spec.format = 'glb'; // default
  }

  // Detectar calidad
  if (lowerPrompt.includes('baja calidad') || lowerPrompt.includes('rápido') || lowerPrompt.includes('low poly')) {
    spec.parameters!.resolution = 'low';
  } else if (lowerPrompt.includes('alta calidad') || lowerPrompt.includes('detallado') || lowerPrompt.includes('high poly')) {
    spec.parameters!.resolution = 'high';
  }

  // Detectar material/textura
  if (lowerPrompt.includes('metal') || lowerPrompt.includes('acero') || lowerPrompt.includes('aluminio')) {
    spec.texture = 'metal';
  } else if (lowerPrompt.includes('madera')) {
    spec.texture = 'wood';
  } else if (lowerPrompt.includes('vidrio')) {
    spec.texture = 'glass';
  } else if (lowerPrompt.includes('plástico')) {
    spec.texture = 'plastic';
  } else if (lowerPrompt.includes('oro') || lowerPrompt.includes('dorado')) {
    spec.texture = 'gold';
  }

  // Detectar suavidad/detalle
  if (lowerPrompt.includes('facetado') || lowerPrompt.includes('angular')) {
    spec.parameters!.smoothness = 0;
  } else if (lowerPrompt.includes('muy suave') || lowerPrompt.includes('redondeado')) {
    spec.parameters!.smoothness = 4;
  } else if (lowerPrompt.includes('suave')) {
    spec.parameters!.smoothness = 2;
  }

  // Detectar instancing
  if (lowerPrompt.includes('múltiple') || lowerPrompt.includes('repetido') || lowerPrompt.includes('array')) {
    spec.instancing = true;
  }

  spec.prompt = prompt;

  return spec;
}

/**
 * Tipos de template válidos
 */
function isValidTemplateType(type: string): boolean {
  const validTypes = [
    'gear',
    'box',
    'ring',
    'sphere',
    'cylinder',
    'chair',
    'table',
    'sofa',
    'lamp',
    'shelf',
    'room',
    'building',
    'stairs',
    'door',
    'motor',
    'piston',
    'bearing',
    'necklace',
    'bracelet',
    'pendant',
    'custom',
  ];
  return validTypes.includes(type.toLowerCase());
}

/**
 * Presets de textura válidos
 */
function isValidTexturePreset(texture: string): boolean {
  const validPresets = ['matte', 'metal', 'wood', 'plastic', 'glass', 'gold'];
  return validPresets.includes(texture.toLowerCase());
}

/**
 * Genera un ID único para una generación
 */
export function generateSessionId(): string {
  return `gen-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Calcula complejidad del prompt
 */
export function analyzePromptComplexity(prompt: string): 'simple' | 'medium' | 'complex' {
  const wordCount = prompt.split(/\s+/).length;
  const hasNumbers = /\d+/.test(prompt);
  const hasParameters = /\b(altura|ancho|profundidad|diámetro|radio|ángulo|espesor)\b/i.test(prompt);
  const hasModifiers = /\b(muy|super|extra|casi|como|similar|tipo)\b/i.test(prompt);

  let score = wordCount;
  if (hasNumbers) score += 2;
  if (hasParameters) score += 3;
  if (hasModifiers) score += 1;

  if (score < 10) return 'simple';
  if (score < 25) return 'medium';
  return 'complex';
}
