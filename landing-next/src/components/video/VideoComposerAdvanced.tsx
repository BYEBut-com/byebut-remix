'use client';

import React, { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Plus, Trash2, Settings } from 'lucide-react';

interface ColorCorrection {
  brightness: number; // -100 to +100
  contrast: number;
  saturation: number;
}

interface TextOverlay {
  id: string;
  text: string;
  startTime: number;
  duration: number;
  fontSize: number;
  color: string;
  position: 'top' | 'center' | 'bottom';
}

interface AdvancedClip {
  id: string;
  name: string;
  duration: number;
  colorCorrection?: ColorCorrection;
  textOverlays?: TextOverlay[];
  audioVolume: number; // 0 to 100
  fadeIn: number; // seconds
  fadeOut: number;
}

const ASPECT_RATIOS = [
  { name: '16:9', width: 16, height: 9 },
  { name: '9:16', width: 9, height: 16 },
  { name: '1:1', width: 1, height: 1 },
  { name: '4:3', width: 4, height: 3 },
];

export function VideoComposerAdvanced() {
  const [clips, setClips] = useState<AdvancedClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedAspectRatio, setSelectedAspectRatio] = useState('16:9');

  const selectedClip = clips.find((c) => c.id === selectedClipId);

  // ─────────────────────────────────────────────────────────
  // Color Correction Controls
  // ─────────────────────────────────────────────────────────
  const updateColorCorrection = (clipId: string, correction: Partial<ColorCorrection>) => {
    setClips(
      clips.map((clip) =>
        clip.id === clipId
          ? {
              ...clip,
              colorCorrection: {
                brightness: correction.brightness ?? clip.colorCorrection?.brightness ?? 0,
                contrast: correction.contrast ?? clip.colorCorrection?.contrast ?? 0,
                saturation: correction.saturation ?? clip.colorCorrection?.saturation ?? 0,
              },
            }
          : clip
      )
    );
  };

  // ─────────────────────────────────────────────────────────
  // Text Overlay Management
  // ─────────────────────────────────────────────────────────
  const addTextOverlay = (clipId: string) => {
    setClips(
      clips.map((clip) =>
        clip.id === clipId
          ? {
              ...clip,
              textOverlays: [
                ...(clip.textOverlays ?? []),
                {
                  id: Date.now().toString(),
                  text: 'Nuevo subtítulo',
                  startTime: 0,
                  duration: 5,
                  fontSize: 24,
                  color: '#FFFFFF',
                  position: 'bottom',
                },
              ],
            }
          : clip
      )
    );
  };

  const updateTextOverlay = (clipId: string, overlayId: string, updates: Partial<TextOverlay>) => {
    setClips(
      clips.map((clip) =>
        clip.id === clipId
          ? {
              ...clip,
              textOverlays: clip.textOverlays?.map((o) =>
                o.id === overlayId ? { ...o, ...updates } : o
              ),
            }
          : clip
      )
    );
  };

  const deleteTextOverlay = (clipId: string, overlayId: string) => {
    setClips(
      clips.map((clip) =>
        clip.id === clipId
          ? {
              ...clip,
              textOverlays: clip.textOverlays?.filter((o) => o.id !== overlayId),
            }
          : clip
      )
    );
  };

  // ─────────────────────────────────────────────────────────
  // Audio Controls
  // ─────────────────────────────────────────────────────────
  const updateAudioVolume = (clipId: string, volume: number) => {
    setClips(clips.map((clip) => (clip.id === clipId ? { ...clip, audioVolume: volume } : clip)));
  };

  // ─────────────────────────────────────────────────────────
  // UI Render
  // ─────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Aspect Ratio Selector */}
      <div>
        <h3 className="text-lg font-semibold text-zinc-100 mb-3">Relación de aspecto</h3>
        <div className="grid grid-cols-4 gap-2">
          {ASPECT_RATIOS.map((ratio) => (
            <button
              key={ratio.name}
              onClick={() => setSelectedAspectRatio(ratio.name)}
              className={`p-3 rounded-lg border transition-colors ${
                selectedAspectRatio === ratio.name
                  ? 'border-emerald-500 bg-blue-50'
                  : 'border-zinc-700 hover:border-gray-400'
              }`}
            >
              {ratio.name}
            </button>
          ))}
        </div>
      </div>

      {/* Clip List */}
      <div>
        <h3 className="text-lg font-semibold text-[#FAF8F4] mb-3">Clips</h3>
        {clips.length === 0 ? (
          <div className="p-4 bg-[#141210] rounded-lg text-center text-[#5C564D]">
            No hay clips. Crea o carga un clip para empezar.
          </div>
        ) : (
          <div className="space-y-2">
            {clips.map((clip) => (
              <div
                key={clip.id}
                onClick={() => setSelectedClipId(clip.id)}
                className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                  selectedClipId === clip.id
                    ? 'border-[#E8451E] bg-[#E8451E]/10'
                    : 'border-[#DDD6C8] hover:bg-[#141210]'
                }`}
              >
                <div className="flex justify-between items-center">
                  <div>
                    <p className="font-medium text-[#FAF8F4]">{clip.name}</p>
                    <p className="text-sm text-[#5C564D]">Duración: {clip.duration.toFixed(2)}s</p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setClips(clips.filter((c) => c.id !== clip.id));
                      if (selectedClipId === clip.id) setSelectedClipId(null);
                    }}
                    className="p-2 hover:bg-red-100 rounded transition-colors"
                  >
                    <Trash2 className="w-4 h-4 text-red-600" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Selected Clip Controls */}
      {selectedClip && (
        <div className="space-y-6 p-4 bg-[#141210] rounded-lg border border-[#DDD6C8]">
          <h3 className="font-semibold text-[#FAF8F4]">Editar: {selectedClip.name}</h3>

          {/* Color Correction */}
          <div className="space-y-4">
            <h4 className="font-medium text-[#FAF8F4] flex items-center gap-2">
              <Settings className="w-4 h-4" />
              Corrección de color
            </h4>

            <div>
              <span className="text-sm text-[#5C564D]">
                Brillo: {selectedClip.colorCorrection?.brightness ?? 0}
              </span>
              <Slider
                value={[selectedClip.colorCorrection?.brightness ?? 0]}
                min={-100}
                max={100}
                step={5}
                onValueChange={([value]) =>
                  updateColorCorrection(selectedClip.id, { brightness: value })
                }
              />
            </div>

            <div>
              <span className="text-sm text-[#5C564D]">
                Contraste: {selectedClip.colorCorrection?.contrast ?? 0}
              </span>
              <Slider
                value={[selectedClip.colorCorrection?.contrast ?? 0]}
                min={-100}
                max={100}
                step={5}
                onValueChange={([value]) =>
                  updateColorCorrection(selectedClip.id, { contrast: value })
                }
              />
            </div>

            <div>
              <span className="text-sm text-[#5C564D]">
                Saturación: {selectedClip.colorCorrection?.saturation ?? 0}
              </span>
              <Slider
                value={[selectedClip.colorCorrection?.saturation ?? 0]}
                min={-100}
                max={100}
                step={5}
                onValueChange={([value]) =>
                  updateColorCorrection(selectedClip.id, { saturation: value })
                }
              />
            </div>
          </div>

          {/* Audio Volume */}
          <div className="space-y-2">
            <span className="text-sm font-medium text-[#FAF8F4]">
              Volumen de audio: {selectedClip.audioVolume}%
            </span>
            <Slider
              value={[selectedClip.audioVolume]}
              min={0}
              max={100}
              step={5}
              onValueChange={([value]) => updateAudioVolume(selectedClip.id, value)}
            />
          </div>

          {/* Fade In/Out */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-[#FAF8F4]" htmlFor="fld-fade-in-s">
                Fade In (s): {selectedClip.fadeIn}
              </label>
              <input
                id="fld-fade-in-s"
                type="number"
                value={selectedClip.fadeIn}
                min={0}
                max={10}
                step={0.5}
                onChange={(e) =>
                  setClips(
                    clips.map((c) =>
                      c.id === selectedClip.id
                        ? { ...c, fadeIn: parseFloat(e.target.value) || 0 }
                        : c
                    )
                  )
                }
                className="w-full px-3 py-2 border border-[#DDD6C8] rounded-lg focus:ring-2 focus:ring-[#E8451E] bg-[#141210] text-[#FAF8F4]"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-[#FAF8F4]" htmlFor="fld-fade-out-s">
                Fade Out (s): {selectedClip.fadeOut}
              </label>
              <input
                id="fld-fade-out-s"
                type="number"
                value={selectedClip.fadeOut}
                min={0}
                max={10}
                step={0.5}
                onChange={(e) =>
                  setClips(
                    clips.map((c) =>
                      c.id === selectedClip.id
                        ? { ...c, fadeOut: parseFloat(e.target.value) || 0 }
                        : c
                    )
                  )
                }
                className="w-full px-3 py-2 border border-[#DDD6C8] rounded-lg focus:ring-2 focus:ring-[#E8451E] bg-[#141210] text-[#FAF8F4]"
              />
            </div>
          </div>

          {/* Text Overlays */}
          <div className="space-y-3">
            <button
              onClick={() => addTextOverlay(selectedClip.id)}
              className="flex items-center gap-2 px-3 py-2 bg-[#E8451E] text-[#FAF8F4] rounded-lg hover:bg-[#CF3A17] transition-colors text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              Agregar subtítulo
            </button>

            {selectedClip.textOverlays?.map((overlay) => (
              <div
                key={overlay.id}
                className="p-3 bg-[#141210] border border-[#DDD6C8] rounded space-y-2"
              >
                <textarea
                  value={overlay.text}
                  onChange={(e) =>
                    updateTextOverlay(selectedClip.id, overlay.id, {
                      text: e.target.value,
                    })
                  }
                  className="w-full px-2 py-1 border border-[#DDD6C8] rounded text-sm focus:ring-2 focus:ring-[#E8451E] bg-[#141210] text-[#FAF8F4]"
                  placeholder="Texto del subtítulo"
                  rows={2}
                />

                <div className="grid grid-cols-3 gap-2 text-sm">
                  <input
                    type="number"
                    min={0}
                    max={selectedClip.duration}
                    value={overlay.startTime}
                    onChange={(e) =>
                      updateTextOverlay(selectedClip.id, overlay.id, {
                        startTime: parseFloat(e.target.value) || 0,
                      })
                    }
                    placeholder="Inicio (s)"
                    className="px-2 py-1 border border-zinc-700 rounded focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="number"
                    min={0}
                    value={overlay.duration}
                    onChange={(e) =>
                      updateTextOverlay(selectedClip.id, overlay.id, {
                        duration: parseFloat(e.target.value) || 0,
                      })
                    }
                    placeholder="Duración (s)"
                    className="px-2 py-1 border border-zinc-700 rounded focus:ring-2 focus:ring-blue-500"
                  />
                  <select
                    value={overlay.position}
                    onChange={(e) =>
                      updateTextOverlay(selectedClip.id, overlay.id, {
                        position: e.target.value as TextOverlay['position'],
                      })
                    }
                    className="px-2 py-1 border border-zinc-700 rounded focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="top">Arriba</option>
                    <option value="center">Centro</option>
                    <option value="bottom">Abajo</option>
                  </select>
                </div>

                <button
                  onClick={() => deleteTextOverlay(selectedClip.id, overlay.id)}
                  className="flex items-center gap-1 px-2 py-1 bg-red-100 text-red-700 rounded text-sm hover:bg-red-200 transition-colors font-medium"
                >
                  <Trash2 className="w-3 h-3" />
                  Eliminar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default VideoComposerAdvanced;
