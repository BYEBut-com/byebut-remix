/**
 * TextureSync — Sincroniza texturas del EditorContext con materiales Three.js
 * 
 * Este componente observa cambios en los materiales de los objetos y aplica
 * las texturas (textureUrl) a los meshes correspondientes en la escena Three.js.
 * 
 * Debe montarse dentro del Canvas para tener acceso al scene.
 * 
 * Ejemplo de uso:
 *   <Canvas>
 *     <TextureSync />
 *     resto del contenido
 *   </Canvas>
 */

'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useEditor } from './EditorContext';

export function TextureSync() {
  const { scene } = useThree();
  const { state } = useEditor();

  useEffect(() => {
    const loader = new THREE.TextureLoader();
    const textureCache = new Map<string, THREE.Texture>();

    // Iterar sobre todos los objetos con material
    state.sceneObjects.forEach((obj) => {
      if (!obj.material || !obj.material.textureUrl) return;

      const textureUrl = obj.material.textureUrl;

      // Buscar el mesh en la escena Three.js por userData.objectId
      const mesh = scene.getObjectByProperty('userData.objectId', obj.id) as THREE.Mesh | undefined;
      
      if (!mesh || !mesh.material) return;

      // Si ya tenemos la textura en cache, aplicarla directamente
      if (textureCache.has(textureUrl)) {
        const cachedTexture = textureCache.get(textureUrl)!;
        if (obj.material) {
          applyTextureToMaterial(mesh.material, cachedTexture, obj.material);
        }
        return;
      }

      // Cargar textura nueva
      loader.load(
        textureUrl,
        (texture) => {
          // Configurar wrap y filtros
          texture.wrapS = THREE.RepeatWrapping;
          texture.wrapT = THREE.RepeatWrapping;
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;
          
          textureCache.set(textureUrl, texture);
          if (obj.material) {
            applyTextureToMaterial(mesh.material, texture, obj.material);
          }
          
          console.log('[TextureSync] Texture loaded for object', obj.id);
        },
        undefined,
        (error) => {
          console.error('[TextureSync] Error loading texture for object', obj.id, ':', error);
        }
      );
    });

    // Cleanup
    return () => {
      textureCache.forEach((texture) => texture.dispose());
      textureCache.clear();
    };
  }, [scene, state.sceneObjects]);

  return null; // Este componente no renderiza nada
}

/**
 * Aplica una textura a un material Three.js según el tipo de material
 */
function applyTextureToMaterial(
  material: THREE.Material | THREE.Material[],
  texture: THREE.Texture,
  materialProps: { color: string; metallic: number; roughness: number; opacity: number }
) {
  const materials = Array.isArray(material) ? material : [material];

  materials.forEach((mat) => {
    if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
      mat.map = texture;
      mat.color.set(materialProps.color);
      mat.metalness = materialProps.metallic;
      mat.roughness = materialProps.roughness;
      mat.opacity = materialProps.opacity;
      mat.transparent = materialProps.opacity < 1;
      mat.needsUpdate = true;
    } else if (mat instanceof THREE.MeshBasicMaterial) {
      mat.map = texture;
      mat.color.set(materialProps.color);
      mat.opacity = materialProps.opacity;
      mat.transparent = materialProps.opacity < 1;
      mat.needsUpdate = true;
    }
  });
}
