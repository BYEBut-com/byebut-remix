/**
 * Hook: useCommandPalette
 * Gestiona el estado y lógica del Command Palette
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import Fuse from 'fuse.js';
import { Command, CommandPaletteState } from '../types/command';

const STORAGE_KEY = 'studio3d-command-history';
const MAX_RECENT_COMMANDS = 10;

export function useCommandPalette(allCommands: Command[]) {
  const [state, setState] = useState<CommandPaletteState>({
    isOpen: false,
    searchQuery: '',
    selectedIndex: 0,
    filteredCommands: allCommands,
    recentCommands: [],
  });

  const fuseRef = useRef<Fuse<Command> | null>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | undefined>(undefined);

  // Inicializar Fuse.js para búsqueda fuzzy
  useEffect(() => {
    fuseRef.current = new Fuse(allCommands, {
      keys: ['label', 'aliases', 'description', 'category'],
      threshold: 0.4,
      includeScore: true,
      minMatchCharLength: 1,
    });
  }, [allCommands]);

  // Cargar historial de comandos recientes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        try {
          setState((prev) => ({
            ...prev,
            recentCommands: JSON.parse(stored),
          }));
        } catch (error) {
          console.error('Error cargando historial de comandos:', error);
        }
      }
    }
  }, []);

  // Guardar en historial
  const addToHistory = useCallback((commandId: string) => {
    setState((prev) => {
      const updated = [commandId, ...prev.recentCommands.filter((id) => id !== commandId)].slice(
        0,
        MAX_RECENT_COMMANDS
      );

      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      }

      return { ...prev, recentCommands: updated };
    });
  }, []);

  // Filtrar comandos con fuzzy search
  const handleSearch = useCallback(
    (query: string) => {
      setState((prev) => {
        clearTimeout(searchTimeoutRef.current);

        if (!query.trim()) {
          // Si no hay búsqueda, mostrar comandos recientes primero
          const recent = allCommands.filter((cmd) => prev.recentCommands.includes(cmd.id));
          const others = allCommands.filter((cmd) => !prev.recentCommands.includes(cmd.id));
          return {
            ...prev,
            searchQuery: query,
            filteredCommands: [...recent, ...others],
            selectedIndex: 0,
          };
        }

        // Buscar con fuzzy search
        searchTimeoutRef.current = setTimeout(() => {
          if (fuseRef.current) {
            const results = fuseRef.current.search(query);
            const filtered = results.map((result) => result.item);

            setState((innerPrev) => ({
              ...innerPrev,
              filteredCommands: filtered,
              selectedIndex: 0,
            }));
          }
        }, 100);

        return {
          ...prev,
          searchQuery: query,
          selectedIndex: 0,
        };
      });
    },
    [allCommands]
  );

  // Navegar con teclado
  const handleKeyNavigation = useCallback((direction: 'up' | 'down') => {
    setState((prev) => {
      const max = prev.filteredCommands.length - 1;
      let newIndex = prev.selectedIndex;

      if (direction === 'up') {
        newIndex = newIndex > 0 ? newIndex - 1 : max;
      } else {
        newIndex = newIndex < max ? newIndex + 1 : 0;
      }

      return { ...prev, selectedIndex: newIndex };
    });
  }, []);

  // Ejecutar comando seleccionado
  const executeCommand = useCallback(
    async (command?: Command) => {
      const cmd = command || state.filteredCommands[state.selectedIndex];

      if (!cmd || cmd.disabled) return;

      try {
        addToHistory(cmd.id);
        await Promise.resolve(cmd.action());
        closeCommandPalette();
      } catch (error) {
        console.error('Error ejecutando comando:', error);
      }
    },
    [state.filteredCommands, state.selectedIndex, addToHistory]
  );

  // Abrir/cerrar palette
  const openCommandPalette = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isOpen: true,
      selectedIndex: 0,
    }));
  }, []);

  const closeCommandPalette = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isOpen: false,
      searchQuery: '',
      selectedIndex: 0,
    }));
  }, []);

  // Handler para Escape
  const handleEscape = useCallback(() => {
    if (state.isOpen) {
      closeCommandPalette();
    }
  }, [state.isOpen, closeCommandPalette]);

  // Handler para Enter
  const handleEnter = useCallback(() => {
    if (state.isOpen) {
      executeCommand();
    }
  }, [state.isOpen, executeCommand]);

  // Listener global para Ctrl+P o Cmd+P
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Ctrl+P o Cmd+P
      if ((event.ctrlKey || event.metaKey) && event.key === 'p') {
        event.preventDefault();
        setState((prev) => ({
          ...prev,
          isOpen: !prev.isOpen,
        }));
      }

      // Si está abierto
      if (state.isOpen) {
        switch (event.key) {
          case 'Escape':
            event.preventDefault();
            handleEscape();
            break;
          case 'Enter':
            event.preventDefault();
            handleEnter();
            break;
          case 'ArrowUp':
            event.preventDefault();
            handleKeyNavigation('up');
            break;
          case 'ArrowDown':
            event.preventDefault();
            handleKeyNavigation('down');
            break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [state.isOpen, handleEscape, handleEnter, handleKeyNavigation]);

  return {
    state,
    handleSearch,
    handleKeyNavigation,
    executeCommand,
    openCommandPalette,
    closeCommandPalette,
  };
}
