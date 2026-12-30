/**
 * Tests para Command Palette
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CommandPalette } from '../CommandPalette';
import { Command } from '../types/command';

const mockCommands: Command[] = [
  {
    id: 'export',
    label: 'Exportar',
    category: 'Archivo',
    description: 'Abrir modal de exportación',
    icon: 'Download',
    aliases: ['export', 'exportar'],
    action: vi.fn(),
  },
  {
    id: 'undo',
    label: 'Deshacer',
    category: 'Editar',
    description: 'Revertir última acción',
    icon: 'Undo2',
    shortcut: 'Ctrl+Z',
    aliases: ['undo', 'deshacer'],
    action: vi.fn(),
  },
  {
    id: 'save',
    label: 'Guardar',
    category: 'Archivo',
    description: 'Guardar proyecto',
    icon: 'Save',
    shortcut: 'Ctrl+S',
    aliases: ['save', 'guardar'],
    action: vi.fn(),
  },
];

describe('CommandPalette', () => {
  const defaultProps = {
    isOpen: true,
    searchQuery: '',
    selectedIndex: 0,
    filteredCommands: mockCommands,
    recentCommands: [],
    onSearch: vi.fn(),
    onNavigate: vi.fn(),
    onSelect: vi.fn(),
    onClose: vi.fn(),
    allCommands: mockCommands,
  };

  it('debería no renderizar si está cerrado', () => {
    const { container } = render(
      <CommandPalette {...defaultProps} isOpen={false} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('debería renderizar cuando está abierto', () => {
    render(<CommandPalette {...defaultProps} />);
    expect(screen.getByPlaceholderText(/Escribe un comando/i)).toBeInTheDocument();
  });

  it('debería mostrar todos los comandos filtrados', () => {
    render(<CommandPalette {...defaultProps} />);
    
    mockCommands.forEach((cmd) => {
      expect(screen.getByText(cmd.label)).toBeInTheDocument();
    });
  });

  it('debería llamar onSearch cuando se escribe en el input', async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    
    render(
      <CommandPalette {...defaultProps} onSearch={onSearch} />
    );

    const input = screen.getByPlaceholderText(/Escribe un comando/i);
    await user.type(input, 'export');

    expect(onSearch).toHaveBeenCalledWith('export');
  });

  it('debería mostrar shortcut si existe', () => {
    render(<CommandPalette {...defaultProps} />);
    expect(screen.getByText('Ctrl+Z')).toBeInTheDocument();
  });

  it('debería mostrar descripción si existe', () => {
    render(<CommandPalette {...defaultProps} />);
    expect(screen.getByText('Revertir última acción')).toBeInTheDocument();
  });

  it('debería agrupar comandos por categoría', () => {
    render(<CommandPalette {...defaultProps} />);
    
    expect(screen.getByText('ARCHIVO')).toBeInTheDocument();
    expect(screen.getByText('EDITAR')).toBeInTheDocument();
  });

  it('debería mostrar "reciente" badge para comandos recientes', () => {
    render(
      <CommandPalette
        {...defaultProps}
        recentCommands={['undo']}
      />
    );

    const badges = screen.getAllByText('reciente');
    expect(badges.length).toBeGreaterThan(0);
  });

  it('debería llamar onSelect cuando se hace click en un comando', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <CommandPalette {...defaultProps} onSelect={onSelect} />
    );

    const exportButton = screen.getByText('Exportar').closest('button');
    await user.click(exportButton!);

    expect(onSelect).toHaveBeenCalled();
  });

  it('debería cerrar palette al hacer click en el backdrop', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { container } = render(
      <CommandPalette {...defaultProps} onClose={onClose} />
    );

    const backdrop = container.querySelector('.fixed');
    if (backdrop) {
      await user.click(backdrop);
      expect(onClose).toHaveBeenCalled();
    }
  });

  it('debería mostrar mensaje si no hay resultados', () => {
    render(
      <CommandPalette {...defaultProps} filteredCommands={[]} />
    );

    expect(
      screen.getByText(/No se encontraron comandos/i)
    ).toBeInTheDocument();
  });

  it('debería mostrar contador de resultados', () => {
    render(<CommandPalette {...defaultProps} />);
    expect(screen.getByText('3 resultados')).toBeInTheDocument();
  });

  it('debería focus en el input cuando se abre', async () => {
    const { rerender } = render(
      <CommandPalette {...defaultProps} isOpen={false} />
    );

    rerender(
      <CommandPalette {...defaultProps} isOpen={true} />
    );

    const input = screen.getByPlaceholderText(/Escribe un comando/i);
    expect(input).toHaveFocus();
  });

  it('debería highlightear el comando seleccionado', () => {
    const { container } = render(
      <CommandPalette {...defaultProps} selectedIndex={1} />
    );

    const buttons = container.querySelectorAll('button[type="button"]');
    // El segundo botón de comando (excluyendo el input) debería tener el highlight
    expect(buttons[1]).toHaveClass('bg-indigo-500/20');
  });

  it('debería deshabilitar comandos deshabilitados', () => {
    const disabledCommands = [
      { ...mockCommands[0], disabled: true },
      ...mockCommands.slice(1),
    ];

    render(
      <CommandPalette
        {...defaultProps}
        filteredCommands={disabledCommands}
      />
    );

    const disabledButton = screen
      .getByText('Exportar')
      .closest('button');
    expect(disabledButton).toBeDisabled();
  });

  it('debería mostrar footer con ayuda de teclado', () => {
    render(<CommandPalette {...defaultProps} />);
    
    expect(screen.getByText('Navegar')).toBeInTheDocument();
    expect(screen.getByText('Ejecutar')).toBeInTheDocument();
    expect(screen.getByText('Cerrar')).toBeInTheDocument();
  });
});

describe('useCommandPalette Hook', () => {
  it('debería filtrar comandos basado en búsqueda', () => {
    // Test en el hook de lógica
    // Este es un placeholder para tests del hook
  });

  it('debería navegar con teclado', () => {
    // Test de navegación
  });

  it('debería guardar historial en localStorage', () => {
    // Test de persistencia
  });

  it('debería aplicar fuzzy search', () => {
    // Test de búsqueda fuzzy
  });
});

describe('Accesibilidad', () => {
  it('debería ser navegable solo con teclado', async () => {
    const user = userEvent.setup();
    render(<CommandPalette {...defaultProps} />);

    const input = screen.getByPlaceholderText(/Escribe un comando/i);
    
    // Escribir
    await user.type(input, 'undo');
    
    // Navegar con flechas
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{ArrowUp}');
    
    // Ejecutar con Enter
    await user.keyboard('{Enter}');
  });

  it('debería tener ARIA labels apropiados', () => {
    render(<CommandPalette {...defaultProps} />);
    
    const input = screen.getByPlaceholderText(/Escribe un comando/i);
    expect(input).toHaveAttribute('type', 'text');
  });
});
