import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_IDE_EDITOR_PREFERENCES } from './editorPreferences';
import { SettingsPanel } from './SettingsPanel';

describe('SettingsPanel', () => {
  it('updates real editor preferences and closes with Escape', () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(
      <SettingsPanel
        preferences={DEFAULT_IDE_EDITOR_PREFERENCES}
        onChange={onChange}
        onClose={onClose}
      />
    );

    fireEvent.change(screen.getByRole('slider', { name: 'Font size' }), {
      target: { value: '18' },
    });
    expect(onChange).toHaveBeenCalledWith({ fontSize: 18 });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Word wrap' }));
    expect(onChange).toHaveBeenCalledWith({ wordWrap: true });

    fireEvent.change(screen.getByRole('combobox', { name: 'Editor theme' }), {
      target: { value: 'high-contrast' },
    });
    expect(onChange).toHaveBeenCalledWith({ theme: 'high-contrast' });

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
