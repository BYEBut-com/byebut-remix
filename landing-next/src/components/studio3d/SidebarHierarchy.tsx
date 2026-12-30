'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useEditor, SceneObject } from './EditorContext';
import { ChevronDown, Eye, EyeOff, Lock, LockOpen, Trash2, Copy, FileJson } from 'lucide-react';

interface HierarchyItemProps {
  object: SceneObject;
  depth: number;
  isSelected: boolean;
}

function HierarchyItem({ object, depth, isSelected }: HierarchyItemProps) {
  const editor = useEditor();
  const [isExpanded, setIsExpanded] = useState(true);
  const [isDragOver, setIsDragOver] = useState(false);
  
  // Memoizado: con 100+ objetos el filter por item era O(n²) por render
  const children = useMemo(
    () =>
      Array.from(editor.state.sceneObjects.values()).filter(
        (obj) => obj.parent === object.id
      ),
    [editor.state.sceneObjects, object.id]
  );

  const typeIcon = {
    mesh: '◇',
    light: '◉',
    camera: '📷',
    empty: '◦',
  }[object.type];

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    // Aquí irá el menú contextual
  };

  // Drag & Drop handlers
  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/studio3d-object-id', object.id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const draggedId = e.dataTransfer.types.includes('application/studio3d-object-id');
    if (draggedId && !isDragOver) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    
    const draggedId = e.dataTransfer.getData('application/studio3d-object-id');
    if (!draggedId || draggedId === object.id) return;
    
    // Verificar que no estamos haciendo parent de un hijo a su ancestor (loop infinito)
    const isDescendant = (parentId: string, childId: string): boolean => {
      const child = editor.state.sceneObjects.get(childId);
      if (!child || !child.parent) return false;
      if (child.parent === parentId) return true;
      return isDescendant(parentId, child.parent);
    };
    
    if (isDescendant(draggedId, object.id)) {
      console.warn('[Hierarchy] Cannot make object parent of its own descendant');
      return;
    }
    
    // Cambiar el parent
    editor.setObjectParent(draggedId, object.id);
  };

  return (
    <div>
      <div
        draggable
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={(e) =>
          // Shift/Ctrl/Cmd + click = toggle en selección múltiple
          editor.selectObject(object.id, e.shiftKey || e.ctrlKey || e.metaKey)
        }
        onContextMenu={handleContextMenu}
        className={`group flex items-center gap-2 px-2 py-1.5 mx-1 rounded-lg cursor-move transition ${
          isSelected
            ? 'bg-indigo-600/30 border border-indigo-500/40'
            : isDragOver
            ? 'bg-emerald-600/30 border border-emerald-500/40'
            : 'hover:bg-slate-800/60 border border-transparent'
        }`}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
      >
        {/* Expand/collapse */}
        {children.length > 0 && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIsExpanded(!isExpanded);
            }}
            className="flex-shrink-0 w-4 h-4 flex items-center justify-center hover:bg-slate-700 rounded"
          >
            <ChevronDown
              size={12}
              className={`transition ${isExpanded ? '' : '-rotate-90'}`}
            />
          </button>
        )}
        {children.length === 0 && <div className="w-4 flex-shrink-0" />}

        {/* Type icon */}
        <span className="flex-shrink-0 text-sm opacity-70">{typeIcon}</span>

        {/* Name */}
        <span className="flex-1 text-xs truncate text-slate-200">{object.name}</span>

        {/* Visibility toggle */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            editor.toggleObjectVisibility(object.id);
          }}
          className="flex-shrink-0 p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-slate-700 transition"
          title={object.visible ? 'Ocultar' : 'Mostrar'}
        >
          {object.visible ? (
            <Eye size={14} className="text-slate-400" />
          ) : (
            <EyeOff size={14} className="text-slate-500" />
          )}
        </button>

        {/* Lock toggle */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            editor.toggleObjectLock(object.id);
          }}
          className="flex-shrink-0 p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-slate-700 transition"
          title={object.locked ? 'Desbloquear' : 'Bloquear'}
        >
          {object.locked ? (
            <Lock size={14} className="text-slate-500" />
          ) : (
            <LockOpen size={14} className="text-slate-500" />
          )}
        </button>
      </div>

      {/* Children */}
      {isExpanded && children.length > 0 && (
        <div>
          {children.map((child) => (
            <HierarchyItem
              key={child.id}
              object={child}
              depth={depth + 1}
              isSelected={
                editor.state.selectedObjectId === child.id ||
                editor.state.multiSelect.has(child.id)
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function SidebarHierarchy() {
  const editor = useEditor();
  const rootObjects = Array.from(editor.state.sceneObjects.values()).filter((obj) => !obj.parent);

  // Ctrl/Cmd + A = seleccionar todos los objetos (multiSelect)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'a') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      for (const id of editor.state.sceneObjects.keys()) {
        if (!editor.state.multiSelect.has(id)) {
          editor.selectObject(id, true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editor]);

  const handleAddEmpty = () => {
    const id = `empty-${Date.now()}`;
    editor.addObject({
      id,
      name: 'Empty',
      type: 'empty',
      visible: true,
      locked: false,
      transform: {
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      },
      children: [],
    });
  };

  return (
    <div className="flex flex-col h-full bg-slate-900/40 rounded-xl border border-slate-800/60 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/40">
        <h2 className="text-xs font-semibold text-slate-100">JERARQUÍA</h2>
        <button
          onClick={handleAddEmpty}
          title="Agregar objeto vacío"
          className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition text-xs"
        >
          +
        </button>
      </div>

      {/* Tree view */}
      <div className="flex-1 overflow-y-auto">
        {rootObjects.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-500">
            No hay objetos en la escena
          </div>
        ) : (
          <div className="py-2">
            {rootObjects.map((obj) => (
              <HierarchyItem
                key={obj.id}
                object={obj}
                depth={0}
                isSelected={
                  editor.state.selectedObjectId === obj.id ||
                  editor.state.multiSelect.has(obj.id)
                }
              />
            ))}
          </div>
        )}
      </div>

      {/* Footer info */}
      <div className="px-4 py-2 border-t border-slate-800/40 text-[10px] text-slate-500">
        {editor.state.sceneObjects.size} objeto{editor.state.sceneObjects.size !== 1 ? 's' : ''}
      </div>
    </div>
  );
}
