import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Card } from './Card';

describe('Card Component', () => {
  it('renders card with children', () => {
    render(<Card>Contenido de la tarjeta</Card>);
    expect(screen.getByText('Contenido de la tarjeta')).toBeInTheDocument();
  });

  it('renders card with title and subtitle', () => {
    render(
      <Card title="Título" subtitle="Subtítulo">
        Contenido
      </Card>
    );
    expect(screen.getByText('Título')).toBeInTheDocument();
    expect(screen.getByText('Subtítulo')).toBeInTheDocument();
  });

  it('applies animated class when animated prop is true', () => {
    const { container } = render(<Card animated>Contenido</Card>);
    const card = container.querySelector('div');
    expect(card?.className).toContain('animate-fade-in');
  });

  it('renders actions when provided', () => {
    render(
      <Card
        title="Título"
        actions={<button>Acción</button>}
      >
        Contenido
      </Card>
    );
    expect(screen.getByRole('button', { name: /acción/i })).toBeInTheDocument();
  });

  it('applies variant styles', () => {
    const { container } = render(<Card variant="elevated">Contenido</Card>);
    const card = container.querySelector('div');
    expect(card?.className).toContain('shadow-lg');
  });
});
