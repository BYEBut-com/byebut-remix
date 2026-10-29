import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IDEResizeHandle } from './IDEResizeHandle';

describe('IDEResizeHandle', () => {
  it('exposes separator dimensions and resizes with arrow keys', () => {
    const onValueChange = vi.fn();
    render(
      <IDEResizeHandle
        value={272}
        min={160}
        max={480}
        controls="ide-sidebar"
        label="Redimensionar barra lateral"
        onValueChange={onValueChange}
        onPointerDown={vi.fn()}
      />
    );

    const handle = screen.getByRole('separator', { name: 'Redimensionar barra lateral' });
    expect(handle).toHaveAttribute('aria-controls', 'ide-sidebar');
    expect(handle).toHaveAttribute('aria-orientation', 'vertical');
    expect(handle).toHaveAttribute('aria-valuenow', '272');
    expect(handle).toHaveAttribute('tabindex', '0');

    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true });

    expect(onValueChange).toHaveBeenNthCalledWith(1, 282);
    expect(onValueChange).toHaveBeenNthCalledWith(2, 222);
  });

  it('clamps keyboard resizing to the allowed dimensions', () => {
    const onValueChange = vi.fn();
    render(
      <IDEResizeHandle
        value={475}
        min={160}
        max={480}
        controls="ide-sidebar"
        label="Redimensionar barra lateral"
        onValueChange={onValueChange}
        onPointerDown={vi.fn()}
      />
    );

    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight', shiftKey: true });
    expect(onValueChange).toHaveBeenCalledWith(480);
  });
});
