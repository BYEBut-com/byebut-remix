'use client';

import { useState, useCallback } from 'react';

export interface MediaCapabilitySpec {
  id: string;
  path: string;
  label: string;
  defaultPayload: Record<string, unknown>;
}

export const MEDIA_CAPABILITY_SPECS: MediaCapabilitySpec[] = [
  {
    id: '3d-generate',
    path: '/api/v1/media/3d-generate',
    label: '3D Generation',
    defaultPayload: { prompt: 'product box', shape: 'product_box', format: 'gltf', scale: 1.0 },
  },
  {
    id: 'background-swap',
    path: '/api/v1/media/background-swap',
    label: 'Background Swap',
    defaultPayload: { prompt: 'studio backdrop', width: 256, height: 256 },
  },
  {
    id: 'burst-mode',
    path: '/api/v1/media/burst-mode',
    label: 'Burst Mode (6x)',
    defaultPayload: { prompt: 'hero banner', variants: 6 },
  },
  {
    id: 'character-swap',
    path: '/api/v1/media/character-swap',
    label: 'Character Swap',
    defaultPayload: { blend_strength: 0.85, width: 256, height: 256 },
  },
  {
    id: 'font-generate',
    path: '/api/v1/media/font-generate',
    label: 'Font Generation',
    defaultPayload: { brand_name: 'ByeBut Studio', style: 'display', color: '#0F172A' },
  },
  {
    id: 'ic-light',
    path: '/api/v1/media/ic-light',
    label: 'IC-Light Relighting',
    defaultPayload: { light_direction: 'rim', intensity: 0.8, tint_rgb: [255, 220, 180] },
  },
  {
    id: 'inpaint',
    path: '/api/v1/media/inpaint',
    label: 'Inpainting',
    defaultPayload: { prompt: 'clean fill', width: 256, height: 256 },
  },
  {
    id: 'outpaint',
    path: '/api/v1/media/outpaint',
    label: 'Outpainting',
    defaultPayload: { prompt: 'extend canvas', direction: 'right', pixels: 64 },
  },
  {
    id: 'luts-apply',
    path: '/api/v1/media/luts/apply',
    label: 'LUTs Color Grading',
    defaultPayload: { preset: 'cinematic_warm', intensity: 0.75 },
  },
  {
    id: 'mockup',
    path: '/api/v1/media/mockup',
    label: 'Mockup Generator',
    defaultPayload: { template: 'apparel_tee', brand_text: 'ByeBut' },
  },
  {
    id: 'music',
    path: '/api/v1/media/music',
    label: 'Music Generation',
    defaultPayload: { prompt: 'ambient synth', duration_secs: 4, tempo: 110 },
  },
  {
    id: 'outfit-anyone',
    path: '/api/v1/media/outfit-anyone',
    label: 'OutfitAnyone Try-On',
    defaultPayload: { fit_scale: 0.55 },
  },
  {
    id: 'stock-ingest',
    path: '/api/v1/media/stock/ingest',
    label: 'Stock Library',
    defaultPayload: { query: 'minimalist workspace', limit: 4 },
  },
  {
    id: 'style-transfer',
    path: '/api/v1/media/style-transfer',
    label: 'Style Transfer',
    defaultPayload: { style: 'cyberpunk', strength: 0.7 },
  },
  {
    id: 'super-resolution',
    path: '/api/v1/media/super-resolution',
    label: 'Super-Resolution',
    defaultPayload: { scale: 2 },
  },
  {
    id: 'templates',
    path: '/api/v1/media/templates',
    label: 'Templates Generation',
    defaultPayload: { template_type: 'social_card', title: 'ByeBut' },
  },
  {
    id: 'tts',
    path: '/api/v1/media/tts',
    label: 'Text-to-Speech (TTS)',
    defaultPayload: { text: 'Bienvenido a ByeBut Studio', voice: 'neutral' },
  },
];

export function useMediaCapability() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  const execute = useCallback(
    async (spec: MediaCapabilitySpec, customPayload?: Record<string, unknown>) => {
      setLoading(true);
      setError(null);
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        const res = await fetch(spec.path, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(customPayload ?? spec.defaultPayload),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.message || data?.error || `HTTP ${res.status}`);
        }
        setResult(data);
        return data;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Request failed';
        setError(msg);
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  return { execute, loading, error, result };
}
