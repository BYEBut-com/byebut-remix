/**
 * Tips contextuales para Studio 3D
 *
 * Toast notifications con:
 * - Tips relevantes a la acción actual
 * - Frequency cap (máximo 1 por sesión)
 * - Dismissable
 * - Auto-hide después de 5 segundos
 */

'use client';

import React, { useState, useEffect } from 'react';

interface Tip {
  id: string;
  title: string;
  content: string;
  category: 'shortcuts' | 'features' | 'workflow' | 'performance';
  relatedFeature?: string; // ej: 'command_palette', 'export', 'inspector'
}

const TIPS_DATABASE: Tip[] = [
  {
    id: 'tip-cmd-palette',
    title: 'Atajo de teclado',
    content: 'Presiona Ctrl+P (o Cmd+P en Mac) para abrir el command palette y acceder a todos los comandos rápidamente.',
    category: 'shortcuts',
    relatedFeature: 'command_palette',
  },
  {
    id: 'tip-snap-to-grid',
    title: 'Alineación perfecta',
    content: 'Habilita "Snap to Grid" en ajustes para alinear objetos automáticamente. Perfecto para diseños precisos.',
    category: 'features',
    relatedFeature: 'grid_snap',
  },
  {
    id: 'tip-export-formats',
    title: 'Múltiples formatos',
    content: 'Exporta en STEP para manufactura CNC, STL para impresoras 3D, o GLTF para web.',
    category: 'features',
    relatedFeature: 'export',
  },
  {
    id: 'tip-undo-redo',
    title: 'Deshacer/Rehacer',
    content: 'Usa Ctrl+Z para deshacer y Ctrl+Shift+Z para rehacer. Puedes volver a cualquier estado anterior.',
    category: 'shortcuts',
  },
  {
    id: 'tip-refine-prompt',
    title: 'Refinar modelo',
    content: 'Usa \"Refinar\" después de generar para hacer cambios específicos sin empezar de cero.',
    category: 'workflow',
    relatedFeature: 'refinement',
  },
  {
    id: 'tip-materials',
    title: 'Personaliza materiales',
    content: 'En el inspector, ajusta rugosidad, metallic y otros parámetros PBR para realismo fotográfico.',
    category: 'features',
    relatedFeature: 'materials',
  },
  {
    id: 'tip-performance',
    title: 'Optimiza performance',
    content: 'Reduce la complejidad del modelo o desactiva sombras en tiempo real si expertas lag.',
    category: 'performance',
  },
  {
    id: 'tip-layers',
    title: 'Organizá con capas',
    content: 'Agrupa objetos en capas para mejor organización. Oculta/muestra capas con un click.',
    category: 'features',
    relatedFeature: 'layers',
  },
];

const STORAGE_KEY = 'studio3d_tips_shown';
const TIP_SHOW_DELAY = 2000; // 2 segundos después de una acción
const TIP_AUTO_HIDE = 5000; // 5 segundos visible

interface ContextualTipsProps {
  currentAction?: string; // ej: 'export_clicked', 'prompt_submitted'
}

export default function ContextualTips({ currentAction }: ContextualTipsProps) {
  const [currentTip, setCurrentTip] = useState<Tip | null>(null);
  const [showTip, setShowTip] = useState(false);

  // Verificar si ya mostramos un tip en esta sesión
  useEffect(() => {
    const shownTips = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as string[];

    if (shownTips.length >= 1) {
      return; // Ya mostramos 1 tip en esta sesión
    }

    if (!currentAction) return;

    // Buscar tip relevante según la acción
    const relevantTips = TIPS_DATABASE.filter(
      (tip) =>
        !shownTips.includes(tip.id) &&
        (!tip.relatedFeature ||
          currentAction.includes(tip.relatedFeature.toLowerCase()))
    );

    if (relevantTips.length === 0) return;

    // Mostrar tip aleatorio después de un delay
    const timer = setTimeout(() => {
      const randomTip = relevantTips[Math.floor(Math.random() * relevantTips.length)];
      setCurrentTip(randomTip);
      setShowTip(true);

      // Registrar que mostramos este tip
      const updated = [...shownTips, randomTip.id];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));

      // Auto-esconder después de TIP_AUTO_HIDE
      const hideTimer = setTimeout(() => {
        setShowTip(false);
      }, TIP_AUTO_HIDE);

      return () => clearTimeout(hideTimer);
    }, TIP_SHOW_DELAY);

    return () => clearTimeout(timer);
  }, [currentAction]);

  if (!showTip || !currentTip) return null;

  return (
    <div className="fixed bottom-24 right-6 max-w-xs z-30">
      <div className="bg-blue-50 border border-blue-200 rounded-lg shadow-lg p-4 flex items-start gap-3">
        {/* Icono */}
        <div className="flex-shrink-0 text-lg">💡</div>

        {/* Contenido */}
        <div className="flex-1">
          <h4 className="text-sm font-semibold text-blue-900 mb-1">
            {currentTip.title}
          </h4>
          <p className="text-sm text-blue-700 leading-relaxed">
            {currentTip.content}
          </p>
        </div>

        {/* Close button */}
        <button
          onClick={() => setShowTip(false)}
          className="flex-shrink-0 text-blue-400 hover:text-blue-600 text-lg leading-none"
          aria-label="Dismiss tip"
        >
          ×
        </button>
      </div>
    </div>
  );
}
