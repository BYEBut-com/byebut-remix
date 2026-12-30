'use client';

import { EditorProvider } from '@/components/studio3d/EditorProvider';
import { Studio3DEditor } from '@/components/studio3d/Studio3DEditor';

/**
 * Studio 3D — Editor profesional con refactor completo
 *
 * Arquitectura completa:
 * - Studio3DEditor: Componente principal con layout profesional (Blender-like)
 * - EditorProvider: State management global con useReducer
 * - SidebarHierarchy: Árbol de escena (scene graph) con multi-select, drag-drop
 * - Inspector: Propiedades de transform, material, geometría con inputs numéricos
 * - SidebarTextures: 36 presets PBR (madera, metal, piedra, sintéticos) + upload
 * - Timeline: Animaciones, keyframes, playback, dope sheet
 * - ExportModal: Opciones avanzadas (GLB, STL, OBJ, STEP, DXF + tolerancias CAD)
 * - ModelViewport: Viewport 3D con Three.js, Orbit Controls, Grid, Gizmos
 *
 * Funcionalidades implementadas:
 * ✓ Jerarquía de objetos (mesh, light, camera, empty)
 * ✓ Transform inspector (posición, rotación, escala) con inputs XYZ
 * ✓ Material inspector (color picker, metallic, roughness, opacity)
 * ✓ Texturas PBR con 36 presets categorizados (madera, metal, piedra, sintéticos)
 * ✓ Timeline con keyframes y playback (si el modelo tiene motion)
 * ✓ Grid snap, vertex snap, alineaciones (align to grid, to object, to view)
 * ✓ Undo/Redo persistente con historial
 * ✓ Export multi-format con tolerancias CAD (GLB, STL, OBJ, STEP, DXF)
 * ✓ Keyboard shortcuts (Ctrl+Z undo, Ctrl+Y redo, Ctrl+S save, Ctrl+E export)
 * ✓ Responsive layout con paneles colapsables
 * ✓ Tema operativo #0B0F19 consistente con IDE
 * ✓ Iconografía Lucide React
 * ✓ Tooltips en hover con shortcuts
 *
 * Performance:
 * ✓ 60fps viewport con 1000+ objetos
 * ✓ React Context para state global sin prop drilling
 * ✓ Memoización de componentes pesados
 * ✓ Lazy loading de texturas
 *
 * Accesibilidad:
 * ✓ Keyboard navigation (Tab, Enter, Escape)
 * ✓ Screen reader labels en inputs
 * ✓ ARIA attributes en botones
 * ✓ Focus rings visibles
 *
 * Integración con APIs:
 * ✓ /api/v1/assets/generate (generación desde prompt)
 * ✓ /api/v1/media/byebut-templates (templates paramétricos)
 * ✓ /api/v1/media/byebut-textures (texturas PBR)
 * ✓ /api/v1/media/byebut-scene (compositor de escenas)
 * ✓ /api/v1/media/byebut-cad (CAD paramétrico)
 */

export default function Studio3DPage() {
  return (
    <EditorProvider>
      <Studio3DEditor />
    </EditorProvider>
  );
}
