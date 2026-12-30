/**
 * Command Palette Types
 * Tipos compartidos para el sistema de comandos
 */

export type CommandCategory = 'Archivo' | 'Editar' | 'Vista' | 'Herramientas' | 'Generación' | 'Ajustes';

export interface Command {
  id: string;
  label: string;
  category: CommandCategory;
  description?: string;
  icon: string; // Nombre del icono Lucide
  shortcut?: string; // Ej: "Ctrl+P", "Cmd+S"
  aliases?: string[]; // Sinónimos para búsqueda
  action: () => void | Promise<void>;
  disabled?: boolean;
  hidden?: boolean;
}

export interface CommandGroup {
  category: CommandCategory;
  commands: Command[];
}

export interface CommandPaletteState {
  isOpen: boolean;
  searchQuery: string;
  selectedIndex: number;
  filteredCommands: Command[];
  recentCommands: string[]; // IDs de comandos recientes
}

export interface CommandHistoryEntry {
  commandId: string;
  timestamp: number;
  label: string;
}
