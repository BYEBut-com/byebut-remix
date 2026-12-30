'use client';

import React, { useMemo } from 'react';
import { useEditor } from './EditorContext';
import { ChevronDown } from 'lucide-react';

function NumberInput({
  label,
  value,
  onChange,
  step = 0.1,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <div className="grid grid-cols-[1fr_2fr] gap-2 items-center">
      <label className="text-xs text-slate-400 font-medium">{label}</label>
      <input
        type="number"
        value={value.toFixed(2)}
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
        step={step}
        min={min}
        max={max}
        className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-900/60 text-xs text-white focus:outline-none focus:border-indigo-500 transition"
      />
    </div>
  );
}

function ColorPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-[1fr_2fr] gap-2 items-center">
      <label className="text-xs text-slate-400 font-medium">{label}</label>
      <div className="flex gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-10 rounded-lg border border-slate-700 cursor-pointer"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-900/60 text-xs text-white focus:outline-none focus:border-indigo-500 transition font-mono"
        />
      </div>
    </div>
  );
}

function SliderInput({
  label,
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-xs text-slate-400 font-medium">{label}</label>
        <span className="text-xs text-slate-500">{(value * 100).toFixed(0)}%</span>
      </div>
      <input
        type="range"
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        min={min}
        max={max}
        step={step}
        className="w-full h-2 rounded-lg bg-slate-800 appearance-none cursor-pointer accent-indigo-500"
      />
    </div>
  );
}

function Section({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [isOpen, setIsOpen] = React.useState(defaultOpen);

  return (
    <div className="border-b border-slate-800/40">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-800/30 transition text-left"
      >
        <ChevronDown
          size={14}
          className={`transition ${isOpen ? '' : '-rotate-90'} text-slate-500`}
        />
        <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          {title}
        </span>
      </button>
      {isOpen && <div className="px-3 py-2 space-y-3">{children}</div>}
    </div>
  );
}

export function Inspector() {
  const editor = useEditor();

  const selectedObject = useMemo(
    () =>
      editor.state.selectedObjectId
        ? editor.state.sceneObjects.get(editor.state.selectedObjectId)
        : null,
    [editor.state.selectedObjectId, editor.state.sceneObjects]
  );

  if (!selectedObject) {
    return (
      <div className="flex flex-col h-full bg-slate-900/40 rounded-xl border border-slate-800/60 overflow-hidden">
        <div className="flex items-center justify-center h-full text-xs text-slate-500">
          Seleccioná un objeto para inspeccionar
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-900/40 rounded-xl border border-slate-800/60 overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800/40 bg-slate-800/20">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-sm opacity-70">
            {
              {
                mesh: '◇',
                light: '◉',
                camera: '📷',
                empty: '◦',
              }[selectedObject.type]
            }
          </span>
          <h2 className="text-xs font-semibold text-slate-100 flex-1 truncate">
            {selectedObject.name}
          </h2>
        </div>
        <p className="text-[10px] text-slate-500">ID: {selectedObject.id.slice(0, 8)}</p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {/* Transform */}
        <Section title="Transformación">
          <div className="space-y-2">
            <div className="text-xs text-slate-400 font-medium mb-2">Posición (mm)</div>
            <NumberInput
              label="X"
              value={selectedObject.transform.position[0]}
              onChange={(v) =>
                editor.updateTransform(selectedObject.id, {
                  position: [v, selectedObject.transform.position[1], selectedObject.transform.position[2]],
                })
              }
              step={0.1}
            />
            <NumberInput
              label="Y"
              value={selectedObject.transform.position[1]}
              onChange={(v) =>
                editor.updateTransform(selectedObject.id, {
                  position: [selectedObject.transform.position[0], v, selectedObject.transform.position[2]],
                })
              }
              step={0.1}
            />
            <NumberInput
              label="Z"
              value={selectedObject.transform.position[2]}
              onChange={(v) =>
                editor.updateTransform(selectedObject.id, {
                  position: [selectedObject.transform.position[0], selectedObject.transform.position[1], v],
                })
              }
              step={0.1}
            />
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-800/40">
            <div className="text-xs text-slate-400 font-medium mb-2">Rotación (grados)</div>
            <NumberInput
              label="X"
              value={(selectedObject.transform.rotation[0] * 180) / Math.PI}
              onChange={(v) =>
                editor.updateTransform(selectedObject.id, {
                  rotation: [
                    (v * Math.PI) / 180,
                    selectedObject.transform.rotation[1],
                    selectedObject.transform.rotation[2],
                  ],
                })
              }
              step={1}
            />
            <NumberInput
              label="Y"
              value={(selectedObject.transform.rotation[1] * 180) / Math.PI}
              onChange={(v) =>
                editor.updateTransform(selectedObject.id, {
                  rotation: [
                    selectedObject.transform.rotation[0],
                    (v * Math.PI) / 180,
                    selectedObject.transform.rotation[2],
                  ],
                })
              }
              step={1}
            />
            <NumberInput
              label="Z"
              value={(selectedObject.transform.rotation[2] * 180) / Math.PI}
              onChange={(v) =>
                editor.updateTransform(selectedObject.id, {
                  rotation: [
                    selectedObject.transform.rotation[0],
                    selectedObject.transform.rotation[1],
                    (v * Math.PI) / 180,
                  ],
                })
              }
              step={1}
            />
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-800/40">
            <div className="text-xs text-slate-400 font-medium mb-2">Escala</div>
            <NumberInput
              label="X"
              value={selectedObject.transform.scale[0]}
              onChange={(v) =>
                editor.updateTransform(selectedObject.id, {
                  scale: [v, selectedObject.transform.scale[1], selectedObject.transform.scale[2]],
                })
              }
              min={0.01}
              step={0.1}
            />
            <NumberInput
              label="Y"
              value={selectedObject.transform.scale[1]}
              onChange={(v) =>
                editor.updateTransform(selectedObject.id, {
                  scale: [selectedObject.transform.scale[0], v, selectedObject.transform.scale[2]],
                })
              }
              min={0.01}
              step={0.1}
            />
            <NumberInput
              label="Z"
              value={selectedObject.transform.scale[2]}
              onChange={(v) =>
                editor.updateTransform(selectedObject.id, {
                  scale: [selectedObject.transform.scale[0], selectedObject.transform.scale[1], v],
                })
              }
              min={0.01}
              step={0.1}
            />
          </div>
        </Section>

        {/* Material */}
        {selectedObject.material && (
          <Section title="Material">
            <ColorPicker
              label="Color"
              value={selectedObject.material.color}
              onChange={(color) =>
                editor.updateMaterial(selectedObject.id, { color })
              }
            />
            <SliderInput
              label="Metallic"
              value={selectedObject.material.metallic}
              onChange={(metallic) =>
                editor.updateMaterial(selectedObject.id, { metallic })
              }
            />
            <SliderInput
              label="Roughness"
              value={selectedObject.material.roughness}
              onChange={(roughness) =>
                editor.updateMaterial(selectedObject.id, { roughness })
              }
            />
            <SliderInput
              label="Opacity"
              value={selectedObject.material.opacity}
              onChange={(opacity) =>
                editor.updateMaterial(selectedObject.id, { opacity })
              }
            />
          </Section>
        )}

        {/* Geometry */}
        {selectedObject.geometry && (
          <Section title="Geometría" defaultOpen={false}>
            <div className="space-y-2 text-xs text-slate-400">
              <div className="flex justify-between">
                <span>Vértices:</span>
                <span className="text-slate-200 font-mono">
                  {selectedObject.geometry.vertexCount.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Caras:</span>
                <span className="text-slate-200 font-mono">
                  {selectedObject.geometry.faceCount.toLocaleString()}
                </span>
              </div>
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}
