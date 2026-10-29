'use client';

/**
 * TimelineTab — Neural Media Studio Fase 2
 *
 * Tab que contiene el editor Timeline Multi-Track y abre el
 * Modal Motion Brush cuando el usuario lo solicita desde un clip.
 */

import { useState, useCallback } from 'react';
import { TimelineMultiTrack } from './TimelineMultiTrack';
import { MotionBrush } from './MotionBrush';
import { VoiceRecorder } from '../../shared/VoiceRecorder';
import type { TrackClip, TimelineTrack, TimelineState, MotionRegion } from './timeline-types';

interface MotionBrushContext {
  clip: TrackClip;
  track: TimelineTrack;
}

export function TimelineTab() {
  const [motionBrushCtx, setMotionBrushCtx] = useState<MotionBrushContext | null>(null);
  const [exportedJSON, setExportedJSON] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [voiceCommand, setVoiceCommand] = useState('');

  const handleVoiceTranscribe = useCallback((text: string) => {
    setVoiceCommand(text);
    // Aquí se podría procesar el comando de voz para acciones del timeline
    console.log('Comando de voz:', text);
  }, []);

  const handleOpenMotionBrush = useCallback((clip: TrackClip, track: TimelineTrack) => {
    setMotionBrushCtx({ clip, track });
  }, []);

  const handleApplyMotionBrush = useCallback((_regions: MotionRegion[]) => {
    // In a full integration, propagate regions back to timeline state via a ref/callback.
    // Here we close the modal; the parent TimelineMultiTrack manages clip state internally.
    setMotionBrushCtx(null);
  }, []);

  const handleExport = useCallback((timeline: TimelineState) => {
    const json = JSON.stringify(timeline, null, 2);
    setExportedJSON(json);
    setExportSuccess(true);
    setTimeout(() => setExportSuccess(false), 3000);

    // Trigger browser download
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `byebut-timeline-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Success toast */}
      {exportSuccess && (
        <div className="fixed top-4 right-4 z-50 px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-lg animate-fade-in">
          ✓ Timeline exportado como JSON
        </div>
      )}

      {/* Voice Command Input */}
      <div className="border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <VoiceRecorder
            onTranscribe={handleVoiceTranscribe}
            disabled={false}
            language="es"
            maxDuration={30}
          />
          {voiceCommand && (
            <span className="text-xs text-slate-400 italic">"{voiceCommand}"</span>
          )}
        </div>
      </div>

      {/* Timeline */}
      <div className="flex-1 min-h-0">
        <TimelineMultiTrack
          onExport={handleExport}
          onOpenMotionBrush={handleOpenMotionBrush}
        />
      </div>

      {/* Motion Brush Modal (portal-like overlay) */}
      {motionBrushCtx && (
        <MotionBrush
          clip={motionBrushCtx.clip}
          track={motionBrushCtx.track}
          initialRegions={motionBrushCtx.clip.motionBrushMask ?? []}
          sourceBase64={motionBrushCtx.clip.thumbnailBase64 ?? null}
          onApply={handleApplyMotionBrush}
          onClose={() => setMotionBrushCtx(null)}
        />
      )}
    </div>
  );
}

export default TimelineTab;
