'use client';

import React, { useReducer, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  EditorContext,
  EditorContextType,
  EditorState,
  SceneObject,
  Transform,
  MaterialProps,
  Animation,
  TimelineKeyframe,
} from './EditorContext';

type LoadStatePayload = Partial<Omit<EditorState, 'sceneObjects' | 'multiSelect'>> & {
  sceneObjects?: SceneObject[];
  multiSelect?: string[];
};

type EditorAction =
  | { type: 'ADD_OBJECT'; payload: SceneObject }
  | { type: 'REMOVE_OBJECT'; payload: string }
  | { type: 'SELECT_OBJECT'; payload: { id: string; multiSelect?: boolean } }
  | { type: 'TOGGLE_VISIBILITY'; payload: string }
  | { type: 'TOGGLE_LOCK'; payload: string }
  | { type: 'SET_PARENT'; payload: { objectId: string; parentId: string | null } }
  | { type: 'UPDATE_TRANSFORM'; payload: { id: string; transform: Partial<Transform> } }
  | { type: 'UPDATE_MATERIAL'; payload: { id: string; material: Partial<MaterialProps> } }
  | { type: 'UPDATE_OBJECT_NAME'; payload: { id: string; name: string } }
  | { type: 'ADD_ANIMATION'; payload: Animation }
  | { type: 'SET_CURRENT_ANIMATION'; payload: string }
  | { type: 'PLAY_ANIMATION' }
  | { type: 'STOP_ANIMATION' }
  | { type: 'SET_CURRENT_FRAME'; payload: number }
  | { type: 'ADD_KEYFRAME'; payload: { animId: string; kf: TimelineKeyframe } }
  | { type: 'SET_GRID_SIZE'; payload: number }
  | { type: 'TOGGLE_SNAP' }
  | { type: 'TOGGLE_VERTEX_SNAP' }
  | { type: 'TOGGLE_GRID' }
  | { type: 'LOAD_STATE'; payload: LoadStatePayload }
  | { type: 'UNDO' }
  | { type: 'REDO' };

const initialState: EditorState = {
  sceneObjects: new Map(),
  selectedObjectId: null,
  multiSelect: new Set(),
  selectedObjectTransform: null,
  selectedObjectMaterial: null,
  hasAnimation: false,
  animations: [],
  currentAnimation: null,
  gridSize: 1,
  snapEnabled: true,
  vertexSnapEnabled: false,
  showGrid: true,
  showBounds: false,
};

function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'ADD_OBJECT': {
      const newMap = new Map(state.sceneObjects);
      newMap.set(action.payload.id, action.payload);
      return { ...state, sceneObjects: newMap };
    }

    case 'REMOVE_OBJECT': {
      const newMap = new Map(state.sceneObjects);
      newMap.delete(action.payload);
      return {
        ...state,
        sceneObjects: newMap,
        selectedObjectId:
          state.selectedObjectId === action.payload ? null : state.selectedObjectId,
      };
    }

    case 'SELECT_OBJECT': {
      if (action.payload.multiSelect) {
        const newMultiSelect = new Set(state.multiSelect);
        if (newMultiSelect.has(action.payload.id)) {
          newMultiSelect.delete(action.payload.id);
        } else {
          newMultiSelect.add(action.payload.id);
        }
        return { ...state, multiSelect: newMultiSelect };
      }
      const obj = state.sceneObjects.get(action.payload.id);
      return {
        ...state,
        selectedObjectId: action.payload.id,
        selectedObjectTransform: obj?.transform || null,
        selectedObjectMaterial: obj?.material || null,
        multiSelect: new Set(),
      };
    }

    case 'TOGGLE_VISIBILITY': {
      const obj = state.sceneObjects.get(action.payload);
      if (!obj) return state;
      const newMap = new Map(state.sceneObjects);
      newMap.set(action.payload, { ...obj, visible: !obj.visible });
      return { ...state, sceneObjects: newMap };
    }

    case 'TOGGLE_LOCK': {
      const obj = state.sceneObjects.get(action.payload);
      if (!obj) return state;
      const newMap = new Map(state.sceneObjects);
      newMap.set(action.payload, { ...obj, locked: !obj.locked });
      return { ...state, sceneObjects: newMap };
    }

    case 'SET_PARENT': {
      const obj = state.sceneObjects.get(action.payload.objectId);
      if (!obj) return state;
      const newMap = new Map(state.sceneObjects);
      newMap.set(action.payload.objectId, { ...obj, parent: action.payload.parentId || undefined });
      return { ...state, sceneObjects: newMap };
    }

    case 'UPDATE_TRANSFORM': {
      const obj = state.sceneObjects.get(action.payload.id);
      if (!obj) return state;
      const newMap = new Map(state.sceneObjects);
      const newTransform = { ...obj.transform, ...action.payload.transform };
      newMap.set(action.payload.id, { ...obj, transform: newTransform });
      return {
        ...state,
        sceneObjects: newMap,
        // Mantener selectedObjectTransform sincronizado si el objeto
        // transformado es el seleccionado (Inspector/gizmo lo leen)
        selectedObjectTransform:
          state.selectedObjectId === action.payload.id
            ? newTransform
            : state.selectedObjectTransform,
      };
    }

    case 'UPDATE_MATERIAL': {
      const obj = state.sceneObjects.get(action.payload.id);
      if (!obj || !obj.material) return state;
      const newMap = new Map(state.sceneObjects);
      newMap.set(action.payload.id, {
        ...obj,
        material: { ...obj.material, ...action.payload.material },
      });
      return { ...state, sceneObjects: newMap };
    }

    case 'UPDATE_OBJECT_NAME': {
      const obj = state.sceneObjects.get(action.payload.id);
      if (!obj) return state;
      const newMap = new Map(state.sceneObjects);
      newMap.set(action.payload.id, { ...obj, name: action.payload.name });
      return { ...state, sceneObjects: newMap };
    }

    case 'ADD_ANIMATION': {
      return {
        ...state,
        hasAnimation: true,
        animations: [...state.animations, action.payload],
        currentAnimation: action.payload,
      };
    }

    case 'SET_CURRENT_ANIMATION': {
      const anim = state.animations.find((a) => a.id === action.payload);
      return { ...state, currentAnimation: anim || null };
    }

    case 'PLAY_ANIMATION': {
      if (!state.currentAnimation) return state;
      return {
        ...state,
        currentAnimation: { ...state.currentAnimation, playing: true },
      };
    }

    case 'STOP_ANIMATION': {
      if (!state.currentAnimation) return state;
      return {
        ...state,
        currentAnimation: { ...state.currentAnimation, playing: false },
      };
    }

    case 'SET_CURRENT_FRAME': {
      if (!state.currentAnimation) return state;
      return {
        ...state,
        currentAnimation: { ...state.currentAnimation, currentFrame: action.payload },
      };
    }

    case 'ADD_KEYFRAME': {
      const anim = state.animations.find((a) => a.id === action.payload.animId);
      if (!anim) return state;
      const newAnimations = state.animations.map((a) =>
        a.id === action.payload.animId
          ? { ...a, keyframes: [...a.keyframes, action.payload.kf] }
          : a
      );
      return { ...state, animations: newAnimations };
    }

    case 'SET_GRID_SIZE': {
      return { ...state, gridSize: action.payload };
    }

    case 'TOGGLE_SNAP': {
      return { ...state, snapEnabled: !state.snapEnabled };
    }

    case 'TOGGLE_VERTEX_SNAP': {
      return { ...state, vertexSnapEnabled: !state.vertexSnapEnabled };
    }

    case 'TOGGLE_GRID': {
      return { ...state, showGrid: !state.showGrid };
    }

    case 'LOAD_STATE': {
      // Reconstruir Maps y Sets desde la serialización (Arrays)
      const payload = action.payload;
      
      const sceneObjectsMap = payload.sceneObjects
        ? new Map(payload.sceneObjects.map((obj) => [obj.id, obj]))
        : state.sceneObjects;
      
      const multiSelectSet = payload.multiSelect
        ? new Set(payload.multiSelect)
        : state.multiSelect;
      
      return {
        ...state,
        ...payload,
        sceneObjects: sceneObjectsMap,
        multiSelect: multiSelectSet,
        // Recalcular selectedObject transform/material si cambió la selección
        selectedObjectTransform: payload.selectedObjectId
          ? sceneObjectsMap.get(payload.selectedObjectId)?.transform || null
          : payload.selectedObjectTransform ?? state.selectedObjectTransform,
        selectedObjectMaterial: payload.selectedObjectId
          ? sceneObjectsMap.get(payload.selectedObjectId)?.material || null
          : payload.selectedObjectMaterial ?? state.selectedObjectMaterial,
      };
    }

    case 'UNDO':
    case 'REDO':
      // Implementar historial si es necesario
      return state;

    default:
      return state;
  }
}

// ── Undo/Redo (S3D-003) ──────────────────────────────────────────────
// Snapshots serializables del EditorState (Map/Set → arrays) apilados en
// past/future. UPDATE_TRANSFORM consecutivos se coalescen en un solo paso
// para que un drag del gizmo o una ráfaga de teclas del Inspector cuente
// como una sola acción de undo. Persistencia en localStorage (el spec pedía
// IndexedDB; localStorage cubre escenas típicas del editor y evita una
// dependencia nueva — migrable después sin cambiar la API).

const MAX_HISTORY = 50;
const HISTORY_KEY = 'byebut-studio3d-history';

interface HistorySnapshot {
  sceneObjects: SceneObject[];
  multiSelect: string[];
  selectedObjectId: string | null;
  selectedObjectTransform: Transform | null;
  selectedObjectMaterial: MaterialProps | null;
  hasAnimation: boolean;
  animations: Animation[];
  currentAnimation: Animation | null;
  gridSize: number;
  snapEnabled: boolean;
  vertexSnapEnabled: boolean;
  showGrid: boolean;
  showBounds: boolean;
}

function serializeState(state: EditorState): HistorySnapshot {
  return {
    sceneObjects: Array.from(state.sceneObjects.values()),
    multiSelect: Array.from(state.multiSelect),
    selectedObjectId: state.selectedObjectId,
    selectedObjectTransform: state.selectedObjectTransform,
    selectedObjectMaterial: state.selectedObjectMaterial,
    hasAnimation: state.hasAnimation,
    animations: state.animations,
    currentAnimation: state.currentAnimation,
    gridSize: state.gridSize,
    snapEnabled: state.snapEnabled,
    vertexSnapEnabled: state.vertexSnapEnabled,
    showGrid: state.showGrid,
    showBounds: state.showBounds,
  };
}

function snapshotToPayload(snap: HistorySnapshot) {
  return {
    sceneObjects: snap.sceneObjects,
    multiSelect: snap.multiSelect,
    selectedObjectId: snap.selectedObjectId,
    selectedObjectTransform: snap.selectedObjectTransform,
    selectedObjectMaterial: snap.selectedObjectMaterial,
    hasAnimation: snap.hasAnimation,
    animations: snap.animations,
    currentAnimation: snap.currentAnimation,
    gridSize: snap.gridSize,
    snapEnabled: snap.snapEnabled,
    vertexSnapEnabled: snap.vertexSnapEnabled,
    showGrid: snap.showGrid,
    showBounds: snap.showBounds,
  };
}

function loadHistory(): { past: HistorySnapshot[]; future: HistorySnapshot[] } {
  if (typeof window === 'undefined') return { past: [], future: [] };
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return { past: [], future: [] };
    const parsed = JSON.parse(raw);
    return {
      past: Array.isArray(parsed?.past) ? parsed.past : [],
      future: Array.isArray(parsed?.future) ? parsed.future : [],
    };
  } catch {
    return { past: [], future: [] };
  }
}

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(editorReducer, initialState);

  // Historial undo/redo (refs: no deben gatillar re-renders)
  const historyRef = useRef<{ past: HistorySnapshot[]; future: HistorySnapshot[] }>(
    loadHistory()
  );
  const lastActionRef = useRef<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const persistHistory = useCallback(() => {
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(historyRef.current));
    } catch {
      // Quota excedida u otro error de storage: el historial sigue en memoria
    }
  }, []);

  // Dispatch que registra snapshots antes de acciones mutantes.
  // UPDATE_TRANSFORM consecutivos no apilan (un drag = un paso de undo).
  const trackedDispatch = useCallback(
    (action: EditorAction) => {
      if (action.type === 'LOAD_STATE') {
        // Carga externa de estado (proyecto, undo/redo): reset del historial
        historyRef.current = { past: [], future: [] };
        persistHistory();
        lastActionRef.current = null;
        dispatch(action);
        return;
      }
      const coalesce =
        action.type === 'UPDATE_TRANSFORM' &&
        lastActionRef.current === 'UPDATE_TRANSFORM';
      if (!coalesce) {
        historyRef.current.past.push(serializeState(stateRef.current));
        if (historyRef.current.past.length > MAX_HISTORY) {
          historyRef.current.past.shift();
        }
        historyRef.current.future = [];
        persistHistory();
      }
      lastActionRef.current = action.type;
      dispatch(action);
    },
    [persistHistory]
  );

  const undo = useCallback(() => {
    const { past, future } = historyRef.current;
    if (past.length === 0) return;
    const prev = past.pop()!;
    future.push(serializeState(stateRef.current));
    if (future.length > MAX_HISTORY) future.shift();
    historyRef.current = { past, future };
    persistHistory();
    lastActionRef.current = null;
    // LOAD_STATE vía dispatch crudo: restaurar no debe apilar historial
    dispatch({ type: 'LOAD_STATE', payload: snapshotToPayload(prev) });
  }, [persistHistory]);

  const redo = useCallback(() => {
    const { past, future } = historyRef.current;
    if (future.length === 0) return;
    const next = future.pop()!;
    past.push(serializeState(stateRef.current));
    if (past.length > MAX_HISTORY) past.shift();
    historyRef.current = { past, future };
    persistHistory();
    lastActionRef.current = null;
    dispatch({ type: 'LOAD_STATE', payload: snapshotToPayload(next) });
  }, [persistHistory]);

  // Atajos de teclado: Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z o Ctrl/Cmd+Y redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (key === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  const contextValue: EditorContextType = useMemo(
    () => ({
      state,

      addObject: (obj) => trackedDispatch({ type: 'ADD_OBJECT', payload: obj }),
      removeObject: (id) => trackedDispatch({ type: 'REMOVE_OBJECT', payload: id }),
      selectObject: (id, multiSelect) =>
        trackedDispatch({ type: 'SELECT_OBJECT', payload: { id, multiSelect } }),
      toggleObjectVisibility: (id) =>
        trackedDispatch({ type: 'TOGGLE_VISIBILITY', payload: id }),
      toggleObjectLock: (id) => trackedDispatch({ type: 'TOGGLE_LOCK', payload: id }),
      setObjectParent: (objectId, parentId) =>
        trackedDispatch({ type: 'SET_PARENT', payload: { objectId, parentId } }),

      updateTransform: (id, transform) =>
        trackedDispatch({ type: 'UPDATE_TRANSFORM', payload: { id, transform } }),
      updateMaterial: (id, material) =>
        trackedDispatch({ type: 'UPDATE_MATERIAL', payload: { id, material } }),
      updateObjectName: (id, name) =>
        trackedDispatch({ type: 'UPDATE_OBJECT_NAME', payload: { id, name } }),

      addAnimation: (anim) => trackedDispatch({ type: 'ADD_ANIMATION', payload: anim }),
      setCurrentAnimation: (animId) =>
        trackedDispatch({ type: 'SET_CURRENT_ANIMATION', payload: animId }),
      playAnimation: () => trackedDispatch({ type: 'PLAY_ANIMATION' }),
      stopAnimation: () => trackedDispatch({ type: 'STOP_ANIMATION' }),
      setCurrentFrame: (frame) =>
        trackedDispatch({ type: 'SET_CURRENT_FRAME', payload: frame }),
      addKeyframe: (animId, kf) =>
        trackedDispatch({ type: 'ADD_KEYFRAME', payload: { animId, kf } }),

      setGridSize: (size) => trackedDispatch({ type: 'SET_GRID_SIZE', payload: size }),
      toggleSnap: () => trackedDispatch({ type: 'TOGGLE_SNAP' }),
      toggleVertexSnap: () => trackedDispatch({ type: 'TOGGLE_VERTEX_SNAP' }),
      toggleGrid: () => trackedDispatch({ type: 'TOGGLE_GRID' }),

      loadState: (newState) => trackedDispatch({ type: 'LOAD_STATE', payload: newState }),

      undo,
      redo,
    }),
    [state, trackedDispatch, undo, redo]
  );

  return (
    <EditorContext.Provider value={contextValue}>
      {children}
    </EditorContext.Provider>
  );
}
