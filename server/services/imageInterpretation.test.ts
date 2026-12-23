import { beforeEach, describe, expect, it, vi } from 'vitest';

const mediaMocks = vi.hoisted(() => ({
  analyzeMedia: vi.fn(),
}));

vi.mock('./mediaAiReview.js', () => ({
  analyzeMedia: mediaMocks.analyzeMedia,
}));

import { analyzeImageInterpretation } from './imageInterpretation.js';

const validModelOutput = {
  schema_version: 'byebut.image-interpretation.v1',
  summary: 'La imagen muestra una escena urbana.',
  observations: [{ id: 'O1', detail: 'Dos vehículos se aproximan a una intersección.' }],
  visible_text: [],
  narrative_alignment: {
    supported_by_visual: ['Se observa una intersección.'],
    plausible_not_confirmed: ['Podría haber un problema de visibilidad.'],
    not_deducible_from_image: ['No se puede determinar la causa de un choque.'],
  },
  hypotheses: [
    {
      id: 'H1',
      title: 'Cruce con visibilidad limitada',
      interpretation: 'La geometría podría ocultar parcialmente el tránsito transversal.',
      evidence: [
        {
          observation_id: 'O1',
          relation: 'uncertain',
          explanation: 'La imagen no permite medir los ángulos de visión.',
        },
      ],
      alternative_readings: ['La escena podría ser una ilustración sin escala real.'],
      evidence_fit: 'partial',
      image_prompt: 'Ilustración conceptual de una intersección urbana.',
    },
    {
      id: 'H2',
      title: 'Escena de tránsito habitual',
      interpretation: 'La imagen puede representar una situación cotidiana sin incidente.',
      evidence: [
        {
          observation_id: 'O1',
          relation: 'supports',
          explanation: 'Solo se aprecia la aproximación de vehículos.',
        },
      ],
      alternative_readings: ['Podrían existir señales fuera del encuadre.'],
      evidence_fit: 'undetermined',
      image_prompt: 'Ilustración conceptual de circulación urbana tranquila.',
    },
  ],
  unknowns: ['No hay datos de velocidad ni mediciones de campo.'],
  next_actions: ['Obtener una toma desde otro ángulo y revisar la señalización.'],
  narration_text: 'Veo una intersección y dos vehículos que se aproximan.',
};

describe('imageInterpretation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mediaMocks.analyzeMedia.mockResolvedValue({
      analysis: JSON.stringify(validModelOutput),
      model: 'visual-test-model',
    });
  });

  it('returns structured alternatives and passes the image through multimodal review', async () => {
    const result = await analyzeImageInterpretation({
      bytes: Buffer.from('fake image bytes'),
      mimeType: 'image/png',
      userNarrative: 'Me preocupa que no se vea quién viene por la derecha.',
    });

    expect(result.analysis.hypotheses).toHaveLength(2);
    expect(result.analysis.confidence_calibrated).toBe(false);
    expect(result.analysis.user_narrative).toContain('por la derecha');
    expect(result.provider_kind).toBe('remote_multimodal');
    expect(result.input_bytes).toBe(Buffer.byteLength('fake image bytes'));
    expect(mediaMocks.analyzeMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'image',
        timeout_ms: 120_000,
        source: expect.objectContaining({
          type: 'base64',
          content_type: 'image/png',
        }),
      })
    );
  });

  it('rejects model evidence that references an observation that does not exist', async () => {
    const invalidOutput = structuredClone(validModelOutput);
    invalidOutput.hypotheses[0].evidence[0].observation_id = 'O9';
    mediaMocks.analyzeMedia.mockResolvedValueOnce({
      analysis: JSON.stringify(invalidOutput),
      model: 'visual-test-model',
    });

    await expect(
      analyzeImageInterpretation({
        bytes: Buffer.from('fake image bytes'),
        mimeType: 'image/jpeg',
      })
    ).rejects.toThrow('Unknown observation id: O9');
  });

  it('does not call the visual provider for an empty image', async () => {
    await expect(
      analyzeImageInterpretation({ bytes: Buffer.alloc(0), mimeType: 'image/webp' })
    ).rejects.toThrow('La imagen está vacía.');
    expect(mediaMocks.analyzeMedia).not.toHaveBeenCalled();
  });
});
