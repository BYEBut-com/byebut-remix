'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { EditorProvider } from '@/components/studio3d/EditorProvider';
import { Studio3DEditor } from '@/components/studio3d/Studio3DEditor';

/**
 * Studio 3D — Editor profesional con refactor completo
 *
 * Arquitectura completa:
 * - Studio3DEditor: Componente principal con layout profesional (Blender-like)
 * - EditorProvider: State management global con useReducer
 * - SidebarHierarchy: Árbol de escena (scene graph) con multi-select, drag-drop
 * - Inspector: Propiedades de transform, material, geometría con inputs numéricos
 * - SidebarTextures: 36 presets PBR (madera, metal, piedra, sintéticos) + upload
 * - Timeline: Animaciones, keyframes, playback, dope sheet
 * - ExportModal: Opciones avanzadas (GLB, STL, OBJ, STEP, DXF + tolerancias CAD)
 * - ModelViewport: Viewport 3D con Three.js, Orbit Controls, Grid, Gizmos
 *
 * Resolución del modelo inicial:
 * - ?model=<url>     → carga directa (mismo origen /api/... o http(s))
 * - ?preset=<id>     → genera el modelo con byebut-sculpt (POST /api/v1/assets/generate)
 * - sin parámetros   → preset 'gear' por defecto
 */

const PRESET_SPECS: Record<string, string> = {
  gear: 'units("mm")\ngear = gear(20, module=2, h=8, bore=8)',
  box: 'units("mm")\nbox = box(100, 50, 10)',
  ring: 'units("mm")\nring = torus(20, 5, segs=48)',
  logo: 'units("mm")\nlogo = text3d("BYE", height=12, depth=3)',
  room: `units("mm")
floor = box(400, 300, 10, at=(0, 0, -5))
w1 = box(400, 10, 250, at=(0, -145, 120))
w2 = box(10, 300, 250, at=(-195, 0, 120))
w3 = box(10, 300, 250, at=(195, 0, 120))
w4 = box(400, 10, 250, at=(0, 145, 120))
room = floor | add(w1) | add(w2) | add(w3) | add(w4)`,
  table: `units("mm")
top = box(120, 70, 8, at=(0, 0, 72))
l1 = box(8, 8, 72, at=(-50, -25, 36))
l2 = box(8, 8, 72, at=(50, -25, 36))
l3 = box(8, 8, 72, at=(-50, 25, 36))
l4 = box(8, 8, 72, at=(50, 25, 36))
table = top | add(l1) | add(l2) | add(l3) | add(l4)`,
};

function isAllowedModelUrl(url: string): boolean {
  return url.startsWith('/api/') || /^https?:\/\//.test(url);
}

function Studio3DInner() {
  const searchParams = useSearchParams();
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const modelParam = searchParams.get('model');
    const presetParam = searchParams.get('preset') || 'gear';

    if (modelParam && isAllowedModelUrl(modelParam)) {
      setModelUrl(modelParam);
      return;
    }

    const spec = PRESET_SPECS[presetParam] ?? PRESET_SPECS.gear;

    (async () => {
      try {
        const res = await fetch('/api/v1/assets/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: '3d_model',
            spec,
            unit: 'mm',
            render: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.glbUrl) {
          throw new Error(data.error || data.message || `Error ${res.status} generando el modelo`);
        }
        if (!cancelled) setModelUrl(data.glbUrl);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'No se pudo generar el modelo');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  return (
    <div className="h-screen w-screen">
      {error ? (
        <div className="h-full flex items-center justify-center text-sm text-slate-400">
          No se pudo cargar el modelo: {error}
        </div>
      ) : (
        <EditorProvider>
          <Studio3DEditor initialModelUrl={modelUrl ?? undefined} />
        </EditorProvider>
      )}
    </div>
  );
}

export default function Studio3DPage() {
  return (
    <Suspense fallback={null}>
      <Studio3DInner />
    </Suspense>
  );
}
