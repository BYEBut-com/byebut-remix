import { createContext, useContext } from 'react';
import * as THREE from 'three';

/**
 * Contexto global del editor 3D.
 * Administra: jerarquía de objetos, inspector, estado de selección, animaciones.
 */

export interface Transform {
  position: [number, number, number];
  rotation: [number, number, number]; // Euler en radianes
  scale: [number, number, number];
}

export interface MaterialProps {
  color: string;
  metallic: number;
  roughness: number;
  opacity: number;
  textureUrl?: string; // URL de textura custom (data URL o R2)
}

export interface SceneObject {
  id: string;
  name: string;
  type: 'mesh' | 'light' | 'camera' | 'empty';
  visible: boolean;
  locked: boolean;
  transform: Transform;
  material?: MaterialProps;
  geometry?: {
    vertexCount: number;
    faceCount: number;
  };
  parent?: string; // ID del padre
  children: string[]; // IDs de hijos
}

export interface TimelineKeyframe {
  frame: number;
  property: 'position' | 'rotation' | 'scale';
  value: [number, number, number];
  easing: 'linear' | 'ease' | 'ease-in' | 'ease-out';
}

export interface Animation {
  id: string;
  name: string;
  fps: number;
  duration: number; // en frames
  keyframes: TimelineKeyframe[];
  playing: boolean;
  currentFrame: number;
}

export interface EditorState {
  // Jerarquía
  sceneObjects: Map<string, SceneObject>;
  selectedObjectId: string | null;
  multiSelect: Set<string>;

  // Propiedades
  selectedObjectTransform: Transform | null;
  selectedObjectMaterial: MaterialProps | null;

  // Animación
  hasAnimation: boolean;
  animations: Animation[];
  currentAnimation: Animation | null;

  // Editor
  gridSize: number;
  snapEnabled: boolean;
  vertexSnapEnabled: boolean;
  showGrid: boolean;
  showBounds: boolean;
}

export interface EditorContextType {
  state: EditorState;

  // Acciones de jerarquía
  addObject(obj: SceneObject): void;
  removeObject(id: string): void;
  selectObject(id: string, multiSelect?: boolean): void;
  toggleObjectVisibility(id: string): void;
  toggleObjectLock(id: string): void;
  setObjectParent(objectId: string, parentId: string | null): void;

  // Acciones de propiedades
  updateTransform(id: string, transform: Partial<Transform>): void;
  updateMaterial(id: string, material: Partial<MaterialProps>): void;
  updateObjectName(id: string, name: string): void;

  // Acciones de animación
  addAnimation(anim: Animation): void;
  setCurrentAnimation(animId: string): void;
  playAnimation(): void;
  stopAnimation(): void;
  setCurrentFrame(frame: number): void;
  addKeyframe(animId: string, kf: TimelineKeyframe): void;

  // Acciones de editor
  setGridSize(size: number): void;
  toggleSnap(): void;
  toggleVertexSnap(): void;
  toggleGrid(): void;
  
  // Cargar estado completo (desde backend). sceneObjects/multiSelect van
  // serializados como arrays (el provider los reconstruye a Map/Set).
  loadState(
    state: Partial<Omit<EditorState, 'sceneObjects' | 'multiSelect'>> & {
      sceneObjects?: SceneObject[];
      multiSelect?: string[];
    }
  ): void;
  
  undo(): void;
  redo(): void;
}

export const EditorContext = createContext<EditorContextType | null>(null);

export function useEditor() {
  const ctx = useContext(EditorContext);
  if (!ctx) {
    throw new Error('useEditor debe usarse dentro de EditorProvider');
  }
  return ctx;
}
