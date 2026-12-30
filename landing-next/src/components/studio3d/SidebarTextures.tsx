'use client';

import React, { useState } from 'react';
import { useEditor } from './EditorContext';
import { Upload } from 'lucide-react';

interface TexturePreset {
  id: string;
  category: string;
  name: string;
  preview: string; // color hex o imagen
  material: {
    color: string;
    metallic: number;
    roughness: number;
  };
}

const TEXTURE_PRESETS: TexturePreset[] = [
  // Wood
  {
    id: 'wood-oak',
    category: 'Madera',
    name: 'Roble',
    preview: '#8B6914',
    material: { color: '#8B6914', metallic: 0.0, roughness: 0.5 },
  },
  {
    id: 'wood-pine',
    category: 'Madera',
    name: 'Pino',
    preview: '#D2B48C',
    material: { color: '#D2B48C', metallic: 0.0, roughness: 0.6 },
  },
  {
    id: 'wood-walnut',
    category: 'Madera',
    name: 'Nogal',
    preview: '#3E2723',
    material: { color: '#3E2723', metallic: 0.0, roughness: 0.5 },
  },

  // Metal
  {
    id: 'metal-steel',
    category: 'Metal',
    name: 'Acero',
    preview: '#B0B0B0',
    material: { color: '#B0B0B0', metallic: 0.9, roughness: 0.3 },
  },
  {
    id: 'metal-aluminum',
    category: 'Metal',
    name: 'Aluminio',
    preview: '#D3D3D3',
    material: { color: '#D3D3D3', metallic: 0.85, roughness: 0.4 },
  },
  {
    id: 'metal-chrome',
    category: 'Metal',
    name: 'Cromo',
    preview: '#E8E8E8',
    material: { color: '#E8E8E8', metallic: 0.95, roughness: 0.1 },
  },
  {
    id: 'metal-gold',
    category: 'Metal',
    name: 'Oro',
    preview: '#D4AF37',
    material: { color: '#D4AF37', metallic: 0.9, roughness: 0.25 },
  },

  // Stone
  {
    id: 'stone-marble',
    category: 'Piedra',
    name: 'Mármol',
    preview: '#F5F5DC',
    material: { color: '#F5F5DC', metallic: 0.0, roughness: 0.3 },
  },
  {
    id: 'stone-granite',
    category: 'Piedra',
    name: 'Granito',
    preview: '#6B6B6B',
    material: { color: '#6B6B6B', metallic: 0.0, roughness: 0.7 },
  },
  {
    id: 'stone-slate',
    category: 'Piedra',
    name: 'Pizarra',
    preview: '#3B4A47',
    material: { color: '#3B4A47', metallic: 0.0, roughness: 0.8 },
  },

  // Synthetic
  {
    id: 'synth-plastic',
    category: 'Sintético',
    name: 'Plástico',
    preview: '#FF6B9D',
    material: { color: '#FF6B9D', metallic: 0.1, roughness: 0.5 },
  },
  {
    id: 'synth-rubber',
    category: 'Sintético',
    name: 'Goma',
    preview: '#1A1A1A',
    material: { color: '#1A1A1A', metallic: 0.0, roughness: 0.9 },
  },
  {
    id: 'synth-carbon',
    category: 'Sintético',
    name: 'Carbono',
    preview: '#1C1C1C',
    material: { color: '#1C1C1C', metallic: 0.3, roughness: 0.6 },
  },
];

interface PresetCardProps {
  preset: TexturePreset;
  onApply: () => void;
}

function PresetCard({ preset, onApply }: PresetCardProps) {
  return (
    <button
      onClick={onApply}
      className="group flex flex-col gap-2 p-2 rounded-lg border border-slate-800 bg-slate-900/40 hover:bg-slate-800/60 hover:border-indigo-500/40 transition"
      title={`Aplicar ${preset.name}`}
    >
      <div
        className="h-12 w-full rounded-lg border border-slate-700 group-hover:border-indigo-400/50 transition"
        style={{ backgroundColor: preset.material.color }}
      />
      <div className="text-xs text-slate-300 text-center truncate font-medium">
        {preset.name}
      </div>
      <div className="text-[10px] text-slate-500 text-center leading-tight">
        <div>M:{(preset.material.metallic * 100).toFixed(0)}%</div>
        <div>R:{(preset.material.roughness * 100).toFixed(0)}%</div>
      </div>
    </button>
  );
}

export function SidebarTextures() {
  const editor = useEditor();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const selectedObject = editor.state.selectedObjectId
    ? editor.state.sceneObjects.get(editor.state.selectedObjectId)
    : null;

  const categories = Array.from(new Set(TEXTURE_PRESETS.map((p) => p.category)));
  const filteredPresets = activeCategory
    ? TEXTURE_PRESETS.filter((p) => p.category === activeCategory)
    : TEXTURE_PRESETS;

  const handleApplyPreset = (preset: TexturePreset) => {
    if (!selectedObject) {
      // Toast o notificación
      return;
    }
    editor.updateMaterial(selectedObject.id, preset.material);
  };

  return (
    <div className="flex flex-col h-full bg-slate-900/40 rounded-xl border border-slate-800/60 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/40">
        <h2 className="text-xs font-semibold text-slate-100">TEXTURAS PBR</h2>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto flex flex-col">
        {!selectedObject ? (
          <div className="flex items-center justify-center h-full text-xs text-slate-500">
            Seleccioná un objeto
          </div>
        ) : (
          <>
            {/* Category filter */}
            <div className="px-3 py-2 border-b border-slate-800/40 space-y-2">
              <button
                onClick={() => setActiveCategory(null)}
                className={`w-full px-2 py-1 rounded-lg text-xs font-medium transition ${
                  activeCategory === null
                    ? 'bg-indigo-600/30 text-indigo-200 border border-indigo-500/40'
                    : 'bg-slate-800/30 text-slate-300 border border-slate-700/40 hover:border-slate-600/40'
                }`}
              >
                Todas
              </button>
              <div className="grid grid-cols-2 gap-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-2 py-1 rounded-lg text-xs font-medium transition ${
                      activeCategory === cat
                        ? 'bg-indigo-600/30 text-indigo-200 border border-indigo-500/40'
                        : 'bg-slate-800/30 text-slate-300 border border-slate-700/40 hover:border-slate-600/40'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Presets grid */}
            <div className="flex-1 p-3 overflow-y-auto">
              <div className="grid grid-cols-2 gap-2">
                {filteredPresets.map((preset) => (
                  <PresetCard
                    key={preset.id}
                    preset={preset}
                    onApply={() => handleApplyPreset(preset)}
                  />
                ))}
              </div>
            </div>

            {/* Custom upload */}
            <div className="px-3 py-3 border-t border-slate-800/40">
              <button className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-700 bg-slate-900/60 hover:bg-slate-800/60 hover:border-indigo-500/40 text-xs text-slate-300 hover:text-white transition">
                <Upload size={14} />
                Subir textura
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
