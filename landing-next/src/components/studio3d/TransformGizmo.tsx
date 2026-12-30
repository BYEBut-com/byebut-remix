/**
 * TransformGizmo — Gizmo 3D interactivo para transformar objetos seleccionados
 * 
 * Usa @react-three/drei TransformControls para mover/rotar/escalar objetos.
 * Se integra con EditorContext para:
 * - Mostrar gizmo solo en objeto seleccionado
 * - Actualizar transform del objeto al arrastrar
 * - Cambiar modo (translate/rotate/scale) con teclado (G/R/S)
 * 
 * Modos:
 * - translate: Mover (tecla G)
 * - rotate: Rotar (tecla R)
 * - scale: Escalar (tecla S)
 */

'use client';

import React, { useRef, useEffect, useState, useMemo } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { useEditor } from './EditorContext';

// Workaround para tipos de R3F — mismo approach que ModelViewport.tsx
const AnyTag = (name: string): any => name;
const Primitive = AnyTag('primitive');
const TransformControlsAny: any = TransformControls;

export type TransformMode = 'translate' | 'rotate' | 'scale';

interface TransformGizmoProps {
  /** Modo inicial del gizmo */
  initialMode?: TransformMode;
  /** Si está habilitado el snap a grid */
  snapEnabled?: boolean;
  /** Tamaño de grid para snap */
  gridSize?: number;
}

export function TransformGizmo({ 
  initialMode = 'translate',
  snapEnabled = false,
  gridSize = 1,
}: TransformGizmoProps) {
  const { state, updateTransform } = useEditor();
  
  const [mode, setMode] = useState<TransformMode>(initialMode);
  const transformRef = useRef<any>(null);

  // Objeto target estable para TransformControls. Debe crearse con useMemo
  // (no con ref en JSX): `object={meshRef.current}` evaluaría null en el
  // primer render y nunca se actualizaría porque no hay re-render que lo pueble.
  const target = useMemo(() => new THREE.Object3D(), []);

  const selectedObject = state.selectedObjectId 
    ? state.sceneObjects.get(state.selectedObjectId)
    : null;

  // Keyboard shortcuts para cambiar modo
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Solo si no hay input foco
      if (document.activeElement?.tagName === 'INPUT' || 
          document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'g':
          setMode('translate');
          break;
        case 'r':
          setMode('rotate');
          break;
        case 's':
          if (!e.ctrlKey && !e.metaKey) { // Evitar Ctrl+S (save)
            e.preventDefault();
            setMode('scale');
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Sincronizar posición del target con el objeto seleccionado.
  // Solo corre cuando cambia el objeto seleccionado (no en cada drag),
  // porque durante el drag el target es la fuente de verdad.
  useEffect(() => {
    if (!selectedObject) return;

    const [x, y, z] = selectedObject.transform.position;
    target.position.set(x, y, z);

    const [rx, ry, rz] = selectedObject.transform.rotation;
    target.rotation.set(rx, ry, rz);

    const [sx, sy, sz] = selectedObject.transform.scale;
    target.scale.set(sx, sy, sz);
  }, [selectedObject, target]);

  // Actualizar transform al arrastrar
  useEffect(() => {
    if (!transformRef.current) return;

    const controls = transformRef.current;

    const handleChange = () => {
      if (!selectedObject) return;

      const position: [number, number, number] = [
        target.position.x,
        target.position.y,
        target.position.z,
      ];

      const rotation: [number, number, number] = [
        target.rotation.x,
        target.rotation.y,
        target.rotation.z,
      ];

      const scale: [number, number, number] = [
        target.scale.x,
        target.scale.y,
        target.scale.z,
      ];

      updateTransform(selectedObject.id, { position, rotation, scale });
    };

    controls.addEventListener('change', handleChange);
    return () => controls.removeEventListener('change', handleChange);
  }, [selectedObject, target, updateTransform]);

  // Configurar snap
  useEffect(() => {
    if (!transformRef.current) return;
    
    const controls = transformRef.current;
    
    if (snapEnabled && mode === 'translate') {
      controls.setTranslationSnap(gridSize);
    } else {
      controls.setTranslationSnap(null);
    }

    if (snapEnabled && mode === 'rotate') {
      controls.setRotationSnap(THREE.MathUtils.degToRad(15)); // 15° snap
    } else {
      controls.setRotationSnap(null);
    }

    if (snapEnabled && mode === 'scale') {
      controls.setScaleSnap(0.1);
    } else {
      controls.setScaleSnap(null);
    }
  }, [snapEnabled, gridSize, mode]);

  // Si no hay objeto seleccionado, no renderizar nada
  if (!selectedObject) return null;

  return (
    <>
      {/* Objeto target del gizmo (invisible; solo ancla la transformación) */}
      <Primitive object={target} />

      {/* TransformControls de Drei */}
      <TransformControlsAny
        ref={transformRef}
        object={target}
        mode={mode}
        size={0.8}
        showX
        showY
        showZ
      />
    </>
  );
}
