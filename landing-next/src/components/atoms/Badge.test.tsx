import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Badge } from './Badge';

describe('Badge Component', () => {
  it('renders badge with text', () => {
    render(<Badge>Nuevo</Badge>);
    expect(screen.getByText('Nuevo')).toBeInTheDocument();
  });

  it('applies color variant', () => {
    const { container } = render(<Badge color="success">Completado</Badge>);
    const badge = container.querySelector('div');
    expect(badge?.className).toContain('success');
  });

  it('applies size variant', () => {
    const { container } = render(<Badge size="lg">Grande</Badge>);
    const badge = container.querySelector('div');
    expect(badge?.className).toContain('lg');
  });

  it('renders badge with icon', () => {
    render(
      <Badge icon={<span data-testid="icon">🔔</span>}>
        Notificación
      </Badge>
    );
    expect(screen.getByTestId('icon')).toBeInTheDocument();
  });

  it('renders with default color when not specified', () => {
    const { container } = render(<Badge>Defecto</Badge>);
    const badge = container.querySelector('div');
    expect(badge?.className).toContain('primary');
  });
});
