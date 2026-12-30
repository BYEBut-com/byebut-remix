/**
 * useStudio3DProjects — Hook para manejo de persistencia de proyectos Studio 3D
 * 
 * Funcionalidades:
 * - Listar proyectos del usuario
 * - Crear proyecto nuevo
 * - Cargar proyecto existente (scene_data completo)
 * - Guardar proyecto (autosave + manual)
 * - Eliminar proyecto
 * - Duplicar proyecto (fork)
 * 
 * Se conecta al EditorContext para sincronizar state <-> backend.
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { useEditor } from '../EditorContext';
import type { EditorState } from '../EditorContext';

interface Studio3DProject {
  id: string;
  name: string;
  description?: string;
  scene_data: SerializedSceneData;
  thumbnail_url?: string;
  created_at: string;
  updated_at: string;
}

interface ProjectListItem {
  id: string;
  name: string;
  description?: string;
  thumbnail_url?: string;
  created_at: string;
  updated_at: string;
}

interface SerializedSceneData {
  sceneObjects: any[];
  selectedObjectId: string | null;
  multiSelect: string[];
  animations: any[];
  currentAnimation: any | null;
  gridSize: number;
  snapEnabled: boolean;
  vertexSnapEnabled: boolean;
  showGrid: boolean;
  showBounds: boolean;
}

interface UseStudio3DProjectsReturn {
  // Estado
  projects: ProjectListItem[];
  currentProject: Studio3DProject | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  hasUnsavedChanges: boolean;

  // Acciones
  listProjects: () => Promise<void>;
  createProject: (name: string, description?: string) => Promise<Studio3DProject>;
  loadProject: (projectId: string) => Promise<void>;
  saveProject: () => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
  forkProject: (projectId: string, newName?: string) => Promise<Studio3DProject>;
  updateProjectMetadata: (name: string, description?: string) => Promise<void>;
  
  // Autosave
  enableAutosave: (intervalMs?: number) => void;
  disableAutosave: () => void;
}

const API_BASE = '/api/v1/studio3d/projects';

export function useStudio3DProjects(): UseStudio3DProjectsReturn {
  const { state, loadState } = useEditor();
  
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [currentProject, setCurrentProject] = useState<Studio3DProject | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  
  const autosaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastSavedStateRef = useRef<string>('');

  // Serializar state del editor a formato backend
  const serializeState = useCallback((editorState: EditorState): SerializedSceneData => {
    return {
      sceneObjects: Array.from(editorState.sceneObjects.values()),
      selectedObjectId: editorState.selectedObjectId,
      multiSelect: Array.from(editorState.multiSelect),
      animations: editorState.animations,
      currentAnimation: editorState.currentAnimation,
      gridSize: editorState.gridSize,
      snapEnabled: editorState.snapEnabled,
      vertexSnapEnabled: editorState.vertexSnapEnabled,
      showGrid: editorState.showGrid,
      showBounds: editorState.showBounds,
    };
  }, []);

  // Detectar cambios no guardados
  useEffect(() => {
    if (!currentProject) return;
    
    const currentStateSerialized = JSON.stringify(serializeState(state));
    const hasChanges = currentStateSerialized !== lastSavedStateRef.current;
    setHasUnsavedChanges(hasChanges);
  }, [state, currentProject, serializeState]);

  // Listar proyectos del usuario
  const listProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch(API_BASE, {
        credentials: 'include',
      });
      
      if (!response.ok) {
        throw new Error('Failed to load projects');
      }
      
      const data = await response.json();
      setProjects(data.projects || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('[useStudio3DProjects] Error listing projects:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Crear proyecto nuevo
  const createProject = useCallback(async (
    name: string,
    description?: string
  ): Promise<Studio3DProject> => {
    setSaving(true);
    setError(null);
    
    try {
      const response = await fetch(API_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name,
          description,
          scene_data: serializeState(state),
        }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to create project');
      }
      
      const project: Studio3DProject = await response.json();
      setCurrentProject(project);
      lastSavedStateRef.current = JSON.stringify(serializeState(state));
      setHasUnsavedChanges(false);
      
      // Actualizar lista
      await listProjects();
      
      return project;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('[useStudio3DProjects] Error creating project:', err);
      throw err;
    } finally {
      setSaving(false);
    }
  }, [state, serializeState, listProjects]);

  // Cargar proyecto existente
  const loadProject = useCallback(async (projectId: string) => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch(`${API_BASE}/${projectId}`, {
        credentials: 'include',
      });
      
      if (!response.ok) {
        throw new Error('Failed to load project');
      }
      
      const project: Studio3DProject = await response.json();
      setCurrentProject(project);
      lastSavedStateRef.current = JSON.stringify(project.scene_data);
      setHasUnsavedChanges(false);
      
      // Aplicar scene_data al EditorContext
      loadState(project.scene_data);
      
      console.log('[useStudio3DProjects] Project loaded and applied:', project.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('[useStudio3DProjects] Error loading project:', err);
    } finally {
      setLoading(false);
    }
  }, [loadState]);

  // Guardar proyecto actual
  const saveProject = useCallback(async () => {
    if (!currentProject) {
      setError('No project loaded');
      return;
    }
    
    setSaving(true);
    setError(null);
    
    try {
      const response = await fetch(`${API_BASE}/${currentProject.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          scene_data: serializeState(state),
        }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to save project');
      }
      
      const updated: Studio3DProject = await response.json();
      setCurrentProject(updated);
      lastSavedStateRef.current = JSON.stringify(serializeState(state));
      setHasUnsavedChanges(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('[useStudio3DProjects] Error saving project:', err);
    } finally {
      setSaving(false);
    }
  }, [currentProject, state, serializeState]);

  // Eliminar proyecto
  const deleteProject = useCallback(async (projectId: string) => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch(`${API_BASE}/${projectId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      
      if (!response.ok) {
        throw new Error('Failed to delete project');
      }
      
      // Si borramos el proyecto actual, limpiarlo
      if (currentProject?.id === projectId) {
        setCurrentProject(null);
        lastSavedStateRef.current = '';
        setHasUnsavedChanges(false);
      }
      
      // Actualizar lista
      await listProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('[useStudio3DProjects] Error deleting project:', err);
    } finally {
      setLoading(false);
    }
  }, [currentProject, listProjects]);

  // Duplicar proyecto (fork)
  const forkProject = useCallback(async (
    projectId: string,
    newName?: string
  ): Promise<Studio3DProject> => {
    setSaving(true);
    setError(null);
    
    try {
      const response = await fetch(`${API_BASE}/${projectId}/fork`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: newName }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to fork project');
      }
      
      const forked: Studio3DProject = await response.json();
      
      // Actualizar lista
      await listProjects();
      
      return forked;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('[useStudio3DProjects] Error forking project:', err);
      throw err;
    } finally {
      setSaving(false);
    }
  }, [listProjects]);

  // Actualizar metadata (nombre/descripción) sin tocar scene_data
  const updateProjectMetadata = useCallback(async (
    name: string,
    description?: string
  ) => {
    if (!currentProject) {
      setError('No project loaded');
      return;
    }
    
    setSaving(true);
    setError(null);
    
    try {
      const response = await fetch(`${API_BASE}/${currentProject.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name, description }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to update project metadata');
      }
      
      const updated: Studio3DProject = await response.json();
      setCurrentProject(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      console.error('[useStudio3DProjects] Error updating metadata:', err);
    } finally {
      setSaving(false);
    }
  }, [currentProject]);

  // Autosave (guarda cada X segundos si hay cambios)
  const enableAutosave = useCallback((intervalMs: number = 30000) => {
    if (autosaveTimerRef.current) {
      clearInterval(autosaveTimerRef.current);
    }
    
    autosaveTimerRef.current = setInterval(() => {
      if (hasUnsavedChanges && currentProject) {
        console.log('[useStudio3DProjects] Autosaving...');
        saveProject();
      }
    }, intervalMs);
  }, [hasUnsavedChanges, currentProject, saveProject]);

  const disableAutosave = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearInterval(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  // Cleanup autosave al desmontar
  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        clearInterval(autosaveTimerRef.current);
      }
    };
  }, []);

  return {
    projects,
    currentProject,
    loading,
    saving,
    error,
    hasUnsavedChanges,
    listProjects,
    createProject,
    loadProject,
    saveProject,
    deleteProject,
    forkProject,
    updateProjectMetadata,
    enableAutosave,
    disableAutosave,
  };
}
