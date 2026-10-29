import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Button } from './Button';

describe('Button Component', () => {
  it('renders button with text', () => {
    render(<Button>Haz clic</Button>);
    const button = screen.getByRole('button', { name: /haz clic/i });
    expect(button).toBeInTheDocument();
  });

  it('renders button with loading state', () => {
    render(<Button loading>Cargando</Button>);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
  });

  it('applies variant styles', () => {
    const { container } = render(<Button variant="danger">Eliminar</Button>);
    const button = container.querySelector('button');
    expect(button?.className).toContain('danger');
  });

  it('applies size styles', () => {
    const { container } = render(<Button size="lg">Grande</Button>);
    const button = container.querySelector('button');
    expect(button?.className).toContain('lg');
  });

  it('is disabled when disabled prop is true', () => {
    render(<Button disabled>Deshabilitado</Button>);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
  });
});
