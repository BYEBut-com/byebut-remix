'use client';

import React, { useMemo } from 'react';
import { useEditor } from './EditorContext';
import { Play, Pause, RotateCcw } from 'lucide-react';

function TimelineTrack({
  objectId,
  objectName,
  animationId,
}: {
  objectId: string;
  objectName: string;
  animationId: string;
}) {
  const editor = useEditor();
  const animation = Array.from(editor.state.animations).find((a) => a.id === animationId);

  if (!animation) return null;

  const keyframesForObject = animation.keyframes.filter((kf) => {
    // Aquí asumimos que el keyframe tiene un objectId (lo agregaremos en el modelo)
    return true;
  });

  const fps = animation.fps || 24;
  const totalFrames = animation.duration;
  const pixelsPerFrame = 4;
  const timelineWidth = totalFrames * pixelsPerFrame;

  return (
    <div className="border-b border-slate-800/30 py-2">
      {/* Track label */}
      <div className="flex items-stretch gap-2 mb-2 px-2">
        <div className="w-32 flex-shrink-0 text-xs text-slate-400 truncate">{objectName}</div>

        {/* Timeline ruler */}
        <div className="flex-1 relative h-6 bg-slate-950/60 rounded-lg border border-slate-800/40 overflow-hidden">
          {/* Grid */}
          <div className="absolute inset-0 flex" style={{ width: timelineWidth }}>
            {Array.from({ length: Math.ceil(totalFrames / fps) }).map((_, i) => (
              <div
                key={i}
                className="border-r border-slate-800/20 flex-shrink-0"
                style={{ width: fps * pixelsPerFrame }}
              />
            ))}
          </div>

          {/* Keyframes */}
          <div className="absolute inset-0">
            {keyframesForObject.map((kf, idx) => (
              <div
                key={idx}
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-indigo-500 border border-indigo-300 shadow-lg cursor-pointer hover:scale-125 transition"
                style={{ left: `${kf.frame * pixelsPerFrame}px` }}
                title={`Frame ${kf.frame}`}
              />
            ))}
          </div>

          {/* Playhead */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-red-500/80 shadow-lg"
            style={{
              left: `${
                editor.state.currentAnimation?.currentFrame
                  ? editor.state.currentAnimation.currentFrame * pixelsPerFrame
                  : 0
              }px`,
            }}
          />
        </div>
      </div>
    </div>
  );
}

export function Timeline() {
  const editor = useEditor();

  const currentAnimation = editor.state.currentAnimation;

  if (!editor.state.hasAnimation || !currentAnimation) {
    return (
      <div className="flex flex-col h-full bg-slate-900/40 rounded-xl border border-slate-800/60 overflow-hidden">
        <div className="flex items-center justify-center h-full text-xs text-slate-500">
          No hay animación en esta escena
        </div>
      </div>
    );
  }

  const fps = currentAnimation.fps || 24;
  const totalFrames = currentAnimation.duration;
  const totalSeconds = totalFrames / fps;
  const currentSeconds = currentAnimation.currentFrame / fps;

  return (
    <div className="flex flex-col h-full bg-slate-900/40 rounded-xl border border-slate-800/60 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/40">
        <h2 className="text-xs font-semibold text-slate-100">TIMELINE</h2>
        <div className="text-xs font-mono text-slate-400">
          {currentSeconds.toFixed(2)}s / {totalSeconds.toFixed(2)}s
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-800/40">
        <button
          onClick={() =>
            currentAnimation.playing ? editor.stopAnimation() : editor.playAnimation()
          }
          className="p-2 rounded-lg bg-slate-800/50 hover:bg-slate-800 text-slate-300 hover:text-white transition"
          title={currentAnimation.playing ? 'Pausa' : 'Reproducir'}
        >
          {currentAnimation.playing ? (
            <Pause size={16} />
          ) : (
            <Play size={16} />
          )}
        </button>
        <button
          onClick={() => editor.setCurrentFrame(0)}
          className="p-2 rounded-lg bg-slate-800/50 hover:bg-slate-800 text-slate-300 hover:text-white transition"
          title="Reiniciar"
        >
          <RotateCcw size={16} />
        </button>
        <input
          type="range"
          min="0"
          max={totalFrames}
          value={currentAnimation.currentFrame}
          onChange={(e) => editor.setCurrentFrame(parseInt(e.target.value))}
          className="flex-1 h-2 rounded-lg bg-slate-800 appearance-none cursor-pointer accent-indigo-500"
        />
        <input
          type="number"
          value={currentAnimation.currentFrame}
          onChange={(e) => editor.setCurrentFrame(parseInt(e.target.value) || 0)}
          min="0"
          max={totalFrames}
          className="w-16 px-2 py-1 rounded-lg border border-slate-700 bg-slate-900/60 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono"
        />
      </div>

      {/* Tracks */}
      <div className="flex-1 overflow-y-auto">
        {Array.from(editor.state.sceneObjects.values())
          .filter((obj) => !obj.parent)
          .map((obj) => (
            <TimelineTrack
              key={obj.id}
              objectId={obj.id}
              objectName={obj.name}
              animationId={currentAnimation.id}
            />
          ))}
      </div>
    </div>
  );
}
