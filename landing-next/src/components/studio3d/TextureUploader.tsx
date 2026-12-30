/**
 * TextureUploader — Upload de texturas personalizadas para Studio 3D
 * 
 * Permite al usuario:
 * - Subir texturas desde su disco (PNG, JPG, WEBP)
 * - Vista previa de texturas subidas
 * - Aplicar textura a objeto seleccionado (integrado con TextureSync)
 * - Gestionar biblioteca de texturas custom del usuario
 * 
 * Se complementa con:
 * - SidebarTextures (presets PBR) como fuente alternativa
 * - TextureSync (aplica texturas al viewport Three.js en tiempo real)
 */

'use client';

import React, { useState, useRef } from 'react';
import { Upload, Image as ImageIcon, Trash2, Check } from 'lucide-react';
import { useEditor } from './EditorContext';

interface CustomTexture {
  id: string;
  name: string;
  dataUrl: string; // base64 data URL
  uploadedAt: Date;
}

export function TextureUploader() {
  const { state, updateMaterial } = useEditor();
  const [textures, setTextures] = useState<CustomTexture[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedObject = state.selectedObjectId
    ? state.sceneObjects.get(state.selectedObjectId)
    : null;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);

    try {
      const newTextures: CustomTexture[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        
        // Validar tipo
        if (!file.type.startsWith('image/')) {
          console.warn(`[TextureUploader] Skipping non-image file: ${file.name}`);
          continue;
        }

        // Validar tamaño (máx 5MB)
        if (file.size > 5 * 1024 * 1024) {
          alert(`La textura ${file.name} es muy grande (máx 5MB)`);
          continue;
        }

        // Leer como data URL
        const dataUrl = await readFileAsDataURL(file);

        newTextures.push({
          id: `texture-${Date.now()}-${i}`,
          name: file.name,
          dataUrl,
          uploadedAt: new Date(),
        });
      }

      setTextures((prev) => [...newTextures, ...prev]);
    } catch (err) {
      console.error('[TextureUploader] Error uploading textures:', err);
      alert('Error al subir texturas');
    } finally {
      setUploading(false);
      // Reset input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const readFileAsDataURL = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleApplyTexture = (texture: CustomTexture) => {
    if (!selectedObject || !selectedObject.material) {
      alert('Seleccioná un objeto primero para aplicar la textura');
      return;
    }

    // Actualizar material en EditorContext con la URL de la textura
    // El ModelViewport o componente de escena Three.js debe leer esto y aplicarlo
    updateMaterial(selectedObject.id, {
      textureUrl: texture.dataUrl,
    });
    
    console.log(
      `[TextureUploader] Texture "${texture.name}" applied to object "${selectedObject.name}"`
    );
  };

  const handleDeleteTexture = (textureId: string) => {
    setTextures((prev) => prev.filter((t) => t.id !== textureId));
  };

  return (
    <div className="flex flex-col h-full bg-slate-900/40 rounded-xl border border-slate-800/60 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/40">
        <h2 className="text-xs font-semibold text-slate-100">TEXTURAS CUSTOM</h2>
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-1.5 px-2.5 py-1 text-xs bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
        >
          <Upload className="w-3.5 h-3.5" />
          {uploading ? 'Subiendo...' : 'Subir'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          onChange={handleFileSelect}
          className="hidden"
        />
      </div>

      {/* Textures Grid */}
      <div className="flex-1 overflow-y-auto p-4">
        {textures.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-slate-500 text-xs">
            <ImageIcon className="w-12 h-12 mb-3 opacity-30" />
            <p>No tenés texturas personalizadas todavía.</p>
            <p className="mt-1 text-slate-600">
              Subí PNG, JPG o WEBP (máx 5MB cada una)
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {textures.map((texture) => (
              <div
                key={texture.id}
                className="group relative aspect-square rounded-lg border border-slate-700 overflow-hidden hover:border-blue-500 transition-colors cursor-pointer"
                onClick={() => handleApplyTexture(texture)}
              >
                {/* Texture Preview */}
                <img
                  src={texture.dataUrl}
                  alt={texture.name}
                  className="w-full h-full object-cover"
                />

                {/* Overlay con nombre */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-2">
                  <p className="text-xs text-white truncate" title={texture.name}>
                    {texture.name}
                  </p>
                </div>

                {/* Actions (visible on hover) */}
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApplyTexture(texture);
                    }}
                    className="p-2 bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                    title="Aplicar textura"
                  >
                    <Check className="w-4 h-4 text-white" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteTexture(texture.id);
                    }}
                    className="p-2 bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                    title="Eliminar"
                  >
                    <Trash2 className="w-4 h-4 text-white" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer info */}
      <div className="px-4 py-2 border-t border-slate-800/40 text-xs text-slate-500">
        <p>
          💡 Tip: Seleccioná un objeto y hacé clic en una textura para aplicarla.
          {selectedObject ? (
            <span className="text-blue-400 ml-1">
              (Objeto seleccionado: {selectedObject.name})
            </span>
          ) : (
            <span className="text-amber-400 ml-1">(Ningún objeto seleccionado)</span>
          )}
        </p>
      </div>
    </div>
  );
}
