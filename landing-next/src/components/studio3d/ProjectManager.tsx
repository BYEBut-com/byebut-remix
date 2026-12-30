/**
 * ProjectManager — Modal para gestión de proyectos Studio 3D
 * 
 * Features:
 * - Lista de proyectos con thumbnail, nombre, fecha
 * - Crear proyecto nuevo
 * - Cargar proyecto existente
 * - Eliminar proyecto (con confirmación)
 * - Duplicar proyecto (fork)
 * - Indicador de autosave activo
 * 
 * UI: Modal flotante activable con Ctrl+O (open) o desde toolbar
 */

'use client';

import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Copy, FolderOpen, Save, AlertCircle } from 'lucide-react';
import { useStudio3DProjects } from './hooks/useStudio3DProjects';

interface ProjectManagerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ProjectManager({ isOpen, onClose }: ProjectManagerProps) {
  const {
    projects,
    currentProject,
    loading,
    saving,
    error,
    hasUnsavedChanges,
    listProjects,
    createProject,
    loadProject,
    deleteProject,
    forkProject,
    saveProject,
  } = useStudio3DProjects();

  const [createMode, setCreateMode] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDescription, setNewProjectDescription] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // Cargar proyectos al abrir
  useEffect(() => {
    if (isOpen) {
      listProjects();
    }
  }, [isOpen, listProjects]);

  const handleCreate = async () => {
    if (!newProjectName.trim()) return;
    
    try {
      await createProject(newProjectName, newProjectDescription || undefined);
      setCreateMode(false);
      setNewProjectName('');
      setNewProjectDescription('');
    } catch (err) {
      console.error('Error creating project:', err);
    }
  };

  const handleLoad = async (projectId: string) => {
    if (hasUnsavedChanges) {
      const confirm = window.confirm(
        'Tenés cambios sin guardar. ¿Querés cargar otro proyecto de todas formas?'
      );
      if (!confirm) return;
    }
    
    await loadProject(projectId);
    onClose();
  };

  const handleDelete = async (projectId: string) => {
    await deleteProject(projectId);
    setDeleteConfirm(null);
  };

  const handleFork = async (projectId: string) => {
    const name = prompt('Nombre del proyecto duplicado:');
    if (!name) return;
    
    try {
      await forkProject(projectId, name);
    } catch (err) {
      console.error('Error forking project:', err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#0B0F19] border border-zinc-700 rounded-xl shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-700">
          <div className="flex items-center gap-3">
            <FolderOpen className="w-5 h-5 text-blue-400" />
            <h2 className="text-lg font-semibold text-zinc-100">Proyectos</h2>
            {currentProject && (
              <span className="text-sm text-zinc-500">
                Actual: {currentProject.name}
                {hasUnsavedChanges && (
                  <span className="ml-2 text-amber-400">● Sin guardar</span>
                )}
              </span>
            )}
          </div>
          
          <div className="flex items-center gap-2">
            {currentProject && hasUnsavedChanges && (
              <button
                onClick={saveProject}
                disabled={saving}
                className="flex items-center gap-2 px-3 py-1.5 text-sm bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            )}
            
            <button
              onClick={() => setCreateMode(true)}
              className="flex items-center gap-2 px-3 py-1.5 text-sm bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              Nuevo
            </button>
            
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-zinc-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-zinc-400" />
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mx-6 mt-4 p-3 bg-red-900/20 border border-red-700 rounded-lg flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <span className="text-sm text-red-200">{error}</span>
          </div>
        )}

        {/* Create Form */}
        {createMode && (
          <div className="mx-6 mt-4 p-4 bg-zinc-900/50 border border-zinc-700 rounded-lg">
            <h3 className="text-sm font-medium text-zinc-300 mb-3">Crear nuevo proyecto</h3>
            
            <input
              type="text"
              placeholder="Nombre del proyecto"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-100 text-sm focus:outline-none focus:border-blue-500 mb-2"
              autoFocus
            />
            
            <textarea
              placeholder="Descripción (opcional)"
              value={newProjectDescription}
              onChange={(e) => setNewProjectDescription(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-zinc-100 text-sm focus:outline-none focus:border-blue-500 mb-3 resize-none"
            />
            
            <div className="flex gap-2">
              <button
                onClick={handleCreate}
                disabled={!newProjectName.trim() || saving}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-800 disabled:cursor-not-allowed text-white text-sm rounded-lg transition-colors"
              >
                {saving ? 'Creando...' : 'Crear'}
              </button>
              <button
                onClick={() => {
                  setCreateMode(false);
                  setNewProjectName('');
                  setNewProjectDescription('');
                }}
                className="px-4 py-2 bg-zinc-700 hover:bg-zinc-600 text-white text-sm rounded-lg transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Projects List */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full" />
            </div>
          ) : projects.length === 0 ? (
            <div className="text-center py-12 text-zinc-500">
              No tenés proyectos todavía. Creá uno nuevo para empezar.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((project) => (
                <div
                  key={project.id}
                  className={`
                    relative p-4 border rounded-lg transition-all cursor-pointer
                    ${
                      currentProject?.id === project.id
                        ? 'border-blue-500 bg-blue-950/30'
                        : 'border-zinc-700 bg-zinc-900/30 hover:border-zinc-600 hover:bg-zinc-900/50'
                    }
                  `}
                  onClick={() => handleLoad(project.id)}
                >
                  {/* Thumbnail */}
                  <div className="w-full h-32 bg-zinc-800 rounded-lg mb-3 flex items-center justify-center overflow-hidden">
                    {project.thumbnail_url ? (
                      <img
                        src={project.thumbnail_url}
                        alt={project.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <FolderOpen className="w-12 h-12 text-zinc-600" />
                    )}
                  </div>

                  {/* Info */}
                  <h3 className="text-sm font-medium text-zinc-100 mb-1 truncate">
                    {project.name}
                  </h3>
                  {project.description && (
                    <p className="text-xs text-zinc-500 mb-2 line-clamp-2">
                      {project.description}
                    </p>
                  )}
                  <p className="text-xs text-zinc-600">
                    {new Date(project.updated_at).toLocaleDateString('es-UY', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>

                  {/* Actions */}
                  <div className="absolute top-2 right-2 flex gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleFork(project.id);
                      }}
                      className="p-1.5 bg-zinc-800/80 hover:bg-blue-600 rounded transition-colors"
                      title="Duplicar"
                    >
                      <Copy className="w-3.5 h-3.5 text-zinc-300" />
                    </button>
                    
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteConfirm(project.id);
                      }}
                      className="p-1.5 bg-zinc-800/80 hover:bg-red-600 rounded transition-colors"
                      title="Eliminar"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-zinc-300" />
                    </button>
                  </div>

                  {/* Delete Confirmation */}
                  {deleteConfirm === project.id && (
                    <div
                      className="absolute inset-0 bg-black/90 rounded-lg flex flex-col items-center justify-center gap-3 p-4"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <p className="text-sm text-zinc-200 text-center">
                        ¿Eliminar este proyecto?
                      </p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleDelete(project.id)}
                          className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-sm rounded transition-colors"
                        >
                          Eliminar
                        </button>
                        <button
                          onClick={() => setDeleteConfirm(null)}
                          className="px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-white text-sm rounded transition-colors"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Info */}
        <div className="px-6 py-3 border-t border-zinc-700 text-xs text-zinc-500">
          <p>
            💾 Los proyectos se guardan automáticamente cada 30 segundos. También podés usar{' '}
            <kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-400">Ctrl+S</kbd> para
            guardar manualmente.
          </p>
        </div>
      </div>
    </div>
  );
}
