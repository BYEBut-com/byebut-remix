export { EditorContext, useEditor, type EditorState, type EditorContextType, type SceneObject, type Transform, type MaterialProps, type Animation, type TimelineKeyframe } from './EditorContext';
export { EditorProvider } from './EditorProvider';
export { Studio3DEditor } from './Studio3DEditor';
export { SidebarHierarchy } from './SidebarHierarchy';
export { Inspector } from './Inspector';
export { SidebarTextures } from './SidebarTextures';
export { Timeline } from './Timeline';
export { ExportModal, type ExportOptions } from './ExportModal';
export { StudioModelViewport } from './ModelViewport';

// Command Palette exports
export { CommandPalette } from './CommandPalette';
export { CommandPaletteProvider } from './CommandPaletteProvider';
export { useCommandPalette } from './hooks/useCommandPalette';
export { createCommands } from './commands';
export type { Command, CommandCategory, CommandGroup, CommandPaletteState, CommandHistoryEntry } from './types/command';
